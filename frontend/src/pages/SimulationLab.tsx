import { useEffect, useState } from "react";
import { Activity, DownloadCloud, Play } from "lucide-react";

import { ConvergenceChart } from "../components/charts/ConvergenceChart";
import { DistributionChart } from "../components/charts/DistributionChart";
import { GBMChart } from "../components/charts/GBMChart";
import { ErrorState } from "../components/common/ErrorState";
import { LoadingState } from "../components/common/LoadingState";
import { MetricCard } from "../components/common/MetricCard";
import { PageHeader } from "../components/layout/PageHeader";
import { useApi } from "../hooks/useApi";
import { fetchMarketSnapshot } from "../services/market";
import { fetchConvergence, fetchSimulationPaths } from "../services/simulation";
import type {
  ConvergenceResponse,
  SimulationPathsResponse,
} from "../types/simulation";
import { formatNumber, formatPercent } from "../utils/formatting";

interface SimulationLabProps {
  initialSymbol?: string;
  onSymbolUsed?: (symbol: string) => void;
}

export function SimulationLab({ initialSymbol, onSymbolUsed }: SimulationLabProps) {
  const [tickerInput, setTickerInput] = useState(initialSymbol ?? "AAPL");
  const [S0, setS0] = useState(100);
  const [K, setK] = useState(100);
  const [r, setR] = useState(0.05);
  const [q, setQ] = useState(0.02);
  const [sigma, setSigma] = useState(0.2);
  const [T, setT] = useState(1.0);
  const [optionType, setOptionType] = useState<"call" | "put">("call");
  const [pairs, setPairs] = useState(5000);
  const [steps, setSteps] = useState(126);
  const [samplePaths, setSamplePaths] = useState(25);
  const [showAllPaths, setShowAllPaths] = useState(true);
  const [seedInput, setSeedInput] = useState("42");

  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [simData, setSimData] = useState<SimulationPathsResponse | null>(null);
  const [convData, setConvData] = useState<ConvergenceResponse | null>(null);

  const marketApi = useApi(fetchMarketSnapshot);

  useEffect(() => {
    if (initialSymbol && initialSymbol.trim()) {
      setTickerInput(initialSymbol.trim().toUpperCase());
    }
  }, [initialSymbol]);

  const handleLoadTicker = async () => {
    setFormError(null);
    const cleaned = tickerInput.trim();
    if (!cleaned) {
      setFormError("Enter a ticker symbol or company name to prefill market parameters.");
      return;
    }
    const snap = await marketApi.execute(cleaned);
    if (snap) {
      setTickerInput(snap.symbol);
      onSymbolUsed?.(snap.symbol);
      const spotRounded = Number(snap.spot.toFixed(2));
      setS0(spotRounded);
      setK(spotRounded);
      setR(Number(snap.risk_free_rate_1y.toFixed(4)));
      setQ(Number(snap.dividend_yield.toFixed(4)));
      setSigma(Number(snap.hist_vol.toFixed(4)));
    }
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setApiError(null);

    if (!Number.isFinite(S0) || S0 <= 0) return setFormError("S0 must be > 0.");
    if (!Number.isFinite(K) || K <= 0) return setFormError("Strike K must be > 0.");
    if (!Number.isFinite(sigma) || sigma <= 0 || sigma > 5) {
      return setFormError("Volatility must be in (0, 5].");
    }
    if (!Number.isFinite(T) || T <= 0 || T > 30) {
      return setFormError("Maturity T must be in (0, 30] years.");
    }
    if (!Number.isInteger(pairs) || pairs < 4 || pairs > 50_000) {
      return setFormError("Pairs must be between 4 and 50,000.");
    }
    if (!Number.isInteger(steps) || steps < 1 || steps > 252) {
      return setFormError("Steps must be between 1 and 252.");
    }

    const seed = seedInput.trim() === "" ? null : Number(seedInput.trim());
    if (seed !== null && (!Number.isInteger(seed) || seed < 0)) {
      return setFormError("Seed must be a non-negative integer or blank.");
    }

    setLoading(true);
    try {
      const [pathsRes, convRes] = await Promise.all([
        fetchSimulationPaths({
          S0,
          K,
          r,
          q,
          sigma,
          T,
          option_type: optionType,
          pairs,
          steps,
          sample_paths: showAllPaths ? null : samplePaths,
          seed,
        }),
        fetchConvergence({
          S0,
          K,
          r,
          q,
          sigma,
          T,
          option_type: optionType,
          max_pairs: Math.max(pairs, 500),
          seed,
        }),
      ]);
      setSimData(pathsRes);
      setConvData(convRes);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Simulation request failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Simulation Lab"
        subtitle="Explore Geometric Brownian Motion trajectories, terminal lognormal density, payoff distributions, and Monte Carlo convergence"
        actions={
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={tickerInput}
              onChange={(e) => setTickerInput(e.target.value)}
              placeholder="AAPL or Apple"
              className="w-28 rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-xs text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleLoadTicker()}
              disabled={marketApi.loading}
              className="inline-flex items-center gap-1.5 rounded border border-[#1A2338] bg-[#0D1322] px-3 py-1.5 text-xs font-medium text-[#EEF2FF] hover:border-[#38BDF8] disabled:opacity-50"
            >
              <DownloadCloud className="h-3.5 w-3.5 text-[#38BDF8]" />
              {marketApi.loading ? "Loading..." : "Prefill from Market"}
            </button>
          </div>
        }
      />

      <div className="rounded-lg border border-[#1A2338] bg-[#060911] px-4 py-3 text-xs text-[#7F8EA8]">
        <span className="font-semibold text-[#EEF2FF]">Risk-Neutral GBM Discretization: </span>
        <code className="text-[#38BDF8]">
          S(t + Δt) = S(t) · exp((r − q − ½σ²)Δt + σ√Δt · Z)
        </code>
        <span className="ml-2">with antithetic variates (+Z, −Z) and cross-fitted control variates.</span>
      </div>

      <form
        onSubmit={handleRunSimulation}
        className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4"
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Initial Spot (S₀)</label>
            <input
              type="number"
              step="any"
              value={S0}
              onChange={(e) => setS0(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Strike (K)</label>
            <input
              type="number"
              step="any"
              value={K}
              onChange={(e) => setK(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Option Type</label>
            <select
              value={optionType}
              onChange={(e) => setOptionType(e.target.value as "call" | "put")}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            >
              <option value="call">Call</option>
              <option value="put">Put</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Volatility (σ)</label>
            <input
              type="number"
              step="0.01"
              value={sigma}
              onChange={(e) => setSigma(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Maturity T (yrs)</label>
            <input
              type="number"
              step="0.05"
              value={T}
              onChange={(e) => setT(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Risk-free Rate (r)</label>
            <input
              type="number"
              step="0.005"
              value={r}
              onChange={(e) => setR(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Dividend Yield (q)</label>
            <input
              type="number"
              step="0.005"
              value={q}
              onChange={(e) => setQ(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Antithetic Pairs</label>
            <input
              type="number"
              min={4}
              max={50000}
              value={pairs}
              onChange={(e) => setPairs(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Time Steps</label>
            <input
              type="number"
              min={1}
              max={252}
              value={steps}
              onChange={(e) => setSteps(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs text-[#7F8EA8]">
              <span>Paths Plotted</span>
              <label className="flex cursor-pointer items-center gap-1 text-[11px] text-[#A78BFA]">
                <input
                  type="checkbox"
                  checked={showAllPaths}
                  onChange={(e) => setShowAllPaths(e.target.checked)}
                  className="h-3 w-3 accent-[#7C5CFF]"
                />
                All
              </label>
            </div>
            <input
              type="number"
              min={1}
              max={100000}
              disabled={showAllPaths}
              value={showAllPaths ? pairs * 2 : samplePaths}
              onChange={(e) => setSamplePaths(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Random Seed</label>
            <input
              type="number"
              min={0}
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-[#6D5BFF] to-[#8B5CF6] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {loading ? "Simulating..." : "Run Simulation"}
            </button>
          </div>
        </div>
      </form>

      {(formError || apiError || marketApi.error) && (
        <ErrorState
          message={formError ?? apiError ?? marketApi.error ?? ""}
          onDismiss={() => {
            setFormError(null);
            setApiError(null);
            marketApi.clearError();
          }}
        />
      )}

      {loading && <LoadingState message="Simulating GBM paths & convergence ladder..." />}

      {!loading && !simData && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[#1A2338] bg-[#0D1322] p-10 text-center">
          <Activity className="h-8 w-8 text-[#38BDF8]" />
          <p className="mt-3 text-sm font-medium text-[#EEF2FF]">
            Configure parameters and click Run Simulation
          </p>
          <p className="mt-1 text-xs text-[#7F8EA8]">
            The backend executes mc_pricer.engine.simulate_paths() and returns bounded visualization arrays.
          </p>
        </div>
      )}

      {!loading && simData && convData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard
              label={`MC ${simData.summary.option_type.toUpperCase()} Price`}
              value={formatNumber(simData.summary.mc_price, 4)}
              sublabel={`95% CI: [${simData.summary.ci_lower.toFixed(4)}, ${simData.summary.ci_upper.toFixed(4)}]`}
              tone="blue"
            />
            <MetricCard
              label="Black-Scholes Benchmark"
              value={formatNumber(simData.summary.bs_price, 4)}
              sublabel={`SE: ${simData.summary.se.toFixed(4)}`}
              tone="positive"
            />
            <MetricCard
              label="Simulated Terminal Mean"
              value={formatNumber(simData.summary.terminal_mean, 2)}
              sublabel={`Theoretical E[S_T]: ${simData.summary.theoretical_forward.toFixed(2)}`}
            />
            <MetricCard
              label="Terminal Median / Std"
              value={`${formatNumber(simData.summary.terminal_median, 2)} / ${formatNumber(simData.summary.terminal_std, 2)}`}
              sublabel={`P(ITM): ${formatPercent(simData.summary.prob_itm, 2)}`}
              tone="violet"
            />
            <MetricCard
              label="Simulation Runtime"
              value={`${simData.summary.execution_time_ms.toFixed(1)} ms`}
              sublabel={`${simData.summary.total_paths.toLocaleString()} paths × ${simData.summary.steps} steps`}
            />
          </div>

          <GBMChart
            daysGrid={simData.days_grid}
            samplePaths={simData.sample_paths}
            S0={simData.summary.S0}
            K={simData.summary.K}
            totalPaths={simData.summary.total_paths}
          />

          <DistributionChart
            terminalHistogram={simData.terminal_histogram}
            payoffHistogram={simData.payoff_histogram}
            theoreticalForward={simData.summary.theoretical_forward}
            optionType={simData.summary.option_type}
          />

          <ConvergenceChart
            points={convData.points}
            bsPrice={convData.bs_price}
            optionType={convData.option_type}
          />
        </div>
      )}
    </div>
  );
}
