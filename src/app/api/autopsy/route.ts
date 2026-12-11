import { NextRequest, NextResponse } from "next/server";
import {
  fetchPoolDailyOhlcv,
  fetchTokenInfo,
  fetchTokenPools,
  fetchTopHolders,
} from "@/lib/coingecko";
import { decodeHtmlEntities } from "@/lib/constants";
import { fetchMintForensics, isValidSolanaAddress } from "@/lib/solana";

export const dynamic = "force-dynamic";

export interface AutopsyHolder {
  rank: number;
  address: string;
  label: string | null;
  percentage: number;
  valueUsd: number;
}

export interface AutopsyCandle {
  timestamp: number;
  close: number;
  volume: number;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const mint = (searchParams.get("mint") || "").trim();
    const preferredPool = (searchParams.get("pool") || "").trim();

    if (!isValidSolanaAddress(mint)) {
      return NextResponse.json(
        { error: "Valid Solana SPL mint address is required." },
        { status: 400 }
      );
    }

    const [holdersResp, infoResp, poolsResp, forensics] = await Promise.all([
      fetchTopHolders(mint).catch(() => null),
      fetchTokenInfo(mint).catch(() => null),
      fetchTokenPools(mint).catch(() => ({ data: [], included: [] })),
      fetchMintForensics(mint),
    ]);

    const rawHolders = holdersResp?.data?.attributes?.holders ?? [];
    const holders: AutopsyHolder[] = rawHolders.slice(0, 10).map((h) => ({
      rank: h.rank,
      address: h.address,
      label: h.label ? decodeHtmlEntities(h.label) : null,
      percentage: Number.parseFloat(h.percentage || "0") || 0,
      valueUsd: Number.parseFloat(h.value || "0") || 0,
    }));

    const top1Pct = holders[0]?.percentage ?? 0;
    const top5Pct = holders.slice(0, 5).reduce((s, h) => s + h.percentage, 0);
    const top10Pct = holders.reduce((s, h) => s + h.percentage, 0);

    const pools = poolsResp?.data ?? [];
    // Pick preferred pool if valid, otherwise highest 24h volume / reserve pool
    const sortedPools = [...pools].sort((a, b) => {
      const volDiff =
        (Number.parseFloat(b.attributes.volume_usd?.h24 ?? "0") || 0) -
        (Number.parseFloat(a.attributes.volume_usd?.h24 ?? "0") || 0);
      if (volDiff !== 0) return volDiff;
      return (
        (Number.parseFloat(b.attributes.reserve_in_usd ?? "0") || 0) -
        (Number.parseFloat(a.attributes.reserve_in_usd ?? "0") || 0)
      );
    });

    const primaryPool =
      (preferredPool
        ? pools.find((p) => p.attributes.address === preferredPool)
        : null) ?? sortedPools[0] ?? null;

    let tokenSide: "base" | "quote" = "base";
    if (
      primaryPool &&
      primaryPool.relationships?.quote_token?.data?.id === `solana_${mint}`
    ) {
      tokenSide = "quote";
    }

    const poolAddress =
      primaryPool?.attributes.address ||
      (isValidSolanaAddress(preferredPool) ? preferredPool : "");

    let candles: AutopsyCandle[] = [];
    if (poolAddress) {
      const ohlcvResp = await fetchPoolDailyOhlcv(
        poolAddress,
        30,
        tokenSide
      ).catch(() => null);
      const list = ohlcvResp?.data?.attributes?.ohlcv_list ?? [];
      candles = list
        .map((row) => ({
          timestamp: row[0],
          close: row[4],
          volume: Number.isFinite(row[5]) ? row[5] : 0,
        }))
        .filter((c) => Number.isFinite(c.close) && c.close > 0)
        .sort((a, b) => a.timestamp - b.timestamp);
    }

    const totalLiquidityUsd = pools.reduce(
      (sum, p) =>
        sum + (Number.parseFloat(p.attributes.reserve_in_usd ?? "0") || 0),
      0
    );
    const totalVolume24hUsd = pools.reduce(
      (sum, p) =>
        sum + (Number.parseFloat(p.attributes.volume_usd?.h24 ?? "0") || 0),
      0
    );

    const priceUsd = primaryPool
      ? Number.parseFloat(
          (tokenSide === "base"
            ? primaryPool.attributes.base_token_price_usd
            : primaryPool.attributes.quote_token_price_usd) ?? "0"
        ) || 0
      : 0;

    const infoAttr = infoResp?.data?.attributes;
    const hasWebsite = Boolean(infoAttr?.websites && infoAttr.websites.length > 0);
    const hasTwitter = Boolean(infoAttr?.twitter_handle);
    const hasTelegram = Boolean(infoAttr?.telegram_handle);
    const socialScoreCount =
      (hasWebsite ? 1 : 0) + (hasTwitter ? 1 : 0) + (hasTelegram ? 1 : 0);

