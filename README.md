# Solana Launchpad Autopsy

**An Empirical 24h / 7d / 30d Token Survival, Mortality & Whale Concentration Study Across Solana Launchpads**

- **Live Demo**: https://solana-launchpad-autopsy.vercel.app
- **GitHub Repository**: https://github.com/1dulei/solana-launchpad-autopsy
- **Data Attribution**: Cohort screening, Top-10 holder snapshots, and 30-day lifecycle OHLCV powered by [CoinGecko API](https://www.coingecko.com/en/api)

Built for **Long Tail: A CoinGecko API Hackathon on Solana** (*Analytics, Data & Media* track).

---

## Screenshots

### 1. Live Empirical Survival Study & Launchpad Cohort Matrix
![Launchpad Survival Matrix](./docs/screenshots/01-survival-study-matrix.png)

### 2. Deep Token Forensic Autopsy (Top-10 Whale Concentration + Solana Mint/Freeze Forensics + 30d Lifecycle)
![Forensic Token Autopsy Lab](./docs/screenshots/02-forensic-token-autopsy.png)

### 3. Zero-Balance Solana Wallet Portfolio Survival Audit
![Solana Wallet Audit](./docs/screenshots/03-wallet-survival-audit.png)

---

## One-Line Pitch
Solana Launchpad Autopsy eliminates survivorship bias by sampling unbiased chronological birth cohorts (`24h`, `7d`, `30d`) across 6 Solana launchpads (`Pump.fun`, `PumpSwap`, `Meteora DBC`, `Meteora DAMM v2`, `Raydium Launchlab`, `LetsBonk.fun`) and pairing cohort mortality curves with Top-10 whale concentration and live Solana Mainnet Mint/Freeze authority forensics.

## How CoinGecko API Is Used
All analytical pipelines run server-side against the **CoinGecko Pro Analyst API (`pro-api.coingecko.com/api/v3`)** with TTL caching and zero client-side key exposure:
- `GET /onchain/pools/megafilter` (`sort=pool_created_at_desc`, `pool_created_hour_min`/`max`): Samples unbiased chronological birth cohorts (`1–24h`, `7–10d`, `30–35d`) across 6 Solana launchpads to measure true empirical active survival vs. 0-trade zombie mortality without survivorship bias, plus `sort=h24_volume_usd_desc` to surface top cohort survivors.
- `GET /onchain/networks/solana/tokens/{mint}/top_holders?holders=10`: Analyst-exclusive endpoint measuring Top-1, Top-5, and Top-10 whale supply concentration % and USD value.
- `GET /onchain/networks/solana/tokens/{mint}/info` & `/pools`: Evaluates social footprint (Website / X / Telegram) and multi-pool liquidity depth.
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/day?limit=30`: Plots each token's 30-day daily price & volume lifecycle curve.

## How Solana Is Used
1. **On-Chain SPL Mint & Freeze Authority Forensics**: Calls live Solana Mainnet JSON-RPC (`getAccountInfo` with `jsonParsed` encoding + `getSlot`) to verify whether a token's `mintAuthority` (inflation risk) and `freezeAuthority` (honeypot/blacklist risk) are renounced (`null`), directly feeding the transparent 0–100 Survival Health Grade (`A`–`F`).
2. **Zero-Balance Solana Wallet Portfolio Survival Audit**: Connects Phantom / Backpack / Solflare browser wallets (works at 0 SOL) or inspects any base58 Solana wallet via `getBalance` + `getTokenAccountsByOwner` (SPL Token & Token-2022) so users can run 1-click forensic autopsies on their held tokens.

## Local Setup & Verification

```bash
# 1. Install dependencies
npm install

# 2. Configure your CoinGecko Pro / Analyst API key
cp .env.example .env.local
# Edit .env.local and set COINGECKO_API_KEY=...

# 3. Run development server
npm run dev

# 4. Run production build & automated verification suite
npm run build
npm run start
npm run verify
```
