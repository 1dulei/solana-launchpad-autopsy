import { NextResponse } from "next/server";
import {
  CgIncludedEntity,
  CgPoolRaw,
  fetchApiKeyUsage,
  fetchMegafilter,
} from "@/lib/coingecko";
import { decodeHtmlEntities, LAUNCHPADS, QUOTE_MINTS } from "@/lib/constants";
import { solanaRpcCall } from "@/lib/solana";

export const dynamic = "force-dynamic";

export type VitalStatus = "ALIVE" | "FADING" | "DEAD";

export interface SampledTokenPool {
  poolAddress: string;
  pairName: string;
  launchpadId: string;
  launchpadName: string;
  cohort: "24h" | "7d" | "30d";
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  tx24h: number;
  buys24h: number;
  sells24h: number;
  priceChange24hPct: number;
  createdAt: string | null;
  ageDays: number | null;
  vitalStatus: VitalStatus;
  tokenSide: "base" | "quote";
}

export interface CohortStats {
  cohort: "24h" | "7d" | "30d";
  sampleSize: number;
  aliveCount: number;
  fadingCount: number;
  deadCount: number;
  alivePct: number;
  fadingPct: number;
  deadPct: number;
  avgVolume24hUsd: number;
  avgReserveUsd: number;
}

export interface LaunchpadStudyResult {
  id: string;
  name: string;
  stage: string;
  stageZh: string;
  color: string;
  description: string;
  cohorts: {
    h24: CohortStats;
    d7: CohortStats;
    d30: CohortStats;
  };
  topSurvivors: SampledTokenPool[];
  recentCasualties: SampledTokenPool[];
}

function buildIncMap(included?: CgIncludedEntity[]) {
  const m = new Map<string, CgIncludedEntity>();
  for (const item of included || []) m.set(item.id, item);
  return m;
}

function classifyVitalStatus(
  volume24hUsd: number,
  reserveUsd: number,
  tx24h: number
): VitalStatus {
  if (volume24hUsd >= 250 || (reserveUsd >= 1000 && tx24h >= 5)) {
    return "ALIVE";
  }
  if (volume24hUsd > 0 || tx24h > 0) {
    return "FADING";
  }
  return "DEAD";
}

function normalizeSample(
  pool: CgPoolRaw,
  incMap: Map<string, CgIncludedEntity>,
  launchpadId: string,
  launchpadName: string,
  cohort: "24h" | "7d" | "30d"
): SampledTokenPool | null {
  const baseId = pool.relationships?.base_token?.data?.id ?? "";
  const quoteId = pool.relationships?.quote_token?.data?.id ?? "";
  const baseMint = baseId.replace(/^solana_/, "");
  const quoteMint = quoteId.replace(/^solana_/, "");

  // Target launched token is whichever side is NOT SOL/USDC/USDT
  let tokenSide: "base" | "quote" = "base";
  let mint = baseMint;
  let tokenEnt = incMap.get(baseId);
  let priceStr = pool.attributes.base_token_price_usd;

  if (QUOTE_MINTS.has(baseMint) && quoteMint && !QUOTE_MINTS.has(quoteMint)) {
    tokenSide = "quote";
    mint = quoteMint;
    tokenEnt = incMap.get(quoteId);
    priceStr = pool.attributes.quote_token_price_usd;
  }

  if (!mint) return null;

  const priceUsd = Math.max(0, Number.parseFloat(priceStr ?? "0") || 0);
  const reserveUsd = Math.max(
    0,
    Number.parseFloat(pool.attributes.reserve_in_usd ?? "0") || 0
  );
  const volume24hUsd = Math.max(
    0,
    Number.parseFloat(pool.attributes.volume_usd?.h24 ?? "0") || 0
  );
  const buys24h = pool.attributes.transactions?.h24?.buys ?? 0;
  const sells24h = pool.attributes.transactions?.h24?.sells ?? 0;
  const tx24h = buys24h + sells24h;
  const priceChange24hPct =
    Number.parseFloat(pool.attributes.price_change_percentage?.h24 ?? "0") || 0;

  const createdAt = pool.attributes.pool_created_at ?? null;
  let ageDays: number | null = null;
  if (createdAt) {
    const ms = Date.now() - new Date(createdAt).getTime();
    if (Number.isFinite(ms) && ms >= 0) {
      ageDays = Math.round((ms / 86_400_000) * 10) / 10;
    }
  }

  const pairParts = decodeHtmlEntities(pool.attributes.name || "").split("/");
  const fallbackSym = (
    tokenSide === "base" ? pairParts[0] : pairParts[1]
  )?.trim();

  return {
    poolAddress: pool.attributes.address,
    pairName: decodeHtmlEntities(pool.attributes.name || "POOL"),
    launchpadId,
    launchpadName,
    cohort,
    mint,
    symbol: decodeHtmlEntities(
      tokenEnt?.attributes?.symbol || fallbackSym || "SPL"
    ),
    name: decodeHtmlEntities(
      tokenEnt?.attributes?.name || fallbackSym || "Solana Token"
    ),
    imageUrl: tokenEnt?.attributes?.image_url ?? null,
    priceUsd,
    reserveUsd,
    volume24hUsd,
    tx24h,
    buys24h,
    sells24h,
    priceChange24hPct,
    createdAt,
    ageDays,
    vitalStatus: classifyVitalStatus(volume24hUsd, reserveUsd, tx24h),
    tokenSide,
  };
}

