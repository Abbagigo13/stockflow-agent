/* global process */
import {
  MINT_PATTERN,
  TRACKED_XSTOCKS,
  cgFetch,
  extractSolanaToken,
  getCoinGeckoApiKey,
  getJupiterApiKey,
  getRwaDetail,
  resolveRwaId,
} from "./_coingecko.js";
import rwaMarketsHandler from "./rwa-markets.js";
import priceHistoryHandler from "./price-history.js";
import poolDetailsHandler from "./pool-details.js";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const JUPITER_ORDER_API = "https://api.jup.ag/swap/v2/order";

function invokeLocalHandler(handler, query = {}) {
  return new Promise((resolve, reject) => {
    let statusCode = 200;
    const fakeReq = {
      method: "GET",
      query,
      headers: { "x-forwarded-for": "127.0.0.1" },
      socket: { remoteAddress: "127.0.0.1" },
    };
    const fakeRes = {
      status(code) {
        statusCode = code;
        return this;
      },
      setHeader() {
        return this;
      },
      json(payload) {
        resolve({ statusCode, payload });
        return this;
      },
    };

    Promise.resolve(handler(fakeReq, fakeRes)).catch(reject);
  });
}

function summarizeHistory(points) {
  if (!Array.isArray(points) || points.length === 0) {
    return { pointCount: 0 };
  }

  const first = points[0];
  const last = points[points.length - 1];
  let high = -Infinity;
  let low = Infinity;

  for (const p of points) {
    if (p.price > high) high = p.price;
    if (p.price < low) low = p.price;
  }

  const returnPct =
    first.price > 0 ? ((last.price - first.price) / first.price) * 100 : 0;
  const rangePct = low > 0 ? ((high - low) / low) * 100 : 0;

  return {
    pointCount: points.length,
    startPrice: Number(first.price.toFixed(4)),
    endPrice: Number(last.price.toFixed(4)),
    highPrice: Number(high.toFixed(4)),
    lowPrice: Number(low.toFixed(4)),
    periodReturnPct: Number(returnPct.toFixed(3)),
    highLowRangePct: Number(rangePct.toFixed(3)),
    startTime: new Date(first.timestamp).toISOString(),
    endTime: new Date(last.timestamp).toISOString(),
  };
}

