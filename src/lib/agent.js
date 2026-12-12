/*
 * Client interface for StockFlow's server-side Tool-Calling Grounded AI Agent
 * (/api/agent -> Gemini + CoinGecko Pro + Jupiter Quote tools).
 */

function parseSseChunkBuffer(buffer, onEvent) {
  let remaining = buffer;
  let completedPayload = null;
  let streamError = null;

  // Split on double newlines (both \n\n and \r\n\r\n)
  const normalized = remaining.replace(/\r\n/g, "\n");
  const blocks = normalized.split("\n\n");
  remaining = blocks.pop() ?? "";

  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = "message";
    const dataLines = [];

    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) continue;
    const rawData = dataLines.join("\n");
    let parsed = rawData;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      // keep raw string
    }

    if (typeof onEvent === "function") {
      onEvent({ type: eventName, data: parsed });
    }

    if (eventName === "complete") {
      completedPayload = parsed;
    } else if (eventName === "error") {
      streamError = parsed;
    }
  }

  return { remaining, completedPayload, streamError };
}

const RESEARCH_CACHE_TTL_MS = 3 * 60 * 1000;
const researchCache = new Map();

export async function runAgent({
  mode = "chat",
  symbol = "NVDAx",
  prompt = "",
  holdings = [],
  amount = 100,
  riskProfile = "balanced",
  goals = [],
  constraints = "",
  timeoutMs = 90000,
  onEvent = null,
  stream = Boolean(onEvent),
  force = false,
} = {}) {
  const cacheKey =
    mode === "research" && !String(prompt || "").trim()
      ? `research:${String(symbol || "NVDAx").toUpperCase()}`
      : null;

  if (cacheKey && !force) {
    const cached = researchCache.get(cacheKey);
    if (cached && Date.now() - cached.savedAt < RESEARCH_CACHE_TTL_MS) {
      if (typeof onEvent === "function") {
        onEvent({
          type: "status",
          data: { message: `Loaded recent grounded audit for ${symbol}...` },
        });
        onEvent({ type: "complete", data: cached.payload });
      }
      return cached.payload;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const requestBody = JSON.stringify({
    mode,
    symbol,
    prompt,
    holdings,
    amount,
    riskProfile,
    goals,
    constraints,
    stream,
  });

  const requestHeaders = {
    "Content-Type": "application/json",
    ...(stream ? { Accept: "text/event-stream" } : {}),
  };

  try {
    let response;
    try {
      response = await fetch("/api/agent", {
        method: "POST",
        headers: requestHeaders,
        signal: controller.signal,
        body: requestBody,
      });
    } catch (firstErr) {
      if (firstErr?.name === "AbortError") throw firstErr;
      await new Promise((r) => setTimeout(r, 500));
      response = await fetch("/api/agent", {
        method: "POST",
        headers: requestHeaders,
        signal: controller.signal,
        body: requestBody,
      });
    }

    const contentType = String(
      response.headers.get("content-type") || ""
    ).toLowerCase();

    if (stream && contentType.includes("text/event-stream") && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalPayload = null;
      let sseError = null;

      while (true) {
        const { done, value } = await reader.read();
        if (value) {
          buffer += decoder.decode(value, { stream: !done });
          const parsed = parseSseChunkBuffer(buffer, onEvent);
          buffer = parsed.remaining;
          if (parsed.completedPayload) finalPayload = parsed.completedPayload;
          if (parsed.streamError) sseError = parsed.streamError;
        }
        if (done) break;
      }

      if (buffer.trim()) {
        const parsed = parseSseChunkBuffer(`${buffer}\n\n`, onEvent);
        if (parsed.completedPayload) finalPayload = parsed.completedPayload;
        if (parsed.streamError) sseError = parsed.streamError;
      }

      if (sseError) {
        throw new Error(
          sseError?.error || "StockFlow AI Agent execution failed."
        );
      }

      if (!finalPayload || finalPayload?.success === false) {
        throw new Error(
          finalPayload?.error ||
            "StockFlow AI Agent stream ended without a completed result."
        );
      }

      if (cacheKey) {
        researchCache.set(cacheKey, { savedAt: Date.now(), payload: finalPayload });
      }
      return finalPayload;
    }

    const text = await response.text();
    let data;

    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("StockFlow AI Agent returned an invalid response.");
    }

    if (!response.ok || data?.success === false) {
      throw new Error(
        data?.error || `Agent request failed with status ${response.status}.`
      );
    }

    if (cacheKey) {
      researchCache.set(cacheKey, { savedAt: Date.now(), payload: data });
    }
    return data;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(
        "Agent analysis timed out while querying live CoinGecko endpoints. Please try again."
      );
    }
    if (error instanceof TypeError) {
      throw new Error(
        "Unable to reach StockFlow Agent server. Please retry in a moment."
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
