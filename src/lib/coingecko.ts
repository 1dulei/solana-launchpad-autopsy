import { getOrFetch } from "./cache";

const CG_PRO_BASE = "https://pro-api.coingecko.com/api/v3";

export interface CgIncludedEntity {
  id: string;
  type: string;
  attributes: {
    address?: string;
    name?: string;
    symbol?: string;
    decimals?: number;
    image_url?: string | null;
    coingecko_coin_id?: string | null;
  };
}

export interface CgPoolRaw {
  id: string;
  type: string;
  attributes: {
    address: string;
    name: string;
    pool_created_at?: string | null;
    base_token_price_usd?: string | null;
    quote_token_price_usd?: string | null;
    reserve_in_usd?: string | null;
    fdv_usd?: string | null;
    market_cap_usd?: string | null;
    price_change_percentage?: {
      h1?: string;
      h6?: string;
      h24?: string;
    };
    volume_usd?: {
      h1?: string;
      h6?: string;
      h24?: string;
    };
    transactions?: {
      h1?: { buys: number; sells: number };
      h24?: { buys: number; sells: number; buyers?: number; sellers?: number };
    };
  };
  relationships: {
    base_token?: { data?: { id: string; type: string } };
    quote_token?: { data?: { id: string; type: string } };
    dex?: { data?: { id: string; type: string } };
  };
}

export interface CgPoolsResponse {
  data: CgPoolRaw[];
  included?: CgIncludedEntity[];
}

export interface CgTopHoldersResponse {
  data?: {
    attributes?: {
      last_updated_at?: string;
      holders?: Array<{
        rank: number;
        address: string;
        label?: string | null;
        amount?: string;
        percentage?: string;
        value?: string;
      }>;
    };
  };
}

export interface CgTokenInfoResponse {
  data?: {
    attributes?: {
      address?: string;
      name?: string;
      symbol?: string;
      decimals?: number;
      image_url?: string | null;
      coingecko_coin_id?: string | null;
      websites?: string[];
      twitter_handle?: string | null;
      telegram_handle?: string | null;
      discord_url?: string | null;
      gt_score?: number | null;
      description?: string | null;
    };
  };
}

export interface CgOhlcvResponse {
  data?: {
    attributes?: {
      ohlcv_list?: [number, number, number, number, number, number][];
    };
  };
}

export interface CgKeyUsage {
  rate_limit_request_per_minute?: number;
  current_remaining_monthly_calls?: number;
}

function getApiKey(): string {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    throw new Error("COINGECKO_API_KEY is not configured in server environment");
  }
  return key;
}

async function cgFetch<T>(path: string, ttlMs = 45_000): Promise<T> {
  return getOrFetch<T>(`cg:${path}`, ttlMs, async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch(`${CG_PRO_BASE}${path}`, {
        headers: {
          "x-cg-pro-api-key": getApiKey(),
          Accept: "application/json",
        },
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`CoinGecko Pro HTTP ${res.status}: ${txt.slice(0, 140)}`);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  });
}

export async function fetchApiKeyUsage(): Promise<CgKeyUsage> {
  return cgFetch<CgKeyUsage>("/key", 60_000);
}

export async function fetchMegafilter(
  query: Record<string, string | number | undefined>,
  ttlMs = 60_000
): Promise<CgPoolsResponse> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  }
  return cgFetch<CgPoolsResponse>(`/onchain/pools/megafilter?${qs.toString()}`, ttlMs);
}

export async function fetchTopHolders(mint: string): Promise<CgTopHoldersResponse> {
  return cgFetch<CgTopHoldersResponse>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/top_holders?holders=10`,
    60_000
  );
}

export async function fetchTokenInfo(mint: string): Promise<CgTokenInfoResponse> {
  return cgFetch<CgTokenInfoResponse>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/info`,
    60_000
  );
}

export async function fetchTokenPools(mint: string): Promise<CgPoolsResponse> {
  return cgFetch<CgPoolsResponse>(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools?include=base_token,quote_token,dex`,
    45_000
  );
}

export async function fetchPoolDailyOhlcv(
  poolAddress: string,
  limit = 30,
  tokenSide: "base" | "quote" = "base"
): Promise<CgOhlcvResponse> {
  return cgFetch<CgOhlcvResponse>(
    `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/day?limit=${limit}&token=${tokenSide}`,
    60_000
  );
}
