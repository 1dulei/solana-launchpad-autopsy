import { getOrFetch } from "./cache";
import { SOLANA_RPC_URL } from "./constants";

export const BASE58_SOLANA_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidSolanaAddress(addr: string): boolean {
  return BASE58_SOLANA_REGEX.test(addr.trim());
}

export async function solanaRpcCall<T>(
  method: string,
  params: unknown[],
  timeoutMs = 5_000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(SOLANA_RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Solana RPC HTTP ${res.status}`);
    const json = (await res.json()) as { result?: T; error?: { message?: string } };
    if (json.error) throw new Error(json.error.message || "Solana RPC error");
    return json.result as T;
  } finally {
    clearTimeout(timer);
  }
}

export interface MintForensics {
  slot: number | null;
  foundOnChain: boolean;
  decimals: number | null;
  uiSupply: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  mintAuthorityRenounced: boolean;
  freezeAuthorityRenounced: boolean;
}

export async function fetchMintForensics(mint: string): Promise<MintForensics> {
  return getOrFetch<MintForensics>(`rpc:mint:${mint}`, 60_000, async () => {
    try {
      const [slot, acc] = await Promise.all([
        solanaRpcCall<number>("getSlot", [], 4_500).catch(() => null),
        solanaRpcCall<{
          value: {
            data?: {
              parsed?: {
                type?: string;
                info?: {
                  decimals?: number;
                  supply?: string;
                  mintAuthority?: string | null;
                  freezeAuthority?: string | null;
                };
              };
            };
          } | null;
        }>("getAccountInfo", [mint, { encoding: "jsonParsed" }], 5_000),
      ]);

      const info = acc?.value?.data?.parsed?.info;
      if (!info) {
        return {
          slot,
          foundOnChain: false,
          decimals: null,
          uiSupply: null,
          mintAuthority: null,
          freezeAuthority: null,
          mintAuthorityRenounced: false,
          freezeAuthorityRenounced: false,
        };
      }

      const decimals = typeof info.decimals === "number" ? info.decimals : 6;
      const rawSupply = Number.parseFloat(info.supply || "0");
      const uiSupply = Number.isFinite(rawSupply)
        ? rawSupply / Math.pow(10, decimals)
        : null;
      const mintAuthority = info.mintAuthority ?? null;
      const freezeAuthority = info.freezeAuthority ?? null;

      return {
        slot,
        foundOnChain: true,
        decimals,
        uiSupply,
        mintAuthority,
        freezeAuthority,
        mintAuthorityRenounced: mintAuthority === null,
        freezeAuthorityRenounced: freezeAuthority === null,
      };
    } catch {
      return {
        slot: null,
        foundOnChain: false,
        decimals: null,
        uiSupply: null,
        mintAuthority: null,
        freezeAuthority: null,
        mintAuthorityRenounced: false,
        freezeAuthorityRenounced: false,
      };
    }
  });
}

interface ParsedTokenAccount {
  account: {
    data: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: { uiAmount?: number | null; decimals?: number };
        };
      };
    };
  };
}

export async function fetchWalletHoldings(address: string) {
  const [balResp, splResp, tok2022Resp] = await Promise.all([
    solanaRpcCall<{ value: number }>("getBalance", [address], 5_000),
    solanaRpcCall<{ value: ParsedTokenAccount[] }>(
      "getTokenAccountsByOwner",
      [
        address,
        { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
        { encoding: "jsonParsed" },
      ],
      5_000
    ).catch(() => ({ value: [] as ParsedTokenAccount[] })),
    solanaRpcCall<{ value: ParsedTokenAccount[] }>(
      "getTokenAccountsByOwner",
      [
        address,
        { programId: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb" },
        { encoding: "jsonParsed" },
      ],
      5_000
    ).catch(() => ({ value: [] as ParsedTokenAccount[] })),
  ]);

  const solBalance = (balResp?.value ?? 0) / 1e9;
  const holdings = [...(splResp?.value ?? []), ...(tok2022Resp?.value ?? [])]
    .map((item) => {
      const info = item.account?.data?.parsed?.info;
      return {
        mint: info?.mint ?? "",
        uiAmount: info?.tokenAmount?.uiAmount ?? 0,
        decimals: info?.tokenAmount?.decimals ?? 0,
      };
    })
    .filter((h) => h.mint && h.uiAmount > 0)
    .slice(0, 20);

  return { address, solBalance, tokenCount: holdings.length, holdings };
}