    // Transparent 0-100 Survival & Decentralization Score
    let score = 0;
    const signals: Array<{
      label: string;
      status: "PASS" | "WARN" | "FAIL";
      detail: string;
    }> = [];

    // 1. Solana Mint Authority (25 pts)
    if (forensics.foundOnChain && forensics.mintAuthorityRenounced) {
      score += 25;
      signals.push({
        label: "Mint Authority",
        status: "PASS",
        detail: "Renounced (null) — fixed supply verified on Solana RPC",
      });
    } else if (forensics.foundOnChain) {
      signals.push({
        label: "Mint Authority",
        status: "FAIL",
        detail: "Active mint authority — issuer can inflate supply",
      });
    } else {
      signals.push({
        label: "Mint Authority",
        status: "WARN",
        detail: "On-chain mint account unavailable",
      });
    }

    // 2. Solana Freeze Authority (20 pts)
    if (forensics.foundOnChain && forensics.freezeAuthorityRenounced) {
      score += 20;
      signals.push({
        label: "Freeze Authority",
        status: "PASS",
        detail: "Renounced (null) — wallets cannot be frozen",
      });
    } else if (forensics.foundOnChain) {
      signals.push({
        label: "Freeze Authority",
        status: "FAIL",
        detail: "Active freeze authority — honeypot/blacklist risk",
      });
    }

    // 3. Top-10 Whale Concentration (25 pts)
    if (holders.length > 0) {
      if (top10Pct <= 25) {
        score += 25;
        signals.push({
          label: "Whale Distribution",
          status: "PASS",
          detail: `Top 10 hold ${top10Pct.toFixed(1)}% (well-distributed)`,
        });
      } else if (top10Pct <= 50) {
        score += 14;
        signals.push({
          label: "Whale Distribution",
          status: "WARN",
          detail: `Top 10 hold ${top10Pct.toFixed(1)}% (moderate whale concentration)`,
        });
      } else {
        score += 3;
        signals.push({
          label: "Whale Distribution",
          status: "FAIL",
          detail: `Top 10 hold ${top10Pct.toFixed(1)}% (high dump / insider risk)`,
        });
      }
    } else {
      signals.push({
        label: "Whale Distribution",
        status: "WARN",
        detail: "Holder snapshot not yet indexed",
      });
    }

    // 4. Liquidity & Active Trading Pulse (20 pts)
    if (totalLiquidityUsd >= 25_000 && totalVolume24hUsd >= 10_000) {
      score += 20;
      signals.push({
        label: "Liquidity & Pulse",
        status: "PASS",
        detail: `$${Math.round(totalLiquidityUsd).toLocaleString()} depth · $${Math.round(totalVolume24hUsd).toLocaleString()} 24h vol`,
      });
    } else if (totalVolume24hUsd >= 500 || totalLiquidityUsd >= 2_500) {
      score += 10;
      signals.push({
        label: "Liquidity & Pulse",
        status: "WARN",
        detail: "Thin active liquidity — vulnerable to drawdowns",
      });
    } else {
      signals.push({
        label: "Liquidity & Pulse",
        status: "FAIL",
        detail: "Near-zero trading pulse (zombie/dead pool profile)",
      });
    }

    // 5. Social & Metadata Footprint (10 pts)
    if (socialScoreCount >= 2) {
      score += 10;
      signals.push({
        label: "Social Footprint",
        status: "PASS",
        detail: `${socialScoreCount}/3 verified channels (Web/X/TG)`,
      });
    } else if (socialScoreCount === 1) {
      score += 5;
      signals.push({
        label: "Social Footprint",
        status: "WARN",
        detail: "Minimal social presence (1/3 channels)",
      });
    } else {
      signals.push({
        label: "Social Footprint",
        status: "FAIL",
        detail: "Anonymous launch (0/3 social links)",
      });
    }

    const grade =
      score >= 85
        ? "A"
        : score >= 70
          ? "B"
          : score >= 55
            ? "C"
            : score >= 35
              ? "D"
              : "F";

    return NextResponse.json({
      mint,
      symbol: decodeHtmlEntities(infoAttr?.symbol || "SPL"),
      name: decodeHtmlEntities(infoAttr?.name || "Solana Token"),
      imageUrl: infoAttr?.image_url ?? null,
      coingeckoCoinId: infoAttr?.coingecko_coin_id ?? null,
      priceUsd,
      poolCount: pools.length,
      primaryPoolAddress: poolAddress || null,
      totalLiquidityUsd,
      totalVolume24hUsd,
      socials: {
        hasWebsite,
        hasTwitter,
        hasTelegram,
        website: infoAttr?.websites?.[0] ?? null,
        twitter: infoAttr?.twitter_handle ?? null,
      },
      forensics,
      concentration: {
        top1Pct,
        top5Pct,
        top10Pct,
        lastUpdatedAt: holdersResp?.data?.attributes?.last_updated_at ?? null,
        holders,
      },
      health: {
        score,
        grade,
        signals,
      },
      candles,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Autopsy failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
