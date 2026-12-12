# StockFlow AI

**Autonomous Tool-Calling AI Agent & Financial Terminal for Tokenized Equities (xStocks) on Solana — Powered by CoinGecko Pro API.**

[![Live Demo](https://img.shields.io/badge/Live-Demo-43ff9b?style=flat-square&logo=vercel)](https://stockflow-abbagigo.vercel.app)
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

- **Live Hydrated Terminal**: Real-time Solana DEX prices, 24h volume, reference equity comparison, peg spread, and 1H/1D/1W/1M charts across all 10 tracked xStocks.
- **Autonomous AI Agent Workspace**:
  - **Grounded Research & Q&A**: Multi-turn tool-calling analyst providing scored due diligence memos with inline citations.
  - **Peg-Spread Sentinel**: Scans all 10 xStocks, highlights divergences, and diagnoses root causes with execution guardrails.
  - **Wallet-Aware Rebalancer**: Reads connected Phantom balances (or a one-click **Sample xStock Wallet**), enforces spread/liquidity constraints, verifies `BUY` legs against live Jupiter swap quotes, and displays `Current % → Target %` shifts.
- **Live SSE Tool Streaming & Telemetry**: Watch the agent plan and execute tool calls in real time, with inspectable payloads, latency metrics, and one-click Markdown/JSON exports.
- **Onchain Health & Devnet Testing**: Displays wallet SPL positions, network status, local transaction history, and guided Solana Devnet self-transfer verification (real mainnet execution is disabled).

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
- **Blockchain**: Solana (`@solana/web3.js`, `@solana/spl-token`), Phantom wallet
- **Market Data**: CoinGecko Pro API (RWA List, Markets, Detail, Market Chart, Solana Onchain Token Price, Pools & OHLCV), xStocks metadata, Jupiter Quote API
- **AI**: Multi-turn Tool-Calling Gemini Grounded Agent (`@google/genai`)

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
