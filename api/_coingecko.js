/* global process */

export const COINGECKO_PRO_API = "https://pro-api.coingecko.com/api/v3";
export const XSTOCKS_API = "https://api.xstocks.fi/api/v2/public";
export const JUPITER_PRICE_API = "https://api.jup.ag/price/v3";

export const MINT_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const TRACKED_XSTOCKS = [
  {
    symbol: "NVDAx",
    name: "NVIDIA xStock",
    underlyingSymbol: "NVDA",
    category: "Technology",
    matchNames: ["nvidia"],
  },
  {
    symbol: "AAPLx",
    name: "Apple xStock",
    underlyingSymbol: "AAPL",
    category: "Technology",
    matchNames: ["apple"],
  },
  {
    symbol: "TSLAx",
    name: "Tesla xStock",
    underlyingSymbol: "TSLA",
    category: "Automotive",
    matchNames: ["tesla"],
  },
  {
    symbol: "SPYx",
    name: "SPDR S&P 500 ETF xStock",
    underlyingSymbol: "SPY",
    category: "ETF",
    matchNames: ["spdr s&p 500", "s&p 500", "spy"],
  },
  {
    symbol: "MSFTx",
    name: "Microsoft xStock",
    underlyingSymbol: "MSFT",
    category: "Technology",
    matchNames: ["microsoft"],
  },
  {
    symbol: "AMZNx",
    name: "Amazon.com xStock",
    underlyingSymbol: "AMZN",
    category: "Consumer",
    matchNames: ["amazon"],
  },
  {
    symbol: "GOOGLx",
    name: "Alphabet xStock",
    underlyingSymbol: "GOOGL",
    category: "Technology",
    matchNames: ["alphabet", "google"],
  },
  {
    symbol: "METAx",
    name: "Meta xStock",
    underlyingSymbol: "META",
    category: "Technology",
    matchNames: ["meta platforms", "meta"],
  },
  {
    symbol: "QQQx",
    name: "Nasdaq xStock",
    underlyingSymbol: "QQQ",
    category: "ETF",
    matchNames: ["invesco qqq", "nasdaq", "qqq"],
  },
  {
    symbol: "COINx",
    name: "Coinbase xStock",
    underlyingSymbol: "COIN",
    category: "Financials",
    matchNames: ["coinbase"],
  },
  {
    symbol: "NFLXx",
    name: "Netflix xStock",
    underlyingSymbol: "NFLX",
    category: "Entertainment",
    matchNames: ["netflix"],
  },
  {
    symbol: "AMDx",
    name: "Advanced Micro Devices xStock",
    underlyingSymbol: "AMD",
    category: "Technology",
    matchNames: ["advanced micro devices", "amd"],
  },
  {
    symbol: "INTCx",
    name: "Intel xStock",
    underlyingSymbol: "INTC",
    category: "Technology",
    matchNames: ["intel"],
  },
  {
    symbol: "JPMx",
    name: "JPMorgan Chase xStock",
    underlyingSymbol: "JPM",
    category: "Financials",
    matchNames: ["jpmorgan chase", "jpmorgan"],
  },
  {
    symbol: "VEx",
    name: "Visa xStock",
    underlyingSymbol: "V",
    category: "Financials",
    matchNames: ["visa"],
  },
  {
    symbol: "JNJx",
    name: "Johnson & Johnson xStock",
    underlyingSymbol: "JNJ",
    category: "Healthcare",
    matchNames: ["johnson & johnson", "jnj"],
  },
  {
    symbol: "WMTx",
    name: "Walmart xStock",
    underlyingSymbol: "WMT",
    category: "Consumer",
    matchNames: ["walmart"],
  },
  {
    symbol: "DISx",
    name: "Walt Disney xStock",
    underlyingSymbol: "DIS",
    category: "Entertainment",
    matchNames: ["walt disney", "disney"],
  },
  {
    symbol: "PYPLx",
    name: "PayPal xStock",
    underlyingSymbol: "PYPL",
    category: "Financials",
    matchNames: ["paypal"],
  },
  {
    symbol: "ARKKx",
    name: "ARK Innovation ETF xStock",
    underlyingSymbol: "ARKK",
    category: "ETF",
    matchNames: ["ark innovation", "arkk"],
  },
];

