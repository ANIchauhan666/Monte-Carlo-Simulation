import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, Compass, HelpCircle, Search } from "lucide-react";

import { StatusBadge } from "../components/common/StatusBadge";
import { PageHeader } from "../components/layout/PageHeader";
import type { AppRoute } from "../components/layout/Sidebar";

interface HelpProps {
  onNavigate?: (route: AppRoute) => void;
}

type GlossaryCategory =
  | "All"
  | "Market & Inputs"
  | "Pricing Models"
  | "Greeks & Risk"
  | "Simulation & Stats";

interface GlossaryEntry {
  term: string;
  symbol: string;
  category: Exclude<GlossaryCategory, "All">;
  summary: string;
  details: string;
  usedIn: string[];
}

interface TabGuideEntry {
  route: AppRoute;
  title: string;
  badge: string;
  purpose: string;
  workflow: string;
}

const CATEGORIES: GlossaryCategory[] = [
  "All",
  "Market & Inputs",
  "Pricing Models",
  "Greeks & Risk",
  "Simulation & Stats",
];

const GLOSSARY: GlossaryEntry[] = [
  {
    term: "Spot Price",
    symbol: "S₀",
    category: "Market & Inputs",
    summary: "Current price of the underlying stock or index.",
    details:
      "QuantLab fetches live regular-market quotes from Yahoo Finance when available; if market hours are closed or live quotes are missing, it discloses use of the latest daily close.",
    usedIn: ["Dashboard", "Option Pricer", "Simulation Lab", "Equity Simulator"],
  },
  {
    term: "Strike Price",
    symbol: "K",
    category: "Market & Inputs",
    summary: "Contract exercise price at which the holder can buy (Call) or sell (Put).",
    details:
      "Option Pricer lets you price a single strike, a comma-separated custom strike list, or an automatic strike grid centered around S₀.",
    usedIn: ["Option Pricer", "Simulation Lab", "Greeks & Risk", "Model Comparison"],
  },
  {
    term: "Volatility (Implied, EWMA & Parkinson)",
    symbol: "σ",
    category: "Market & Inputs",
    summary: "Annualized standard deviation of log-returns measuring price uncertainty.",
    details:
      "Three estimates are used transparently: (1) Implied Volatility inverted via Black–Scholes from live market option quotes; (2) EWMA Historical Vol (λ=0.94) from daily closes as fallback; (3) Parkinson range-based volatility from daily ln(High/Low) in Equity Simulator.",
    usedIn: ["Option Pricer", "Simulation Lab", "Equity Simulator", "Greeks & Risk"],
  },
  {
    term: "Risk-Free Rate",
    symbol: "r",
    category: "Market & Inputs",
    summary: "Continuously compounded theoretical rate on a default-free curve.",
    details:
      "Interpolated across FRED constant-maturity Treasury yields (DGS1MO–DGS2 for USD) or interbank proxy (IR3TIB01INM156N for INR). If FRED is unreachable, QuantLab falls back to a clearly labeled placeholder (4.50% USD / 6.50% INR).",
    usedIn: ["Dashboard", "Option Pricer", "Simulation Lab", "Greeks & Risk"],
  },
  {
    term: "Dividend Yield",
    symbol: "q",
    category: "Market & Inputs",
    summary: "Continuous annual dividend payout proxy (TTM dividends / S₀).",
    details:
      "Reduces the risk-neutral forward drift to (r − q) and explains why American Calls on high-dividend stocks can carry positive early-exercise value.",
    usedIn: ["Option Pricer", "Simulation Lab", "Greeks & Risk", "Model Comparison"],
  },
  {
    term: "Time to Maturity & DTE",
    symbol: "T",
    category: "Market & Inputs",
    summary: "Remaining option life in calendar years (or Days to Expiration).",
    details:
      "Measured precisely against exchange market close (16:00 America/New_York for USD, 15:30 Asia/Kolkata for INR). Supports shorthands like 30, 2w, 3m, 1y, 'pick', or 'ladder'.",
    usedIn: ["Control Rail", "Option Pricer", "Simulation Lab", "Model Comparison"],
  },
  {
    term: "CAPM Expected Return",
    symbol: "μ",
    category: "Market & Inputs",
    summary: "Real-world expected annualized stock return: r_f + β · ERP.",
    details:
      "Used strictly in Equity Simulator (with default Equity Risk Premium = 5.0% and β = 1.0 fallback when beta is unavailable). Risk-neutral option pricing never uses μ; it always prices under r − q.",
    usedIn: ["Equity Simulator"],
  },
  {
    term: "Geometric Brownian Motion (GBM)",
    symbol: "S_t",
    category: "Pricing Models",
    summary: "Log-normal stochastic differential equation governing simulated asset paths.",
    details:
      "Simulated with exact log steps S_{t+Δt} = S_t · exp((drift − 0.5σ²)Δt + σ√Δt · Z), eliminating discretization bias across step sizes.",
    usedIn: ["Option Pricer", "Simulation Lab", "Equity Simulator"],
  },
  {
    term: "Black–Scholes–Merton (BSM)",
    symbol: "BS Euro",
    category: "Pricing Models",
    summary: "Closed-form analytical benchmark formula for European options.",
    details:
      "Serves as the zero-variance ground truth for European pricing comparisons, Implied Volatility root-finding, and analytical Greek comparisons.",
    usedIn: ["Option Pricer", "Greeks & Risk", "Model Comparison", "Validation Suite"],
  },
  {
    term: "Longstaff–Schwartz (LSM) & Early Exercise Premium",
    symbol: "MC Amer",
    category: "Pricing Models",
    summary: "Least-squares Monte Carlo pricing for American-style early exercise.",
    details:
      "Regresses discounted future cashflows onto polynomial basis functions of moneyness at each monitoring step. Early Exercise Premium = MC American − MC European.",
    usedIn: ["Option Pricer", "Model Comparison"],
  },
  {
    term: "CRR Binomial Tree",
    symbol: "CRR(N)",
    category: "Pricing Models",
    summary: "Vectorized Cox–Ross–Rubinstein lattice benchmark for American & European options.",
    details:
      "Provides an independent numerical benchmark against LSM Monte Carlo in Model Comparison with configurable lattice depth N.",
    usedIn: ["Model Comparison"],
  },
  {
    term: "Exotic Options (Asian & Barrier)",
    symbol: "Exotics",
    category: "Pricing Models",
    summary: "Path-dependent ATM payoffs evaluated across discrete monitoring steps.",
    details:
      "Prices Arithmetic Asian Call/Put and 90% Down-and-Out Barrier Call using discrete daily monitoring (no Brownian-bridge continuity adjustment).",
    usedIn: ["Option Pricer"],
  },
  {
    term: "Delta",
    symbol: "Δ",
    category: "Greeks & Risk",
    summary: "Rate of change of option price with respect to a $1 spot move (∂V/∂S₀).",
    details:
      "Computed analytically in BSM and via exact pathwise differentiation e^{-rT}(S_T/S₀)·1_{ITM} in Monte Carlo.",
    usedIn: ["Dashboard", "Option Pricer", "Greeks & Risk", "Validation Suite"],
  },
  {
    term: "Gamma",
    symbol: "Γ",
    category: "Greeks & Risk",
    summary: "Convexity / curvature of option value with respect to spot (∂²V/∂S₀²).",
    details:
      "Estimated in Monte Carlo via central finite difference using Common Random Numbers (CRN) and direct antithetic pair averaging.",
    usedIn: ["Option Pricer", "Greeks & Risk", "Validation Suite"],
  },
  {
    term: "Vega",
    symbol: "ν",
    category: "Greeks & Risk",
    summary: "Price sensitivity per +1 percentage-point (0.01) rise in volatility σ.",
    details:
      "Reported per 1% volatility bump (matching market convention) via CRN central difference in Monte Carlo and closed form in BSM.",
    usedIn: ["Option Pricer", "Greeks & Risk", "Validation Suite"],
  },
  {
    term: "Theta",
    symbol: "Θ",
    category: "Greeks & Risk",
    summary: "One calendar-day option time decay (−∂V/∂T ÷ 365).",
    details:
      "Measures daily option value erosion holding spot and volatility constant.",
    usedIn: ["Option Pricer", "Greeks & Risk", "Validation Suite"],
  },
  {
    term: "Rho",
    symbol: "ρ",
    category: "Greeks & Risk",
    summary: "Sensitivity per +1% increase in risk-free interest rate r.",
    details:
      "Provided analytically from Black–Scholes only. Monte Carlo Rho is intentionally marked Unavailable rather than synthesized.",
    usedIn: ["Option Pricer", "Greeks & Risk"],
  },
  {
    term: "Antithetic Pairs & Control Variates",
    symbol: "2×Pairs / CV",
    category: "Simulation & Stats",
    summary: "Variance-reduction techniques producing tighter confidence intervals.",
    details:
      "Each pair generates (+Z, −Z) shocks (so 5,000 pairs = 10,000 simulated paths). Control Variates exploit known E[e^{-rT}S_T] = S₀e^{-qT} to cancel sampling noise.",
    usedIn: ["Option Pricer", "Simulation Lab", "Validation Suite"],
  },
  {
    term: "Standard Error & 95% Confidence Interval",
    symbol: "SE / CI95",
    category: "Simulation & Stats",
    summary: "Statistical error band (±1.96 × SE) shrinking as O(1/√N).",
    details:
      "Indicates where the true risk-neutral expectation lies with 95% probability under repeated independent seeds.",
    usedIn: ["Option Pricer", "Simulation Lab", "Model Comparison", "Validation Suite"],
  },
  {
    term: "Terminal Percentiles (P5 / Median / P95)",
    symbol: "Quantiles",
    category: "Simulation & Stats",
    summary: "Distribution bounds across all simulated paths at maturity.",
    details:
      "P5 marks the 5% downside tail (95% VaR floor boundary), Median marks the 50th percentile outcome, and P95 marks the upper 5% upside tail.",
    usedIn: ["Simulation Lab", "Equity Simulator"],
  },
];

