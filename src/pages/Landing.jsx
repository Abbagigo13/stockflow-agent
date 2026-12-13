import { useEffect, useState } from "react";
import {
  ArrowRight,
  Brain,
  ShieldCheck,
  Activity,
  Cpu,
  LineChart,
  Zap,
  TrendingUp,
  BarChart3,
  CheckCircle2,
  Bot,
} from "lucide-react";
import { motion } from "framer-motion";
import { getAllStocksData } from "../lib/market";

const TICKER_SYMBOLS = ["NVDAx", "AAPLx", "TSLAx", "SPYx"];

function formatPrice(value) {
  if (value == null || !Number.isFinite(Number(value)) || Number(value) <= 0) {
    return "—";
  }
  return `$${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCompactUsd(value) {
  if (value == null || !Number.isFinite(Number(value)) || Number(value) <= 0) {
    return "—";
  }
  const num = Number(value);
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `$${(num / 1_000).toFixed(1)}K`;
  return `$${num.toFixed(2)}`;
}

function formatPct(value) {
  if (value == null || !Number.isFinite(Number(value))) {
    return "—";
  }
  const num = Number(value);
  return `${num >= 0 ? "+" : ""}${num.toFixed(2)}%`;
}

export default function Landing({
  onNavigate,
  onLaunch,
  onOpenAgent,
  mobileOpen,
  setMobileOpen,
}) {
  const [stocksMap, setStocksMap] = useState({});
  const [loadingMarket, setLoadingMarket] = useState(true);

  useEffect(() => {
    let cancelled = false;

    getAllStocksData()
      .then((snapshot) => {
        if (!cancelled && snapshot?.stocks) {
          setStocksMap(snapshot.stocks);
        }
      })
      .catch(() => {
        // Keep graceful placeholders on transient network failure.
      })
      .finally(() => {
        if (!cancelled) setLoadingMarket(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const nvda = stocksMap.NVDAx || null;
  const totalReserves = Object.values(stocksMap).reduce(
    (sum, item) => sum + Number(item?.liquidity || 0),
    0
  );

  return (
    <main className="landing">
      {/* NAVBAR */}
      <nav className="navbar">
        <div className="brand">
          <div className="brand-mark">SF</div>
          <span>StockFlow</span>
        </div>

        <div className={`nav-links ${mobileOpen ? "open" : ""}`}>
          <button
            onClick={() =>
              onNavigate?.("docs", undefined, { section: "how-it-works" })
            }
          >
            How it works
          </button>

          <button onClick={() => onNavigate?.("docs", undefined, { section: "overview" })}>
            Docs
          </button>

          <button
            onClick={() =>
              document
                .getElementById("intelligence")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            Intelligence
          </button>

          <button
            onClick={() =>
              document
                .getElementById("onchain")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            Onchain
          </button>

          <button
            onClick={() =>
              document
                .getElementById("terminal")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            Terminal
          </button>

          <button
            className="nav-launch"
            onClick={onLaunch}
          >
            Launch Terminal
            <ArrowRight size={15} />
          </button>
        </div>

        <button
          className="mobile-menu"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Open menu"
        >
          ☰
        </button>
      </nav>

      {/* HERO */}
      <section className="hero">
        <div className="hero-grid" />

        <div className="hero-content">
          <div className="eyebrow">
            <span className="status-dot" />
            AI MARKET INTELLIGENCE · SOLANA · COINGECKO PRO
          </div>

          <motion.h1
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
          >
            Understand markets.
            <br />
            <span>Own them onchain.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.7,
              delay: 0.1,
            }}
          >
            StockFlow is a grounded AI agent and market terminal for
            tokenized equities on Solana. Monitor real-time DEX peg
            spreads, inspect Raydium/Orca pool liquidity, and build
            constraint-enforced rebalances powered by CoinGecko Pro.
          </motion.p>

          <motion.div
            className="hero-actions"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.7,
              delay: 0.2,
            }}
          >
            <button
              className="primary-button"
              onClick={onLaunch}
            >
              Launch Terminal
              <ArrowRight size={17} />
            </button>

            <button
              className="secondary-button"
              onClick={onOpenAgent || onLaunch}
            >
              <Bot size={16} />
              Open AI Agent
            </button>
          </motion.div>

          <div className="hero-proof">
            <div>
              <strong>24/7</strong>
              <span>Onchain markets</span>
            </div>

            <div>
              <strong>CoinGecko</strong>
              <span>Grounded agent tools</span>
            </div>

            <div>
              <strong>Solana</strong>
              <span>Live DEX liquidity</span>
            </div>
          </div>
        </div>

        {/* MARKET ORB */}
        <div className="hero-orb">
          <div className="orb-ring ring-one" />
          <div className="orb-ring ring-two" />

          <div className="orb-core">
            <div className="orb-dot" />
          </div>

          <div className="floating-data data-one">
            <span>NVDAx</span>
            <strong>
              {loadingMarket ? "Loading..." : formatPrice(nvda?.price)}
            </strong>
          </div>

          <div className="floating-data data-two">
            <span>SOLANA RESERVES</span>
            <strong>
              {loadingMarket
                ? "Loading..."
                : formatCompactUsd(totalReserves || nvda?.liquidity)}
            </strong>
          </div>

          <div className="floating-data data-three">
            <span>NVDAx PEG GAP</span>
            <strong>
              {loadingMarket ? "—" : formatPct(nvda?.priceDeviation)}
            </strong>
          </div>
        </div>
      </section>

      {/* MARKET TICKER */}
      <section className="ticker-strip">
        {TICKER_SYMBOLS.map((sym) => {
          const item = stocksMap[sym];
          const chg = Number(item?.priceChange24h || 0);

          return (
            <div className="ticker-item" key={sym}>
              <span>{sym}</span>
              <strong>
                {loadingMarket ? "—" : formatPrice(item?.price)}
              </strong>
              <em
                className={
                  item?.priceChange24h == null
                    ? ""
                    : chg >= 0
                      ? "positive"
                      : "negative"
                }
              >
                {loadingMarket ? "…" : formatPct(item?.priceChange24h)}
              </em>
            </div>
          );
        })}
      </section>

      {/* INTELLIGENCE */}
      <section
        id="intelligence"
        className="feature-section"
      >
        <div className="section-heading">
          <span className="section-label">
            MARKET INTELLIGENCE
          </span>

          <h2>
            A smarter way to read
            <br />
            <span>tokenized markets.</span>
          </h2>

          <p>
            StockFlow combines live CoinGecko Pro RWA telemetry,
            tool-calling AI research, and Solana DEX liquidity signals
            into one transparent terminal.
          </p>
        </div>

        <div className="feature-grid">
          <FeatureCard
            number="01"
            title="Grounded AI Agent"
            icon={Brain}
            description="Every price, spread, and pool figure is fetched live via CoinGecko Pro tool calls with inspectable execution traces."
          />

          <FeatureCard
            number="02"
            title="Peg-Spread Sentinel"
            icon={ShieldCheck}
            description="Compare Solana DEX prices against reference equities, detect anomalies, and diagnose why divergences happened."
          />

          <FeatureCard
            number="03"
            title="Onchain Liquidity"
            icon={Activity}
            description="Inspect Raydium, Orca, and Meteora pool reserves around tokenized equities directly on Solana."
          />

          <FeatureCard
            number="04"
            title="Wallet-Aware Rebalancer"
            icon={Cpu}
            description="Factor in connected Phantom holdings, enforce natural-language spread/liquidity guardrails, and verify Jupiter quotes."
          />

          <FeatureCard
            number="05"
            title="Real-Time Data"
            icon={LineChart}
            description="Monitor live tokenized-equity pricing and 1H/1D/1W/1M historical market charts."
          />

          <FeatureCard
            number="06"
            title="Safe Devnet Execution"
            icon={Zap}
            description="Test Phantom wallet signing end-to-end on Solana Devnet with mainnet execution safely disabled."
          />
        </div>
      </section>

      {/* ONCHAIN SECTION */}
      <section
        id="onchain"
        className="feature-section"
      >
        <div className="section-heading">
          <span className="section-label">
            BUILT ON SOLANA
          </span>

          <h2>
            Intelligence meets
            <br />
            <span>onchain ownership.</span>
          </h2>

          <p>
            StockFlow connects financial intelligence
            with the tokenized assets and liquidity that
            exist onchain.
          </p>
        </div>

        <div className="feature-grid">
          <FeatureCard
            number="01"
            title="Onchain Price"
            icon={TrendingUp}
            description="Track the current market price of tokenized equities through Solana liquidity."
          />

          <FeatureCard
            number="02"
            title="Reference Price"
            icon={BarChart3}
            description="Compare tokenized asset pricing against the underlying reference market."
          />

          <FeatureCard
            number="03"
            title="Price Integrity"
            icon={CheckCircle2}
            description="Measure how closely onchain prices align with their reference markets."
          />
        </div>
      </section>

      {/* TERMINAL PREVIEW / CTA */}
      <section
        id="terminal"
        className="cta-section"
      >
        <div>
          <span className="section-label">
            STOCKFLOW TERMINAL
          </span>

          <h2>
            Your market desk,
            <br />
            reimagined.
          </h2>

          <p>
            Analyze tokenized stocks, inspect onchain
            liquidity and let StockFlow AI turn market
            data into actionable intelligence.
          </p>
        </div>

        <button
          className="primary-button"
          onClick={onLaunch}
        >
          Enter Terminal
          <ArrowRight size={17} />
        </button>
      </section>

      {/* FOOTER */}
      <footer>
        <div className="brand">
          <div className="brand-mark">SF</div>
          <span>StockFlow</span>
        </div>

        <span>
          Market data powered by CoinGecko Pro API.
        </span>

        <span>
          Built on Solana · 2026
        </span>
      </footer>
    </main>
  );
}

function FeatureCard({
  number,
  title,
  description,
  icon: Icon,
}) {
  return (
    <motion.div
      className="feature-card"
      whileHover={{ y: -5 }}
      transition={{ duration: 0.2 }}
    >
      <span
        style={{
          color: "#4aff9e",
          fontSize: "10px",
          fontWeight: 700,
          letterSpacing: "0.12em",
        }}
      >
        {number}
      </span>

      <div className="feature-icon">
        {Icon ? <Icon size={20} color="#4aff9e" /> : <span />}
      </div>

      <h3>{title}</h3>

      <p>{description}</p>

      <div className="card-arrow">
        <ArrowRight size={16} />
      </div>
    </motion.div>
  );
}