function summarizeCohort(
  cohort: "24h" | "7d" | "30d",
  samples: SampledTokenPool[]
): CohortStats {
  const n = samples.length;
  if (n === 0) {
    return {
      cohort,
      sampleSize: 0,
      aliveCount: 0,
      fadingCount: 0,
      deadCount: 0,
      alivePct: 0,
      fadingPct: 0,
      deadPct: 0,
      avgVolume24hUsd: 0,
      avgReserveUsd: 0,
    };
  }
  const aliveCount = samples.filter((s) => s.vitalStatus === "ALIVE").length;
  const fadingCount = samples.filter((s) => s.vitalStatus === "FADING").length;
  const deadCount = samples.filter((s) => s.vitalStatus === "DEAD").length;
  const avgVolume24hUsd =
    samples.reduce((sum, s) => sum + s.volume24hUsd, 0) / n;
  const avgReserveUsd = samples.reduce((sum, s) => sum + s.reserveUsd, 0) / n;

  return {
    cohort,
    sampleSize: n,
    aliveCount,
    fadingCount,
    deadCount,
    alivePct: Math.round((aliveCount / n) * 1000) / 10,
    fadingPct: Math.round((fadingCount / n) * 1000) / 10,
    deadPct: Math.round((deadCount / n) * 1000) / 10,
    avgVolume24hUsd,
    avgReserveUsd,
  };
}

async function studyOneLaunchpad(
  lp: (typeof LAUNCHPADS)[number]
): Promise<LaunchpadStudyResult> {
  const [r24, r7, r30, rTop30] = await Promise.all([
    fetchMegafilter({
      networks: "solana",
      dexes: lp.id,
      pool_created_hour_min: 1,
      pool_created_hour_max: 24,
      sort: "pool_created_at_desc",
      page: 1,
      include: "base_token,quote_token",
    }).catch(() => ({ data: [], included: [] })),
    fetchMegafilter({
      networks: "solana",
      dexes: lp.id,
      pool_created_hour_min: 168,
      pool_created_hour_max: 240,
      sort: "pool_created_at_desc",
      page: 1,
      include: "base_token,quote_token",
    }).catch(() => ({ data: [], included: [] })),
    fetchMegafilter({
      networks: "solana",
      dexes: lp.id,
      pool_created_hour_min: 720,
      pool_created_hour_max: 840,
      sort: "pool_created_at_desc",
      page: 1,
      include: "base_token,quote_token",
    }).catch(() => ({ data: [], included: [] })),
    fetchMegafilter({
      networks: "solana",
      dexes: lp.id,
      pool_created_hour_min: 168,
      sort: "h24_volume_usd_desc",
      page: 1,
      include: "base_token,quote_token",
    }).catch(() => ({ data: [], included: [] })),
  ]);

  const s24 = (r24.data || [])
    .map((p) => normalizeSample(p, buildIncMap(r24.included), lp.id, lp.name, "24h"))
    .filter((x): x is SampledTokenPool => x !== null);

  const s7 = (r7.data || [])
    .map((p) => normalizeSample(p, buildIncMap(r7.included), lp.id, lp.name, "7d"))
    .filter((x): x is SampledTokenPool => x !== null);

  const s30 = (r30.data || [])
    .map((p) => normalizeSample(p, buildIncMap(r30.included), lp.id, lp.name, "30d"))
    .filter((x): x is SampledTokenPool => x !== null);

  const topSurvivors = (rTop30.data || [])
    .map((p) =>
      normalizeSample(p, buildIncMap(rTop30.included), lp.id, lp.name, "30d")
    )
    .filter((x): x is SampledTokenPool => x !== null && x.volume24hUsd > 0)
    .slice(0, 8);

  const recentCasualties = [...s30, ...s7]
    .filter((x) => x.vitalStatus === "DEAD" || x.vitalStatus === "FADING")
    .slice(0, 8);

  return {
    id: lp.id,
    name: lp.name,
    stage: lp.stage,
    stageZh: lp.stageZh,
    color: lp.color,
    description: lp.description,
    cohorts: {
      h24: summarizeCohort("24h", s24),
      d7: summarizeCohort("7d", s7),
      d30: summarizeCohort("30d", s30),
    },
    topSurvivors,
    recentCasualties,
  };
}

