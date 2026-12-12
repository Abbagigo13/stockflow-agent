# StockFlow Security & Safety Guarantees

StockFlow is built from the ground up with a **security-first, non-custodial architecture** suitable for institutional-grade DeFi platforms.

## 1. Zero Browser Key Exposure
- Private API keys (`COINGECKO_PRO_API_KEY`, `GEMINI_API_KEY`, `JUPITER_API_KEY`) are stored strictly as server-side environment variables (`process.env`).
- Frontend code (`/src`) has zero access to private secrets and communicates exclusively through secure server endpoints (`/api/*`).

## 2. Non-Custodial Wallet Architecture
- StockFlow never holds private keys, seed phrases, or user funds.
- All transaction signing is delegated entirely to the user's connected wallet (Phantom) via standard Solana wallet provider adapters.

## 3. Mainnet Safety Switch & Devnet Testing
- **Real mainnet execution is disabled.** StockFlow never signs or broadcasts actual financial trades on Solana Mainnet.
- All swap routes provided by Jupiter are **quote-only**.
- Users can test end-to-end transaction signing safely on **Solana Devnet** using free test SOL via the built-in Devnet Demo Panel.

## 4. Rate Limiting & Abuse Prevention
- API proxy routes enforce built-in sliding-window rate limiters (`_rateLimit.js`) to protect upstream CoinGecko Pro and Gemini quotas from denial-of-service or bot scraping.