const RWA_LIST_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const RWA_DETAIL_TTL_MS = 5 * 60 * 1000; // 5 minutes
const XSTOCKS_TTL_MS = 10 * 60 * 1000; // 10 minutes

let rwaListCache = null;
let rwaListInflight = null;
const rwaDetailCache = new Map();
const rwaDetailInflight = new Map();
const xstocksCache = new Map();
const mintToRwaIdMap = new Map();

export function getCoinGeckoApiKey() {
  return (process.env.COINGECKO_PRO_API_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

export function getJupiterApiKey() {
  return (process.env.JUPITER_API_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

export async function cgFetch(path, params = {}, apiKey) {
  const url = new URL(`${COINGECKO_PRO_API}${path}`);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }

  const response = await fetch(url.toString(), {
    headers: {
      "x-cg-pro-api-key": apiKey,
      accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });

  const text = await response.text();
  let body = null;

  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  return {
    status: response.status,
    ok: response.ok,
    body,
  };
}

export async function getRwaList(apiKey) {
  if (rwaListCache && Date.now() - rwaListCache.at < RWA_LIST_TTL_MS) {
    return rwaListCache.items;
  }

  if (!rwaListInflight) {
    rwaListInflight = cgFetch("/rwas/list", {}, apiKey)
      .then((result) => {
        if (!result.ok || !Array.isArray(result.body)) {
          const error = new Error(
            result.body?.status?.error_message ||
              result.body?.error ||
              `CoinGecko /rwas/list failed (${result.status})`
          );
          error.status = result.status;
          throw error;
        }

        rwaListCache = { at: Date.now(), items: result.body };
        return result.body;
      })
      .finally(() => {
        rwaListInflight = null;
      });
  }

  return rwaListInflight;
}

function scoreRwaCandidate(item, tracked) {
  const itemSymbol = String(item?.symbol || "").trim().toUpperCase();
  const itemName = String(item?.name || "").trim().toLowerCase();
  const itemId = String(item?.id || "").trim().toLowerCase();
  const assetType = String(item?.asset_type || "").trim().toLowerCase();
  const underlying = tracked.underlyingSymbol.toUpperCase();
  const xSymbol = tracked.symbol.toUpperCase();

  let score = 0;

  if (itemSymbol === underlying) score += 100;
  else if (itemSymbol === xSymbol) score += 90;
  else if (itemSymbol.replace(/X$/, "") === underlying) score += 70;

  if (assetType === "stock" || assetType === "etf" || assetType === "equity") {
    score += 25;
  }

  for (const hint of tracked.matchNames) {
    if (itemName.includes(hint) || itemId.includes(hint)) {
      score += 40;
      break;
    }
  }

  if (itemId === underlying.toLowerCase()) {
    score += 15;
  }

  return score;
}

export async function resolveTrackedRwaIds(apiKey) {
  const list = await getRwaList(apiKey);
  const resolved = new Map();

  for (const tracked of TRACKED_XSTOCKS) {
    let bestItem = null;
    let bestScore = 0;

    for (const item of list) {
      const score = scoreRwaCandidate(item, tracked);
      if (score > bestScore) {
        bestScore = score;
        bestItem = item;
      }
    }

    if (bestItem?.id && bestScore >= 60) {
      resolved.set(tracked.symbol, bestItem.id);
    }
  }

  return resolved;
}

export async function resolveRwaId({ rwaId, symbol, mint }, apiKey) {
  if (typeof rwaId === "string" && rwaId.trim()) {
    return rwaId.trim();
  }

  if (mint && mintToRwaIdMap.has(mint)) {
    return mintToRwaIdMap.get(mint);
  }

  const map = await resolveTrackedRwaIds(apiKey);

  if (symbol) {
    const normalized = symbol.trim().toLowerCase();
    const matched = TRACKED_XSTOCKS.find(
      (item) =>
        item.symbol.toLowerCase() === normalized ||
        item.underlyingSymbol.toLowerCase() === normalized
    );
    if (matched && map.has(matched.symbol)) {
      return map.get(matched.symbol);
    }
  }

  if (mint) {
    await Promise.allSettled(
      [...map.entries()].map(async ([sym, id]) => {
        const detail = await getRwaDetail(id, apiKey);
        const solanaToken = extractSolanaToken(detail, sym);
        if (solanaToken?.address) {
          mintToRwaIdMap.set(solanaToken.address, id);
        }
      })
    );

    if (mintToRwaIdMap.has(mint)) {
      return mintToRwaIdMap.get(mint);
    }
  }

  return null;
}

export async function getRwaDetail(rwaId, apiKey) {
  const cached = rwaDetailCache.get(rwaId);
  if (cached && Date.now() - cached.at < RWA_DETAIL_TTL_MS) {
    return cached.data;
  }

  let inflight = rwaDetailInflight.get(rwaId);
  if (!inflight) {
    inflight = cgFetch(`/rwas/${encodeURIComponent(rwaId)}`, { tokens: "true" }, apiKey)
      .then((result) => {
        if (!result.ok || !result.body) {
          return null;
        }
        rwaDetailCache.set(rwaId, { at: Date.now(), data: result.body });
        return result.body;
      })
      .finally(() => {
        rwaDetailInflight.delete(rwaId);
      });

    rwaDetailInflight.set(rwaId, inflight);
  }

  return inflight;
}

export function extractSolanaToken(detail, xstockSymbol) {
  const tokens = Array.isArray(detail?.tokens) ? detail.tokens : [];
  if (!tokens.length) return null;

  const targetSym = String(xstockSymbol || "").toLowerCase();
  const candidates = [];

  for (const token of tokens) {
    // Shape A: { symbol, platforms: { solana: "<mint>" }, issuer_details: { name } }
    if (token?.platforms?.solana) {
      candidates.push({
        address: token.platforms.solana,
        symbol: token.symbol || null,
        name: token.name || null,
        coinId: token.id || null,
        issuer: token.issuer_details?.name || token.issuer?.name || null,
      });
    }

    // Shape B: { contract_address, asset_platform_id: "solana", issuer: { name } }
    if (
      String(token?.asset_platform_id || "").toLowerCase() === "solana" &&
      token?.contract_address
    ) {
      candidates.push({
        address: token.contract_address,
        symbol: token.symbol || null,
        name: token.name || null,
        coinId: token.coin_id || token.id || null,
        issuer: token.issuer?.name || token.issuer_details?.name || null,
        priceUsd:
          token.price_usd != null ? Number(token.price_usd) : null,
      });
    }
  }

  if (!candidates.length) return null;

  // Prefer the exact xStock token (e.g. NVDAx / Backed / xStocks)
  const preferred = candidates.find((c) => {
    const sym = String(c.symbol || "").toLowerCase();
    const issuer = String(c.issuer || "").toLowerCase();
    const coinId = String(c.coinId || "").toLowerCase();
    return (
      sym === targetSym ||
      issuer.includes("backed") ||
      issuer.includes("xstock") ||
      coinId.includes("xstock")
    );
  });

  return preferred || candidates[0];
}

export async function fetchXStockAssetServer(symbol) {
  const cached = xstocksCache.get(symbol);
  if (cached && Date.now() - cached.at < XSTOCKS_TTL_MS) {
    return cached.data;
  }

  try {
    const response = await fetch(
      `${XSTOCKS_API}/assets/${encodeURIComponent(symbol)}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!response.ok) return null;
    const data = await response.json();
    if (data && typeof data === "object") {
      xstocksCache.set(symbol, { at: Date.now(), data });
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export function rememberMintRwaMapping(mint, rwaId) {
  if (mint && rwaId) {
    mintToRwaIdMap.set(mint, rwaId);
  }
}