export async function GET() {
  try {
    const [slot, apiKeyUsage] = await Promise.all([
      solanaRpcCall<number>("getSlot", [], 4_500).catch(() => null),
      fetchApiKeyUsage().catch(() => null),
    ]);

    // Batch 3 launchpads at a time to stay courteous to CoinGecko Pro rate limits
    const batch1 = await Promise.all(LAUNCHPADS.slice(0, 3).map(studyOneLaunchpad));
    const batch2 = await Promise.all(LAUNCHPADS.slice(3).map(studyOneLaunchpad));
    const launchpads = [...batch1, ...batch2].sort(
      (a, b) =>
        b.cohorts.d30.alivePct +
        b.cohorts.d7.alivePct -
        (a.cohorts.d30.alivePct + a.cohorts.d7.alivePct)
    );

    const totalSampledPools = launchpads.reduce(
      (sum, lp) =>
        sum +
        lp.cohorts.h24.sampleSize +
        lp.cohorts.d7.sampleSize +
        lp.cohorts.d30.sampleSize,
      0
    );

    const d30Totals = launchpads.reduce(
      (acc, lp) => {
        acc.sample += lp.cohorts.d30.sampleSize;
        acc.alive += lp.cohorts.d30.aliveCount;
        acc.dead += lp.cohorts.d30.deadCount;
        return acc;
      },
      { sample: 0, alive: 0, dead: 0 }
    );

    const overall30dSurvivalPct =
      d30Totals.sample > 0
        ? Math.round((d30Totals.alive / d30Totals.sample) * 1000) / 10
        : 0;
    const overall30dMortalityPct =
      d30Totals.sample > 0
        ? Math.round((d30Totals.dead / d30Totals.sample) * 1000) / 10
        : 0;

    const best30d =
      [...launchpads]
        .filter((l) => l.cohorts.d30.sampleSize >= 5)
        .sort((a, b) => b.cohorts.d30.alivePct - a.cohorts.d30.alivePct)[0] ??
      launchpads[0];

    const harshest30d =
      [...launchpads]
        .filter((l) => l.cohorts.d30.sampleSize >= 5)
        .sort((a, b) => b.cohorts.d30.deadPct - a.cohorts.d30.deadPct)[0] ??
      launchpads[launchpads.length - 1];

    const shareableThread = [
      `Solana Launchpad Autopsy (Live Cohort Study via @coingecko Pro /onchain megafilter):`,
      ``,
      `Sampled ${totalSampledPools} unbiased chronological pools across 6 Solana launchpads (24h, 7d, and 30d birth cohorts):`,
      `- Overall 30-Day Active Survival Rate: ${overall30dSurvivalPct}% (${overall30dMortalityPct}% zero-trade mortality)`,
      `- Highest 30-Day Retention: ${best30d.name} (${best30d.cohorts.d30.alivePct}% alive at 30d)`,
      `- Steepest 30-Day Mortality: ${harshest30d.name} (${harshest30d.cohorts.d30.deadPct}% dead / 0-trade at 30d)`,
      ``,
      `Explore live whale concentration & Solana Mint/Freeze authority autopsies — powered by CoinGecko API.`,
    ].join("\n");

    return NextResponse.json({
      slot,
      apiKeyUsage: apiKeyUsage
        ? {
            rateLimitPerMin: apiKeyUsage.rate_limit_request_per_minute ?? 500,
            remainingMonthlyCalls:
              apiKeyUsage.current_remaining_monthly_calls ?? null,
          }
        : null,
      headline: {
        totalSampledPools,
        overall30dSurvivalPct,
        overall30dMortalityPct,
        best30dName: best30d?.name ?? "N/A",
        best30dAlivePct: best30d?.cohorts.d30.alivePct ?? 0,
        harshest30dName: harshest30d?.name ?? "N/A",
        harshest30dDeadPct: harshest30d?.cohorts.d30.deadPct ?? 0,
      },
      shareableThread,
      launchpads,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Study failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
