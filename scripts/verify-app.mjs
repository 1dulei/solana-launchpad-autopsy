import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.VERIFY_BASE_URL || "http://127.0.0.1:3006";
const ROOT_DIR = process.cwd();

let passed = 0;
let failed = 0;

function assert(cond, label, detail = "") {
  if (cond) {
    passed++;
    console.log(`[PASS] ${label}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed++;
    console.error(`[FAIL] ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

function scanForSecret(dir, secret, hits = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === ".next" ||
      entry.name === ".git" ||
      entry.name === ".env.local"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanForSecret(full, secret, hits);
    else if (entry.isFile()) {
      const txt = fs.readFileSync(full, "utf8");
      if (txt.includes(secret)) hits.push(path.relative(ROOT_DIR, full));
    }
  }
  return hits;
}

async function run() {
  console.log(`Verifying Solana Launchpad Autopsy at ${BASE_URL}\n`);

  // 1. Secret Leak Scan
  const envTxt = fs.readFileSync(path.join(ROOT_DIR, ".env.local"), "utf8");
  const key = (envTxt.match(/COINGECKO_API_KEY=(.+)/) || [])[1]?.trim() || "";
  assert(key.startsWith("CG-"), "1a. .env.local has CoinGecko Pro key");
  const leaks = key ? scanForSecret(ROOT_DIR, key) : [];
  assert(leaks.length === 0, "1b. Zero secret leaks in project files", leaks.join(", ") || "Clean");

  // 2. Study Endpoint (/api/study)
  const studyRes = await fetch(`${BASE_URL}/api/study`);
  const studyText = await studyRes.text();
  const studyJson = JSON.parse(studyText);
  assert(studyRes.status === 200, "2a. GET /api/study returns HTTP 200");
  assert(
    Array.isArray(studyJson.launchpads) && studyJson.launchpads.length === 6,
    "2b. Study covers all 6 Solana launchpads",
    `Count=${studyJson.launchpads?.length}`
  );
  assert(
    studyJson.headline?.totalSampledPools >= 100 &&
      !studyText.includes("NaN") &&
      !studyText.includes("Infinity") &&
      !studyText.includes("&amp;"),
    "2c. Study sampled >= 100 unbiased pools with zero NaN/Infinity/&amp;",
    `Sampled=${studyJson.headline?.totalSampledPools}, 30dSurvival=${studyJson.headline?.overall30dSurvivalPct}%, Best=${studyJson.headline?.best30dName}`
  );
  assert(
    typeof studyJson.shareableThread === "string" &&
      studyJson.shareableThread.includes("Solana Launchpad Autopsy"),
    "2d. Shareable X research thread generated cleanly"
  );

  // 3. Autopsy Endpoint (/api/autopsy) on BONK (verified SPL mint with Top-10 holders + renounced authorities + 30d OHLCV)
  const bonkMint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
  const autRes = await fetch(`${BASE_URL}/api/autopsy?mint=${bonkMint}`);
  const autJson = await autRes.json();
  assert(autRes.status === 200, "3a. GET /api/autopsy?mint=BONK returns HTTP 200");
  assert(
    autJson.forensics?.foundOnChain === true &&
      autJson.forensics?.mintAuthorityRenounced === true &&
      autJson.forensics?.freezeAuthorityRenounced === true,
    "3b. Solana Mainnet RPC Mint/Freeze forensics verified on BONK",
    `Slot=${autJson.forensics?.slot}`
  );
  assert(
    Array.isArray(autJson.concentration?.holders) &&
      autJson.concentration.holders.length >= 5 &&
      autJson.concentration.top10Pct > 0,
    "3c. CoinGecko Pro /top_holders returned whale distribution",
    `Top10=${autJson.concentration?.top10Pct?.toFixed(2)}%`
  );
  assert(
    Array.isArray(autJson.candles) && autJson.candles.length >= 10,
    "3d. CoinGecko Pro /ohlcv/day returned 30-day lifecycle candles",
    `Candles=${autJson.candles?.length}`
  );

  // 4. Autopsy on a live survivor discovered from /api/study
  const survivor = studyJson.launchpads.flatMap((l) => l.topSurvivors || [])[0];
  if (survivor) {
    const sRes = await fetch(
      `${BASE_URL}/api/autopsy?mint=${survivor.mint}&pool=${survivor.poolAddress}`
    );
    const sJson = await sRes.json();
    assert(
      sRes.status === 200 && typeof sJson.health?.score === "number",
      "4. Live launchpad survivor autopsy succeeds",
      `${survivor.symbol} (${survivor.launchpadName}) => Grade ${sJson.health?.grade} (${sJson.health?.score}/100)`
    );
  } else {
    assert(false, "4. No survivor found in /api/study");
  }

  // 5. Wallet Audit + Edge Cases
  const wRes = await fetch(
    `${BASE_URL}/api/wallet-audit?address=GThUX1Atko4tqhN2NaiTazWSeFWMuiUvfFnyJyUghFMJ`
  );
  const wJson = await wRes.json();
  assert(
    wRes.status === 200 && typeof wJson.solBalance === "number",
    "5a. GET /api/wallet-audit inspects real mainnet wallet",
    `SOL=${wJson.solBalance?.toFixed(2)}, tokens=${wJson.tokenCount}`
  );

  const badMintRes = await fetch(`${BASE_URL}/api/autopsy?mint=not_a_valid_mint`);
  assert(
    badMintRes.status === 400,
    "5b. Edge case: invalid mint rejected cleanly with HTTP 400"
  );

  const badWalletRes = await fetch(`${BASE_URL}/api/wallet-audit?address=bad_addr`);
  assert(
    badWalletRes.status === 400,
    "5c. Edge case: invalid wallet address rejected cleanly with HTTP 400"
  );

  // 6. SSR HTML + Official CoinGecko Attribution Link Check
  const html = await (await fetch(`${BASE_URL}/`)).text();
  assert(
    html.includes("Solana Launchpad Autopsy") &&
      html.includes("https://www.coingecko.com/en/api"),
    "6. Root page renders editorial UI with official CoinGecko API attribution link"
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => {
  console.error("Verify crashed:", e);
  process.exit(1);
});
