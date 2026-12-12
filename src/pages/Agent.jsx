import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bot,
  Check,
  ChevronRight,
  Circle,
  Copy,
  Download,
  ExternalLink,
  Radar,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";

import AgentToolTrace from "../components/terminal/AgentToolTrace";
import AgentLiveStream from "../components/terminal/AgentLiveStream";
import DevnetDemoPanel from "../components/DevnetDemoPanel";
import { usePortfolio } from "../hooks/usePortfolio";
import { stocks } from "../data/stocks";
import { getAllStocksData } from "../lib/market";
import { runAgent } from "../lib/agent";

import "./PortfolioReview.css";
import "./Agent.css";

const RESEARCH_PRESETS = [
  {
    label: "Full Research Audit",
    mode: "research",
    buildPrompt: (sym) =>
      `Audit ${sym} peg alignment, NASDAQ reference vs Solana DEX price, and Raydium/Orca pool depth.`,
  },
  {
    label: "Liquidity & Slippage Check",
    mode: "chat",
    buildPrompt: (sym) =>
      `Inspect Solana DEX pools and Jupiter swap quote for a $2,500 order in ${sym}. Is pool depth safe?`,
  },
  {
    label: "1H vs 1D Momentum",
    mode: "chat",
    buildPrompt: (sym) =>
      `Compare ${sym} 1H Solana onchain OHLCV momentum against its 1D RWA market chart and peg spread.`,
  },
];

