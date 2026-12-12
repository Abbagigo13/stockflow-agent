import { checkRateLimit } from "./_rateLimit.js";
import {
  MINT_PATTERN,
  cgFetch,
  getCoinGeckoApiKey,
  resolveRwaId,
} from "./_coingecko.js";

const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes
const MAX_CACHE_ENTRIES = 200;

const RWA_DAYS = {
  "1D": 1,
  "1W": 7,
  "1M": 30,
};

const ONCHAIN_OHLCV_CONFIG = {
  "1H": { timeframe: "minute", aggregate: 1, limit: 60 },
  "1D": { timeframe: "minute", aggregate: 15, limit: 96 },
  "1W": { timeframe: "hour", aggregate: 1, limit: 168 },
  "1M": { timeframe: "hour", aggregate: 4, limit: 180 },
};

const cache = new Map();
const inflight = new Map();

function normalizeOhlcvList(ohlcvList) {
  if (!Array.isArray(ohlcvList)) return [];

  return ohlcvList
    .map((candle) => {
      if (!Array.isArray(candle) || candle.length < 5) return null;
      const [unixSec, open, high, low, close, volume = 0] = candle;
      const timestamp = Number(unixSec) * 1000;
      const price = Number(close);

      if (!Number.isFinite(timestamp) || !Number.isFinite(price) || price <= 0) {
        return null;
      }

      return {
        timestamp,
        price,
        open: Number(open),
        high: Number(high),
        low: Number(low),
        close: price,
        volume: Number(volume) || 0,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.timestamp - b.timestamp);
}

function normalizeRwaMarketChart(tokenizedPrices) {
  if (!Array.isArray(tokenizedPrices)) return [];

  return tokenizedPrices
    .map((point) => {
      if (!Array.isArray(point) || point.length < 2) return null;
      const timestamp = Number(point[0]);
      const price = Number(point[1]);

      if (!Number.isFinite(timestamp) || !Number.isFinite(price) || price <= 0) {
        return null;
      }

      return { timestamp, price };
    })
    .filter(Boolean)
    .sort((a, b) => a.timestamp - b.timestamp);
}

async function fetchOnchainOhlcv(mint, timeframe, apiKey) {
  const cfg = ONCHAIN_OHLCV_CONFIG[timeframe];
  const result = await cgFetch(
    `/onchain/networks/solana/tokens/${mint}/ohlcv/${cfg.timeframe}`,
    {
      aggregate: cfg.aggregate,
      limit: cfg.limit,
      currency: "usd",
    },
    apiKey
  );

  if (!result.ok) {
    return {
      status: result.status,
      ok: false,
      points: [],
      source: "coingecko-onchain-ohlcv",
    };
  }

  const points = normalizeOhlcvList(result.body?.data?.attributes?.ohlcv_list);
  return {
    status: result.status,
    ok: true,
    points,
    source: "coingecko-onchain-ohlcv",
  };
}

async function fetchRwaChart(rwaId, timeframe, apiKey) {
  const days = RWA_DAYS[timeframe];
  const result = await cgFetch(
    `/rwas/${encodeURIComponent(rwaId)}/market_chart`,
    { days },
    apiKey
  );

  if (!result.ok) {
    return {
      status: result.status,
      ok: false,
      points: [],
      source: "coingecko-rwa-chart",
    };
  }

  const points = normalizeRwaMarketChart(result.body?.tokenized_prices);
  return {
    status: result.status,
    ok: true,
    points,
    source: "coingecko-rwa-chart",
  };
}

async function fetchFromCoinGecko({ mint, rwaId, symbol, timeframe, apiKey }) {
  // 1H uses granular 1-minute Solana DEX OHLCV candles
  if (timeframe === "1H") {
    const ohlcv = await fetchOnchainOhlcv(mint, "1H", apiKey);
    return {
      status: ohlcv.status,
      ok: ohlcv.ok,
      body: {
        success: true,
        source: ohlcv.source,
        timeframe,
        mint,
        data: ohlcv.points,
      },
    };
  }

  // 1D / 1W / 1M prefer /rwas/{id}/market_chart, with Onchain OHLCV fallback
  const resolvedRwaId = await resolveRwaId({ rwaId, symbol, mint }, apiKey);

  if (resolvedRwaId) {
    const rwaChart = await fetchRwaChart(resolvedRwaId, timeframe, apiKey);
    if (rwaChart.ok && rwaChart.points.length > 0) {
      return {
        status: 200,
        ok: true,
        body: {
          success: true,
          source: rwaChart.source,
          timeframe,
          mint,
          rwaId: resolvedRwaId,
          data: rwaChart.points,
        },
      };
    }

    if (rwaChart.status === 429 || rwaChart.status === 401 || rwaChart.status === 403) {
      return { status: rwaChart.status, ok: false, body: null };
    }
  }

  const fallback = await fetchOnchainOhlcv(mint, timeframe, apiKey);
  return {
    status: fallback.status,
    ok: fallback.ok,
    body: {
      success: true,
      source: fallback.source,
      timeframe,
      mint,
      rwaId: resolvedRwaId,
      data: fallback.points,
    },
  };
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed",
    });
  }

  const limit = checkRateLimit(req, {
    name: "data",
    limit: 120,
    windowMs: 10 * 60 * 1000,
  });

  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfter));
    return res.status(429).json({
      success: false,
      error: `Too many requests. Please try again in ${limit.retryAfter} seconds.`,
    });
  }

  const apiKey = getCoinGeckoApiKey();
  if (!apiKey) {
    return res.status(500).json({
      success: false,
      error:
        "CoinGecko Pro API key is not configured on the server. Add COINGECKO_PRO_API_KEY to your server environment.",
    });
  }

  const { mint, timeframe = "1D", rwaId = "", symbol = "" } = req.query;

  if (typeof mint !== "string" || !MINT_PATTERN.test(mint)) {
    return res.status(400).json({
      success: false,
      error: "A valid Solana token address is required",
    });
  }

  if (typeof timeframe !== "string" || !ONCHAIN_OHLCV_CONFIG[timeframe]) {
    return res.status(400).json({
      success: false,
      error: "Timeframe must be 1H, 1D, 1W or 1M",
    });
  }

  const cacheKey = `${mint}:${rwaId || symbol || "auto"}:${timeframe}`;
  const cached = cache.get(cacheKey);

  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    res.setHeader("X-Cache", "HIT");
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=120, stale-while-revalidate=300"
    );
    return res.status(200).json(cached.body);
  }

  try {
    let request = inflight.get(cacheKey);

    if (!request) {
      request = fetchFromCoinGecko({
        mint,
        rwaId: typeof rwaId === "string" ? rwaId : "",
        symbol: typeof symbol === "string" ? symbol : "",
        timeframe,
        apiKey,
      }).finally(() => inflight.delete(cacheKey));

      inflight.set(cacheKey, request);
    }

    const result = await request;

    if (result.status === 429) {
      return res.status(429).json({
        success: false,
        error: "Historical data is temporarily rate limited by CoinGecko.",
      });
    }

    if (result.status === 401 || result.status === 403) {
      return res.status(502).json({
        success: false,
        error:
          "CoinGecko Pro API rejected the API key. Check COINGECKO_PRO_API_KEY in your server environment.",
      });
    }

    if (!result.ok || !result.body) {
      return res.status(502).json({
        success: false,
        error: `CoinGecko historical price request failed (${result.status})`,
      });
    }

    if (cache.size >= MAX_CACHE_ENTRIES) {
      cache.delete(cache.keys().next().value);
    }

    cache.set(cacheKey, { at: Date.now(), body: result.body });

    res.setHeader("X-Cache", "MISS");
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=120, stale-while-revalidate=300"
    );

    return res.status(200).json(result.body);
  } catch (error) {
    console.error("[StockFlow] price-history error:", error);

    return res.status(500).json({
      success: false,
      error: "Unable to reach CoinGecko Pro API",
    });
  }
}