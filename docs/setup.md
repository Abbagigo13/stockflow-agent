# StockFlow Setup & Installation Guide

This guide covers local development setup, environment variables, and production deployment for StockFlow.

## Prerequisites

- **Node.js**: v18+ or v20+ recommended
- **Package Manager**: npm or bun
- **API Keys**:
  - CoinGecko Pro API Key (`x-cg-pro-api-key`)
  - Google Gemini API Key (`GEMINI_API_KEY`)
  - Jupiter API Key (`JUPITER_API_KEY` - optional for advanced quotes)

## 1. Clone & Install Dependencies

```bash
git clone https://github.com/Abbagigo13/stockflow
cd stockflow
npm install
```

## 2. Configure Environment Variables

Create a `.env.local` file in the root directory (referencing `.env.example`):

```env
COINGECKO_PRO_API_KEY="your_coingecko_pro_api_key"
GEMINI_API_KEY="your_gemini_api_key"
JUPITER_API_KEY="your_jupiter_api_key"
SOLANA_RPC_URL="https://api.mainnet-beta.solana.com"
```

## 3. Run Development Server

Start the full-stack Express + Vite dev server on port 3000:

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

## 4. Production Build & Deployment

- **Build**:
  ```bash
  npm run build
  ```
- **Start Production Server**:
  ```bash
  npm start
  ```
- **Vercel Deployment**:
  StockFlow includes a pre-configured `vercel.json` with a 60-second `maxDuration` for serverless function execution on `/api/agent.js`. Ensure all environment variables are added in your Vercel project settings.
