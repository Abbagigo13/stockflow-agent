import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  ChevronRight,
  Copy,
  ExternalLink,
  RefreshCw,
  Sparkles,
  Wallet,
  LogOut,
} from "lucide-react";

import StockChart from "../components/terminal/StockChart";
import PortfolioCard from "../components/terminal/PortfolioCard";
import AgentToolTrace from "../components/terminal/AgentToolTrace";
import AgentLiveStream from "../components/terminal/AgentLiveStream";
import Loading from "../components/ui/Loading";

import { useStock } from "../hooks/useStock";
import { useWallet } from "../hooks/useWallet";
import { usePortfolio } from "../hooks/usePortfolio";
import { analyzeStock } from "../lib/ai";
import { fetchPoolDetails } from "../lib/market";
import { runAgent } from "../lib/agent";

import "./Stock.css";
import "./Agent.css";

export default function Stock({
  symbol = "NVDAx",
  onBack,
  onOpenAgent,
}) {
  const {
    stock,
    loading,
    refreshing,
    error,
    lastUpdated,
  } = useStock(symbol);

  const {
    address,
    connected,
    connecting,
    error: walletError,
    connectWallet,
    disconnectWallet,
  } = useWallet();

  const {
    holdings,
    totalValue,
    loading: portfolioLoading,
    refreshing: portfolioRefreshing,
    error: portfolioError,
    refresh: refreshPortfolio,
  } = usePortfolio(address);

  const [agentAudit, setAgentAudit] = useState(null);
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentError, setAgentError] = useState("");
  const [agentStream, setAgentStream] = useState({ status: "", steps: [] });
  const [poolsData, setPoolsData] = useState(null);
  const [poolsLoading, setPoolsLoading] = useState(false);
  const [poolsError, setPoolsError] = useState("");

  function handleAgentStreamEvent(ev) {
    if (!ev) return;
    if (ev.type === "status") {
      setAgentStream((prev) => ({
        ...prev,
        status: ev.data?.message || prev.status,
      }));
    } else if (ev.type === "tool_start") {
      setAgentStream((prev) => ({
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
      setAgentStream((prev) => ({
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

  useEffect(() => {
    let cancelled = false;
    setAgentAudit(null);
    setAgentError("");
    setAgentStream({
      status: `Connecting to CoinGecko Pro tools for ${symbol}...`,
      steps: [],
    });
    setAgentLoading(true);

    runAgent({
      mode: "research",
      symbol,
      onEvent: (ev) => {
        if (!cancelled) handleAgentStreamEvent(ev);
      },
    })
      .then((res) => {
        if (!cancelled) {
          setAgentAudit(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAgentError(
            err?.message || "Failed to run CoinGecko agent audit."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setAgentLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [symbol]);

  const stockMint = stock?.solana?.address || "";

  useEffect(() => {
    if (!stockMint) {
      setPoolsData(null);
      return;
    }

    let cancelled = false;
    setPoolsLoading(true);
    setPoolsError("");

    fetchPoolDetails(stockMint)
      .then((data) => {
        if (!cancelled) {
          setPoolsData(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPoolsError(err?.message || "Unable to fetch Solana pool reserves.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPoolsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [stockMint]);

  async function handleRunAgentAudit() {
    try {
      setAgentLoading(true);
      setAgentError("");
      setAgentStream({
        status: `Connecting to CoinGecko Pro tools for ${symbol}...`,
        steps: [],
      });
      const res = await runAgent({
        mode: "research",
        symbol,
        force: true,
        onEvent: handleAgentStreamEvent,
      });
      setAgentAudit(res);
    } catch (err) {
      setAgentError(err?.message || "Failed to run CoinGecko agent audit.");
    } finally {
      setAgentLoading(false);
    }
  }

  const analysis = useMemo(
    () => analyzeStock(stock),
    [stock]
  );

  const formatPrice = (value) => {
    if (
      value == null ||
      !Number.isFinite(Number(value))
    ) {
      return "—";
    }

    return `$${Number(value).toLocaleString(
      "en-US",
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    )}`;
  };

  const formatLiquidity = (value) => {
    if (value == null) return "—";

    const number = Number(value);

    if (number >= 1_000_000) {
      return `$${(number / 1_000_000).toFixed(2)}M`;
    }

    if (number >= 1_000) {
      return `$${(number / 1_000).toFixed(1)}K`;
    }

    return `$${number.toFixed(2)}`;
  };

  const formatPercent = (value) => {
    if (value == null) return "—";

    const number = Number(value);

    return `${number >= 0 ? "+" : ""}${number.toFixed(2)}%`;
  };

  const copyAddress = async () => {
    if (!stock?.solana?.address) return;

    try {
      await navigator.clipboard.writeText(
        stock.solana.address
      );
    } catch {
      // Clipboard may be unavailable.
    }
  };

  const copyWalletAddress = async () => {
    if (!address) return;

    try {
      await navigator.clipboard.writeText(address);
    } catch {
      // Clipboard may be unavailable.
    }
  };

  if (loading) {
    return (
      <main className="stock-page">
        <div className="stock-loading">
          <Loading text={`Loading ${symbol}...`} />
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="stock-page">
        <div className="stock-error">
          <div className="stock-error-code">
            ERROR
          </div>

          <h2>
            Unable to load {symbol}
          </h2>

          <p>{error}</p>

          {onBack && (
            <button
              className="stock-back-button"
              onClick={onBack}
            >
              <ArrowLeft size={16} />
              Back to Terminal
            </button>
          )}
        </div>
      </main>
    );
  }

  if (!stock) {
    return null;
  }

  const agentOut = agentAudit?.output || null;
  const score = agentOut?.score ?? analysis?.score ?? 0;
  const displaySentiment = String(
    agentOut?.sentiment || analysis?.sentiment || "NEUTRAL"
  ).toUpperCase();
  const displayRisk = String(
    agentOut?.risk || analysis?.risk || "MEDIUM"
  ).toUpperCase();
  const displayConfidence =
    agentOut?.confidence ?? analysis?.confidence ?? 0;

  return (
    <main className="stock-page">

      {/* TOP NAVIGATION */}
      <header className="stock-topbar">

        <button
          className="stock-back-button"
          onClick={onBack}
        >
          <ArrowLeft size={16} />
          Terminal
        </button>

        <div className="stock-topbar-right">

          {onOpenAgent && (
            <button
              type="button"
              className="stock-back-button"
              onClick={() => onOpenAgent(symbol)}
            >
              <Bot size={15} />
              Investigate in AI Agent
              <ChevronRight size={14} />
            </button>
          )}

          <div className="stock-live">
            <span className="stock-live-dot" />
            LIVE DATA
          </div>

          {refreshing && (
            <div className="stock-refreshing">
              <RefreshCw
                size={13}
                className="refresh-spin"
              />
              Updating
            </div>
          )}

          {lastUpdated && (
            <span className="stock-updated">
              Updated{" "}
              {lastUpdated.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}

        </div>

      </header>


      {/* STOCK HEADER */}
      <section className="stock-hero">

        <div className="stock-identity">

          <div className="stock-logo">
            {stock.logo ? (
              <img
                src={stock.logo}
                alt=""
              />
            ) : (
              stock.symbol
                ?.replace("x", "")
                .slice(0, 2)
            )}
          </div>

          <div>

            <div className="stock-symbol">
              {stock.symbol}
            </div>

            <h1>
              {stock.name}
            </h1>

            <div className="stock-meta">
              {stock.underlyingSymbol}
              <span>·</span>
              {stock.trading?.exchange ||
                "NASDAQ"}
              <span>·</span>
              Tokenized equity
            </div>

          </div>

        </div>

        <div className="stock-hero-price">

          <span className="label">
            ONCHAIN PRICE
          </span>

          <strong>
            {formatPrice(stock.price)}
          </strong>

          <span
            className={
              Number(stock.priceChange24h) >= 0
                ? "change positive"
                : "change negative"
            }
          >
            {formatPercent(
              stock.priceChange24h
            )}

            <small>24h</small>
          </span>

        </div>

      </section>


      {/* MARKET STATUS */}
      <section className="stock-status-row">

        <div className="status-box">
          <span>MARKET</span>

          <strong>
            {stock.trading?.openNow
              ? "OPEN"
              : "CLOSED"}
          </strong>
        </div>

        <div className="status-box">
          <span>REFERENCE</span>

          <strong>
            {formatPrice(
              stock.referencePrice
            )}
          </strong>
        </div>

        <div className="status-box">
          <span>DEVIATION</span>

          <strong
            className={
              Number(
                stock.priceDeviation || 0
              ) >= 0
                ? "positive"
                : "negative"
            }
          >
            {stock.priceDeviation == null
              ? "—"
              : `${
                  stock.priceDeviation >= 0
                    ? "+"
                    : ""
                }${Number(
                  stock.priceDeviation
                ).toFixed(2)}%`}
          </strong>
        </div>

        <div className="status-box">
          <span>LIQUIDITY</span>

          <strong>
            {formatLiquidity(
              stock.liquidity
            )}
          </strong>
        </div>

      </section>


      {/* MAIN CONTENT */}
      <section className="stock-main-grid">

        {/* LEFT */}
        <div className="stock-main-column">

          {/* CHART */}
          <div className="stock-card chart-card">

            <div className="stock-card-header">

              <div>
                <span className="section-label">
                  PRICE HISTORY
                </span>

                <h2>
                  {stock.symbol} on Solana
                </h2>
              </div>

              <div className="chart-live">
                <span />
                Streaming
              </div>

            </div>

            <StockChart stock={stock} />

          </div>


          {/* AI ANALYSIS */}
          <div className="stock-card">

            <div className="stock-card-header">

              <div>
                <span className="section-label">
                  {agentOut
                    ? "STOCKFLOW AI · GROUNDED COINGECKO AGENT"
                    : "STOCKFLOW AI · HEURISTIC BASELINE (LIVE AGENT LOADING)"}
                </span>

                <h2>
                  Market Analyst
                </h2>
              </div>

              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="agent-primary-btn"
                  onClick={handleRunAgentAudit}
                  disabled={agentLoading}
                >
                  <Sparkles size={13} className={agentLoading ? "spin" : ""} />
                  {agentLoading
                    ? "Querying CoinGecko..."
                    : agentAudit
                      ? "Re-run Live Audit"
                      : "Run Live CoinGecko Audit"}
                </button>

                {onOpenAgent && (
                  <button
                    type="button"
                    className="agent-secondary-btn"
                    onClick={() => onOpenAgent(symbol)}
                  >
                    <Bot size={13} />
                    AI Agent
                    <ChevronRight size={13} />
                  </button>
                )}
              </div>

            </div>

            {agentError && (
              <div className="agent-error-box" style={{ marginBottom: "14px" }}>
                <AlertTriangle size={15} />
                <span>{agentError}</span>
              </div>
            )}

            {agentLoading && (
              <div style={{ marginBottom: "14px" }}>
                <AgentLiveStream
                  status={agentStream.status}
                  steps={agentStream.steps}
                  title={`LIVE AGENT TOOL STREAM · ${symbol}`}
                />
              </div>
            )}

            <div className="ai-overview">

              <div className="ai-score">

                <div className="ai-score-ring">

                  <strong>
                    {score}
                  </strong>

                  <span>
                    /100
                  </span>

                </div>

              </div>

              <div className="ai-summary">

                <div className="ai-summary-row">
                  <span>
                    Sentiment
                  </span>

                  <strong
                    className={
                      displaySentiment === "BULLISH"
                        ? "positive"
                        : displaySentiment === "BEARISH"
                          ? "negative"
                          : ""
                    }
                  >
                    {displaySentiment}
                  </strong>
                </div>

                <div className="ai-summary-row">
                  <span>Risk</span>

                  <strong>
                    {displayRisk}
                  </strong>
                </div>

                <div className="ai-summary-row">
                  <span>
                    Confidence
                  </span>

                  <strong>
                    {displayConfidence}
                    %
                  </strong>
                </div>

              </div>

            </div>

            <div className="ai-observation">

              <span className="section-label">
                {agentOut
                  ? `LIVE AGENT MEMO · ${agentOut.verdict || "GROUNDED"}`
                  : "HEURISTIC BASELINE OBSERVATION"}
              </span>

              {agentOut?.headline && (
                <h3 style={{ margin: "6px 0 8px", fontSize: "16px" }}>
                  {agentOut.headline}
                </h3>
              )}

              <p>
                {agentOut?.summary || analysis?.summary}
              </p>

            </div>

            {(agentOut?.pegAssessment || agentOut?.liquidityAssessment) && (
              <div className="agent-two-col" style={{ marginBottom: "14px" }}>
                <div className="agent-subcard">
                  <h4>PEG ALIGNMENT</h4>
                  <p className="agent-prose">{agentOut.pegAssessment}</p>
                </div>
                <div className="agent-subcard">
                  <h4>SOLANA POOL LIQUIDITY</h4>
                  <p className="agent-prose">{agentOut.liquidityAssessment}</p>
                </div>
              </div>
            )}

            <div className="thesis-grid">

              <div className="thesis-card">

                <span className="thesis-title positive">
                  BULL CASE
                </span>

                <ul>
                  {(agentOut?.bullCase || analysis?.bullCase || []).map(
                    (item, index) => (
                      <li key={index}>
                        {typeof item === "string" ? item : item.point}
                        {item?.citation && (
                          <span className="agent-citation">{item.citation}</span>
                        )}
                      </li>
                    )
                  )}
                </ul>

              </div>

              <div className="thesis-card">

                <span className="thesis-title negative">
                  BEAR CASE
                </span>

                <ul>
                  {(agentOut?.bearCase || analysis?.bearCase || []).map(
                    (item, index) => (
                      <li key={index}>
                        {typeof item === "string" ? item : item.point}
                        {item?.citation && (
                          <span className="agent-citation">{item.citation}</span>
                        )}
                      </li>
                    )
                  )}
                </ul>

              </div>

            </div>

            <div className="risk-list">

              <span className="section-label">
                KEY RISKS
              </span>

              <div>
                {(agentOut?.risks || analysis?.risks || []).map(
                  (risk, index) => (
                    <span key={index}>
                      {risk}
                    </span>
                  )
                )}
              </div>

            </div>

            {agentAudit && (
              <AgentToolTrace
                toolTrace={agentAudit.toolTrace}
                durationMs={agentAudit.durationMs}
                model={agentAudit.model}
                toolCallCount={agentAudit.toolCallCount}
              />
            )}

            <div className="ai-disclaimer">
              StockFlow AI provides market
              analysis for informational
              purposes only. This is not
              financial advice.
            </div>

          </div>

          {/* TOP SOLANA DEX POOLS */}
          <div className="stock-card">
            <div className="stock-card-header">
              <div>
                <span className="section-label">
                  COINGECKO ONCHAIN POOLS
                </span>
                <h2>Solana DEX Pool Depth</h2>
              </div>
              <span className="stock-updated">
                {poolsData
                  ? `${poolsData.poolCount || 0} pools · ${formatLiquidity(
                      poolsData.totalReserveUsd
                    )} total reserve`
                  : poolsLoading
                    ? "Loading pools..."
                    : "Solana Mainnet"}
              </span>
            </div>

            {poolsError ? (
              <div className="agent-error-box">
                <AlertTriangle size={15} />
                <span>{poolsError}</span>
              </div>
            ) : poolsLoading ? (
              <p className="agent-prose">
                Querying CoinGecko Onchain Solana pools for {symbol}...
              </p>
            ) : Array.isArray(poolsData?.pools) && poolsData.pools.length > 0 ? (
              <div className="sentinel-table-wrap">
                <table className="sentinel-table">
                  <thead>
                    <tr>
                      <th>DEX</th>
                      <th>POOL</th>
                      <th>PRICE</th>
                      <th>24H VOL</th>
                      <th>RESERVE</th>
                      <th>SHARE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {poolsData.pools.slice(0, 6).map((pool, idx) => {
                      const sharePct =
                        poolsData.totalReserveUsd > 0
                          ? (Number(pool.reserveUsd || 0) /
                              poolsData.totalReserveUsd) *
                            100
                          : 0;
                      return (
                        <tr key={pool.poolAddress || `${pool.dex}-${idx}`}>
                          <td>
                            <strong>{pool.dex}</strong>
                          </td>
                          <td>{pool.name}</td>
                          <td>{formatPrice(pool.priceUsd)}</td>
                          <td>{formatLiquidity(pool.volume24hUsd)}</td>
                          <td>
                            <strong>{formatLiquidity(pool.reserveUsd)}</strong>
                          </td>
                          <td>{sharePct.toFixed(1)}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="agent-prose">
                No Solana DEX pools returned for this token yet.
              </p>
            )}
          </div>

        </div>


        {/* RIGHT SIDEBAR */}
        <aside className="stock-sidebar">

          {/* AI SCORE */}
          <div className="stock-card score-card">

            <span className="section-label">
              {agentOut ? "LIVE AGENT SCORE" : "HEURISTIC BASELINE SCORE"}
            </span>

            <div className="big-score">
              {score}
              <small>/100</small>
            </div>

            <div className="score-bar">
              <div
                style={{
                  width: `${score}%`,
                }}
              />
            </div>

            <p>
              Composite assessment of market
              health, price integrity and
              onchain liquidity.
            </p>

          </div>


          {/* MARKET HEALTH */}
          <div className="stock-card">

            <div className="stock-card-header">

              <div>
                <span className="section-label">
                  MARKET HEALTH
                </span>

                <h3>
                  Onchain integrity
                </h3>
              </div>

            </div>

            <HealthMetric
              label="Market Health"
              value={analysis?.marketHealth}
            />

            <HealthMetric
              label="Price Integrity"
              value={analysis?.priceIntegrity}
            />

            <HealthMetric
              label="Liquidity Health"
              value={analysis?.liquidityHealth}
            />

            <HealthMetric
              label="AI Confidence"
              value={analysis?.confidence}
            />

          </div>


          {/* ONCHAIN */}
          <div className="stock-card">

            <div className="stock-card-header">

              <div>
                <span className="section-label">
                  ONCHAIN
                </span>

                <h3>
                  Solana Asset
                </h3>
              </div>

              <div className="solana-pill">
                SOLANA
              </div>

            </div>

            <div className="onchain-detail">

              <span>
                Token Address
              </span>

              <div className="address-row">

                <code>
                  {stock.solana?.address}
                </code>

                <button
                  onClick={copyAddress}
                  title="Copy address"
                >
                  <Copy size={14} />
                </button>

              </div>

            </div>

            <div className="onchain-detail-row">

              <div>
                <span>
                  Atomic Swaps
                </span>

                <strong>
                  {stock.solana
                    ?.supportsAtomicSwaps
                    ? "Supported"
                    : "Unavailable"}
                </strong>
              </div>

              <div>
                <span>
                  Stablecoin
                </span>

                <strong>
                  {stock.solana
                    ?.stablecoins?.[0]
                    ?.symbol || "USDC"}
                </strong>
              </div>

            </div>

            <a
              className="solana-link"
              href={`https://solscan.io/token/${stock.solana?.address}`}
              target="_blank"
              rel="noreferrer"
            >
              View on Solscan
              <ExternalLink size={14} />
            </a>

          </div>


          {/* PORTFOLIO */}
          <PortfolioCard
            address={address}
            holdings={holdings}
            totalValue={totalValue}
            loading={portfolioLoading}
            refreshing={portfolioRefreshing}
            error={portfolioError}
            onRefresh={refreshPortfolio}
          />


          {/* WALLET */}
          <div className="stock-card wallet-card">

            <div className="stock-card-header">

              <div>
                <span className="section-label">
                  SOLANA WALLET
                </span>

                <h3>
                  Wallet connection
                </h3>
              </div>

              <div
                className={
                  connected
                    ? "wallet-status connected"
                    : "wallet-status"
                }
              >
                <span />
                {connected
                  ? "CONNECTED"
                  : "NOT CONNECTED"}
              </div>

            </div>

            {!connected || !address ? (
              <>

                <div className="wallet-icon">
                  <Wallet size={22} />
                </div>

                <p>
                  Connect your Solana wallet
                  to analyze your tokenized
                  stock positions.
                </p>

                {walletError && (
                  <div
                    style={{
                      marginTop: "10px",
                      padding: "10px",
                      borderRadius: "8px",
                      border:
                        "1px solid rgba(244,63,94,0.25)",
                      background:
                        "rgba(244,63,94,0.08)",
                      color: "#fb7185",
                      fontSize: "11px",
                      lineHeight: 1.5,
                    }}
                  >
                    {walletError}
                  </div>
                )}

                <button
                  className="connect-wallet-button"
                  onClick={connectWallet}
                  disabled={connecting}
                >
                  <Wallet size={15} />

                  {connecting
                    ? "Connecting..."
                    : "Connect Wallet"}
                </button>

              </>
            ) : (
              <>

                <div
                  className="wallet-connected-box"
                >

                  <div className="wallet-connected-icon">
                    <Wallet size={17} />
                  </div>

                  <div>
                    <span>
                      Connected wallet
                    </span>

                    <button
                      onClick={
                        copyWalletAddress
                      }
                      title="Copy wallet address"
                    >
                      <code>
                        {address.slice(0, 6)}
                        ...
                        {address.slice(-6)}
                      </code>

                      <Copy size={13} />
                    </button>
                  </div>

                </div>

                <button
                  className="disconnect-wallet-button"
                  onClick={disconnectWallet}
                >
                  <LogOut size={14} />
                  Disconnect Wallet
                </button>

              </>
            )}

          </div>

        </aside>

      </section>


      {/* DISCLAIMER */}
      <footer className="stock-footer">

        <span>
          StockFlow AI · Market intelligence
          for tokenized equities on Solana
        </span>

        <span>
          Informational purposes only · Not
          financial advice
        </span>

      </footer>

    </main>
  );
}


function HealthMetric({
  label,
  value = 0,
}) {
  const safeValue = Math.max(
    0,
    Math.min(
      100,
      Number(value) || 0
    )
  );

  return (
    <div className="health-metric">

      <div className="health-top">

        <span>
          {label}
        </span>

        <strong>
          {safeValue}%
        </strong>

      </div>

      <div className="health-bar">

        <div
          style={{
            width: `${safeValue}%`,
          }}
        />

      </div>

    </div>
  );
}