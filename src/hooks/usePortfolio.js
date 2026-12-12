import { useCallback, useEffect, useState } from "react";
import { getAllStocksData } from "../lib/market";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

function shortenAddress(address) {
  if (!address) return "—";
  return `${address.slice(0, 6)}...${address.slice(-6)}`;
}

async function fetchWalletAccounts(address) {
  const response = await fetch(
    `/api/wallet-holdings?address=${encodeURIComponent(address)}`
  );
  const text = await response.text();
  let data;

  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Wallet holdings proxy returned an invalid response");
  }

  if (!response.ok || data?.success === false) {
    throw new Error(data?.error || "Unable to fetch wallet holdings");
  }

  return Array.isArray(data?.accounts) ? data.accounts : [];
}

async function loadPortfolio(address) {
  if (!address) {
    return {
      holdings: [],
      usdcBalance: 0,
      totalValue: 0,
    };
  }

  const [accounts, marketSnapshot] = await Promise.all([
    fetchWalletAccounts(address),
    getAllStocksData(),
  ]);

  const xstocks = Array.isArray(marketSnapshot?.items)
    ? marketSnapshot.items
    : Object.values(marketSnapshot?.stocks || {});

  const xstockByMint = new Map();
  for (const stock of xstocks) {
    const mint = stock?.solana?.address;
    if (mint) {
      xstockByMint.set(mint, stock);
    }
  }

  let usdcBalance = 0;
  const matched = [];

  for (const account of accounts) {
    if (account.mint === USDC_MINT) {
      usdcBalance += Number(account.amount || 0);
      continue;
    }

    const stock = xstockByMint.get(account.mint);
    if (!stock || !account.amount || account.amount <= 0) {
      continue;
    }

    matched.push({
      symbol: stock.symbol,
      name: stock.name,
      logo: stock.logo || null,
      rwaId: stock.rwaId || null,
      mint: account.mint,
      amount: Number(account.amount),
      decimals: Number(account.decimals || 8),
      marketStock: stock,
    });
  }

  let totalValue = 0;
  const holdings = matched.map((holding) => {
    const stock = holding.marketStock;
    const price = Number(stock?.price || 0);
    const value = holding.amount * price;
    totalValue += value;

    return {
      symbol: holding.symbol,
      name: holding.name,
      logo: holding.logo,
      rwaId: holding.rwaId,
      mint: holding.mint,
      amount: holding.amount,
      decimals: holding.decimals,
      price,
      value,
      change24h: Number(stock?.priceChange24h || 0),
      liquidity: Number(stock?.liquidity || 0),
      priceDeviation: stock?.priceDeviation ?? null,
      formattedMint: shortenAddress(holding.mint),
    };
  });

  return {
    holdings,
    usdcBalance,
    totalValue,
  };
}

export function usePortfolio(address) {
  const [holdings, setHoldings] = useState([]);
  const [usdcBalance, setUsdcBalance] = useState(0);
  const [totalValue, setTotalValue] = useState(0);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const refreshPortfolio = useCallback(
    async (initial = false) => {
      if (!address) {
        setHoldings([]);
        setUsdcBalance(0);
        setTotalValue(0);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      try {
        if (initial) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        setError(null);

        const result = await loadPortfolio(address);
        setHoldings(result.holdings);
        setUsdcBalance(result.usdcBalance);
        setTotalValue(result.totalValue);
      } catch (err) {
        console.warn("Portfolio loading warning:", err?.message || err);
        setError(err?.message || "Failed to load portfolio.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [address]
  );

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      refreshPortfolio(true);
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [refreshPortfolio]);

  return {
    holdings,
    usdcBalance,
    totalValue,
    loading,
    refreshing,
    error,
    refresh: () => refreshPortfolio(false),
    refreshPortfolio: () => refreshPortfolio(false),
  };
}