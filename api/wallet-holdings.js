import { checkRateLimit } from "./_rateLimit.js";
import { MINT_PATTERN } from "./_coingecko.js";

const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

const CACHE_TTL_MS = 15 * 1000;
const cache = new Map();

function getRpcUrl() {
  return (
    process.env.SOLANA_RPC_URL ||
    process.env.VITE_SOLANA_RPC_URL ||
    "https://api.mainnet-beta.solana.com"
  )
    .trim()
    .replace(/^["']|["']$/g, "");
}

async function fetchProgramTokenAccounts(rpcUrl, owner, programId) {
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: `${programId.slice(0, 6)}`,
      method: "getTokenAccountsByOwner",
      params: [owner, { programId }, { encoding: "jsonParsed" }],
    }),
  });

  if (!response.ok) {
    throw new Error(`Solana RPC HTTP ${response.status}`);
  }

  const body = await response.json();
  if (body?.error) {
    throw new Error(body.error?.message || "Solana RPC error");
  }

  const accounts = Array.isArray(body?.result?.value) ? body.result.value : [];

  return accounts
    .map((entry) => {
      const info = entry?.account?.data?.parsed?.info;
      const mint = info?.mint;
      const tokenAmount = info?.tokenAmount;
      const rawAmount = Number(tokenAmount?.amount || 0);
      const decimals = Number(tokenAmount?.decimals || 0);
      const uiAmount =
        Number.isFinite(rawAmount) && Number.isFinite(decimals)
          ? rawAmount / Math.pow(10, decimals)
          : 0;

      if (!mint || !Number.isFinite(uiAmount) || uiAmount <= 0) {
        return null;
      }

      return {
        mint,
        amount: uiAmount,
        decimals,
      };
    })
    .filter(Boolean);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed",
    });
  }

  const limit = checkRateLimit(req, {
    name: "wallet-holdings",
    limit: 90,
    windowMs: 10 * 60 * 1000,
  });

  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfter));
    return res.status(429).json({
      success: false,
      error: `Too many requests. Please try again in ${limit.retryAfter} seconds.`,
    });
  }

  const address =
    typeof req.query?.address === "string" ? req.query.address.trim() : "";

  if (!address || !MINT_PATTERN.test(address)) {
    return res.status(400).json({
      success: false,
      error: "A valid Solana wallet address is required.",
    });
  }

  const cached = cache.get(address);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    res.setHeader("X-Cache", "HIT");
    return res.status(200).json(cached.body);
  }

  const rpcUrl = getRpcUrl();

  try {
    const [splResult, t22Result] = await Promise.allSettled([
      fetchProgramTokenAccounts(rpcUrl, address, TOKEN_PROGRAM_ID),
      fetchProgramTokenAccounts(rpcUrl, address, TOKEN_2022_PROGRAM_ID),
    ]);

    const grouped = new Map();
    const warnings = [];

    for (const settled of [splResult, t22Result]) {
      if (settled.status === "fulfilled") {
        for (const item of settled.value) {
          const existing = grouped.get(item.mint);
          if (existing) {
            existing.amount += item.amount;
          } else {
            grouped.set(item.mint, { ...item });
          }
        }
      } else {
        warnings.push(settled.reason?.message || "RPC read failed");
      }
    }

    const body = {
      success: true,
      address,
      accounts: [...grouped.values()],
      warning: warnings.length === 2 ? warnings[0] : undefined,
      updatedAt: new Date().toISOString(),
    };

    cache.set(address, { at: Date.now(), body });
    res.setHeader("X-Cache", "MISS");
    return res.status(200).json(body);
  } catch (error) {
    return res.status(200).json({
      success: true,
      address,
      accounts: [],
      warning: error?.message || "Solana RPC temporarily unavailable",
      updatedAt: new Date().toISOString(),
    });
  }
}
