/* global process */
import OpenAI from "openai";
import { checkRateLimit } from "./_rateLimit.js";
import { getCoinGeckoApiKey } from "./_coingecko.js";
import { executeAgentTool } from "./_agentTools.js";

const AGENT_MODEL =
  (process.env.QWEN_MODEL || "").trim() || "qwen-plus";
const MAX_TOOL_TURNS = 3;
const SOFT_DEADLINE_MS = 40000; // Leave headroom under Vercel's 60s maxDuration

function getQwenClient() {
  const apiKey = (process.env.DASHSCOPE_API_KEY || process.env.QWEN_API_KEY || process.env.GEMINI_API_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "");

  if (!apiKey) {
    return null;
  }

  // DashScope OpenAI-compatible endpoint (Singapore region / International)
  return new OpenAI({
    apiKey,
    baseURL: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  });
}

const QWEN_TOOLS = [
  {
    type: "function",
    function: {
      name: "get_rwa_markets_snapshot",
      description:
        "Fetch live CoinGecko Pro RWA market prices, underlying equity reference prices, peg deviations (%), 24h changes, 24h USD volume, and Solana DEX pool reserves (USD) across all 20 tracked Solana xStocks or for a single xStock symbol.",
      parameters: {
        type: "object",
        properties: {
          symbol: {
            type: "string",
            description:
              "Optional xStock ticker such as NVDAx, SPYx, AAPLx, TSLAx, MSFTx, AMZNx, GOOGLx, METAx, QQQx, COINx, NFLXx, AMDx, INTCx, JPMx, VEx, JNJx, WMTx, DISx, PYPLx, ARKKx. Leave empty to fetch all 20.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_rwa_asset_detail",
      description:
        "Fetch CoinGecko Pro RWA asset metadata and constituent onchain token deployments across blockchains via /rwas/{id}?tokens=true.",
      parameters: {
        type: "object",
        properties: {
          symbol: {
            type: "string",
            description: "xStock symbol like NVDAx or underlying ticker like NVDA.",
          },
        },
        required: ["symbol"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_solana_dex_pools",
      description:
        "Fetch top Solana DEX liquidity pools (Raydium, Orca, Meteora, etc.) for a tokenized equity including per-pool reserve USD, 24h volume, and pool address.",
      parameters: {
        type: "object",
        properties: {
          symbol: {
            type: "string",
            description: "Tracked xStock symbol (e.g. NVDAx, SPYx).",
          },
        },
        required: ["symbol"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_token_price_history",
      description:
        "Fetch historical price series and summary return/high/low/range metrics from CoinGecko Pro RWA market_chart (1D, 1W, 1M) or Solana Onchain 1m OHLCV (1H).",
      parameters: {
        type: "object",
        properties: {
          symbol: {
            type: "string",
            description: "Tracked xStock symbol (e.g. NVDAx, SPYx).",
          },
          timeframe: {
            type: "string",
            description: "One of 1H, 1D, 1W, 1M.",
          },
        },
        required: ["symbol", "timeframe"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_jupiter_swap_quote",
      description:
        "Fetch a live quote-only Jupiter swap route estimate on Solana from USDC into a target xStock for a specified USD dollar amount.",
      parameters: {
        type: "object",
        properties: {
          symbol: {
            type: "string",
            description: "Target xStock symbol (e.g. NVDAx).",
          },
          amountUsd: {
            type: "number",
            description: "USD notional amount to quote in USDC.",
          },
        },
        required: ["symbol", "amountUsd"],
      },
    },
  },
];

function buildSystemInstruction(mode) {
  const base = [
    "You are StockFlow AI, a grounded Solana tokenized-equities (xStocks) research and execution-prep agent powered by CoinGecko Pro API.",
    "STRICT GROUNDING RULES:",
    "1. NEVER invent, estimate, or recall prices, peg deviations, market caps, pool reserves, or percentage returns from memory.",
    "2. ALWAYS call the provided CoinGecko Pro and Jupiter tools first to retrieve live numbers before drawing conclusions.",
    "3. Every quantitative claim in your response MUST cite the exact figure returned by a tool call and note its source (e.g. CoinGecko RWA Markets, CoinGecko Solana Onchain Pools, CoinGecko RWA Chart, Jupiter Quote).",
    "4. Do NOT give personalized financial advice or guarantee returns; frame recommendations as analytical research or hypothetical rebalance proposals.",
  ];

  if (mode === "research") {
    base.push(
      "OUTPUT FORMAT: Return ONLY a valid JSON object (no markdown fences) with this structure:",
      `{
        "symbol": "string",
        "headline": "string",
        "verdict": "STRONG ALIGNMENT | MONITOR SPREAD | LIQUIDITY CAUTION",
        "score": number (0-100),
        "sentiment": "BULLISH | NEUTRAL | BEARISH",
        "risk": "LOW | MEDIUM | HIGH",
        "confidence": number (0-100),
        "summary": "string (2-3 crisp sentences citing exact CoinGecko price, peg deviation %, and Solana pool reserve)",
        "pegAssessment": "string",
        "liquidityAssessment": "string",
        "bullCase": [{ "point": "string", "citation": "string" }],
        "bearCase": [{ "point": "string", "citation": "string" }],
        "risks": ["string"],
        "citations": ["string"]
      }`
    );
  } else if (mode === "sentinel") {
    base.push(
      "TASK: Scan all 20 Solana xStocks from the live get_rwa_markets_snapshot data. Then in ONE parallel tool turn, call get_solana_dex_pools and get_token_price_history (timeframe '1D') ONLY for the 2-3 assets with the largest absolute peg deviation or lowest pool reserve (do NOT call get_jupiter_swap_quote in sentinel mode). Immediately synthesize your JSON response explaining why each divergence occurred and concrete execution guardrails.",
      "OUTPUT FORMAT: Return ONLY a valid JSON object (no markdown fences) with this structure:",
      `{
        "marketRegime": "string",
        "scannedCount": number,
        "anomalyCount": number,
        "summary": "string",
        "alerts": [
          {
            "symbol": "string",
            "severity": "HIGH | MEDIUM | LOW",
            "solanaPriceUsd": number,
            "referencePriceUsd": number,
            "deviationPct": number,
            "liquidityUsd": number,
            "topPool": "string",
            "whyItDiverged": "string",
            "guardrail": "string",
            "citation": "string"
          }
        ]
      }`
    );
  } else if (mode === "rebalance") {
    base.push(
      "TASK: Build a wallet-aware Solana xStock rebalance proposal using the live get_rwa_markets_snapshot data already provided. Enforce the user's risk profile and natural-language constraints strictly (skipping assets whose peg spread or pool liquidity violates constraints). Then in ONE parallel tool turn, call get_solana_dex_pools on your top 3 eligible candidates and get_jupiter_swap_quote on proposed BUY legs, then immediately output your final JSON response.",
      "OUTPUT FORMAT: Return ONLY a valid JSON object (no markdown fences) with this structure:",
      `{
        "totalInvestment": number,
        "riskProfile": "conservative | balanced | aggressive",
        "aiScore": number,
        "diversificationScore": number,
        "confidence": number,
        "summary": "string",
        "constraintsApplied": ["string"],
        "guardrailSkips": [{ "symbol": "string", "reason": "string" }],
        "allocations": [
          {
            "symbol": "string",
            "action": "BUY | HOLD | TRIM",
            "percentage": number,
            "amount": number,
            "currentUsd": number,
            "deltaUsd": number,
            "pegDeviationPct": number,
            "poolLiquidityUsd": number,
            "jupiterQuoteVerified": boolean,
            "estimatedTokens": number | null,
            "reason": "string",
            "citation": "string"
          }
        ],
        "risks": ["string"]
      }`,
      "Ensure allocation percentages sum to 100 and amounts sum to totalInvestment."
    );
  } else {
    base.push(
      "OUTPUT FORMAT: Return ONLY a valid JSON object (no markdown fences) with this structure:",
      `{
        "answer": "string (clear analytical prose with exact numbers from tools)",
        "keyMetrics": [{ "label": "string", "value": "string", "source": "string" }],
        "citations": ["string"]
      }`
    );
  }

  return base.join("\n");
}

function buildUserPrompt({ mode, symbol, prompt, holdings, amount, riskProfile, goals, constraints }) {
  if (mode === "research") {
    return [
      `Perform a grounded due-diligence audit on ${symbol || "NVDAx"}.`,
      "Call get_rwa_markets_snapshot, get_rwa_asset_detail, get_solana_dex_pools, and get_token_price_history (1D and 1H) before answering.",
      prompt ? `Specific focus: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (mode === "sentinel") {
    return [
      "Run the Autonomous Peg-Spread & Liquidity Sentinel across all 20 Solana xStocks.",
      "Inspect the pre-fetched get_rwa_markets_snapshot, identify the largest peg deviations and thinnest Solana DEX reserves, then call get_solana_dex_pools and get_token_price_history on those top 2-3 movers to diagnose why they diverged.",
      prompt ? `Additional operator note: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (mode === "rebalance") {
    const currentHoldingsSummary =
      Array.isArray(holdings) && holdings.length > 0
        ? holdings.map((h) => ({
            symbol: h.symbol,
            amount: h.amount,
            valueUsd: h.value,
          }))
        : [];

    const existingUsd = currentHoldingsSummary.reduce(
      (sum, h) => sum + Number(h.valueUsd || 0),
      0
    );
    const cashBudget = Number(amount || 100);
    const totalTarget = existingUsd > 0 ? existingUsd + cashBudget : cashBudget;

    return [
      `Construct a grounded Solana xStock rebalance / allocation plan.`,
      `New USDC budget to allocate: $${cashBudget.toFixed(2)}`,
      `Existing connected wallet xStock holdings ($${existingUsd.toFixed(2)} total): ${JSON.stringify(currentHoldingsSummary)}`,
      `Target total portfolio notional: $${totalTarget.toFixed(2)}`,
      `Risk profile: ${riskProfile || "balanced"}`,
      `Goals: ${Array.isArray(goals) && goals.length ? goals.join(", ") : "Growth, Diversification"}`,
      `Operator constraints / guardrails: ${constraints || "Avoid extreme peg spreads (>1.2%) or illiquid pools (<$300k reserve) unless justified."}`,
    ].join("\n");
  }

  return prompt || "Summarize current Solana xStock peg integrity and liquidity conditions.";
}

function parseJsonResponse(text) {
  if (!text || typeof text !== "string") {
    return null;
  }

  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed",
    });
  }

  const limit = checkRateLimit(req, {
    name: "agent",
    limit: 30,
    windowMs: 10 * 60 * 1000,
  });

  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfter));
    return res.status(429).json({
      success: false,
      error: `Too many agent requests. Please try again in ${limit.retryAfter} seconds.`,
    });
  }

  const client = getQwenClient();
  if (!client) {
    return res.status(500).json({
      success: false,
      error: "DASHSCOPE_API_KEY or QWEN_API_KEY is not configured on the server.",
    });
  }

  if (!getCoinGeckoApiKey()) {
    return res.status(500).json({
      success: false,
      error: "COINGECKO_PRO_API_KEY is not configured on the server.",
    });
  }

  const {
    mode = "chat",
    symbol = "NVDAx",
    prompt = "",
    holdings = [],
    amount = 100,
    riskProfile = "balanced",
    goals = [],
    constraints = "",
    stream = false,
  } = req.body || {};

  const wantsStream =
    Boolean(stream) ||
    String(req.headers?.accept || "")
      .toLowerCase()
      .includes("text/event-stream");

  const allowedModes = new Set(["research", "sentinel", "rebalance", "chat"]);
  const activeMode = allowedModes.has(mode) ? mode : "chat";

  const userPrompt = buildUserPrompt({
    mode: activeMode,
    symbol,
    prompt,
    holdings,
    amount,
    riskProfile,
    goals,
    constraints,
  });

  const systemInstruction = buildSystemInstruction(activeMode);
  const messages = [
    { role: "system", content: systemInstruction },
    { role: "user", content: userPrompt },
  ];
  const toolTrace = [];
  const startedAt = Date.now();

  let clientClosed = false;
  if (wantsStream) {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    res.on?.("close", () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });
  }

  function emitSse(event, data) {
    if (!wantsStream || clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  const keepAliveTimer = wantsStream
    ? setInterval(() => {
        if (!clientClosed && !res.writableEnded) {
          res.write(": keepalive\n\n");
        }
      }, 8000)
    : null;

  try {
    // Pre-fetch the CoinGecko Pro RWA snapshot for structured modes so we skip a wasted LLM turn
    if (
      activeMode === "rebalance" ||
      activeMode === "sentinel" ||
      activeMode === "research"
    ) {
      const preArgs = activeMode === "research" && symbol ? { symbol } : {};
      const preCallId = "pre-0-get_rwa_markets_snapshot";

      emitSse("status", {
        step: 0,
        phase: "hydrating",
        message: "Fetching live CoinGecko Pro RWA snapshot...",
      });

      emitSse("tool_start", {
        id: preCallId,
        step: 0,
        tool: "get_rwa_markets_snapshot",
        args: preArgs,
      });

      try {
        const outcome = await executeAgentTool("get_rwa_markets_snapshot", preArgs);
        const traceItem = {
          id: preCallId,
          step: 0,
          tool: "get_rwa_markets_snapshot",
          args: preArgs,
          endpoint: outcome.endpoint,
          durationMs: outcome.durationMs,
          status: "ok",
          summary: outcome.summary,
          data: outcome.result,
        };
        toolTrace.push(traceItem);
        emitSse("tool_result", traceItem);

        messages.push({
          role: "assistant",
          content: "",
          tool_calls: [
            {
              id: preCallId,
              type: "function",
              function: {
                name: "get_rwa_markets_snapshot",
                arguments: JSON.stringify(preArgs),
              },
            },
          ],
        });
        messages.push({
          role: "tool",
          tool_call_id: preCallId,
          name: "get_rwa_markets_snapshot",
          content: JSON.stringify(outcome.result),
        });
      } catch (preErr) {
        const msg = preErr?.message || "Initial snapshot fetch failed";
        const traceItem = {
          id: preCallId,
          step: 0,
          tool: "get_rwa_markets_snapshot",
          args: preArgs,
          endpoint: "tool-error",
          durationMs: 0,
          status: "error",
          summary: msg,
          data: { error: msg },
        };
        toolTrace.push(traceItem);
        emitSse("tool_result", traceItem);
      }
    }

    let finalCompletion = null;

    for (let step = 1; step <= MAX_TOOL_TURNS; step++) {
      if (clientClosed) break;
      if (step > 1 && Date.now() - startedAt > SOFT_DEADLINE_MS) {
        break;
      }

      emitSse("status", {
        step,
        phase: "planning",
        message:
          step === 1
            ? "Selecting CoinGecko Pro & Jupiter verification tools..."
            : `Synthesizing findings (turn ${step})...`,
      });

      const remainingMs = Math.max(8000, 52000 - (Date.now() - startedAt));
      const completion = await client.chat.completions.create(
        {
          model: AGENT_MODEL,
          messages,
          tools: QWEN_TOOLS,
          tool_choice: "auto",
        },
        { timeout: Math.min(25000, remainingMs) }
      );

      const responseMessage = completion.choices?.[0]?.message;
      if (!responseMessage) break;

      messages.push(responseMessage);

      const toolCalls = responseMessage.tool_calls;
      if (!toolCalls || toolCalls.length === 0) {
        finalCompletion = responseMessage.content;
        break;
      }

      const toolOutcomes = await Promise.all(
        toolCalls.map(async (toolCall, index) => {
          const callId = toolCall.id || `${step}-${index}-${toolCall.function.name}`;
          let args = {};
          try {
            args = JSON.parse(toolCall.function.arguments || "{}");
          } catch {
            args = {};
          }

          emitSse("tool_start", {
            id: callId,
            step,
            tool: toolCall.function.name,
            args,
          });

          try {
            const outcome = await executeAgentTool(toolCall.function.name, args);
            const traceItem = {
              id: callId,
              step,
              tool: toolCall.function.name,
              args,
              endpoint: outcome.endpoint,
              durationMs: outcome.durationMs,
              status: "ok",
              summary: outcome.summary,
              data: outcome.result,
            };
            toolTrace.push(traceItem);
            emitSse("tool_result", traceItem);

            return {
              tool_call_id: toolCall.id,
              role: "tool",
              name: toolCall.function.name,
              content: JSON.stringify(outcome.result),
            };
          } catch (err) {
            const msg = err?.message || "Tool execution failed";
            const traceItem = {
              id: callId,
              step,
              tool: toolCall.function.name,
              args,
              endpoint: "tool-error",
              durationMs: 0,
              status: "error",
              summary: msg,
              data: { error: msg },
            };
            toolTrace.push(traceItem);
            emitSse("tool_result", traceItem);

            return {
              tool_call_id: toolCall.id,
              role: "tool",
              name: toolCall.function.name,
              content: JSON.stringify({ error: msg }),
            };
          }
        })
      );

      messages.push(...toolOutcomes);

      if (Date.now() - startedAt > SOFT_DEADLINE_MS) {
        break;
      }
    }

    if (!finalCompletion && !clientClosed) {
      emitSse("status", {
        step: MAX_TOOL_TURNS + 1,
        phase: "synthesizing",
        message: `Synthesizing grounded output from ${toolTrace.length} live tool calls...`,
      });

      messages.push({
        role: "user",
        content: "Synthesize your final grounded JSON response now using ONLY the tool data collected above.",
      });

      const remainingMs = Math.max(8000, 56000 - (Date.now() - startedAt));
      const finalRes = await client.chat.completions.create(
        {
          model: AGENT_MODEL,
          messages,
        },
        { timeout: Math.min(25000, remainingMs) }
      );
      finalCompletion = finalRes.choices?.[0]?.message?.content || "";
    }

    const rawText = finalCompletion || "";
    const parsed = parseJsonResponse(rawText);

    const payload = {
      success: true,
      mode: activeMode,
      model: AGENT_MODEL,
      durationMs: Date.now() - startedAt,
      toolCallCount: toolTrace.length,
      toolTrace,
      output: parsed || { answer: rawText },
      rawText: parsed ? undefined : rawText,
      generatedAt: new Date().toISOString(),
    };

    if (wantsStream) {
      emitSse("complete", payload);
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    return res.status(200).json(payload);
  } catch (error) {
    console.error("[StockFlow] Qwen Agent error:", error);
    const status = error?.status || 500;
    const rawMsg = error?.message || "StockFlow Qwen Agent execution failed.";

    const errorPayload = {
      success: false,
      error: rawMsg,
      toolTrace,
    };

    if (wantsStream) {
      emitSse("error", errorPayload);
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    return res.status(status >= 400 && status < 600 ? status : 500).json(errorPayload);
  } finally {
    if (keepAliveTimer) {
      clearInterval(keepAliveTimer);
    }
  }
}
