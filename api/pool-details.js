import { checkRateLimit } from "./_rateLimit.js";
import { MINT_PATTERN, cgFetch, getCoinGeckoApiKey } from "./_coingecko.js";

const CACHE_TTL_MS = 60 * 1000; // 1 minute
const MAX_CACHE_ENTRIES = 100;

const cache = new Map();
const inflight = new Map();

function normalizePoolsResponse(body, mint) {
  const rawPools = Array.isArray(body?.data) ? body.data : [];
  const included = Array.isArray(body?.included) ? body.included : [];

  const dexMap = new Map();
  for (const item of included) {
    if (item?.type === "dex" && item?.id) {
      dexMap.set(item.id, item?.attributes?.name || item.id);
    }
  }

  let totalReserveUsd = 0;

  const pools = rawPools.slice(0, 10).map((pool) => {
    const attrs = pool?.attributes || {};
    const dexId = pool?.relationships?.dex?.data?.id || "unknown";
    const reserveUsd = Number(attrs.reserve_in_usd || 0) || 0;
    const volume24hUsd = Number(attrs.volume_usd?.h24 || 0) || 0;
    const priceUsd = Number(attrs.base_token_price_usd || 0) || null;
    const priceChange24h =
      attrs.price_change_percentage?.h24 != null
        ? Number(attrs.price_change_percentage.h24)
        : null;

    totalReserveUsd += reserveUsd;

    return {
      poolAddress: attrs.address || pool.id?.replace(/^solana_/, "") || null,
      name: attrs.name || "Solana Pool",
      dexId,
      dex: dexMap.get(dexId) || dexId,
      priceUsd,
      reserveUsd,
      volume24hUsd,
      priceChange24h,
      fdvUsd: attrs.fdv_usd != null ? Number(attrs.fdv_usd) : null,
      poolCreatedAt: attrs.pool_created_at || null,
      lastTradeAt: attrs.last_trade_timestamp
        ? new Date(Number(attrs.last_trade_timestamp) * 1000).toISOString()
        : null,
    };
  });

  return {
    success: true,
    source: "coingecko-pro-onchain",
    mint,
    poolCount: pools.length,
    totalReserveUsd,
    pools,
    updatedAt: new Date().toISOString(),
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
    name: "pool-details",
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
      error: "COINGECKO_PRO_API_KEY is not configured on the server.",
    });
  }

  const { mint } = req.query;

  if (typeof mint !== "string" || !MINT_PATTERN.test(mint)) {
    return res.status(400).json({
      success: false,
      error: "A valid Solana token address is required",
    });
  }

  const cached = cache.get(mint);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    res.setHeader("X-Cache", "HIT");
    return res.status(200).json(cached.body);
  }

  try {
    let request = inflight.get(mint);
    if (!request) {
      request = cgFetch(
        `/onchain/networks/solana/tokens/${mint}/pools`,
        { include: "base_token,quote_token,dex", page: 1 },
        apiKey
      ).finally(() => inflight.delete(mint));

      inflight.set(mint, request);
    }

    const result = await request;

    if (result.status === 429) {
      return res.status(429).json({
        success: false,
        error: "Pool data is temporarily rate limited by CoinGecko.",
      });
    }

    if (!result.ok || !result.body) {
      return res.status(502).json({
        success: false,
        error: `CoinGecko pool request failed (${result.status})`,
      });
    }

    const normalized = normalizePoolsResponse(result.body, mint);

    if (cache.size >= MAX_CACHE_ENTRIES) {
      cache.delete(cache.keys().next().value);
    }
    cache.set(mint, { at: Date.now(), body: normalized });

    res.setHeader("X-Cache", "MISS");
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=60, stale-while-revalidate=120"
    );

    return res.status(200).json(normalized);
  } catch (error) {
    console.error("[StockFlow] pool-details error:", error);
    return res.status(500).json({
      success: false,
      error: "Unable to reach CoinGecko Pro API",
    });
  }
}
