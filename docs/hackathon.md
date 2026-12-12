# Superteam × CoinGecko Long Tail Hackathon Submission (StockFlow AI)

- **Hackathon**: Superteam × CoinGecko Long Tail Hackathon
- **Deadline**: December 15, 2026
- **Track**: **AI Agents**
- **Existing Project Extended**: StockFlow (Solana tokenized equities / xStocks terminal, imported from `https://github.com/Abbagigo13/stockflow`)
- **Live Demo**: `https://stockflow-abbagigo.vercel.app`

## Net-New Features Built (Dec 1–15)

1. **Tool-Calling Grounded AI Agent (`/api/agent` + `api/_agentTools.js`)**:
   - Multi-turn Gemini function-calling agent (`gemini-3.5-flash-lite`) equipped with 5 live tools (`get_rwa_markets_snapshot`, `get_rwa_asset_detail`, `get_solana_dex_pools`, `get_token_price_history`, `get_jupiter_swap_quote`).
   - Every price, peg spread, and pool reserve in the agent's research memo is retrieved live at runtime and cited inline.

2. **Autonomous Peg-Spread & Liquidity Sentinel ("Why did it diverge?")**:
   - Scans all 10 Solana xStocks against CoinGecko Pro reference prices, flags wide spreads or thin CLMM reserves, and automatically drills into DEX pools + 1H/1D OHLCV charts to diagnose root causes and output execution guardrails.

3. **Wallet-Aware Rebalance Planner + Sample Wallet Mode**:
   - Reads connected Phantom SPL/Token-2022 balances via `/api/wallet-holdings` (or lets judges load a live-priced **Sample xStock Wallet** in one click), enforces natural-language liquidity/spread guardrails, verifies `BUY` legs against live Jupiter swap quotes, displays `Current % → Target %` shifts, and hands off safely to Devnet signing.

4. **Inspectable Live SSE Agent Tool Trace (`AgentLiveStream.jsx` & `AgentToolTrace.jsx`)**:
   - Streams live tool execution steps as they happen, followed by a collapsible trace detailing exact CoinGecko Pro & Jupiter endpoints called, parameters, latency in `ms`, and raw grounded JSON payloads.

5. **CoinGecko Pro API Migration (100% Birdeye Removed)**:
   - Server-side CoinGecko Pro proxy layer (`api/_coingecko.js`, `api/rwa-markets.js`, `api/price-history.js`, `api/pool-details.js`) dynamically resolving `rwaId`s via `/rwas/list` and combining `/rwas/markets`, `/rwas/{id}?tokens=true`, `/rwas/{id}/market_chart`, and Solana `/onchain/...` endpoints with zero client-side key exposure.