export async function executeAgentTool(name, args = {}) {
  const startedAt = Date.now();
  const apiKey = getCoinGeckoApiKey();

  if (name === "get_rwa_markets_snapshot") {
    const symbol = typeof args.symbol === "string" ? args.symbol.trim() : "";
    const { statusCode, payload } = await invokeLocalHandler(
      rwaMarketsHandler,
      symbol ? { symbol } : {}
    );

    if (statusCode >= 400 || !payload?.success) {
      throw new Error(payload?.error || `rwa-markets failed (${statusCode})`);
    }

    const items = symbol ? [payload.stock] : payload.items || [];
    const compact = items.map((s) => ({
      symbol: s.symbol,
      name: s.name,
      underlyingSymbol: s.underlyingSymbol,
      category: s.category,
      rwaId: s.rwaId,
      mint: s.solana?.address || null,
      solanaPriceUsd: s.price,
      referencePriceUsd: s.referencePrice,
      referenceSource: s.referenceSource,
      priceDeviationPct:
        s.priceDeviation != null ? Number(s.priceDeviation.toFixed(4)) : null,
      priceChange24hPct:
        s.priceChange24h != null ? Number(s.priceChange24h.toFixed(4)) : null,
      volume24hUsd: s.volume24h,
      solanaPoolReserveUsd: s.liquidity,
      marketCapUsd: s.marketCap,
      marketOpenNow: s.trading?.openNow ?? false,
      exchange: s.trading?.exchange || "NASDAQ",
      updatedAt: s.updatedAt,
    }));

    return {
      endpoint:
        "GET /rwas/markets + /onchain/simple/networks/solana/token_price/{addresses}",
      durationMs: Date.now() - startedAt,
      summary: symbol
        ? `Fetched live CoinGecko RWA + Solana onchain metrics for ${symbol}`
        : `Fetched live CoinGecko RWA + Solana onchain snapshot for ${compact.length} xStocks`,
      result: {
        updatedAt: payload.updatedAt,
        count: compact.length,
        assets: compact,
      },
    };
  }

  if (name === "get_rwa_asset_detail") {
    const symbol = typeof args.symbol === "string" ? args.symbol.trim() : "";
    const tracked = TRACKED_XSTOCKS.find(
      (t) =>
        t.symbol.toLowerCase() === symbol.toLowerCase() ||
        t.underlyingSymbol.toLowerCase() === symbol.toLowerCase()
    );
    const rwaId = await resolveRwaId(
      { rwaId: args.rwaId, symbol: tracked?.symbol || symbol },
      apiKey
    );

    if (!rwaId) {
      throw new Error(`Could not resolve CoinGecko rwaId for ${symbol}`);
    }

    const detail = await getRwaDetail(rwaId, apiKey);
    if (!detail) {
      throw new Error(`CoinGecko /rwas/${rwaId} returned no data`);
    }

    const solanaToken = extractSolanaToken(detail, tracked?.symbol || symbol);

    return {
      endpoint: `GET /rwas/${rwaId}?tokens=true`,
      durationMs: Date.now() - startedAt,
      summary: `Fetched CoinGecko RWA detail & ${detail.tokens?.length || 0} cross-chain token deployments for ${rwaId}`,
      result: {
        id: detail.id,
        symbol: detail.symbol,
        name: detail.name,
        assetType: detail.asset_type,
        tokenizedMarketData: detail.tokenized_market_data || null,
        totalDeploymentsCount: Array.isArray(detail.tokens)
          ? detail.tokens.length
          : 0,
        solanaDeployment: solanaToken,
      },
    };
  }

  if (name === "get_solana_dex_pools") {
    let mint = typeof args.mint === "string" ? args.mint.trim() : "";
    const symbol = typeof args.symbol === "string" ? args.symbol.trim() : "";

    if (!mint && symbol) {
      const { payload } = await invokeLocalHandler(rwaMarketsHandler, { symbol });
      mint = payload?.stock?.solana?.address || "";
    }

    if (!MINT_PATTERN.test(mint)) {
      throw new Error("A valid Solana mint address or tracked symbol is required.");
    }

    const { statusCode, payload } = await invokeLocalHandler(
      poolDetailsHandler,
      { mint }
    );

    if (statusCode >= 400 || !payload?.success) {
      throw new Error(payload?.error || `pool-details failed (${statusCode})`);
    }

    return {
      endpoint: `GET /onchain/networks/solana/tokens/${mint}/pools`,
      durationMs: Date.now() - startedAt,
      summary: `Fetched ${payload.poolCount} Solana DEX pools ($${Math.round(payload.totalReserveUsd).toLocaleString()} total reserve)`,
      result: {
        mint,
        poolCount: payload.poolCount,
        totalReserveUsd: payload.totalReserveUsd,
        topPools: (payload.pools || []).slice(0, 5),
      },
    };
  }

  if (name === "get_token_price_history") {
    const symbol = typeof args.symbol === "string" ? args.symbol.trim() : "";
    const timeframe = ["1H", "1D", "1W", "1M"].includes(args.timeframe)
      ? args.timeframe
      : "1D";

    let mint = typeof args.mint === "string" ? args.mint.trim() : "";
    let rwaId = typeof args.rwaId === "string" ? args.rwaId.trim() : "";

    if ((!mint || !rwaId) && symbol) {
      const { payload } = await invokeLocalHandler(rwaMarketsHandler, { symbol });
      mint = mint || payload?.stock?.solana?.address || "";
      rwaId = rwaId || payload?.stock?.rwaId || "";
    }

    if (!MINT_PATTERN.test(mint)) {
      throw new Error("Valid Solana mint or tracked symbol is required for price history.");
    }

    const { statusCode, payload } = await invokeLocalHandler(
      priceHistoryHandler,
      { mint, rwaId, symbol, timeframe }
    );

    if (statusCode >= 400 || !payload?.success) {
      throw new Error(payload?.error || `price-history failed (${statusCode})`);
    }

    const stats = summarizeHistory(payload.data);

    return {
      endpoint:
        timeframe === "1H"
          ? `GET /onchain/networks/solana/tokens/${mint}/ohlcv/minute`
          : `GET /rwas/${payload.rwaId || rwaId}/market_chart?days=${timeframe === "1D" ? 1 : timeframe === "1W" ? 7 : 30}`,
      durationMs: Date.now() - startedAt,
      summary: `Computed ${timeframe} return (${stats.periodReturnPct ?? 0}%) across ${stats.pointCount} points`,
      result: {
        symbol: symbol || undefined,
        mint,
        rwaId: payload.rwaId || rwaId || null,
        timeframe,
        source: payload.source,
        stats,
      },
    };
  }

  if (name === "get_jupiter_swap_quote") {
    const symbol = typeof args.symbol === "string" ? args.symbol.trim() : "";
    let outputMint = typeof args.outputMint === "string" ? args.outputMint.trim() : "";
    const amountUsd = Number(args.amountUsd || 0);

    if (!outputMint && symbol) {
      const { payload } = await invokeLocalHandler(rwaMarketsHandler, { symbol });
      outputMint = payload?.stock?.solana?.address || "";
    }

    if (!MINT_PATTERN.test(outputMint) || !Number.isFinite(amountUsd) || amountUsd <= 0) {
      throw new Error("Valid symbol/outputMint and positive amountUsd are required.");
    }

    const jupKey = getJupiterApiKey();
    if (!jupKey) {
      return {
        endpoint: "GET https://api.jup.ag/swap/v2/order (quote-only)",
        durationMs: Date.now() - startedAt,
        summary: `Jupiter API key not configured; quote skipped for ${symbol || outputMint}`,
        result: {
          available: false,
          reason: "JUPITER_API_KEY not configured on server",
        },
      };
    }

    const rawUsdcAmount = Math.max(1, Math.round(amountUsd * 1_000_000));
    const url = new URL(JUPITER_ORDER_API);
    url.searchParams.set("inputMint", USDC_MINT);
    url.searchParams.set("outputMint", outputMint);
    url.searchParams.set("amount", String(rawUsdcAmount));

    const response = await fetch(url.toString(), {
      headers: {
        "x-api-key": jupKey,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      return {
        endpoint: "GET https://api.jup.ag/swap/v2/order (quote-only)",
        durationMs: Date.now() - startedAt,
        summary: `Jupiter quote unavailable (${response.status}) for ${symbol || outputMint}`,
        result: {
          available: false,
          status: response.status,
          error: data?.error || data?.message || "Quote unavailable",
        },
      };
    }

    const estimatedTokens =
      data.outAmount != null ? Number(data.outAmount) / 1e8 : null;

    return {
      endpoint: `GET https://api.jup.ag/swap/v2/order?outputMint=${outputMint}&amount=${rawUsdcAmount}`,
      durationMs: Date.now() - startedAt,
      summary: `Verified Jupiter USDC -> ${symbol || outputMint} quote for $${amountUsd.toFixed(2)}`,
      result: {
        available: true,
        symbol: symbol || undefined,
        outputMint,
        inputAmountUsd: amountUsd,
        outAmountRaw: data.outAmount || null,
        estimatedTokens,
        priceImpactPct: data.priceImpactPct ?? null,
        swapType: data.swapType || "Jupiter Ultra Order (Quote-Only)",
      },
    };
  }

  // Fallback for direct CoinGecko ping if requested
  if (name === "check_coingecko_status") {
    const res = await cgFetch("/ping", {}, apiKey);
    return {
      endpoint: "GET /ping",
      durationMs: Date.now() - startedAt,
      summary: `CoinGecko Pro API ping status ${res.status}`,
      result: res.body,
    };
  }

  throw new Error(`Unknown agent tool: ${name}`);
}
