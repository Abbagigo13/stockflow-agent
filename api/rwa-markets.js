import { checkRateLimit } from "./_rateLimit.js";
import {
  JUPITER_PRICE_API,
  TRACKED_XSTOCKS,
  cgFetch,
  extractSolanaToken,
  fetchXStockAssetServer,
  getCoinGeckoApiKey,
  getJupiterApiKey,
  getRwaDetail,
  rememberMintRwaMapping,
  resolveTrackedRwaIds,
} from "./_coingecko.js";

const CACHE_TTL_MS = 30 * 1000; // 30-second server cache
const STALE_MAX_MS = 5 * 60 * 1000;

let marketCache = null;
let inflightBuild = null;

function findSolanaDeployment(xstockAsset) {
  const deployments =
    xstockAsset?.deployments || xstockAsset?.networks || [];
  return (
    deployments.find(
      (d) => String(d?.network || "").toLowerCase() === "solana"
    ) || null
  );
}

async function fetchJupiterStockReferencePrices(mints) {
  const jupKey = getJupiterApiKey();
  if (!jupKey || !mints.length) return {};

  try {
    const response = await fetch(
      `${JUPITER_PRICE_API}?ids=${mints.join(",")}`,
      {
        headers: {
          "x-api-key": jupKey,
          accept: "application/json",
        },
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!response.ok) return {};
    const body = await response.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return {};
  }
}

async function buildRwaMarketsSnapshot(apiKey) {
  // 1. Dynamically resolve CoinGecko rwaIds via GET /rwas/list
  const rwaIdMap = await resolveTrackedRwaIds(apiKey);
  const uniqueRwaIds = [...new Set(rwaIdMap.values())];

  // 2. Fetch /rwas/markets + /rwas/{id}?tokens=true + xStocks metadata in parallel
  const [marketsResult, detailEntries, xstockEntries] = await Promise.all([
    uniqueRwaIds.length > 0
      ? cgFetch(
          "/rwas/markets",
          {
            ids: uniqueRwaIds.join(","),
            per_page: 100,
            page: 1,
          },
          apiKey
        )
      : Promise.resolve({ ok: false, status: 404, body: null }),
    Promise.all(
      TRACKED_XSTOCKS.map(async (tracked) => {
        const rwaId = rwaIdMap.get(tracked.symbol);
        if (!rwaId) return [tracked.symbol, null];
        const detail = await getRwaDetail(rwaId, apiKey);
        return [tracked.symbol, detail];
      })
    ),
    Promise.all(
      TRACKED_XSTOCKS.map(async (tracked) => {
        const asset = await fetchXStockAssetServer(tracked.symbol);
        return [tracked.symbol, asset];
      })
    ),
  ]);

  if (marketsResult.status === 429) {
    const err = new Error("CoinGecko Pro API is temporarily rate limited.");
    err.status = 429;
    throw err;
  }

  if (marketsResult.status === 401 || marketsResult.status === 403) {
    const err = new Error(
      "CoinGecko Pro API rejected COINGECKO_PRO_API_KEY."
    );
    err.status = 502;
    throw err;
  }

  const marketsById = new Map();
  if (marketsResult.ok && Array.isArray(marketsResult.body)) {
    for (const item of marketsResult.body) {
      if (item?.id) {
        marketsById.set(item.id, item);
      }
    }
  }

  const detailsBySymbol = new Map(detailEntries);
  const xstocksBySymbol = new Map(xstockEntries);

  // 3. Collect Solana SPL mint addresses for all 10 xStocks
  const resolvedMints = new Map();
  const solanaTokenInfoBySymbol = new Map();

  for (const tracked of TRACKED_XSTOCKS) {
    const rwaId = rwaIdMap.get(tracked.symbol) || null;
    const detail = detailsBySymbol.get(tracked.symbol) || null;
    const xstockAsset = xstocksBySymbol.get(tracked.symbol) || null;

    const cgSolana = extractSolanaToken(detail, tracked.symbol);
    const xstockSolana = findSolanaDeployment(xstockAsset);

    // Prefer xStocks canonical Solana mint when available, else CoinGecko tokens[]
    const mint = xstockSolana?.address || cgSolana?.address || null;

    if (mint) {
      resolvedMints.set(tracked.symbol, mint);
      if (rwaId) {
        rememberMintRwaMapping(mint, rwaId);
      }
    }

    solanaTokenInfoBySymbol.set(tracked.symbol, {
      cgSolana,
      xstockSolana,
      mint,
    });
  }

  const mintList = [...new Set(resolvedMints.values())];

  // 4. Batched Solana DEX price & total reserve liquidity from CoinGecko Pro Onchain
  const [onchainResult, jupiterRefMap] = await Promise.all([
    mintList.length > 0
      ? cgFetch(
          `/onchain/simple/networks/solana/token_price/${mintList.join(",")}`,
          {
            include_total_reserve_in_usd: "true",
            include_24hr_price_change: "true",
            include_24hr_vol: "true",
            include_market_cap: "true",
          },
          apiKey
        )
      : Promise.resolve({ ok: false, status: 400, body: null }),
    fetchJupiterStockReferencePrices(mintList),
  ]);

  if (onchainResult.status === 429) {
    const err = new Error("CoinGecko Onchain API is temporarily rate limited.");
    err.status = 429;
    throw err;
  }

  const onchainAttrs = onchainResult.ok
    ? onchainResult.body?.data?.attributes || {}
    : {};

  const tokenPrices = onchainAttrs.token_prices || {};
  const totalReserves = onchainAttrs.total_reserve_in_usd || {};
  const change24hMap = onchainAttrs.h24_price_change_percentage || {};
  const volume24hMap = onchainAttrs.h24_volume_usd || {};
  const marketCapMap = onchainAttrs.market_cap_usd || {};
  const lastTradeMap = onchainAttrs.last_trade_timestamp || {};

  // 5. Normalize into StockFlow's getStockData() contract
  const stocksMap = {};
  const items = [];
  const generatedAt = new Date().toISOString();

  for (const tracked of TRACKED_XSTOCKS) {
    const rwaId = rwaIdMap.get(tracked.symbol) || null;
    const marketRow = rwaId ? marketsById.get(rwaId) || null : null;
    const detail = detailsBySymbol.get(tracked.symbol) || null;
    const xstockAsset = xstocksBySymbol.get(tracked.symbol) || null;
    const tokenInfo = solanaTokenInfoBySymbol.get(tracked.symbol) || {};
    const mint = tokenInfo.mint;

    const rwaMarketData =
      marketRow?.tokenized_market_data ||
      detail?.tokenized_market_data ||
      {};

    const onchainPriceRaw = mint ? tokenPrices[mint] : null;
    const onchainPrice =
      onchainPriceRaw != null && Number.isFinite(Number(onchainPriceRaw))
        ? Number(onchainPriceRaw)
        : null;

    const rwaAggregatedPrice =
      rwaMarketData?.current_price != null &&
      Number.isFinite(Number(rwaMarketData.current_price))
        ? Number(rwaMarketData.current_price)
        : marketRow?.current_price != null &&
            Number.isFinite(Number(marketRow.current_price))
          ? Number(marketRow.current_price)
          : null;

    const price = onchainPrice ?? rwaAggregatedPrice ?? 0;

    // Reference price priority:
    // 1) CoinGecko explicit reference/underlying field if present
    // 2) Server-side underlying equity quote (Jupiter stockData.price if configured)
    // 3) CoinGecko RWA composite price (cross-venue RWA benchmark vs Solana DEX)
    const cgExplicitRef =
      marketRow?.reference_price ??
      detail?.reference_price ??
      rwaMarketData?.reference_price ??
      null;
    const jupRef = mint ? jupiterRefMap?.[mint]?.stockData?.price ?? null : null;

    let referencePrice = null;
    let referenceSource = null;

    if (cgExplicitRef != null && Number.isFinite(Number(cgExplicitRef))) {
      referencePrice = Number(cgExplicitRef);
      referenceSource = "coingecko-rwa-reference";
    } else if (jupRef != null && Number.isFinite(Number(jupRef))) {
      referencePrice = Number(jupRef);
      referenceSource = "equity-reference-feed";
    } else if (
      rwaAggregatedPrice != null &&
      Number.isFinite(rwaAggregatedPrice)
    ) {
      referencePrice = rwaAggregatedPrice;
      referenceSource = "coingecko-rwa-composite";
    }

    let priceDeviation = null;
    if (
      referencePrice !== null &&
      referencePrice !== 0 &&
      Number.isFinite(price) &&
      price > 0
    ) {
      priceDeviation = ((price - referencePrice) / referencePrice) * 100;
    }

    const liquidityRaw = mint ? totalReserves[mint] : null;
    const liquidity =
      liquidityRaw != null && Number.isFinite(Number(liquidityRaw))
        ? Number(liquidityRaw)
        : 0;

    const onchainChange = mint ? change24hMap[mint] : null;
    const rwaChange = rwaMarketData?.price_change_percentage_24h;
    const priceChange24h =
      onchainChange != null && Number.isFinite(Number(onchainChange))
        ? Number(onchainChange)
        : rwaChange != null && Number.isFinite(Number(rwaChange))
          ? Number(rwaChange)
          : 0;

    const onchainVol = mint ? volume24hMap[mint] : null;
    const volume24h =
      onchainVol != null && Number.isFinite(Number(onchainVol))
        ? Number(onchainVol)
        : rwaMarketData?.total_volume != null &&
            Number.isFinite(Number(rwaMarketData.total_volume))
          ? Number(rwaMarketData.total_volume)
          : 0;

    const onchainMcap = mint ? marketCapMap[mint] : null;
    const jupMcap = mint ? jupiterRefMap?.[mint]?.stockData?.mcap : null;
    const marketCap =
      onchainMcap != null && Number.isFinite(Number(onchainMcap))
        ? Number(onchainMcap)
        : rwaMarketData?.market_cap != null &&
            Number.isFinite(Number(rwaMarketData.market_cap))
          ? Number(rwaMarketData.market_cap)
          : jupMcap != null && Number.isFinite(Number(jupMcap))
            ? Number(jupMcap)
            : null;

    const lastTradeTs = mint && lastTradeMap[mint] ? Number(lastTradeMap[mint]) : null;
    const updatedAt = lastTradeTs
      ? new Date(lastTradeTs * 1000).toISOString()
      : rwaMarketData?.last_updated || generatedAt;

    const normalized = {
      id: xstockAsset?.id || rwaId || tracked.symbol.toLowerCase(),
      rwaId,
      name: xstockAsset?.name || detail?.name || tracked.name,
      symbol: xstockAsset?.symbol || tracked.symbol,
      underlyingSymbol:
        xstockAsset?.underlyingSymbol || tracked.underlyingSymbol,
      category: tracked.category,
      logo:
        xstockAsset?.logo ||
        marketRow?.image ||
        detail?.image ||
        null,
      description: xstockAsset?.description || detail?.description?.en || null,

      price,
      referencePrice,
      referenceSource,
      priceDeviation,
      priceChange24h,
      volume24h,
      liquidity,
      marketCap,
      decimals: Number(tokenInfo.xstockSolana?.decimals || 8),

      trading: {
        currency: xstockAsset?.trading?.currency || "USD",
        exchange:
          xstockAsset?.trading?.exchange?.abbreviation || "NASDAQ",
        exchangeName:
          xstockAsset?.trading?.exchange?.name || "US Equities",
        openNow: xstockAsset?.trading?.openNow ?? false,
        currentPeriod: xstockAsset?.trading?.currentPeriod || null,
        nextChangeAt: xstockAsset?.trading?.nextChangeAt || null,
      },

      solana: {
        address: mint,
        supportsAtomicSwaps:
          tokenInfo.xstockSolana?.supportsAtomicSwaps ?? false,
        stablecoins: tokenInfo.xstockSolana?.stablecoins || [],
        issuer: tokenInfo.cgSolana?.issuer || "Backed / xStocks",
      },

      dataSource: "CoinGecko Pro API",
      updatedAt,
    };

    stocksMap[tracked.symbol] = normalized;
    items.push(normalized);
  }

  return {
    source: "coingecko-pro",
    updatedAt: generatedAt,
    stocks: stocksMap,
    items,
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
    name: "rwa-markets",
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

  const requestedSymbol =
    typeof req.query?.symbol === "string" ? req.query.symbol.trim() : "";

  const now = Date.now();
  let snapshot = null;
  let cacheState = "HIT";

  if (marketCache && now - marketCache.at < CACHE_TTL_MS) {
    snapshot = marketCache.data;
  } else {
    cacheState = "MISS";
    try {
      if (!inflightBuild) {
        inflightBuild = buildRwaMarketsSnapshot(apiKey).finally(() => {
          inflightBuild = null;
        });
      }

      snapshot = await inflightBuild;
      marketCache = { at: Date.now(), data: snapshot };
    } catch (error) {
      if (marketCache && now - marketCache.at < STALE_MAX_MS) {
        snapshot = marketCache.data;
        cacheState = "STALE";
      } else {
        const status = error?.status || 500;
        return res.status(status).json({
          success: false,
          error:
            error?.message || "Unable to fetch CoinGecko RWA markets data.",
        });
      }
    }
  }

  res.setHeader("X-Cache", cacheState);
  res.setHeader(
    "Cache-Control",
    "public, s-maxage=30, stale-while-revalidate=60"
  );

  if (requestedSymbol) {
    const matchKey = Object.keys(snapshot.stocks).find(
      (key) => key.toLowerCase() === requestedSymbol.toLowerCase()
    );

    if (!matchKey) {
      return res.status(404).json({
        success: false,
        error: `Unknown tracked xStock symbol: ${requestedSymbol}`,
      });
    }

    return res.status(200).json({
      success: true,
      source: snapshot.source,
      updatedAt: snapshot.updatedAt,
      stock: snapshot.stocks[matchKey],
    });
  }

  return res.status(200).json({
    success: true,
    ...snapshot,
  });
}