const TAB_GUIDES: TabGuideEntry[] = [
  {
    route: "dashboard",
    title: "Dashboard",
    badge: "Market & Chain Overview",
    purpose:
      "Live market provenance monitor, Key Levels summary, Yield Curve tenors, and multi-panel strike exposure overview.",
    workflow:
      "Select or type any ticker in the Control Rail (or top bar). QuantLab automatically fetches Yahoo quotes/dividends/expiries and FRED yield curves, then auto-simulates the strike grid into 4 horizontal panels + the aggregate valuation area curve.",
  },
  {
    route: "pricer",
    title: "Option Pricer",
    badge: "Core Valuation Engine",
    purpose:
      "Full European & American (LSM) pricing table across single, custom, or automatic strike grids with live IV smile and ATM exotics.",
    workflow:
      "Pick a ticker and expiry/days ('pick', 'ladder', or custom days), optionally override S₀/r/q/σ, and click Run Pricing. Every run persists automatically to Reports & History and can be exported as CSV.",
  },
  {
    route: "simulation",
    title: "Simulation Lab",
    badge: "Risk-Neutral GBM",
    purpose:
      "Visualize every simulated GBM trajectory on a high-FPS Canvas fan chart alongside terminal lognormal density, payoff bins, and O(1/√N) convergence.",
    workflow:
      "Use Load Ticker to prefill live parameters or enter custom inputs, keep 'All' paths checked (or enter a custom count), and click Run Simulation.",
  },
  {
    route: "equity-sim",
    title: "Equity Simulator",
    badge: "Real-World CAPM",
    purpose:
      "Long-horizon equity distribution simulator using CAPM expected return and Parkinson high/low range volatility.",
    workflow:
      "Click Prefill Ticker to load Yahoo OHLC Parkinson vol, Beta, P/E, and CAPM drift, then run Monte Carlo paths to inspect P5/Median/P95 and probability of gain.",
  },
  {
    route: "risk",
    title: "Greeks & Risk",
    badge: "Sensitivities & Stress",
    purpose:
      "Compare analytical BSM vs. pathwise/CRN Monte Carlo Greeks, 1D parameter sweeps, 2D price heatmaps, and 8 market stress shocks.",
    workflow:
      "Configure spot/vol/rate shock magnitudes and click Run Risk Analysis to inspect Delta/Gamma/Vega/Theta/Rho, Spot×Vol & Strike×Maturity grids, and stress impacts.",
  },
  {
    route: "compare",
    title: "Model Comparison",
    badge: "MC vs BS vs CRR",
    purpose:
      "Benchmark European MC against analytical Black–Scholes and American LSM against a vectorized Cox–Ross–Rubinstein binomial tree.",
    workflow:
      "Set MC steps and CRR binomial tree depth N, then click Run Comparison to compare accuracy, standard errors, and execution times.",
  },
  {
    route: "validation",
    title: "Validation Suite",
    badge: "8 Quantitative Checks",
    purpose:
      "Verify numerical soundness across 8 statistical invariants: MC vs BS, SE slope, CI containment, put-call parity, no-arbitrage bounds, scenario matrix, empirical 95% CI coverage, and Greeks.",
    workflow:
      "Adjust contract parameters, pair count, and CI trials, then click Run Validation to inspect the PASS/WARNING/FAIL scoreboard.",
  },
  {
    route: "history",
    title: "Reports & History",
    badge: "SQLite / PostgreSQL Ledger",
    purpose:
      "Persistent audit trail of Option Pricer runs with filtering, full run inspection, side-by-side comparison, and CSV/JSON/PDF report downloads.",
    workflow:
      "Click Open on any stored run to inspect strikes and exotics, compare two runs A vs B, or export PDF reports with embedded Matplotlib pricing & IV charts.",
  },
];

