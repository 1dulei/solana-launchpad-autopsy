export interface LaunchpadDef {
  id: string;
  name: string;
  stage: string;
  stageZh: string;
  color: string;
  description: string;
}

export const LAUNCHPADS: LaunchpadDef[] = [
  {
    id: "pump-fun",
    name: "Pump.fun",
    stage: "Bonding Curve",
    stageZh: "联合曲线发射",
    color: "#10B981",
    description: "High-frequency permissionless meme bonding curve",
  },
  {
    id: "pumpswap",
    name: "PumpSwap",
    stage: "Graduated AMM",
    stageZh: "毕业后 AMM",
    color: "#059669",
    description: "Post-graduation AMM for Pump.fun tokens",
  },
  {
    id: "meteora-dbc",
    name: "Meteora DBC",
    stage: "Dynamic Curve",
    stageZh: "动态联合曲线",
    color: "#4F46E5",
    description: "Meteora Dynamic Bonding Curve launchpad",
  },
  {
    id: "meteora-damm-v2",
    name: "Meteora DAMM v2",
    stage: "Graduated AMM",
    stageZh: "毕业后 AMM",
    color: "#7C3AED",
    description: "Post-graduation dynamic AMM pools on Meteora",
  },
  {
    id: "raydium-launchlab",
    name: "Raydium Launchlab",
    stage: "Launchpad",
    stageZh: "Raydium 发射台",
    color: "#0284C7",
    description: "Raydium native token launchpad curves",
  },
  {
    id: "letsbonk-fun",
    name: "LetsBonk.fun",
    stage: "Community Curve",
    stageZh: "社区发射台",
    color: "#EA580C",
    description: "BONK ecosystem community launchpad",
  },
];

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";

export const QUOTE_MINTS = new Set<string>([SOL_MINT, USDC_MINT, USDT_MINT]);

export const SOLANA_RPC_URL =
  process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";

export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}