function formatMoney(value) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  return `$${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCompactUsd(value) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  const num = Number(value);
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `$${(num / 1_000).toFixed(1)}K`;
  return `$${num.toFixed(2)}`;
}

function formatPct(value) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  const num = Number(value);
  return `${num >= 0 ? "+" : ""}${num.toFixed(2)}%`;
}

function formatWallet(address) {
  if (!address) return "Connect Wallet";
  return `${address.slice(0, 6)}...${address.slice(-6)}`;
}

export default function Agent({
  onNavigate,
  onSelectStock,
  address,
  connected,
  connecting,
  walletError,
  onConnect,
  onDisconnect,
  initialSymbol = "NVDAx",
  autoRunKey = 0,
}) {
  const [activeTab, setActiveTab] = useState("research");

  // Research & Q&A state
  const [symbol, setSymbol] = useState(initialSymbol);
  const [researchPrompt, setResearchPrompt] = useState("");
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState("");
  const [researchResult, setResearchResult] = useState(null);
  const [researchStream, setResearchStream] = useState({ status: "", steps: [] });

  // Peg-Spread Sentinel state
  const [snapshotStocks, setSnapshotStocks] = useState([]);
  const [snapshotLoading, setSnapshotLoading] = useState(true);
  const [snapshotError, setSnapshotError] = useState("");
  const [sentinelNote, setSentinelNote] = useState("");
  const [sentinelLoading, setSentinelLoading] = useState(false);
  const [sentinelError, setSentinelError] = useState("");
  const [sentinelResult, setSentinelResult] = useState(null);
  const [sentinelStream, setSentinelStream] = useState({ status: "", steps: [] });

  // Wallet-Aware Rebalancer state
  const [budgetUsd, setBudgetUsd] = useState("500");
  const [riskProfile, setRiskProfile] = useState("balanced");
  const [constraints, setConstraints] = useState(
    "Avoid any xStock with absolute peg spread > 1.0% or Solana DEX pool reserve < $400k. Verify Jupiter quotes for BUY legs."
  );
  const [rebalanceLoading, setRebalanceLoading] = useState(false);
  const [rebalanceError, setRebalanceError] = useState("");
  const [rebalanceResult, setRebalanceResult] = useState(null);
  const [rebalanceStream, setRebalanceStream] = useState({ status: "", steps: [] });
  const [showDevnetModal, setShowDevnetModal] = useState(false);
  const [demoWalletActive, setDemoWalletActive] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");
  const lastAutoRunRef = useRef(0);

  const {
    holdings,
    usdcBalance,
    totalValue: holdingsTotalUsd,
    loading: holdingsLoading,
    refresh: refreshHoldings,
  } = usePortfolio(address);

  useEffect(() => {
    if (initialSymbol) {
      setSymbol(initialSymbol);
    }
  }, [initialSymbol]);

  function applyStreamEvent(setter, ev) {
    if (!ev) return;
    if (ev.type === "status") {
      setter((prev) => ({
        ...prev,
        status: ev.data?.message || prev.status,
      }));
    } else if (ev.type === "tool_start") {
      setter((prev) => ({
        status: `Calling ${ev.data?.tool}...`,
        steps: [
          ...prev.steps,
          {
            id: ev.data?.id,
            tool: ev.data?.tool,
            args: ev.data?.args,
            state: "running",
          },
        ],
      }));
    } else if (ev.type === "tool_result") {
      setter((prev) => ({
        ...prev,
        steps: prev.steps.map((s) =>
          (ev.data?.id && s.id === ev.data.id) ||
          (s.tool === ev.data?.tool && s.state === "running")
            ? {
                ...s,
                state: ev.data?.status === "error" ? "error" : "ok",
                durationMs: ev.data?.durationMs,
                summary: ev.data?.summary,
              }
            : s
        ),
      }));
    }
  }

  async function loadSnapshot(force = false) {
    try {
      setSnapshotLoading(true);
      setSnapshotError("");
      const data = await getAllStocksData({ force });
      const list = Object.values(data?.stocks || {});
      list.sort(
        (a, b) =>
          Math.abs(Number(b.priceDeviation || 0)) -
          Math.abs(Number(a.priceDeviation || 0))
      );
      setSnapshotStocks(list);
    } catch (err) {
      setSnapshotError(err?.message || "Failed to load CoinGecko RWA markets.");
    } finally {
      setSnapshotLoading(false);
    }
  }

  useEffect(() => {
    loadSnapshot(false);
  }, []);

  async function handleRunResearch(
    customMode = "research",
    customPrompt = researchPrompt,
    targetSymbol = symbol
  ) {
    try {
      setResearchLoading(true);
      setResearchError("");
      setResearchStream({
        status: `Connecting to CoinGecko Pro tools for ${targetSymbol}...`,
        steps: [],
      });
      const data = await runAgent({
        mode: customMode,
        symbol: targetSymbol,
        prompt: customPrompt,
        onEvent: (ev) => applyStreamEvent(setResearchStream, ev),
      });
      setResearchResult(data);
    } catch (err) {
      setResearchError(err?.message || "Agent research failed.");
    } finally {
      setResearchLoading(false);
    }
  }

  useEffect(() => {
    if (autoRunKey > 0 && autoRunKey !== lastAutoRunRef.current) {
      lastAutoRunRef.current = autoRunKey;
      const target = initialSymbol || symbol || "NVDAx";
      setActiveTab("research");
      setSymbol(target);
      setResearchPrompt("");
      handleRunResearch("research", "", target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRunKey, initialSymbol]);

  async function handleRunSentinel() {
    try {
      setSentinelLoading(true);
      setSentinelError("");
      setSentinelStream({
        status: "Scanning all 10 Solana xStocks via CoinGecko Pro...",
        steps: [],
      });
      const data = await runAgent({
        mode: "sentinel",
        prompt: sentinelNote,
        onEvent: (ev) => applyStreamEvent(setSentinelStream, ev),
      });
      setSentinelResult(data);
    } catch (err) {
      setSentinelError(err?.message || "Sentinel scan failed.");
    } finally {
      setSentinelLoading(false);
    }
  }

  function buildMarkdownMemo(result, label) {
    if (!result) return "";
    const out = result.output || {};
    const lines = [
      `# StockFlow AI Agent — ${label}`,
      `Generated: ${result.generatedAt || new Date().toISOString()} · Model: ${result.model || "gemini"} · Tool Calls: ${result.toolCallCount ?? 0}`,
      "",
    ];

    if (out.headline) lines.push(`## ${out.headline}`, "");
    if (out.summary) lines.push(out.summary, "");
    if (out.answer) lines.push(out.answer, "");
    if (out.pegAssessment) lines.push(`**Peg Alignment:** ${out.pegAssessment}`, "");
    if (out.liquidityAssessment)
      lines.push(`**Solana Pool Liquidity:** ${out.liquidityAssessment}`, "");

    if (Array.isArray(out.alerts) && out.alerts.length > 0) {
      lines.push("### Sentinel Alerts");
      out.alerts.forEach((a) => {
        lines.push(
          `- **${a.symbol} (${a.severity})**: Spread ${formatPct(a.deviationPct)}, Reserve ${formatCompactUsd(a.liquidityUsd)} — ${a.whyItDiverged} Guardrail: ${a.guardrail}`
        );
      });
      lines.push("");
    }

    if (Array.isArray(out.allocations) && out.allocations.length > 0) {
      lines.push("### Proposed Rebalance");
      out.allocations.forEach((leg) => {
        lines.push(
          `- **${leg.action} ${leg.symbol}** (${leg.percentage}%, ${formatMoney(leg.amount)}): ${leg.reason}`
        );
      });
      lines.push("");
    }

    if (Array.isArray(result.toolTrace) && result.toolTrace.length > 0) {
      lines.push("### Tool Execution Trace");
      result.toolTrace.forEach((t) => {
        lines.push(
          `${t.step}. \`${t.tool}\` (${t.durationMs}ms) — \`${t.endpoint}\`: ${t.summary}`
        );
      });
    }

    return lines.join("\n");
  }

  async function handleCopyMarkdown(result, label, key) {
    try {
      await navigator.clipboard.writeText(buildMarkdownMemo(result, label));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  function handleDownloadTrace(result, filename) {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  const sampleWalletSpec = [
    { symbol: "NVDAx", amount: 4.5 },
    { symbol: "SPYx", amount: 1.2 },
    { symbol: "TSLAx", amount: 1.8 },
  ];

  const demoHoldings = demoWalletActive
    ? sampleWalletSpec.map((spec) => {
        const marketItem =
          snapshotStocks.find((s) => s.symbol === spec.symbol) || null;
        const price = Number(marketItem?.price || 100);
        return {
          symbol: spec.symbol,
          name: marketItem?.name || spec.symbol,
          mint: marketItem?.solana?.address || spec.symbol,
          amount: spec.amount,
          price,
          value: spec.amount * price,
          priceDeviation: marketItem?.priceDeviation ?? null,
        };
      })
    : [];

  const demoHoldingsTotal = demoHoldings.reduce(
    (sum, item) => sum + Number(item.value || 0),
    0
  );

  const effectiveHoldings = demoWalletActive
    ? demoHoldings
    : connected && address
      ? holdings
      : [];
  const effectiveHoldingsTotal = demoWalletActive
    ? demoHoldingsTotal
    : holdingsTotalUsd;
  const effectiveUsdcBalance = demoWalletActive ? 1250 : usdcBalance;

  async function handleRunRebalance() {
    try {
      setRebalanceLoading(true);
      setRebalanceError("");
      setRebalanceStream({
        status: "Loading CoinGecko RWA snapshot & checking wallet guardrails...",
        steps: [],
      });
      const data = await runAgent({
        mode: "rebalance",
        holdings: effectiveHoldings,
        amount: Number(budgetUsd || 100),
        riskProfile,
        goals: ["Growth", "Diversification"],
        constraints,
        onEvent: (ev) => applyStreamEvent(setRebalanceStream, ev),
      });
      setRebalanceResult(data);
    } catch (err) {
      setRebalanceError(err?.message || "Rebalance proposal failed.");
    } finally {
      setRebalanceLoading(false);
    }
  }

  const researchOut = researchResult?.output;
  const sentinelOut = sentinelResult?.output;
  const rebalanceOut = rebalanceResult?.output;

  const flaggedCount = snapshotStocks.filter(
    (s) =>
      Math.abs(Number(s.priceDeviation || 0)) >= 0.5 ||
      Number(s.liquidity || 0) < 400_000
  ).length;

  return (
    <div className="terminal-page">
      {showDevnetModal && rebalanceOut?.allocations && (
        <div
          className="sfr-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowDevnetModal(false);
          }}
        >
          <div className="sfr-modal" role="dialog" aria-modal="true">
            <div className="sfr-header">
              <div>
                <span className="sfr-eyebrow">STOCKFLOW AGENT EXECUTION PREP</span>
                <h2 className="sfr-title">Devnet wallet test</h2>
                <p className="sfr-sub">
                  Verify wallet signing on Solana Devnet with test SOL. Mainnet execution remains disabled.
                </p>
              </div>
              <button
                type="button"
                className="sfr-close"
                aria-label="Close modal"
                onClick={() => setShowDevnetModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <DevnetDemoPanel
              address={address}
              allocations={rebalanceOut.allocations}
              onConnect={onConnect}
            />

            <div className="sfr-actions">
              <button
                type="button"
                className="sfr-btn sfr-btn-primary"
                onClick={() => setShowDevnetModal(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SIDEBAR */}
      <aside className="sidebar">
        <button
          className="back-button"
          onClick={() => onNavigate?.("landing")}
        >
          <ArrowLeft size={16} />
          <span>StockFlow</span>
        </button>

        <div className="sidebar-label">MARKET</div>

        <button
          className="side-link"
          onClick={() => onNavigate?.("terminal")}
        >
          <Activity size={16} />
          Terminal
        </button>

        <button
          className="side-link active"
          onClick={() => onNavigate?.("agent")}
        >
          <Bot size={16} />
          AI Agent
        </button>

        <button
          className="side-link"
          onClick={() => onNavigate?.("onchain")}
        >
          <ShieldCheck size={16} />
          Onchain
        </button>

        <div className="sidebar-bottom">
          <div className="network-status">
            <Circle size={8} fill="currentColor" />
            <span>Solana Mainnet</span>
          </div>

          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="coingecko-attribution"
            title="Market data powered by CoinGecko API"
          >
            <span>Market data powered by CoinGecko API</span>
            <ExternalLink size={11} />
          </a>

          {connected ? (
            <button
              className="wallet-button"
              onClick={onDisconnect}
              title="Disconnect wallet"
            >
              <Wallet size={15} />
              {formatWallet(address)}
            </button>
          ) : (
            <button
              className="wallet-button"
              onClick={onConnect}
              disabled={connecting}
            >
              <Wallet size={15} />
              {connecting ? "Connecting..." : "Connect Wallet"}
            </button>
          )}

          {walletError && <div className="wallet-error">{walletError}</div>}
        </div>
      </aside>

      {/* MAIN */}
      <main className="terminal-main">
        <header className="terminal-header">
          <div>
            <span className="terminal-label">AUTONOMOUS COINGECKO AGENT</span>
            <h1>StockFlow AI Agent</h1>
            <p>
              Tool-calling Solana xStock analyst, peg-spread sentinel, and wallet-aware rebalance planner grounded in live CoinGecko Pro data.
            </p>
          </div>
        </header>

        <div className="agent-main-body">
          <div className="agent-tabs">
            <button
              type="button"
              className={`agent-tab ${activeTab === "research" ? "active" : ""}`}
              onClick={() => setActiveTab("research")}
            >
              <Search size={15} />
              Grounded Research & Q&A
            </button>

            <button
              type="button"
              className={`agent-tab ${activeTab === "sentinel" ? "active" : ""}`}
              onClick={() => setActiveTab("sentinel")}
            >
              <Radar size={15} />
              Peg-Spread Sentinel
              {flaggedCount > 0 && (
                <span className="agent-trace-count">{flaggedCount}</span>
              )}
            </button>

            <button
              type="button"
              className={`agent-tab ${activeTab === "rebalance" ? "active" : ""}`}
              onClick={() => setActiveTab("rebalance")}
            >
              <Scale size={15} />
              Wallet-Aware Rebalancer
            </button>
          </div>

          {/* TAB 1: RESEARCH & Q&A */}
          {activeTab === "research" && (
            <section className="agent-panel">
              <div className="agent-panel-head">
                <div>
                  <span className="section-label">TOOL-CALLING ANALYST</span>
                  <h2>Equity Peg, Pool Depth & Chart Audit</h2>
                  <p>
                    The agent dynamically invokes CoinGecko Pro RWA Markets, Asset Detail, Solana Onchain DEX Pools, Price History, and Jupiter Quote tools before writing a single number.
                  </p>
                </div>
                {onSelectStock && (
                  <button
                    type="button"
                    className="agent-secondary-btn"
                    onClick={() => onSelectStock(symbol)}
                  >
                    Open {symbol} Page
                    <ChevronRight size={14} />
                  </button>
                )}
              </div>

              <div className="agent-controls-row">
                <select
                  className="agent-select"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  aria-label="Select xStock symbol"
                >
                  {stocks.map((item) => (
                    <option key={item.symbol} value={item.symbol}>
                      {item.symbol} · {item.underlyingSymbol}
                    </option>
                  ))}
                </select>

                <input
                  className="agent-input"
                  value={researchPrompt}
                  onChange={(e) => setResearchPrompt(e.target.value)}
                  placeholder={`Ask about ${symbol} peg spread, Raydium/Orca pool liquidity, or 1H/1D trend...`}
                />

                <button
                  type="button"
                  className="agent-primary-btn"
                  disabled={researchLoading}
                  onClick={() =>
                    handleRunResearch(
                      researchPrompt.trim() ? "chat" : "research",
                      researchPrompt
                    )
                  }
                >
                  <Sparkles size={14} className={researchLoading ? "spin" : ""} />
                  {researchLoading
                    ? "Querying tools..."
                    : researchPrompt.trim()
                      ? "Ask Grounded Agent"
                      : `Audit ${symbol}`}
                </button>
              </div>

              <div className="agent-preset-list">
                {RESEARCH_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="agent-preset-btn"
                    disabled={researchLoading}
                    onClick={() => {
                      const nextPrompt = preset.buildPrompt(symbol);
                      setResearchPrompt(nextPrompt);
                      handleRunResearch(preset.mode, nextPrompt);
                    }}
                  >
                    {preset.label}: {symbol}
                  </button>
                ))}
              </div>

              {researchError && (
                <div className="agent-error-box">
                  <AlertTriangle size={16} />
                  <span>{researchError}</span>
                </div>
              )}

              {researchLoading && (
                <AgentLiveStream
                  status={researchStream.status}
                  steps={researchStream.steps}
                  title={`LIVE AGENT TOOL STREAM · ${symbol}`}
                />
              )}

              {researchResult && !researchLoading && (
                <div className="agent-memo">
                  {researchResult.mode === "research" && researchOut?.headline ? (
                    <>
                      <div className="agent-memo-top">
                        <div>
                          <span className="section-label">
                            GROUNDED RESEARCH MEMO · {researchOut.symbol || symbol}
                          </span>
                          <h3>{researchOut.headline}</h3>
                        </div>
                        <span
                          className={`agent-verdict-badge ${
                            researchOut.verdict === "LIQUIDITY CAUTION"
                              ? "high"
                              : researchOut.verdict === "MONITOR SPREAD"
                                ? "warn"
                                : ""
                          }`}
                        >
                          {researchOut.verdict || "GROUNDED AUDIT"}
                        </span>
                      </div>

                      <div className="agent-kpi-strip">
                        <div className="agent-kpi">
                          <span>AGENT SCORE</span>
                          <strong>{researchOut.score ?? "—"}/100</strong>
                        </div>
                        <div className="agent-kpi">
                          <span>SENTIMENT</span>
                          <strong>{researchOut.sentiment || "—"}</strong>
                        </div>
                        <div className="agent-kpi">
                          <span>RISK</span>
                          <strong>{researchOut.risk || "—"}</strong>
                        </div>
                        <div className="agent-kpi">
                          <span>CONFIDENCE</span>
                          <strong>{researchOut.confidence ?? "—"}%</strong>
                        </div>
                      </div>

                      <p className="agent-prose">{researchOut.summary}</p>

                      {(researchOut.pegAssessment || researchOut.liquidityAssessment) && (
                        <div className="agent-two-col">
                          <div className="agent-subcard">
                            <h4>PEG ALIGNMENT</h4>
                            <p className="agent-prose">{researchOut.pegAssessment}</p>
                          </div>
                          <div className="agent-subcard">
                            <h4>SOLANA POOL LIQUIDITY</h4>
                            <p className="agent-prose">{researchOut.liquidityAssessment}</p>
                          </div>
                        </div>
                      )}

                      <div className="agent-two-col">
                        <div className="agent-subcard">
                          <h4>CITED BULL CASE</h4>
                          <ul>
                            {(researchOut.bullCase || []).map((item, i) => (
                              <li key={i}>
                                {typeof item === "string" ? item : item.point}
                                {item?.citation && (
                                  <span className="agent-citation">{item.citation}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="agent-subcard bear">
                          <h4>CITED BEAR CASE & RISKS</h4>
                          <ul>
                            {(researchOut.bearCase || []).map((item, i) => (
                              <li key={i}>
                                {typeof item === "string" ? item : item.point}
                                {item?.citation && (
                                  <span className="agent-citation">{item.citation}</span>
                                )}
                              </li>
                            ))}
                            {(researchOut.risks || []).map((risk, i) => (
                              <li key={`r-${i}`}>{risk}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="agent-prose">
                        {researchOut?.answer || researchResult.rawText}
                      </p>

                      {Array.isArray(researchOut?.keyMetrics) &&
                        researchOut.keyMetrics.length > 0 && (
                          <div className="agent-kpi-strip">
                            {researchOut.keyMetrics.slice(0, 4).map((m, i) => (
                              <div className="agent-kpi" key={i}>
                                <span>{m.label}</span>
                                <strong>{m.value}</strong>
                                {m.source && (
                                  <span className="agent-citation">{m.source}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                    </>
                  )}

                  {Array.isArray(researchOut?.citations) &&
                    researchOut.citations.length > 0 && (
                      <div className="agent-citations-bar">
                        {researchOut.citations.map((cite, idx) => (
                          <span key={idx} className="agent-citation-chip">
                            {cite}
                          </span>
                        ))}
                      </div>
                    )}

                  <div className="agent-export-bar">
                    <button
                      type="button"
                      className="agent-secondary-btn"
                      onClick={() =>
                        handleCopyMarkdown(
                          researchResult,
                          `${symbol} Research`,
                          "research-md"
                        )
                      }
                    >
                      {copiedKey === "research-md" ? (
                        <Check size={13} />
                      ) : (
                        <Copy size={13} />
                      )}
                      {copiedKey === "research-md"
                        ? "Copied Memo"
                        : "Copy Markdown Memo"}
                    </button>
                    <button
                      type="button"
                      className="agent-secondary-btn"
                      onClick={() =>
                        handleDownloadTrace(
                          researchResult,
                          `stockflow-${symbol.toLowerCase()}-research.json`
                        )
                      }
                    >
                      <Download size={13} />
                      Download Trace JSON
                    </button>
                  </div>

                  <AgentToolTrace
                    toolTrace={researchResult.toolTrace}
                    durationMs={researchResult.durationMs}
                    model={researchResult.model}
                    toolCallCount={researchResult.toolCallCount}
                    defaultExpanded={true}
                  />
                </div>
              )}
            </section>
          )}

          {/* TAB 2: PEG-SPREAD SENTINEL */}
          {activeTab === "sentinel" && (
            <section className="agent-panel">
              <div className="agent-panel-head">
                <div>
                  <span className="section-label">WHY DID IT DIVERGE?</span>
                  <h2>Autonomous Peg-Spread & Liquidity Sentinel</h2>
                  <p>
                    Monitors Solana DEX prices versus CoinGecko RWA reference equity prices across all 10 xStocks, then investigates anomalies across pool reserves and 1m/1D charts.
                  </p>
                </div>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="agent-secondary-btn"
                    onClick={() => loadSnapshot(true)}
                    disabled={snapshotLoading}
                  >
                    <RefreshCw
                      size={13}
                      className={snapshotLoading ? "refresh-spin" : ""}
                    />
                    Refresh Feed
                  </button>

                  <button
                    type="button"
                    className="agent-primary-btn"
                    onClick={handleRunSentinel}
                    disabled={sentinelLoading}
                  >
                    <Radar size={14} className={sentinelLoading ? "spin" : ""} />
                    {sentinelLoading
                      ? "Investigating anomalies..."
                      : "Investigate Anomalies with Agent"}
                  </button>
                </div>
              </div>

              <input
                className="agent-input"
                value={sentinelNote}
                onChange={(e) => setSentinelNote(e.target.value)}
                placeholder="Optional operator focus (e.g. 'Check weekend market-closed spread and whether TSLAx/COINx reserves support $5k swaps')"
              />

              {snapshotError && (
                <div className="agent-error-box">
                  <AlertTriangle size={16} />
                  <span>{snapshotError}</span>
                </div>
              )}

              <div className="sentinel-table-wrap">
                <table className="sentinel-table">
                  <thead>
                    <tr>
                      <th>XSTOCK</th>
                      <th>SOLANA PRICE</th>
                      <th>REFERENCE</th>
                      <th>PEG SPREAD</th>
                      <th>24H VOL</th>
                      <th>POOL RESERVES</th>
                      <th>MARKET</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshotLoading && snapshotStocks.length === 0 ? (
                      <tr>
                        <td colSpan={7}>Loading live CoinGecko RWA snapshot...</td>
                      </tr>
                    ) : (
                      snapshotStocks.map((row) => {
                        const dev = Number(row.priceDeviation || 0);
                        const flagged =
                          Math.abs(dev) >= 0.5 ||
                          Number(row.liquidity || 0) < 400_000;

                        return (
                          <tr
                            key={row.symbol}
                            className={flagged ? "is-flagged" : ""}
                          >
                            <td>
                              <strong>{row.symbol}</strong>{" "}
                              <span style={{ color: "#68766e" }}>
                                ({row.underlyingSymbol})
                              </span>
                            </td>
                            <td>{formatMoney(row.price)}</td>
                            <td>{formatMoney(row.referencePrice)}</td>
                            <td
                              className={
                                row.priceDeviation == null
                                  ? ""
                                  : dev >= 0
                                    ? "positive"
                                    : "negative"
                              }
                            >
                              {formatPct(row.priceDeviation)}
                            </td>
                            <td>{formatCompactUsd(row.volume24h)}</td>
                            <td>{formatCompactUsd(row.liquidity)}</td>
                            <td>
                              {row.trading?.openNow ? "OPEN" : "CLOSED"}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {sentinelError && (
                <div className="agent-error-box">
                  <AlertTriangle size={16} />
                  <span>{sentinelError}</span>
                </div>
              )}

              {sentinelLoading && (
                <AgentLiveStream
                  status={sentinelStream.status}
                  steps={sentinelStream.steps}
                  title="LIVE PEG-SPREAD SENTINEL STREAM"
                />
              )}

              {sentinelResult && !sentinelLoading && (
                <div className="agent-memo">
                  <div className="agent-kpi-strip">
                    <div className="agent-kpi">
                      <span>MARKET REGIME</span>
                      <strong>{sentinelOut?.marketRegime || "ACTIVE"}</strong>
                    </div>
                    <div className="agent-kpi">
                      <span>SCANNED ASSETS</span>
                      <strong>{sentinelOut?.scannedCount ?? snapshotStocks.length}</strong>
                    </div>
                    <div className="agent-kpi">
                      <span>ANOMALIES DIAGNOSED</span>
                      <strong>
                        {sentinelOut?.anomalyCount ??
                          sentinelOut?.alerts?.length ??
                          0}
                      </strong>
                    </div>
                    <div className="agent-kpi">
                      <span>TOOL CALLS</span>
                      <strong>{sentinelResult.toolCallCount}</strong>
                    </div>
                  </div>

                  {sentinelOut?.summary && (
                    <p className="agent-prose">{sentinelOut.summary}</p>
                  )}

                  {Array.isArray(sentinelOut?.alerts) &&
                    sentinelOut.alerts.length > 0 && (
                      <div className="sentinel-alerts-grid">
                        {sentinelOut.alerts.map((alert, i) => (
                          <div
                            key={`${alert.symbol}-${i}`}
                            className={`sentinel-alert-card severity-${String(
                              alert.severity || "low"
                            ).toLowerCase()}`}
                          >
                            <div className="sentinel-alert-head">
                              <strong>{alert.symbol}</strong>
                              <span
                                className={`agent-verdict-badge ${
                                  alert.severity === "HIGH"
                                    ? "high"
                                    : alert.severity === "MEDIUM"
                                      ? "warn"
                                      : ""
                                }`}
                              >
                                {alert.severity || "INFO"}
                              </span>
                            </div>

                            <div className="sentinel-alert-metrics">
                              <div>
                                <span>SOLANA</span>
                                <strong>{formatMoney(alert.solanaPriceUsd)}</strong>
                              </div>
                              <div>
                                <span>SPREAD</span>
                                <strong>{formatPct(alert.deviationPct)}</strong>
                              </div>
                              <div>
                                <span>RESERVE</span>
                                <strong>{formatCompactUsd(alert.liquidityUsd)}</strong>
                              </div>
                            </div>

                            <p className="agent-prose">{alert.whyItDiverged}</p>

                            {alert.guardrail && (
                              <div className="sentinel-guardrail">
                                <strong>Guardrail:</strong> {alert.guardrail}
                              </div>
                            )}

                            {(alert.topPool || alert.citation) && (
                              <span className="agent-citation">
                                {[alert.topPool, alert.citation]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                  <div className="agent-export-bar">
                    <button
                      type="button"
                      className="agent-secondary-btn"
                      onClick={() =>
                        handleCopyMarkdown(
                          sentinelResult,
                          "Peg-Spread Sentinel",
                          "sentinel-md"
                        )
                      }
                    >
                      {copiedKey === "sentinel-md" ? (
                        <Check size={13} />
                      ) : (
                        <Copy size={13} />
                      )}
                      {copiedKey === "sentinel-md"
                        ? "Copied Memo"
                        : "Copy Markdown Report"}
                    </button>
                    <button
                      type="button"
                      className="agent-secondary-btn"
                      onClick={() =>
                        handleDownloadTrace(
                          sentinelResult,
                          "stockflow-sentinel-trace.json"
                        )
                      }
                    >
                      <Download size={13} />
                      Download Trace JSON
                    </button>
                  </div>

                  <AgentToolTrace
                    toolTrace={sentinelResult.toolTrace}
                    durationMs={sentinelResult.durationMs}
                    model={sentinelResult.model}
                    toolCallCount={sentinelResult.toolCallCount}
                    defaultExpanded={true}
                  />
                </div>
              )}
            </section>
          )}

          {/* TAB 3: WALLET-AWARE REBALANCER */}
          {activeTab === "rebalance" && (
            <section className="agent-panel">
              <div className="agent-panel-head">
                <div>
                  <span className="section-label">CONSTRAINT-ENFORCED PLANNING</span>
                  <h2>Wallet-Aware Rebalance Agent</h2>
                  <p>
                    Reads your connected Phantom xStock positions, enforces natural-language liquidity & peg-spread guardrails via live CoinGecko tools, and verifies BUY legs with Jupiter quotes.
                  </p>
                </div>
              </div>

              <div className="wallet-holdings-strip">
                <span className="rebalance-field-label" style={{ margin: 0 }}>
                  {demoWalletActive ? "DEMO WALLET:" : "CONNECTED HOLDINGS:"}
                </span>

                {demoWalletActive ? (
                  <>
                    <span className="holding-chip">
                      Sample xStock Portfolio · Total:{" "}
                      {formatMoney(effectiveHoldingsTotal)} (+{" "}
                      {formatMoney(effectiveUsdcBalance)} USDC)
                    </span>
                    <button
                      type="button"
                      className="agent-secondary-btn"
                      onClick={() => setDemoWalletActive(false)}
                    >
                      Clear Demo Wallet
                    </button>
                  </>
                ) : !connected || !address ? (
                  <>
                    <button
                      type="button"
                      className="agent-secondary-btn"
                      onClick={onConnect}
                      disabled={connecting}
                    >
                      <Wallet size={13} />
                      {connecting ? "Connecting..." : "Connect Phantom"}
                    </button>

                    <button
                      type="button"
                      className="agent-primary-btn"
                      onClick={() => {
                        setDemoWalletActive(true);
                        setBudgetUsd("1250");
                      }}
                    >
                      <Sparkles size={13} />
                      Load Sample xStock Wallet
                    </button>
                  </>
                ) : holdingsLoading ? (
                  <span style={{ color: "#809087", fontSize: "12px" }}>
                    Loading wallet xStocks...
                  </span>
                ) : holdings.length === 0 ? (
                  <>
                    <span style={{ color: "#809087", fontSize: "12px" }}>
                      {formatWallet(address)} · No existing xStock positions (
                      {formatMoney(effectiveUsdcBalance)} USDC)
                    </span>
                    <button
                      type="button"
                      className="agent-primary-btn"
                      onClick={() => {
                        setDemoWalletActive(true);
                        setBudgetUsd("1250");
                      }}
                    >
                      <Sparkles size={13} />
                      Load Sample xStock Wallet
                    </button>
                  </>
                ) : (
                  <>
                    <span className="holding-chip">
                      {formatWallet(address)} · Total:{" "}
                      {formatMoney(effectiveHoldingsTotal)}
                      {effectiveUsdcBalance > 0
                        ? ` · ${formatMoney(effectiveUsdcBalance)} USDC`
                        : ""}
                    </span>
                    <button
                      type="button"
                      className="agent-secondary-btn"
                      onClick={refreshHoldings}
                    >
                      <RefreshCw size={12} />
                      Refresh
                    </button>
                    <button
                      type="button"
                      className="agent-secondary-btn"
                      onClick={() => setDemoWalletActive(true)}
                    >
                      Try Sample Wallet
                    </button>
                  </>
                )}
              </div>

              {effectiveHoldings.length > 0 && (
                <div className="sentinel-table-wrap">
                  <table className="sentinel-table">
                    <thead>
                      <tr>
                        <th>WALLET HOLDING</th>
                        <th>BALANCE</th>
                        <th>SOLANA PRICE</th>
                        <th>PEG SPREAD</th>
                        <th>CURRENT WEIGHT</th>
                        <th>VALUE (USD)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {effectiveHoldings.map((h) => {
                        const weightPct =
                          effectiveHoldingsTotal > 0
                            ? (Number(h.value || 0) / effectiveHoldingsTotal) * 100
                            : 0;
                        return (
                          <tr key={h.mint || h.symbol}>
                            <td>
                              <strong>{h.symbol}</strong>{" "}
                              <span style={{ color: "#68766e" }}>{h.name}</span>
                            </td>
                            <td>{Number(h.amount || 0).toFixed(4)}</td>
                            <td>{formatMoney(h.price)}</td>
                            <td
                              className={
                                h.priceDeviation == null
                                  ? ""
                                  : Number(h.priceDeviation) >= 0
                                    ? "positive"
                                    : "negative"
                              }
                            >
                              {formatPct(h.priceDeviation)}
                            </td>
                            <td>{weightPct.toFixed(1)}%</td>
                            <td>
                              <strong>{formatMoney(h.value)}</strong>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="rebalance-form-grid">
                <div>
                  <label className="rebalance-field-label" htmlFor="agent-budget">
                    NEW USDC BUDGET ($)
                  </label>
                  <input
                    id="agent-budget"
                    type="number"
                    min="1"
                    className="agent-input"
                    style={{ width: "100%", marginBottom: "10px" }}
                    value={budgetUsd}
                    onChange={(e) => setBudgetUsd(e.target.value)}
                  />

                  <label className="rebalance-field-label" htmlFor="agent-risk">
                    RISK PROFILE
                  </label>
                  <select
                    id="agent-risk"
                    className="agent-select"
                    style={{ width: "100%" }}
                    value={riskProfile}
                    onChange={(e) => setRiskProfile(e.target.value)}
                  >
                    <option value="conservative">Conservative</option>
                    <option value="balanced">Balanced</option>
                    <option value="aggressive">Aggressive</option>
                  </select>
                </div>

                <div>
                  <label
                    className="rebalance-field-label"
                    htmlFor="agent-constraints"
                  >
                    NATURAL-LANGUAGE AGENT GUARDRAILS
                  </label>
                  <textarea
                    id="agent-constraints"
                    className="agent-textarea"
                    value={constraints}
                    onChange={(e) => setConstraints(e.target.value)}
                  />
                  <div style={{ marginTop: "10px", display: "flex", gap: "10px" }}>
                    <button
                      type="button"
                      className="agent-primary-btn"
                      onClick={handleRunRebalance}
                      disabled={rebalanceLoading || !budgetUsd || Number(budgetUsd) <= 0}
                    >
                      <Scale size={14} className={rebalanceLoading ? "spin" : ""} />
                      {rebalanceLoading
                        ? "Evaluating pools & Jupiter quotes..."
                        : "Propose Grounded Rebalance"}
                    </button>
                  </div>
                </div>
              </div>

              {rebalanceError && (
                <div className="agent-error-box">
                  <AlertTriangle size={16} />
                  <span>{rebalanceError}</span>
                </div>
              )}

              {rebalanceLoading && (
                <AgentLiveStream
                  status={rebalanceStream.status}
                  steps={rebalanceStream.steps}
                  title="LIVE REBALANCER & JUPITER QUOTE STREAM"
                />
              )}

              {rebalanceResult && !rebalanceLoading && rebalanceOut && (
                <div className="agent-memo">
                  <div className="agent-kpi-strip">
                    <div className="agent-kpi">
                      <span>TARGET PORTFOLIO</span>
                      <strong>{formatMoney(rebalanceOut.totalInvestment)}</strong>
                    </div>
                    <div className="agent-kpi">
                      <span>AI SCORE</span>
                      <strong>{rebalanceOut.aiScore ?? "—"}/100</strong>
                    </div>
                    <div className="agent-kpi">
                      <span>DIVERSIFICATION</span>
                      <strong>{rebalanceOut.diversificationScore ?? "—"}/100</strong>
                    </div>
                    <div className="agent-kpi">
                      <span>CONFIDENCE</span>
                      <strong>{rebalanceOut.confidence ?? "—"}%</strong>
                    </div>
                  </div>

                  {rebalanceOut.summary && (
                    <p className="agent-prose">{rebalanceOut.summary}</p>
                  )}

                  {Array.isArray(rebalanceOut.guardrailSkips) &&
                    rebalanceOut.guardrailSkips.length > 0 && (
                      <div className="rebalance-skips">
                        <h4>GUARDRAIL EXCLUSIONS (AUTO-SKIPPED)</h4>
                        <ul>
                          {rebalanceOut.guardrailSkips.map((skip, idx) => (
                            <li key={idx}>
                              <strong>{skip.symbol}:</strong> {skip.reason}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                  {Array.isArray(rebalanceOut.allocations) &&
                    rebalanceOut.allocations.length > 0 && (
                      <div className="sentinel-table-wrap">
                        <table className="sentinel-table">
                          <thead>
                            <tr>
                              <th>ACTION</th>
                              <th>ASSET</th>
                              <th>WEIGHT SHIFT</th>
                              <th>TARGET / DELTA USD</th>
                              <th>SPREAD / RESERVE</th>
                              <th>JUPITER QUOTE</th>
                              <th>RATIONALE</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rebalanceOut.allocations.map((leg) => {
                              const currentHolding = effectiveHoldings.find(
                                (h) => h.symbol === leg.symbol
                              );
                              const currentUsd = Number(
                                leg.currentUsd ?? currentHolding?.value ?? 0
                              );
                              const currentPct =
                                effectiveHoldingsTotal > 0
                                  ? (currentUsd / effectiveHoldingsTotal) * 100
                                  : 0;
                              const targetPct = Number(leg.percentage || 0);
                              const deltaUsd =
                                leg.deltaUsd != null
                                  ? Number(leg.deltaUsd)
                                  : Number(leg.amount || 0) - currentUsd;

                              return (
                                <tr key={leg.symbol}>
                                  <td>
                                    <span
                                      className={`action-tag ${String(
                                        leg.action || "BUY"
                                      ).toLowerCase()}`}
                                    >
                                      {leg.action || "BUY"}
                                    </span>
                                  </td>
                                  <td>
                                    <strong>{leg.symbol}</strong>
                                  </td>
                                  <td>
                                    {effectiveHoldingsTotal > 0 ? (
                                      <span>
                                        {currentPct.toFixed(0)}% →{" "}
                                        <strong>{targetPct.toFixed(0)}%</strong>
                                      </span>
                                    ) : (
                                      <strong>{targetPct.toFixed(0)}%</strong>
                                    )}
                                  </td>
                                  <td>
                                    <div>{formatMoney(leg.amount)}</div>
                                    <small
                                      className={
                                        deltaUsd >= 0 ? "positive" : "negative"
                                      }
                                    >
                                      {deltaUsd >= 0 ? "+" : ""}
                                      {formatMoney(deltaUsd)}
                                    </small>
                                  </td>
                                  <td>
                                    {leg.pegDeviationPct != null
                                      ? formatPct(leg.pegDeviationPct)
                                      : "—"}{" "}
                                    / {formatCompactUsd(leg.poolLiquidityUsd)}
                                  </td>
                                  <td>
                                    {leg.jupiterQuoteVerified
                                      ? leg.estimatedTokens != null
                                        ? `Verified (~${Number(
                                            leg.estimatedTokens
                                          ).toFixed(4)})`
                                        : "Verified"
                                      : "Not quoted"}
                                  </td>
                                  <td style={{ maxWidth: "340px", lineHeight: 1.45 }}>
                                    {leg.reason}
                                    {leg.citation && (
                                      <span className="agent-citation">
                                        {leg.citation}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                      flexWrap: "wrap",
                    }}
                  >
                    <span style={{ color: "#728078", fontSize: "12px" }}>
                      Quote-only rebalance plan. Test Phantom wallet signing safely on Solana Devnet.
                    </span>
                    <button
                      type="button"
                      className="agent-primary-btn"
                      onClick={() => setShowDevnetModal(true)}
                    >
                      Open Devnet Signing Test
                      <ChevronRight size={14} />
                    </button>
                  </div>

                  <div className="agent-export-bar">
                    <button
                      type="button"
                      className="agent-secondary-btn"
                      onClick={() =>
                        handleCopyMarkdown(
                          rebalanceResult,
                          "Wallet-Aware Rebalance",
                          "rebalance-md"
                        )
                      }
                    >
                      {copiedKey === "rebalance-md" ? (
                        <Check size={13} />
                      ) : (
                        <Copy size={13} />
                      )}
                      {copiedKey === "rebalance-md"
                        ? "Copied Plan"
                        : "Copy Markdown Plan"}
                    </button>
                    <button
                      type="button"
                      className="agent-secondary-btn"
                      onClick={() =>
                        handleDownloadTrace(
                          rebalanceResult,
                          "stockflow-rebalance-trace.json"
                        )
                      }
                    >
                      <Download size={13} />
                      Download Trace JSON
                    </button>
                  </div>

                  <AgentToolTrace
                    toolTrace={rebalanceResult.toolTrace}
                    durationMs={rebalanceResult.durationMs}
                    model={rebalanceResult.model}
                    toolCallCount={rebalanceResult.toolCallCount}
                    defaultExpanded={true}
                  />
                </div>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
