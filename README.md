# StockFlow AI

**Autonomous Tool-Calling AI Agent & Financial Terminal for Tokenized Equities (xStocks) on Solana — Powered by CoinGecko Pro API.**

[![Live Demo](https://img.shields.io/badge/Live-Demo-43ff9b?style=flat-square&logo=vercel)](https://stockflow-agent.vercel.app/)
[![Hackathon](https://img.shields.io/badge/Superteam_%C3%97_CoinGecko-Long_Tail_Hackathon-orange?style=flat-square)](https://superteam.fun/earn/hackathon/long-tail)
[![Track](https://img.shields.io/badge/Track-AI_Agents-blue?style=flat-square)](https://superteam.fun/earn/hackathon/long-tail)

---

## Why We Built StockFlow

Tokenized equities (xStocks like `NVDAx`, `AAPLx`, `TSLAx`, `SPYx`) bridge traditional NASDAQ equities onto high-speed Solana decentralized exchanges. However, traders face significant market friction:
- **Peg Divergence**: Off-hours or weekend trading on Solana DEXes can cause tokenized prices to decouple from NASDAQ reference prices.
- **Liquidity Fragmentation**: Split liquidity across Raydium, Orca, and Meteora CLMM pools creates hidden slippage risks.
- **Manual Due Diligence**: Manually querying market data, pool depths, historical charts, and swap quotes across multiple fragmented tools is slow and error-prone.

### The Problem
Traders lack an autonomous, institutional-grade intelligence layer that can continuously monitor cross-market peg spreads, verify Solana DEX liquidity, and execute wallet-aware rebalancing safely under strict natural-language guardrails.

### The Solution: StockFlow
StockFlow is a real-time financial terminal and multi-turn tool-calling AI agent that solves this by combining live **CoinGecko Pro RWA and Onchain Solana data** with **Google Gemini intelligence** and **Jupiter liquidity routing**. 

---

## Core Platform Features

- **Live Hydrated Terminal**: Real-time Solana DEX prices, 24h volume, reference equity comparison, peg spread, and 1H/1D/1W/1M charts across all 20 tracked xStocks (`NVDAx`, `AAPLx`, `TSLAx`, `SPYx`, `MSFTx`, `AMZNx`, `GOOGLx`, `METAx`, `QQQx`, `COINx`, `NFLXx`, `AMDx`, `INTCx`, `JPMx`, `VEx`, `JNJx`, `WMTx`, `DISx`, `PYPLx`, `ARKKx`).
- **Autonomous AI Agent Workspace**:
  - **Grounded Research & Q&A**: Multi-turn tool-calling analyst providing scored due diligence memos with inline citations.
  - **Peg-Spread Sentinel**: Scans all 20 xStocks, highlights divergences, and diagnoses root causes with execution guardrails.
  - **Wallet-Aware Rebalancer**: Reads connected Phantom balances (or a one-click **Sample xStock Wallet**), enforces spread/liquidity constraints, verifies `BUY` legs against live Jupiter swap quotes, and displays `Current % → Target %` shifts.
- **Live SSE Tool Streaming & Telemetry**: Watch the agent plan and execute tool calls in real time, with inspectable payloads, latency metrics, and one-click Markdown/JSON exports.
- **Onchain Health & Devnet Testing**: Displays wallet SPL positions, network status, local transaction history, and guided Solana Devnet self-transfer verification (real mainnet execution is disabled).
- **Interactive In-App Documentation**: Accessible directly from the landing navigation bar (**Docs** and **How it works**).

---

## How CoinGecko API is Used

StockFlow routes all market telemetry through server-side proxy endpoints (`api/_coingecko.js`, `api/rwa-markets.js`, `api/price-history.js`, `api/pool-details.js`) using the **CoinGecko Pro API** (`https://pro-api.coingecko.com/api/v3` authenticated via `x-cg-pro-api-key` on the server):

| CoinGecko Pro Endpoint | Used In | Purpose |
| :--- | :--- | :--- |
| `GET /rwas/list` | `api/_coingecko.js` | Dynamically resolves CoinGecko RWA IDs for all 20 tracked tokenized equities and ETFs (cached 6h). |
| `GET /rwas/markets` | `api/rwa-markets.js` | Fetches live composite RWA prices, underlying equity reference prices, market caps, 24h changes, and volume metrics (cached 30s). |
| `GET /rwas/{id}?tokens=true` | `api/_coingecko.js` | Resolves constituent onchain deployments and extracts verified Solana SPL mint addresses (cached 5m). |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | `api/pool-details.js` | Retrieves top Solana DEX pools (Raydium, Orca, Meteora) with per-pool reserve USD, 24h volume, and last trade timestamp (cached 60s). |
| `GET /rwas/{id}/market_chart` | `api/price-history.js` | Supplies historical price series for `1D`, `1W`, and `1M` RWA market charts (cached 2m). |
| `GET /onchain/networks/solana/tokens/{mint}/ohlcv/{timeframe}` | `api/price-history.js` | Supplies granular Solana onchain OHLCV candles (`1m` for `1H` charts and fallback history across timeframes). |

### How the AI Agent Uses CoinGecko Pro Tools
During multi-turn reasoning in `api/agent.js`, the agent invokes live tools backed by these CoinGecko Pro endpoints—such as `get_rwa_markets_snapshot`, `get_rwa_asset_detail`, `get_solana_dex_pools`, and `get_token_price_history`—before writing any research memo or rebalance plan so every cited price, spread, and reserve figure is grounded in live API responses.

---

## How Solana is Used

Solana serves as StockFlow's onchain asset, wallet inspection, liquidity routing, and Devnet verification layer:

- **SPL & Token-2022 Wallet Holdings (`api/wallet-holdings.js`)**: Queries Solana JSON-RPC (`getTokenAccountsByOwner` with `jsonParsed` encoding) across both the legacy SPL Token Program (`Tokenkeg...`) and Token-2022 (`TokenzQd...`) to read connected Phantom wallet balances and match mints to tracked xStocks.
- **DEX Liquidity & Peg Integrity**: Maps each xStock's Solana SPL mint address to live Raydium, Orca, and Meteora pool reserves so traders and the AI agent can evaluate slippage risk and DEX-vs-reference equity spreads.
- **Jupiter Swap Quoting (`api/jupiter-quote.js`)**: Computes quote-only Solana swap routes from USDC into target xStocks (`amount`, `outAmount`, `priceImpactPct`, route plan) to validate proposed rebalance legs without custodial execution.
- **Safe Non-Custodial Devnet Signing (`src/lib/devnetTest.js`, `src/lib/solanaNetworks.js`)**: Enforces `MAINNET_EXECUTION_ENABLED = false` in client code and verifies the Solana Devnet genesis hash before allowing a harmless `0.001` Devnet SOL self-transfer via Phantom (`signAndSendTransaction`) to prove wallet signing end-to-end.

---

## Documentation Directory

Explore the `/docs` folder for detailed guides:
- [Architecture & Design (`/docs/architecture.md`)](./docs/architecture.md)
- [Setup & Installation (`/docs/setup.md`)](./docs/setup.md)
- [AI Agents & Tools (`/docs/agents.md`)](./docs/agents.md)
- [Security Guarantees (`/docs/security.md`)](./docs/security.md)
- [Testing & QA (`/docs/testing.md`)](./docs/testing.md)
- [Hackathon Submission (`/docs/hackathon.md`)](./docs/hackathon.md)

---

## Tech Stack

- **Frontend**: React 19 + Vite + Tailwind CSS + Framer Motion
- **Backend**: Express server (`server.ts`) & Vercel serverless functions (`/api`)
- **Blockchain**: Solana (`@solana/web3.js`, `@solana/spl-token`), Phantom wallet, Jupiter Quote API
- **Market Data**: CoinGecko Pro API (RWA List, Markets, Detail, Market Chart, Solana Onchain Pools & OHLCV), xStocks metadata
- **AI**: Multi-turn Tool-Calling AI Agent (`api/agent.js` via Qwen / Gemini compatible API with SSE streaming)

---

## Running Locally

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Create a `.env.local` file with:
   ```env
   COINGECKO_PRO_API_KEY=your_coingecko_pro_key
   DASHSCOPE_API_KEY=your_dashscope_key
   GEMINI_API_KEY=your_gemini_api_key
   JUPITER_API_KEY=your_jupiter_key
   SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
   ```
3. **Run dev server**:
   ```bash
   npm run dev
   ```
4. **Open**: `http://localhost:3000`

---

## License & Disclaimer

StockFlow AI generates hypothetical portfolio analysis using available market data. It is not financial advice and does not guarantee returns. Tokenized stock trading may not be available or legal in all jurisdictions.
