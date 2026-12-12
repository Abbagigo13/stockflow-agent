# StockFlow AI Agents Guide

StockFlow features an autonomous, multi-turn tool-calling AI agent powered by **Google Gemini** and **CoinGecko Pro**.

## Agent Capabilities

### 1. Grounded Research & Q&A (`mode: "research"`)
- **What it does**: Audits an individual xStock (e.g., `NVDAx`, `SPYx`) across live price, reference equity price, peg deviation percentage, and Solana DEX pool reserves.
- **Tools called**: `get_rwa_markets_snapshot`, `get_rwa_asset_detail`, `get_solana_dex_pools`, `get_token_price_history`.
- **Output**: Structured JSON research memo featuring headline, verdict, 0-100 score, sentiment, risk rating, bull/bear cases with citations, and full tool telemetry.

### 2. Autonomous Peg-Spread Sentinel (`mode: "sentinel"`)
- **What it does**: Scans all 10 Solana xStocks simultaneously, identifies the largest peg divergences or thinnest CLMM reserves, and explains *why* the divergence occurred (e.g., equity markets closed vs. 24/7 Solana DEX trading).
- **Tools called**: `get_rwa_markets_snapshot`, `get_solana_dex_pools`, `get_token_price_history`.
- **Output**: Market regime summary, anomaly count, and severity-ranked alert cards with execution guardrails.

### 3. Wallet-Aware Rebalancer (`mode: "rebalance"`)
- **What it does**: Reads connected Phantom wallet xStock holdings (or loads a pre-configured **Sample xStock Wallet**), enforces user risk profiles and natural-language liquidity constraints, and verifies `BUY` legs against live Jupiter swap quotes.
- **Tools called**: `get_rwa_markets_snapshot`, `get_solana_dex_pools`, `get_jupiter_swap_quote`.
- **Output**: Portfolio rebalance table detailing `Current % → Target %`, delta USD, pool liquidity, and Jupiter verification badges.

## Live SSE Streaming & Telemetry
Every agent run streams status updates and tool invocations via Server-Sent Events (SSE) directly to the UI, allowing users to watch the agent plan, execute tools, and synthesize its response in real time.
