import { useEffect, useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "how-it-works", label: "How it works" },
  { id: "coingecko-api", label: "How CoinGecko API is used" },
  { id: "solana-onchain", label: "How Solana is used" },
  { id: "ai-agent", label: "Tool-calling AI agent" },
  { id: "security", label: "Security & Devnet safety" },
  { id: "quick-start", label: "Quick start" },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Real-Time Market Ingestion",
    description:
      "Server-side proxy routes (/api/rwa-markets, /api/price-history, /api/pool-details) query CoinGecko Pro API for composite RWA prices, equity reference benchmarks, and Solana DEX pool reserves across 20 tracked xStocks with a 30-second server cache.",
  },
  {
    step: "02",
    title: "Grounded AI Tool Execution",
    description:
      "When you ask for market research, peg-spread diagnostics, or portfolio rebalancing, the AI agent runs a multi-turn tool-calling loop over SSE, invoking live CoinGecko Pro and Jupiter quote tools before generating its memo.",
  },
  {
    step: "03",
    title: "Wallet-Aware Rebalancing & Devnet Proof",
    description:
      "Connect Phantom (or load a sample xStock wallet) to read live SPL and Token-2022 balances, inspect Raydium/Orca/Meteora liquidity depth, verify Jupiter swap quotes, and run safe non-custodial Devnet signing checks.",
  },
];

const AGENT_TOOLS = [
  {
    name: "get_rwa_markets",
    source: "CoinGecko Pro · /rwas/markets",
    purpose:
      "Lists live prices, 24h changes, market caps, volumes, and peg deviations across all 20 tracked tokenized equities and ETFs.",
  },
  {
    name: "get_rwa_asset_details",
    source: "CoinGecko Pro · /rwas/{id}?tokens=true",
    purpose:
      "Resolves constituent token deployments across chains and extracts verified Solana SPL mint addresses.",
  },
  {
    name: "get_solana_pool_liquidity",
    source: "CoinGecko Pro · /onchain/simple/networks/solana/token_price/{addresses}",
    purpose:
      "Retrieves real-time onchain DEX pricing and total reserve depth (USD) across Raydium, Orca, and Meteora.",
  },
  {
    name: "get_price_history",
    source: "CoinGecko Pro · /rwas/{id}/market_chart",
    purpose:
      "Fetches historical series for 1H, 1D, 1W, and 1M windows to compute volatility and trend context.",
  },
  {
    name: "get_jupiter_quote",
    source: "Jupiter Quote API · /api/jupiter-quote",
    purpose:
      "Computes live swap routes, expected output amounts, and price impact estimates for rebalance proposals.",
  },
];

