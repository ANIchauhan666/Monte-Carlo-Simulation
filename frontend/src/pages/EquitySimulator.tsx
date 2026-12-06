import { useEffect, useState } from "react";
import { DownloadCloud, Play, TrendingUp } from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { GBMChart } from "../components/charts/GBMChart";
import { ErrorState } from "../components/common/ErrorState";
import { LoadingState } from "../components/common/LoadingState";
import { MetricCard } from "../components/common/MetricCard";
import { StatusBadge } from "../components/common/StatusBadge";
import { PageHeader } from "../components/layout/PageHeader";
import { useApi } from "../hooks/useApi";
import { fetchStockSimPrefill, runStockSimulation } from "../services/stockSim";
import type { StockSimPrefillResponse } from "../types/stockSim";
import { formatNumber, formatPercent } from "../utils/formatting";

interface EquitySimulatorProps {
  initialSymbol?: string;
  onSymbolUsed?: (symbol: string) => void;
}

export function EquitySimulator({ initialSymbol, onSymbolUsed }: EquitySimulatorProps) {
  const [tickerInput, setTickerInput] = useState(initialSymbol ?? "AAPL");
  const [initialPrice, setInitialPrice] = useState(100);
  const [expectedReturn, setExpectedReturn] = useState(0.095);
  const [sigma, setSigma] = useState(0.25);
  const [years, setYears] = useState(1.0);
  const [steps, setSteps] = useState(252);
  const [simulations, setSimulations] = useState(5000);
  const [samplePaths, setSamplePaths] = useState(25);
  const [showAllPaths, setShowAllPaths] = useState(true);
  const [seedInput, setSeedInput] = useState("42");

  const [prefill, setPrefill] = useState<StockSimPrefillResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const prefillApi = useApi(fetchStockSimPrefill);
  const simApi = useApi(runStockSimulation);

  useEffect(() => {
    if (initialSymbol && initialSymbol.trim()) {
      setTickerInput(initialSymbol.trim().toUpperCase());
    }
  }, [initialSymbol]);

  const handleLoadTicker = async () => {
    setFormError(null);
    const cleaned = tickerInput.trim();
    if (!cleaned) {
      setFormError("Enter a ticker symbol or company name to prefill equity parameters.");
      return;
    }
    const data = await prefillApi.execute(cleaned);
    if (data) {
      setTickerInput(data.symbol);
      onSymbolUsed?.(data.symbol);
      setPrefill(data);
      const startPrice = data.current_price ?? data.open_price;
      setInitialPrice(Number(startPrice.toFixed(2)));
      setExpectedReturn(Number(data.expected_return.toFixed(4)));
      setSigma(Number(data.parkinson_vol.toFixed(4)));
    }
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!Number.isFinite(initialPrice) || initialPrice <= 0) {
      return setFormError("Initial price must be > 0.");
    }
    if (!Number.isFinite(expectedReturn) || expectedReturn < -0.9 || expectedReturn > 3.0) {
      return setFormError("Expected return must be in [-90%, 300%].");
    }
    if (!Number.isFinite(sigma) || sigma < 0 || sigma > 5) {
      return setFormError("Parkinson volatility must be in [0, 5].");
    }
    if (!Number.isFinite(years) || years <= 0 || years > 30) {
      return setFormError("Horizon (years) must be in (0, 30].");
    }
    const seed = seedInput.trim() === "" ? null : Number(seedInput.trim());
    if (seed !== null && (!Number.isInteger(seed) || seed < 0)) {
      return setFormError("Seed must be a non-negative integer or blank.");
    }

    await simApi.execute({
      initial_price: initialPrice,
      expected_return: expectedReturn,
      sigma,
      years,
      steps,
      simulations,
      sample_paths: showAllPaths ? null : samplePaths,
      seed,
    });
  };

  const result = simApi.data;
  const activeError = formError ?? simApi.error ?? prefillApi.error;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Equity Simulator"
        subtitle="Real-world CAPM drift & Parkinson range-volatility Monte Carlo stock trajectory simulator"
        actions={
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={tickerInput}
              onChange={(e) => setTickerInput(e.target.value)}
              placeholder="AAPL or Apple"
              className="w-28 rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-xs text-[#EEF2FF]"
            />
            <button
              type="button"
              onClick={() => void handleLoadTicker()}
              disabled={prefillApi.loading}
              className="inline-flex items-center gap-1.5 rounded border border-[#1A2338] bg-[#0D1322] px-3 py-1.5 text-xs font-medium text-[#EEF2FF] hover:border-[#38BDF8] disabled:opacity-50"
            >
              <DownloadCloud className="h-3.5 w-3.5 text-[#38BDF8]" />
              {prefillApi.loading ? "Loading..." : "Prefill Ticker"}
            </button>
          </div>
        }
      />

      {prefill && (
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#1A2338] bg-[#0D1322] p-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#7F8EA8]">Symbol</div>
            <div className="mt-1 text-sm font-semibold text-[#EEF2FF]">
              {prefill.symbol} ({prefill.currency})
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#7F8EA8]">Spot / Open</div>
            <div className="mt-1 text-sm font-semibold text-[#38BDF8]">
              {formatNumber(prefill.current_price ?? prefill.open_price, 2)}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#7F8EA8]">Parkinson Vol</div>
            <div className="mt-1 text-sm font-semibold text-[#22C55E]">
              {formatPercent(prefill.parkinson_vol, 2)}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#7F8EA8]">CAPM Return</div>
            <div className="mt-1 text-sm font-semibold text-[#9B8CFF]">
              {formatPercent(prefill.expected_return, 2)}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#7F8EA8]">Beta / P/E</div>
            <div className="mt-1 text-sm text-[#EEF2FF]">
              {prefill.beta !== null ? formatNumber(prefill.beta, 2) : <StatusBadge label="Unavailable" />}
              {" / "}
              {prefill.pe_ratio !== null ? formatNumber(prefill.pe_ratio, 1) : "—"}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#7F8EA8]">OHLC Window</div>
            <div className="mt-1 text-xs text-[#7F8EA8]">
              {prefill.history_from} → {prefill.history_to}
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={handleRun}
        className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4"
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Initial Price</label>
            <input
              type="number"
              step="any"
              value={initialPrice}
              onChange={(e) => setInitialPrice(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">CAPM Drift (μ)</label>
            <input
              type="number"
              step="any"
              value={expectedReturn}
              onChange={(e) => setExpectedReturn(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Volatility (σ)</label>
            <input
              type="number"
              step="any"
              value={sigma}
              onChange={(e) => setSigma(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Horizon (Yrs)</label>
            <input
              type="number"
              step="any"
              value={years}
              onChange={(e) => setYears(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Steps</label>
            <input
              type="number"
              min={1}
              max={1008}
              value={steps}
              onChange={(e) => setSteps(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Simulations</label>
            <input
              type="number"
              min={10}
              max={50000}
              value={simulations}
              onChange={(e) => setSimulations(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Seed</label>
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
              disabled={simApi.loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-[#6D5BFF] to-[#8B5CF6] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {simApi.loading ? "Simulating..." : "Run Equity Sim"}
            </button>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#7F8EA8]">
          <label className="flex cursor-pointer items-center gap-1.5 text-[#A78BFA]">
            <input
              type="checkbox"
              checked={showAllPaths}
              onChange={(e) => setShowAllPaths(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#7C5CFF]"
            />
            Show All Simulated Paths
          </label>
          {!showAllPaths && (
            <label className="flex items-center gap-2">
              Sample Paths Plotted:
              <input
                type="number"
                min={1}
                max={50000}
                value={samplePaths}
                onChange={(e) => setSamplePaths(Number(e.target.value))}
                className="w-24 rounded border border-[#1A2338] bg-[#060911] px-2 py-1 text-xs text-[#EEF2FF]"
              />
            </label>
          )}
        </div>
      </form>

      {activeError && (
        <ErrorState
          message={activeError}
          onDismiss={() => {
            setFormError(null);
            simApi.clearError();
            prefillApi.clearError();
          }}
        />
      )}

      {simApi.loading && (
        <LoadingState message="Simulating CAPM real-world Geometric Brownian Motion stock trajectories..." />
      )}

      {!result && !simApi.loading && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[#1A2338] bg-[#0D1322] p-10 text-center">
          <TrendingUp className="h-8 w-8 text-[#38BDF8]" />
          <p className="mt-3 text-sm font-medium text-[#EEF2FF]">
            Click Run Equity Sim to simulate long-horizon stock returns
          </p>
          <p className="mt-1 text-xs text-[#7F8EA8]">
            Uses CAPM drift and Parkinson high/low volatility from the standalone simulator.
          </p>
        </div>
      )}

      {result && !simApi.loading && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <MetricCard
              label="Simulated Mean Price"
              value={formatNumber(result.summary.terminal_mean, 2)}
              sublabel={`Expected gain: ${result.summary.expected_gain_pct.toFixed(2)}%`}
              tone="blue"
            />
            <MetricCard
              label="Median Terminal Price"
              value={formatNumber(result.summary.terminal_median, 2)}
              sublabel={`IQR: ${formatNumber(result.summary.percentile_25, 2)} – ${formatNumber(result.summary.percentile_75, 2)}`}
              tone="positive"
            />
            <MetricCard
              label="5th Percentile (Downside)"
              value={formatNumber(result.summary.percentile_5, 2)}
              sublabel="95% VaR floor boundary"
              tone="negative"
            />
            <MetricCard
              label="95th Percentile (Upside)"
              value={formatNumber(result.summary.percentile_95, 2)}
              sublabel="Upper 5% tail outcome"
              tone="violet"
            />
            <MetricCard
              label="Probability of Gain"
              value={formatPercent(result.summary.prob_gain, 1)}
              sublabel={`${result.summary.simulations.toLocaleString()} paths (${result.summary.execution_time_ms.toFixed(1)} ms)`}
              tone="default"
            />
          </div>

          <GBMChart
            daysGrid={result.days_grid}
            samplePaths={result.sample_paths}
            S0={result.summary.initial_price}
            K={result.summary.initial_price}
            totalPaths={result.summary.simulations}
          />

          <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#EEF2FF]">
                Terminal Equity Price Distribution vs. Lognormal Density
              </h3>
              <span className="text-xs text-[#7F8EA8]">
                Mean = {formatNumber(result.summary.terminal_mean, 2)} · Std Dev ={" "}
                {formatNumber(result.summary.terminal_std, 2)}
              </span>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={result.terminal_histogram}>
                  <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="bin_mid"
                    stroke="#7F8EA8"
                    tick={{ fill: "#7F8EA8", fontSize: 11 }}
                  />
                  <YAxis stroke="#7F8EA8" tick={{ fill: "#7F8EA8", fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#090E1A",
                      borderColor: "#1A2338",
                      color: "#EEF2FF",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="density" name="Simulated Density" fill="#38BDF8" fillOpacity={0.65} />
                  <Line
                    type="monotone"
                    dataKey="theoretical_density"
                    name="Lognormal Theory"
                    stroke="#22C55E"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
