/*
 * Client market data layer backed by StockFlow's CoinGecko Pro
 * server proxies (/api/rwa-markets, /api/price-history, /api/pool-details).
 * No API keys ever touch browser code.
 */

const MARKET_CACHE_DURATION = 15 * 1000; // 15 seconds
const HISTORICAL_CACHE_DURATION = 2 * 60 * 1000; // 2 minutes
const POOL_CACHE_DURATION = 60 * 1000; // 1 minute

let allStocksCache = null;
let allStocksInflight = null;

const historicalCache = new Map();
const historicalRequests = new Map();

const poolCache = new Map();
const poolRequests = new Map();

const STALE_CACHE_MAX = 5 * 60 * 1000; // 5 minutes stale fallback

async function fetchWithRetry(url, options = {}, retries = 2) {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetch(url, options);
    } catch (error) {
      lastError = error;
      if (attempt < retries && error?.name !== "AbortError") {
        await new Promise((resolve) =>
          setTimeout(resolve, 350 * (attempt + 1))
        );
        continue;
      }
      throw lastError;
    }
  }

  throw lastError;
}

/* =========================================================
   COIN GECKO RWA MARKETS & ONCHAIN SOLANA DATA
========================================================= */

export async function getAllStocksData({ force = false } = {}) {
  if (
    !force &&
    allStocksCache &&
    Date.now() - allStocksCache.timestamp < MARKET_CACHE_DURATION
  ) {
    return allStocksCache.data;
  }

  if (!allStocksInflight) {
    allStocksInflight = fetchWithRetry("/api/rwa-markets")
      .then(async (response) => {
        const text = await response.text();
        let data;

        try {
          data = JSON.parse(text);
        } catch {
          throw new Error("Market proxy returned an invalid response");
        }

        if (response.status === 429) {
          throw new Error("CoinGecko market data is temporarily rate limited.");
        }

        if (!response.ok || data?.success === false) {
          throw new Error(data?.error || "Unable to load RWA market data");
        }

        allStocksCache = {
          timestamp: Date.now(),
          data,
        };

        return data;
      })
      .catch((error) => {
        if (
          allStocksCache &&
          Date.now() - allStocksCache.timestamp < STALE_CACHE_MAX
        ) {
          return allStocksCache.data;
        }
        throw error;
      })
      .finally(() => {
        allStocksInflight = null;
      });
  }

  return allStocksInflight;
}

export async function getStockData(symbol) {
  if (!symbol) {
    throw new Error("Missing stock symbol");
  }

  const snapshot = await getAllStocksData();
  const stocksMap = snapshot?.stocks || {};
  const matchKey = Object.keys(stocksMap).find(
    (key) => key.toLowerCase() === String(symbol).trim().toLowerCase()
  );

  if (matchKey && stocksMap[matchKey]) {
    return stocksMap[matchKey];
  }

  const response = await fetchWithRetry(
    `/api/rwa-markets?symbol=${encodeURIComponent(symbol)}`
  );
  const text = await response.text();
  let data;

  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Market proxy returned an invalid response");
  }

  if (!response.ok || data?.success === false || !data?.stock) {
    throw new Error(data?.error || `No CoinGecko data available for ${symbol}`);
  }

  return data.stock;
}

/* =========================================================
   ASSET & SOLANA DEPLOYMENT HELPERS
========================================================= */

export function getSolanaDeployment(asset) {
  if (asset?.solana?.address) {
    return asset.solana;
  }

  const deployments = asset?.deployments || asset?.networks || [];
  return (
    deployments.find(
      (deployment) => deployment?.network?.toLowerCase() === "solana"
    ) || null
  );
}

export async function fetchAssetFromServer(symbol) {
  if (!symbol) {
    throw new Error("Missing asset symbol");
  }

  const stock = await getStockData(symbol);

  return {
    id: stock.id,
    rwaId: stock.rwaId,
    name: stock.name,
    symbol: stock.symbol,
    underlyingSymbol: stock.underlyingSymbol,
    logo: stock.logo,
    description: stock.description,
    trading: stock.trading,
    solana: stock.solana,
    deployments: stock.solana?.address
      ? [
          {
            network: "solana",
            address: stock.solana.address,
            supportsAtomicSwaps: stock.solana.supportsAtomicSwaps,
            stablecoins: stock.solana.stablecoins,
          },
        ]
      : [],
  };
}

