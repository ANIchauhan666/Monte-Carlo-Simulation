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
  whyImportant: string;
  howItWorks: string[];
  keyOutputs: string;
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
      "Central command screen combining live market data provenance, Key Levels, Treasury/interbank yield tenors, and an automatic multi-panel option strike preview.",
    whyImportant:
      "Before trusting any derivative price or risk figure, quants must verify whether inputs come from live regular-market quotes, stale closes, or placeholder fallback rates—preventing silent mispricing when market feeds degrade.",
    howItWorks: [
      "Fetches spot quote, 1-year adjusted closes (for EWMA volatility), trailing-12-month dividend yield, and listed expiries from Yahoo Finance alongside FRED yield-curve tenors.",
      "Displays an explicit MARKET INSIGHT bar and warning banners whenever a live quote, dividend history, or FRED curve falls back to a proxy.",
      "When 'Auto-simulate chain on fetch' is enabled in the Control Rail, automatically sends a fast 2,000-pair POST /api/price request around spot so all 4 strike panels populate immediately.",
    ],
    keyOutputs:
      "4-panel vertical strike matrix (MC vs BS, American vs Premium, Delta Exposure, IV Smile), Aggregate Option Valuation area chart with dashed Spot line, Yield Curve tenors, and recent ledger activity.",
  },
  {
    route: "pricer",
    title: "Option Pricer",
    badge: "Core Valuation Engine",
    purpose:
      "Production option chain and custom-contract pricing desk across European, Longstaff–Schwartz American, and path-dependent ATM Exotic payoffs.",
    whyImportant:
      "Markets price listed equity options with American early-exercise optionality and strike-dependent implied volatility skew; this tab quantifies both exact fair value and the Early Exercise Premium over European contracts.",
    howItWorks: [
      "Calls POST /api/price which builds risk-neutral log-GBM paths in mc_pricer using antithetic pairs (+Z, −Z) and a discounted stock-price control variate.",
      "For market-chain mode, automatically inverts mid/last quotes across strikes via Black–Scholes to fit a strike-by-strike implied volatility smile (interpolating or falling back to EWMA vol cleanly).",
      "Prices European options (with exact ±1.96·SE confidence bounds), Longstaff–Schwartz regression-based American options, strike Greeks, and ATM Arithmetic Asian & 90% Down-and-Out Barrier exotics, then persists the run to SQLite/PostgreSQL.",
    ],
    keyOutputs:
      "Full strike valuation table, Strike & IV Smile charts, ATM Exotic prices, CSV export, and persistent database Run ID for Reports & History.",
  },
  {
    route: "simulation",
    title: "Simulation Lab",
    badge: "Risk-Neutral GBM",
    purpose:
      "Interactive laboratory to inspect every stochastic path simulated by the Monte Carlo engine, verify lognormal distribution shape, and watch error shrink with sample size.",
    whyImportant:
      "Option prices are averages over thousands of random future paths; seeing the entire trajectory plume, terminal density, and O(1/√N) convergence proves the engine is unbiased and tells you how many pairs are needed for tight confidence intervals.",
    howItWorks: [
      "POST /api/simulation/paths generates 2×pairs antithetic paths under risk-neutral drift (r − q) and streams the entire path population (or a custom subset) to an HTML5 Canvas renderer.",
      "Computes empirical terminal price histogram bars against the exact closed-form lognormal PDF and builds the discounted payoff distribution.",
      "POST /api/simulation/convergence runs an increasing ladder of pair counts using the same seed so you can measure standard-error decay and CI tightness against Black–Scholes.",
    ],
    keyOutputs:
      "Full-population Canvas trajectory fan with P5 / Median (P50) / P95 envelopes + crosshair tooltip, Terminal Density vs. Lognormal Theory, Payoff Histogram, and Convergence Band chart.",
  },
  {
    route: "equity-sim",
    title: "Equity Simulator",
    badge: "Real-World CAPM",
    purpose:
      "Standalone stock price forecasting simulator driven by real-world CAPM expected return and Parkinson high/low range volatility.",
    whyImportant:
      "Risk-neutral pricing (r − q) is strictly for fair no-arbitrage derivative pricing—never for forecasting long-term stock investment returns. Equity Simulator uses real-world expected drift μ and range volatility σ so investors can inspect upside/downside probability.",
    howItWorks: [
      "GET /api/stock-sim/prefill/{symbol} loads daily OHLC bars to compute annualized Parkinson volatility from ln(High/Low) plus Yahoo fundamentals (Beta, P/E, EPS).",
      "Estimates annualized drift μ = r_f + β · ERP via CAPM (with explicit β = 1.00 fallback disclosure when beta is unavailable).",
      "POST /api/stock-sim runs monte_carlo_stock_simulator.simulate_stock_paths across up to 50,000 real-world trajectories and plots every path alongside theoretical real-world lognormal density.",
    ],
    keyOutputs:
      "Simulated Mean & Median terminal stock price, 5th percentile downside (VaR boundary), 95th percentile upside, Probability of Gain, Canvas trajectory fan, and terminal density overlay.",
  },
  {
    route: "risk",
    title: "Greeks & Risk",
    badge: "Sensitivities & Stress",
    purpose:
      "Comprehensive sensitivity and hedging workbench comparing Monte Carlo Greeks against analytical Black–Scholes alongside 1D sweeps, 2D heatmaps, and market stress scenarios.",
    whyImportant:
      "Traders manage books by sensitivities (Delta, Gamma, Vega, Theta) and tail shocks—not price alone. Checking Monte Carlo Greeks against analytical Greeks verifies finite-difference bump stability, while heatmaps reveal non-linear convexity zones.",
    howItWorks: [
      "POST /api/risk/greeks evaluates pathwise Delta and Common Random Numbers (CRN) finite-difference Gamma, Vega, and Theta against exact BSM Greeks (transparently marking unsupported MC Rho as Unavailable).",
      "POST /api/risk/sensitivity sweeps Spot, Volatility, Maturity, Rate, and Dividend individually while building 2D Spot×Volatility and Strike×Maturity valuation grids.",
      "Applies 8 instantaneous macro stress shocks (spot crashes/rallies, vol spikes/crushes, rate shifts, and combined selloff scenarios) under both BSM and MC.",
    ],
    keyOutputs:
      "Greek accuracy table + bump conventions, Strike Greek profiles, 5 sensitivity sweep curves, 2 interactive 2D heatmaps, and Stress Scenario P&L table.",
  },
  {
    route: "compare",
    title: "Model Comparison",
    badge: "MC vs BS vs CRR",
    purpose:
      "Cross-model benchmarking workspace comparing Monte Carlo European vs. Black–Scholes and American Longstaff–Schwartz (LSM) vs. Cox–Ross–Rubinstein (CRR) Binomial Trees.",
    whyImportant:
      "American options have no closed-form Black–Scholes solution, so LSM regression must be audited against an independent deterministic lattice (CRR Binomial Tree) to ensure exercise boundaries and basis-function fits are accurate.",
    howItWorks: [
      "POST /api/compare evaluates the exact same contract under analytical BSM, European CV Monte Carlo, Longstaff–Schwartz American Monte Carlo, and a vectorized CRR Binomial Tree (configurable N steps).",
      "Measures absolute error, relative percentage error, Monte Carlo standard errors, 95% confidence bounds, and wall-clock execution latency (ms) per method.",
      "Sweeps across nearby strikes so you can spot whether LSM bias widens for deep ITM/OTM strikes or shallow lattice depths.",
    ],
    keyOutputs:
      "Model accuracy & runtime scoreboard, Strike-by-strike valuation comparison chart, and methodology/early-exercise error diagnostics.",
  },
  {
    route: "validation",
    title: "Validation Suite",
    badge: "8 Quantitative Checks",
    purpose:
      "Automated 8-part mathematical audit verifying Monte Carlo pricing accuracy, convergence rate, arbitrage invariants, confidence-interval coverage, and Greeks.",
    whyImportant:
      "Even small bugs in discounting, antithetic pairing, or regression basis scaling can silently corrupt option prices; running these 8 independent mathematical invariants proves the entire simulation engine behaves correctly before relying on results.",
    howItWorks: [
      "POST /api/validate executes 8 checks in mc_pricer.engine: (1) MC vs BSM Call/Put errors, (2) monotonic SE decay ladder, (3) BSM inside MC 95% CI, (4) Put-Call Parity C − P = S₀e^(−qT) − Ke^(−rT).",
      "Tests (5) No-Arbitrage lower/upper bounds, (6) Multi-scenario moneyness/vol/short-maturity matrix, (7) Empirical 95% CI coverage across independent random seeds, and (8) Pathwise/CRN Greeks vs BSM.",
      "Safely guards extreme deep-OTM regimes where SE ≈ 0 or benchmark ≈ 0 so diagnostics always remain finite and well-defined.",
    ],
    keyOutputs:
      "Overall PASS / WARNING / FAIL verdict, 8-row quantitative check scoreboard, empirical Call/Put CI coverage percentages, convergence error chart, and Greeks audit table.",
  },
  {
    route: "history",
    title: "Reports & History",
    badge: "SQLite / PostgreSQL Ledger",
    purpose:
      "Persistent audit ledger storing every Option Pricer run with ticker filtering, side-by-side historical comparisons, and multi-format export.",
    whyImportant:
      "Quantitative analysis requires reproducibility and auditability—saving market sources, seeds, volatility assumptions, and outputs lets you reproduce past quotes, compare model drift across runs, and share standalone PDF/CSV/JSON reports.",
    howItWorks: [
      "Reads saved simulation runs via GET /api/history (backed by SQLite locally or PostgreSQL in Docker/production) with optional symbol filtering and deletion.",
      "GET /api/history/{id} reconstructs full strike rows, exotics, and provenance warnings; the A vs B selector compares any two historical runs side-by-side.",
      "Report endpoints (/api/reports/{id}/csv, /json, /pdf) stream structured spreadsheets, full JSON contracts, or formatted PDF reports with embedded Matplotlib price & IV smile charts.",
    ],
    keyOutputs:
      "Searchable run ledger table, Run Detail inspector, A-vs-B comparison cards, and one-click CSV / JSON / PDF report downloads.",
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

      <section className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <HelpCircle className="h-4 w-4 text-[#A78BFA]" />
          <span className="font-semibold text-[#EEF2FF]">Left Control Rail & Top Telemetry Bar (Shared Shell):</span>
          <span className="text-[#7F8EA8]">
            Pick any ticker (AAPL, TSLA, MSFT, NVDA, RELIANCE.NS, or custom) and maturity preset in the left rail to synchronize live Spot, EWMA Vol, 1Y Rate, Key Levels, and automatic Dashboard chain previews—why it helps: you see exact underlying assumptions at a glance in every tab without switching screens.
          </span>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#22C55E]" />
          <h2 className="text-sm font-semibold text-[#EEF2FF]">
            How All QuantLab Tabs Work &amp; Why Each Is Important
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {TAB_GUIDES.map((tab) => (
            <div
              key={tab.route}
              className="flex flex-col justify-between rounded-lg border border-[#1A2338] bg-[#0D1322] p-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-[#1A2338] pb-2.5">
                  <h3 className="text-sm font-semibold text-[#EEF2FF]">{tab.title}</h3>
                  <StatusBadge label={tab.badge} variant="blue" />
                </div>

                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                    What It Does
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#EEF2FF]">{tab.purpose}</p>
                </div>

                <div className="rounded border border-[#22C55E]/25 bg-[#22C55E]/5 p-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#22C55E]">
                    Why It Is Important
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#EEF2FF]/90">
                    {tab.whyImportant}
                  </p>
                </div>

                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A78BFA]">
                    How It Works Step-by-Step
                  </div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#7F8EA8]">
                    {tab.howItWorks.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded border border-[#1A2338] bg-[#060911] px-2.5 py-2 text-[11px] text-[#7F8EA8]">
                  <strong className="text-[#EEF2FF]">Key Outputs:</strong> {tab.keyOutputs}
                </div>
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
    </div>
  );
}