export default function Docs({ onNavigate, onLaunch, initialSection = "overview" }) {
  const [activeId, setActiveId] = useState(initialSection);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setActiveId(initialSection || "overview");
    if (initialSection && initialSection !== "overview") {
      const frame = requestAnimationFrame(() => {
        const el = document.getElementById(initialSection);
        if (el) {
          el.scrollIntoView({ behavior: "smooth" });
        }
      });
      return () => cancelAnimationFrame(frame);
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [initialSection]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-96px 0px -65% 0px", threshold: 0.05 }
    );

    SECTIONS.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  function scrollToSection(id) {
    setActiveId(id);
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  }

  return (
    <div className="min-h-screen bg-[#050706] text-[#eef3f0] font-sans antialiased">
      {/* TOP NAVIGATION */}
      <header className="sticky top-0 z-30 border-b border-[#171d19] bg-[#050706]/90 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between px-6">
          <button
            type="button"
            onClick={() => onNavigate?.("landing")}
            className="flex items-center gap-2.5 border-0 bg-transparent p-0 text-left text-[#f4f7f6]"
          >
            <div className="grid h-8 w-8 place-items-center rounded-[9px] border border-[#35ff92]/35 bg-[#2bff8c]/10 font-['Space_Grotesk'] text-sm font-bold text-[#43ff9b] shadow-[0_0_20px_rgba(43,255,140,0.12)]">
              SF
            </div>
            <span className="font-['Space_Grotesk'] text-lg font-bold tracking-tight">
              StockFlow
            </span>
          </button>

          <nav className="hidden items-center gap-7 text-sm font-medium md:flex">
            <button
              type="button"
              onClick={() => scrollToSection("how-it-works")}
              className="border-0 bg-transparent text-[#87918d] transition-colors hover:text-white"
            >
              How it works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("overview")}
              className="border-0 bg-transparent font-semibold text-[#43ff9b]"
            >
              Docs
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.("agent")}
              className="border-0 bg-transparent text-[#87918d] transition-colors hover:text-white"
            >
              AI Agent
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.("onchain")}
              className="border-0 bg-transparent text-[#87918d] transition-colors hover:text-white"
            >
              Onchain
            </button>
            <button
              type="button"
              onClick={onLaunch}
              className="flex items-center gap-2 rounded-lg bg-[#42ff9b] px-4 py-2 text-[13px] font-bold text-[#050706] transition-opacity hover:opacity-90"
            >
              Launch Terminal
              <ArrowRight size={15} />
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="grid h-9 w-9 place-items-center rounded-lg border border-[#1d2621] bg-[#0a0f0c] text-[#dce5e0] md:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[#171d19] bg-[#080c0a] px-6 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm">
              <button
                type="button"
                onClick={() => scrollToSection("how-it-works")}
                className="border-0 bg-transparent py-1 text-left text-[#a6b3ac] hover:text-white"
              >
                How it works
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.("agent")}
                className="border-0 bg-transparent py-1 text-left text-[#a6b3ac] hover:text-white"
              >
                AI Agent
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.("onchain")}
                className="border-0 bg-transparent py-1 text-left text-[#a6b3ac] hover:text-white"
              >
                Onchain
              </button>
              <button
                type="button"
                onClick={onLaunch}
                className="mt-1 flex items-center justify-center gap-2 rounded-lg bg-[#42ff9b] px-4 py-2.5 font-bold text-[#050706]"
              >
                Launch Terminal
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* BODY LAYOUT */}
      <div className="mx-auto flex max-w-[1200px] gap-12 px-6 py-12 lg:py-16">
        {/* LEFT TABLE OF CONTENTS */}
        <aside className="hidden w-56 shrink-0 md:block">
          <div className="sticky top-28">
            <div className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em] text-[#5e6b64]">
              On this page
            </div>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {SECTIONS.map((section) => {
                const isActive = activeId === section.id;
                return (
                  <li key={section.id}>
                    <button
                      type="button"
                      onClick={() => scrollToSection(section.id)}
                      className={`w-full rounded-md border-0 px-3 py-2 text-left text-[13.5px] leading-snug transition-colors ${
                        isActive
                          ? "bg-[#101713] font-medium text-[#eef3f0] shadow-[inset_2px_0_0_#43ff9b]"
                          : "bg-transparent text-[#7d8a83] hover:bg-[#0b100d] hover:text-[#d5e0da]"
                      }`}
                    >
                      {section.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        {/* MAIN DOCUMENTATION PROSE */}
        <main className="min-w-0 max-w-[760px] flex-1">
          {/* DOCS HEADER */}
          <div className="border-b border-[#171d19] pb-9">
            <div className="mb-3 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#43ff9b]">
              [ DOCS ]
            </div>
            <h1 className="m-0 font-['Space_Grotesk'] text-3xl font-bold tracking-tight text-[#f4f7f6] sm:text-[44px] sm:leading-[1.1]">
              StockFlow, end to end.
            </h1>
            <p className="mt-4 max-w-[660px] text-base leading-relaxed text-[#8a9790] sm:text-[17px]">
              How tokenized equity pricing is ingested from CoinGecko Pro, verified against Solana DEX liquidity pools, and synthesized by our grounded tool-calling AI agent.
            </p>
          </div>

          {/* MOBILE TOC */}
          <div className="mt-6 flex flex-wrap gap-2 md:hidden">
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => scrollToSection(section.id)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                  activeId === section.id
                    ? "border-[#43ff9b]/40 bg-[#101813] text-[#43ff9b]"
                    : "border-[#1b241f] bg-[#0a0f0c] text-[#8d9a93]"
                }`}
              >
                {section.label}
              </button>
            ))}
          </div>

          <div className="mt-10 flex flex-col gap-14 text-[15px] leading-[1.75] text-[#b4c2ba]">
            {/* OVERVIEW */}
            <section id="overview" className="scroll-mt-24">
              <h2 className="m-0 mb-4 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[#f4f7f6]">
                Overview
              </h2>
              <p className="mb-4">
                StockFlow is a grounded AI agent and financial terminal built for tokenized equities (xStocks such as{" "}
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  NVDAx
                </code>
                ,{" "}
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  AAPLx
                </code>
                ,{" "}
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  TSLAx
                </code>
                , and{" "}
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  SPYx
                </code>
                ) on Solana. It monitors 20 major tokenized stocks and ETFs 24/7 across decentralized liquidity venues.
              </p>
              <p className="m-0">
                <strong className="font-semibold text-[#eef3f0]">
                  Zero mock numbers.
                </strong>{" "}
                Every price, 24h change, peg deviation, pool reserve figure, and swap quote displayed in the terminal or cited by the AI agent is fetched live from CoinGecko Pro, Solana RPC, and Jupiter APIs via server-side endpoints.
              </p>
            </section>

            {/* HOW IT WORKS */}
            <section id="how-it-works" className="scroll-mt-24">
              <h2 className="m-0 mb-4 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[#f4f7f6]">
                How it works
              </h2>
              <p className="mb-5">
                StockFlow separates market data ingestion, AI reasoning, and Solana transaction validation into three clean stages:
              </p>
              <div className="flex flex-col gap-3.5">
                {HOW_IT_WORKS_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="rounded-xl border border-[#18221c] bg-[#090e0b] p-5"
                  >
                    <div className="mb-1.5 flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-[#43ff9b]">
                        {item.step}
                      </span>
                      <h3 className="m-0 font-['Space_Grotesk'] text-base font-bold text-[#eef3f0]">
                        {item.title}
                      </h3>
                    </div>
                    <p className="m-0 text-sm leading-relaxed text-[#8d9b93]">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* COINGECKO API USAGE */}
            <section id="coingecko-api" className="scroll-mt-24">
              <h2 className="m-0 mb-4 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[#f4f7f6]">
                How CoinGecko API is used
              </h2>
              <p className="mb-5">
                All market intelligence routes through server-side proxies calling the{" "}
                <strong className="font-semibold text-[#eef3f0]">
                  CoinGecko Pro API
                </strong>{" "}
                (
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  pro-api.coingecko.com/api/v3
                </code>
                ), keeping API credentials strictly on the server:
              </p>
              <div className="overflow-hidden rounded-xl border border-[#18221c] bg-[#090e0b]">
                <div className="border-b border-[#151e19] p-4">
                  <div className="mb-1 font-mono text-xs font-semibold text-[#43ff9b]">
                    GET /rwas/markets
                  </div>
                  <p className="m-0 text-sm text-[#8d9b93]">
                    Fetches composite RWA prices, equity reference prices, market capitalizations, 24h changes, and volume metrics across the 20 tracked xStocks.
                  </p>
                </div>
                <div className="border-b border-[#151e19] p-4">
                  <div className="mb-1 font-mono text-xs font-semibold text-[#43ff9b]">
                    {"GET /rwas/{id}?tokens=true"}
                  </div>
                  <p className="m-0 text-sm text-[#8d9b93]">
                    Resolves constituent onchain deployments across networks and extracts Solana SPL mint addresses dynamically.
                  </p>
                </div>
                <div className="border-b border-[#151e19] p-4">
                  <div className="mb-1 font-mono text-xs font-semibold text-[#43ff9b]">
                    {"GET /onchain/simple/networks/solana/token_price/{addresses}"}
                  </div>
                  <p className="m-0 text-sm text-[#8d9b93]">
                    Retrieves live Solana DEX spot prices and total reserve liquidity (USD) across Raydium, Orca, and Meteora pools for peg-spread analysis.
                  </p>
                </div>
                <div className="p-4">
                  <div className="mb-1 font-mono text-xs font-semibold text-[#43ff9b]">
                    {"GET /rwas/{id}/market_chart"}
                  </div>
                  <p className="m-0 text-sm text-[#8d9b93]">
                    Supplies historical price series powering 1H, 1D, 1W, and 1M interactive terminal charts and technical return calculations.
                  </p>
                </div>
              </div>
            </section>

            {/* SOLANA INTEGRATION */}
            <section id="solana-onchain" className="scroll-mt-24">
              <h2 className="m-0 mb-4 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[#f4f7f6]">
                How Solana is used
              </h2>
              <p className="mb-4">
                Solana serves as the live settlement, wallet-inspection, and DEX liquidity layer:
              </p>
              <ul className="m-0 flex list-disc flex-col gap-3 pl-5 text-[#b4c2ba]">
                <li>
                  <strong className="font-semibold text-[#eef3f0]">
                    SPL & Token-2022 Portfolio Inspection:
                  </strong>{" "}
                  <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                    /api/wallet-holdings
                  </code>{" "}
                  queries Solana JSON-RPC (
                  <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                    getTokenAccountsByOwner
                  </code>
                  ) for connected Phantom addresses across both standard SPL and Token-2022 programs.
                </li>
                <li>
                  <strong className="font-semibold text-[#eef3f0]">
                    DEX Pool Liquidity & Spread Diagnostics:
                  </strong>{" "}
                  Maps each xStock mint address to its live onchain pool reserves so traders can compare Solana DEX execution price against traditional reference equities.
                </li>
                <li>
                  <strong className="font-semibold text-[#eef3f0]">
                    Jupiter Swap Quoting:
                  </strong>{" "}
                  Constructs real-time swap routes and price-impact previews via{" "}
                  <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                    /api/jupiter-quote
                  </code>{" "}
                  for portfolio rebalance allocations.
                </li>
              </ul>
            </section>

            {/* AI AGENT */}
            <section id="ai-agent" className="scroll-mt-24">
              <h2 className="m-0 mb-4 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[#f4f7f6]">
                Tool-calling AI agent
              </h2>
              <p className="mb-5">
                StockFlow’s agent (backed by{" "}
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  /api/agent
                </code>
                ) streams live execution over Server-Sent Events (SSE) and exposes an inspectable{" "}
                <strong className="font-semibold text-[#eef3f0]">
                  Agent Tool Trace
                </strong>{" "}
                showing every endpoint queried, execution latency in milliseconds, and raw JSON payloads:
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {AGENT_TOOLS.map((tool) => (
                  <div
                    key={tool.name}
                    className="rounded-xl border border-[#18221c] bg-[#090e0b] p-4"
                  >
                    <div className="font-mono text-xs font-bold text-[#43ff9b]">
                      {tool.name}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[#66766d]">
                      {tool.source}
                    </div>
                    <p className="mb-0 mt-2 text-xs leading-relaxed text-[#92a098]">
                      {tool.purpose}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* SECURITY & DEVNET */}
            <section id="security" className="scroll-mt-24">
              <h2 className="m-0 mb-4 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[#f4f7f6]">
                Security & Devnet safety
              </h2>
              <p className="mb-4">
                StockFlow is non-custodial by design. API keys (
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  COINGECKO_PRO_API_KEY
                </code>
                ,{" "}
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  DASHSCOPE_API_KEY
                </code>
                ,{" "}
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  GEMINI_API_KEY
                </code>
                ,{" "}
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  JUPITER_API_KEY
                </code>
                ) remain strictly inside server-side routes.
              </p>
              <p className="m-0">
                Real mainnet order execution is disabled by default (
                <code className="rounded border border-[#1d2b23] bg-[#0c130f] px-1.5 py-0.5 font-mono text-[13px] text-[#43ff9b]">
                  MAINNET_EXECUTION_ENABLED = false
                </code>
                ). Users can safely verify Phantom wallet signing using the built-in Devnet Signing Test, which validates the Solana Devnet genesis hash before permitting a harmless 0.001 Devnet SOL self-transfer.
              </p>
            </section>

            {/* QUICK START */}
            <section
              id="quick-start"
              className="scroll-mt-24 rounded-xl border border-[#19261f] bg-[#080d0a] p-6"
            >
              <h2 className="m-0 mb-3 font-['Space_Grotesk'] text-xl font-bold text-[#f4f7f6]">
                Quick start
              </h2>
              <p className="mb-5 text-sm text-[#92a098]">
                Explore live market spreads in the terminal, query the tool-calling AI agent, or inspect onchain SPL balances directly.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onLaunch}
                  className="flex items-center gap-2 rounded-lg bg-[#42ff9b] px-4 py-2.5 text-xs font-bold text-[#050706] transition-opacity hover:opacity-90"
                >
                  Open Market Terminal
                  <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.("agent")}
                  className="rounded-lg border border-[#24322a] bg-[#0f1612] px-4 py-2.5 text-xs font-semibold text-[#e2ece7] transition-colors hover:border-[#43ff9b]/40"
                >
                  Open AI Agent
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate?.("onchain")}
                  className="rounded-lg border border-[#24322a] bg-[#0f1612] px-4 py-2.5 text-xs font-semibold text-[#e2ece7] transition-colors hover:border-[#43ff9b]/40"
                >
                  Inspect Onchain Positions
                </button>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