export async function fetchAsset(symbol) {
  return fetchAssetFromServer(symbol);
}

/* =========================================================
   HISTORICAL CHART DATA (CoinGecko RWA Chart + Solana OHLCV)
========================================================= */

function normalizeHistoricalData(result) {
  const rawList = Array.isArray(result?.data)
    ? result.data
    : Array.isArray(result?.tokenized_prices)
      ? result.tokenized_prices
      : [];

  return rawList
    .map((item) => {
      if (Array.isArray(item) && item.length >= 2) {
        return {
          timestamp: Number(item[0]),
          price: Number(item[1]),
        };
      }

      const timestamp = Number(item?.timestamp ?? item?.time);
      const price = Number(item?.price ?? item?.close ?? item?.value);

      return {
        timestamp,
        price,
      };
    })
    .filter(
      (item) =>
        Number.isFinite(item.timestamp) &&
        Number.isFinite(item.price) &&
        item.price > 0
    )
    .sort((a, b) => a.timestamp - b.timestamp);
}

async function requestHistoricalPrices({ mint, rwaId = "", symbol = "" }, timeframe) {
  const params = new URLSearchParams({
    mint,
    timeframe,
  });

  if (rwaId) params.set("rwaId", rwaId);
  if (symbol) params.set("symbol", symbol);

  const response = await fetchWithRetry(`/api/price-history?${params.toString()}`);
  const text = await response.text();

  let result;
  try {
    result = JSON.parse(text);
  } catch {
    throw new Error("Price history proxy returned an invalid response");
  }

  if (response.status === 429) {
    throw new Error("Historical data is temporarily rate limited.");
  }

  if (!response.ok || result?.success === false) {
    throw new Error(result?.error || "Unable to load price history");
  }

  return normalizeHistoricalData(result);
}

export async function fetchHistoricalPrices(mintOrParams, timeframe = "1D") {
  const query =
    typeof mintOrParams === "string"
      ? { mint: mintOrParams, rwaId: "", symbol: "" }
      : {
          mint: mintOrParams?.mint || "",
          rwaId: mintOrParams?.rwaId || "",
          symbol: mintOrParams?.symbol || "",
        };

  if (!query.mint) {
    throw new Error("Missing Solana token address");
  }

  const cacheKey = `${query.mint}:${query.rwaId || query.symbol || "auto"}:${timeframe}`;
  const cached = historicalCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < HISTORICAL_CACHE_DURATION) {
    return cached.data;
  }

  const existingRequest = historicalRequests.get(cacheKey);
  if (existingRequest) {
    return existingRequest;
  }

  const request = requestHistoricalPrices(query, timeframe)
    .then((data) => {
      historicalCache.set(cacheKey, {
        timestamp: Date.now(),
        data,
      });
      return data;
    })
    .finally(() => {
      historicalRequests.delete(cacheKey);
    });

  historicalRequests.set(cacheKey, request);
  return request;
}

/* =========================================================
   SOLANA DEX POOL DETAILS
========================================================= */

export async function fetchPoolDetails(mint) {
  if (!mint) {
    throw new Error("Missing Solana token address");
  }

  const cached = poolCache.get(mint);
  if (cached && Date.now() - cached.timestamp < POOL_CACHE_DURATION) {
    return cached.data;
  }

  const existing = poolRequests.get(mint);
  if (existing) {
    return existing;
  }

  const request = fetchWithRetry(`/api/pool-details?mint=${encodeURIComponent(mint)}`)
    .then(async (response) => {
      const text = await response.text();
      let data;

      try {
        data = JSON.parse(text);
      } catch {
        throw new Error("Pool details proxy returned an invalid response");
      }

      if (!response.ok || data?.success === false) {
        throw new Error(data?.error || "Unable to load Solana pool details");
      }

      poolCache.set(mint, { timestamp: Date.now(), data });
      return data;
    })
    .finally(() => {
      poolRequests.delete(mint);
    });

  poolRequests.set(mint, request);
  return request;
}