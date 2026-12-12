# StockFlow Testing & QA Guide

This guide outlines how to test StockFlow locally across unit checks, API routes, and end-to-end agent workflows.

## 1. Type Checking & Linter
Run static analysis to verify TypeScript types and prevent compilation errors:
```bash
npm run lint
```

## 2. Testing API Proxy Routes
Verify that all backend endpoints return valid JSON responses using Node.js:
```bash
node -e '
(async () => {
  const res = await fetch("http://localhost:3000/api/rwa-markets");
  const data = await res.json();
  console.log("RWA Markets status:", res.status, "Count:", data?.items?.length);
})();
'
```

## 3. Testing AI Agent Streaming (SSE)
Test the multi-turn tool-calling agent endpoint:
```bash
node -e '
(async () => {
  const res = await fetch("http://localhost:3000/api/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "text/event-stream" },
    body: JSON.stringify({ mode: "research", symbol: "NVDAx", stream: true })
  });
  console.log("Agent stream status:", res.status, res.headers.get("content-type"));
})();
'
```

## 4. Manual QA Walkthrough (Judging Checklist)
1. **Landing Page**: Verify live CoinGecko prices hydrate the hero orb and 4-item ticker strip.
2. **Terminal**: Inspect the 5-column summary metrics, 10-row watchlist, and price history chart (1H, 1D, 1W, 1M).
3. **Stock Detail**: Verify auto-triggered Grounded Agent memo, live tool telemetry trace, and Solana DEX pool reserves table (Raydium, Orca, Meteora).
4. **AI Agent Workspace**: Test **Research**, **Sentinel**, and **Wallet-Aware Rebalancer** (with **Load Sample xStock Wallet**). Check live SSE tool progress, copy Markdown reports, and download JSON traces.
5. **Onchain**: Check wallet status, Devnet network mode, and transaction activity logging.
