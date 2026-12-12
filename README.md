# Solana Long-Tail Scout

Plain-language due diligence for long-tail Solana tokens. Scout screens new and
trending Solana pools, then turns any token into a one-page brief: price,
liquidity, volume, holder concentration, security flags, and a **transparent
risk score** where every deduction names the exact data field it came from.
Tokens can be saved to a **watchlist** that explains *why* each one moved,
and any **Solana wallet** can be viewed read-only with a one-click brief per
holding.

Built for the CoinGecko × Superteam "Long Tail" hackathon (AI agents with
CoinGecko data on Solana).

**Live app: https://solana-long-tail-scout.vercel.app**

## Screenshots

Trending and new Solana pools, live from CoinGecko:

![Home: trending Solana pools](https://solana-long-tail-scout.vercel.app/screenshots/home.png)

One-page due-diligence brief with the transparent risk score — every
deduction names the CoinGecko field it came from:

![Token brief with transparent risk score](https://solana-long-tail-scout.vercel.app/screenshots/brief.png)

Watchlist "why did it move" report, computed line by line from named
CoinGecko fields:

![Watchlist why-did-it-move report](https://solana-long-tail-scout.vercel.app/screenshots/watchlist.png)

Read-only wallet view — paste any public Solana address, no connection, no
signature:

![Read-only wallet holdings](https://solana-long-tail-scout.vercel.app/screenshots/wallet.png)

## Run it locally

```bash
npm install
cp .env.example .env.local   # then paste your CoinGecko API key
npm run dev                  # http://localhost:3000
```

Environment variables (see `.env.example`):

| Variable | Required | Purpose |
| --- | --- | --- |
| `COINGECKO_API_KEY` | For live data | CoinGecko Analyst/Pro API key, server-side only |
| `SOLANA_RPC_URL` | Optional | Your own Solana RPC endpoint for the wallet page |

Without a key the app still runs: it serves captured CoinGecko responses and
shows a "Demo data" badge, so you can evaluate the UI before wiring a key.
In demo mode the watchlist only has data for tokens in the captured fixtures
(other tokens say so explicitly), and wallet holdings are real on-chain
balances but mostly unpriced.

## How CoinGecko API is used

All market data comes from the **CoinGecko Onchain API** (`pro-api.coingecko.com`,
Analyst plan), called server-side only. The key lives in the
`COINGECKO_API_KEY` environment variable and is never sent to the browser.

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/networks/solana/trending_pools` | Home page trending pools |
| `GET /onchain/networks/solana/new_pools` | Home page new pools |
| `GET /onchain/search/pools?network=solana` | Ticker search |
| `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | Price, FDV, market cap, total liquidity, 24h volume, top pools, launchpad graduation |
| `GET /onchain/networks/solana/tokens/{address}/info` | Security flags (mint/freeze authority, honeypot), GT score, developer holding, holder count + distribution, socials |
| `GET /onchain/networks/solana/tokens/{address}/top_holders` | Top holder list with labels (e.g. LP) |
| `GET /onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` | Watchlist refresh + wallet holding prices (batched, with each token's main pool for 24h change/volume/transactions) |

Responses are cached for 60 seconds (`next: { revalidate: 60 }`) to stay well
inside plan rate limits. Every page carries CoinGecko attribution in the
footer.

## How Solana is used

- All pools and tokens are scoped to the Solana network (`network = solana`)
  in the CoinGecko Onchain API — Raydium, PumpSwap, Orca and other Solana
  DEX pools.
- Token and holder addresses link out to Solscan for on-chain verification.
- Search accepts a raw Solana mint address (base58) and goes straight to the
  brief, which is how you check a contract someone shilled before buying.
- **Read-only wallet view** (`/wallet`): paste any public Solana address and
  Scout lists its holdings from Solana JSON-RPC — `getTokenAccountsByOwner`
  for both the SPL Token and Token-2022 programs (jsonParsed) plus
  `getBalance` for native SOL — then prices each mint via CoinGecko and links
  to its brief. There is no wallet connection, no signature request and no
  way to move funds; the address is validated as base58 decoding to 32 bytes.
  Public RPC endpoints are rate-limited and may block server IPs (HTTP
  403/429), so Scout tries `SOLANA_RPC_URL` first when set, then
  `api.mainnet-beta.solana.com` and `solana-rpc.publicnode.com`, and shows a
  clear failure state if all refuse. For production, set `SOLANA_RPC_URL` to
  your own endpoint (e.g. a free Helius/QuickNode URL).

## Watchlist + "why did it move"

Hit **☆ Watch** on the home page, in search results, on a token brief or in
the wallet view. The list (max 25) lives in the browser's localStorage — no
account, no database — together with a baseline snapshot captured when each
token was added. The watchlist page (`/watchlist`) refreshes every token from
CoinGecko and writes a plain-language report: momentum by window, trading
pace vs the average hour, buy/sell pressure, volume-vs-liquidity churn, pool
age, security flags and holder concentration — plus deltas against your
baseline (price/liquidity change, a security flag flipping to "yes", top-10
concentration shifts). Every line names the CoinGecko field it was computed
from; missing data is reported as unavailable, never guessed. See
`src/lib/why.ts`.

## Transparent risk score

The score starts at 100 and deducts for concrete red flags: thin liquidity,
top-10 holder concentration, active mint/freeze authority, honeypot flag,
developer holding, pool age, dead or wash-traded volume, unverified info, and
missing public presence. Each deduction is listed on the brief with its source
field (e.g. `info.holders.distribution_percentage.top_10`), so anyone can
recompute the score from the same API responses. See `src/lib/risk.ts`.

## Tech

Next.js (App Router) + TypeScript, server components for all data fetching,
no client-side API keys, no database.

## Disclaimer

Not financial advice. Long-tail tokens are extremely risky and can go to zero.
Always verify contract addresses yourself.
