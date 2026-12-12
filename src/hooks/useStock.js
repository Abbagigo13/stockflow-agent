import { useEffect, useState } from "react";
import { getStockData } from "../lib/market";

const REFRESH_INTERVAL = 10_000; // 10 seconds

export function useStock(symbol) {
  const [stock, setStock] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let intervalId;
    let hasLoaded = false;

    async function loadStock(initial = false) {
      try {
        if (initial) {
          setLoading(true);
          setError(null);
        } else {
          setRefreshing(true);
        }

        const data = await getStockData(symbol);

        if (!cancelled) {
          hasLoaded = true;
          setStock(data);
          setError(null);
          setLastUpdated(new Date());
        }
      } catch (err) {
        if (!cancelled) {
          console.warn("Stock data fetch warning:", err?.message || err);

          if (initial || !hasLoaded) {
            setError(
              err?.message || "Failed to load stock data"
            );
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    if (symbol) {
      loadStock(true);

      intervalId = setInterval(() => {
        loadStock(false);
      }, REFRESH_INTERVAL);
    }

    return () => {
      cancelled = true;

      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [symbol]);

  return {
    stock,
    loading,
    refreshing,
    error,
    lastUpdated,
  };
}