export function Help({ onNavigate }: HelpProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GlossaryCategory>("All");

  const filteredTerms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.symbol.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.details.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Help & Quantitative Reference"
        subtitle="Definitions of every market, pricing, risk, and statistical term plus how each QuantLab tab works"
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#7F8EA8]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search terms (volatility, spot, LSM...)"
              aria-label="Search glossary terms"
              className="w-64 rounded-md border border-[#1A2338] bg-[#0D1322] py-1.5 pl-8 pr-3 text-xs text-[#EEF2FF] placeholder-[#7F8EA8] focus:border-[#7C5CFF] focus:outline-none"
            />
          </div>
        }
      />

      <section className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <HelpCircle className="h-4 w-4 text-[#A78BFA]" />
          <span className="font-semibold text-[#EEF2FF]">Left Control Rail & Top Telemetry Bar:</span>
          <span className="text-[#7F8EA8]">
            Pick a ticker (AAPL, TSLA, MSFT, NVDA, RELIANCE.NS, or custom) and maturity preset in the left rail to update live Spot, EWMA Vol, 1Y Rate, Key Levels, and automatic Dashboard strike simulations across the terminal.
          </span>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#38BDF8]" />
            <h2 className="text-sm font-semibold text-[#EEF2FF]">
              Simulation & Financial Glossary ({filteredTerms.length} of {GLOSSARY.length})
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  category === cat
                    ? "border-[#7C5CFF]/70 bg-[#7C5CFF]/20 text-[#EEF2FF]"
                    : "border-[#1A2338] bg-[#0D1322] text-[#7F8EA8] hover:text-[#EEF2FF]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filteredTerms.length === 0 ? (
          <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-6 text-center text-xs text-[#7F8EA8]">
            No glossary terms matched &ldquo;{query}&rdquo;. Clear the search filter to view all terms.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredTerms.map((item) => (
              <article
                key={item.term}
                className="flex flex-col justify-between rounded-lg border border-[#1A2338] bg-[#0D1322] p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#EEF2FF]">{item.term}</h3>
                    <span className="shrink-0 rounded border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#C4B5FD]">
                      {item.symbol}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-[#38BDF8]">{item.summary}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#7F8EA8]">{item.details}</p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#1A2338] pt-2.5">
                  <StatusBadge label={item.category} variant="neutral" />
                  <span className="text-[10px] text-[#7F8EA8]">{item.usedIn.join(" · ")}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#22C55E]" />
          <h2 className="text-sm font-semibold text-[#EEF2FF]">
            How All QuantLab Tabs Work
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {TAB_GUIDES.map((tab) => (
            <div
              key={tab.route}
              className="flex flex-col justify-between rounded-lg border border-[#1A2338] bg-[#0D1322] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#EEF2FF]">{tab.title}</h3>
                  <StatusBadge label={tab.badge} variant="blue" />
                </div>
                <p className="mt-2 text-xs font-medium text-[#EEF2FF]">{tab.purpose}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#7F8EA8]">{tab.workflow}</p>
              </div>

              {onNavigate && (
                <div className="mt-3 border-t border-[#1A2338] pt-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate(tab.route)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A78BFA] hover:text-[#EEF2FF]"
                  >
                    Open {tab.title}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
