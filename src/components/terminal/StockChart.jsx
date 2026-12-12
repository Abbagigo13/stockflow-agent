import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchHistoricalPrices } from "../../lib/market";

import "./StockChart.css";

const TIMEFRAMES = ["1H", "1D", "1W", "1M"];

const ACCENT = "#43ff9b";
const NEGATIVE = "#ff6b6b";

// Keep successful responses so switching timeframes doesn't re-hit the API.
const chartCache = new Map();
const CHART_CACHE_MS = 2 * 60 * 1000;

function formatLabel(timestamp, timeframe) {
  const date = new Date(timestamp);

  if (timeframe === "1H" || timeframe === "1D") {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function formatFullTime(timestamp) {
  return new Date(timestamp).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatChartPoints(points, timeframe) {
  if (!Array.isArray(points)) {
    return [];
  }

  return points
    .map((point) => {
      const timestamp = Number(point?.timestamp);
      const price = Number(point?.price);

      if (!Number.isFinite(timestamp) || !Number.isFinite(price)) {
        return null;
      }

      return {
        timestamp,
        price,
        label: formatLabel(timestamp, timeframe),
        fullTime: formatFullTime(timestamp),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.timestamp - b.timestamp);
}

export default function StockChart({ stock, height = 280 }) {
  const [timeframe, setTimeframe] = useState("1D");
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rateLimited, setRateLimited] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const address =
    stock?.solana?.address || stock?.address || stock?.mint || "";
  const rwaId = stock?.rwaId || "";
  const symbol = stock?.symbol || "";

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!address) {
        setData([]);
        setError("");
        setRateLimited(false);
        setLoading(false);
        return;
      }

      const cacheKey = `${address}:${rwaId || symbol || "auto"}:${timeframe}`;
      const cached = chartCache.get(cacheKey);

      if (cached && Date.now() - cached.timestamp < CHART_CACHE_MS) {
        setData(cached.data);
        setError("");
        setRateLimited(false);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");
        setRateLimited(false);

        const points = await fetchHistoricalPrices(
          { mint: address, rwaId, symbol },
          timeframe
        );

        if (cancelled) {
          return;
        }

        const formatted = formatChartPoints(points, timeframe);

        chartCache.set(cacheKey, {
          timestamp: Date.now(),
          data: formatted,
        });

        setData(formatted);
      } catch (err) {
        if (cancelled) {
          return;
        }

        console.warn("Historical chart unavailable:", err?.message || err);

        const message = err?.message || "Unable to load chart";
        const lower = message.toLowerCase();
        const limited =
          message.includes("429") ||
          lower.includes("too many requests") ||
          lower.includes("rate limited");

        setData([]);
        setRateLimited(limited);
        setError(
          limited
            ? "Chart data is temporarily rate limited. Live prices are still available."
            : message
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [address, rwaId, symbol, timeframe, attempt]);

  const change =
    data.length > 1 && data[0].price > 0
      ? ((data[data.length - 1].price - data[0].price) / data[0].price) * 100
      : null;

  return (
    <div className="sfc-root">
      <div className="sfc-toolbar">
        <div className="sfc-timeframes">
          {TIMEFRAMES.map((item) => (
            <button
              key={item}
              className={timeframe === item ? "active" : ""}
              onClick={() => setTimeframe(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <span className="sfc-status">
          {loading ? (
            "Loading..."
          ) : error ? (
            rateLimited ? (
              "Rate limited"
            ) : (
              "Unavailable"
            )
          ) : (
            <>
              {data.length} points
              {change !== null && (
                <>
                  {" · "}
                  <span
                    style={{
                      color: change >= 0 ? ACCENT : NEGATIVE,
                    }}
                  >
                    {change >= 0 ? "+" : ""}
                    {change.toFixed(2)}%{" over "}
                    {timeframe}
                  </span>
                </>
              )}
            </>
          )}
        </span>
      </div>

      <div className="sfc-area">
        {loading ? (
          <div className="sfc-skeleton" style={{ height }} />
        ) : error ? (
          <div className="sfc-state" style={{ minHeight: height }}>
            <div>{error}</div>

            {rateLimited && <small>Please try again shortly.</small>}

            <button
              className="sfc-retry"
              onClick={() => setAttempt((count) => count + 1)}
            >
              Retry
            </button>
          </div>
        ) : data.length === 0 ? (
          <div className="sfc-state" style={{ minHeight: height }}>
            <div>No price data for this period.</div>
            <small>Try a longer timeframe.</small>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={height}>
            <AreaChart data={data}>
              <defs>
                <linearGradient id="sfcFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={ACCENT} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(255,255,255,0.08)"
                vertical={false}
              />

              <XAxis
                dataKey="label"
                tick={{
                  fontSize: 10,
                  fill: "rgba(255,255,255,0.5)",
                }}
                axisLine={false}
                tickLine={false}
                minTickGap={30}
              />

              <YAxis
                domain={["auto", "auto"]}
                tick={{
                  fontSize: 10,
                  fill: "rgba(255,255,255,0.5)",
                }}
                axisLine={false}
                tickLine={false}
                width={70}
                tickFormatter={(value) => `$${Number(value).toFixed(2)}`}
              />

              <Tooltip
                contentStyle={{
                  background: "#0b0f0d",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
                labelStyle={{
                  color: "rgba(255,255,255,0.6)",
                }}
                formatter={(value) => [
                  `$${Number(value).toFixed(2)}`,
                  "Price",
                ]}
                labelFormatter={(label, payload) =>
                  payload?.[0]?.payload?.fullTime ?? label
                }
              />

              <Area
                type="monotone"
                dataKey="price"
                stroke={ACCENT}
                strokeWidth={2}
                fill="url(#sfcFill)"
                dot={false}
                activeDot={{
                  r: 4,
                  fill: ACCENT,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}