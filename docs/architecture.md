# StockFlow Architecture & System Design

StockFlow is engineered as a high-performance, full-stack Web3 financial terminal and tool-calling AI agent system built for tokenized equities (xStocks) on Solana.

## System Overview

```text
┌────────────────────────────────────────────────────────┐
│               StockFlow React 19 SPA                   │
│   (Terminal, AI Agent Workspace, Stock Detail, Onchain) │
└──────────────────────────┬─────────────────────────────┘
                           │ HTTPS / Server-Sent Events (SSE)
                           ▼
┌────────────────────────────────────────────────────────┐
│           Express & Vercel Serverless `/api/*`         │
├────────────────────────────────────────────────────────┤
│  • rwa-markets.js     • price-history.js  • agent.js   │
│  • pool-details.js    • jupiter-quote.js  • wallet...  │
└───────┬──────────────────────────┬─────────────────────┘
        │                          │
        ▼                          ▼
┌───────────────────────┐  ┌─────────────────────────────┐
│   CoinGecko Pro API   │  │   Google Gemini 3.5 Flash   │
│ (`/rwas/*`, `/onchain`)│  │   (Tool-Calling AI Agent)   │
└───────────────────────┘  └─────────────────────────────┘
```

## Core Architectural Layers

1. **Client Layer (`/src`)**:
   - Built with React 19, Vite, and Tailwind CSS.
   - Client state management via custom hooks (`useStock`, `usePortfolio`, `useWallet`) with built-in retry and 5-minute stale-data fallbacks.
   - Interactive Agent Workspace supporting live Server-Sent Events (SSE) tool streaming, Markdown memo exports, and JSON trace downloads.

2. **Server & API Proxy Layer (`/api`)**:
   - Strict server-side isolation: API keys (`COINGECKO_PRO_API_KEY`, `GEMINI_API_KEY`, `JUPITER_API_KEY`, `SOLANA_RPC_URL`) reside exclusively in server environment variables.
   - Shared rate limiter (`_rateLimit.js`) preventing abuse across endpoints.
   - Client-side browser bundles have zero knowledge of private keys.

3. **External Integrations**:
   - **CoinGecko Pro API**: RWA markets, asset details, composite prices, token deployments, historical charts (`market_chart`), and Solana onchain token prices, pool reserves, and OHLCV minute candles.
   - **Google Gemini API**: Multi-turn function-calling agent (`gemini-3.5-flash-lite`) equipped with 5 specialized tools for automated research, peg-spread diagnostics, and wallet rebalancing.
   - **Jupiter Swap API**: Real-time quote generation (`/swap/v2/order`) verifying liquidity and price impact on Solana.
   - **Solana Web3 & SPL Token**: Server-side RPC proxy (`wallet-holdings.js`) and Phantom wallet signing on Devnet for safe end-to-end transaction testing.
