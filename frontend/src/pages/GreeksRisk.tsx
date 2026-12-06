import { useEffect, useState } from "react";
import { BarChart3, DownloadCloud, Play } from "lucide-react";

import {
  GreeksChart,
  SensitivitySweepCharts,
} from "../components/charts/GreeksChart";
import { SensitivityHeatmap } from "../components/charts/SensitivityHeatmap";
import { DataTable, type ColumnDef } from "../components/common/DataTable";
import { ErrorState } from "../components/common/ErrorState";
import { LoadingState } from "../components/common/LoadingState";
import { MetricCard } from "../components/common/MetricCard";
import { StatusBadge } from "../components/common/StatusBadge";
import { PageHeader } from "../components/layout/PageHeader";
import { useApi } from "../hooks/useApi";
import { fetchMarketSnapshot } from "../services/market";
import {
  fetchGreeksAnalysis,
  fetchSensitivityAnalysis,
} from "../services/risk";
import type {
  GreekComparison,
  GreeksResponse,
  SensitivityResponse,
  StressScenarioResult,
} from "../types/risk";
import { formatNumber } from "../utils/formatting";

interface GreeksRiskProps {
  initialSymbol?: string;
  onSymbolUsed?: (symbol: string) => void;
}

export function GreeksRisk({ initialSymbol, onSymbolUsed }: GreeksRiskProps) {
  const [tickerInput, setTickerInput] = useState(initialSymbol ?? "AAPL");
  const [S0, setS0] = useState(100);
  const [K, setK] = useState(100);
  const [r, setR] = useState(0.05);
  const [q, setQ] = useState(0.02);
  const [sigma, setSigma] = useState(0.2);
  const [T, setT] = useState(1.0);
  const [optionType, setOptionType] = useState<"call" | "put">("call");
  const [pairs, setPairs] = useState(5000);
  const [seedInput, setSeedInput] = useState("42");

  const [spotShockPct, setSpotShockPct] = useState(15);
  const [volShockAbs, setVolShockAbs] = useState(0.1);
  const [rateShockBps, setRateShockBps] = useState(100);

  const [formError, setFormError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [greeksData, setGreeksData] = useState<GreeksResponse | null>(null);
  const [sensData, setSensData] = useState<SensitivityResponse | null>(null);

  const marketApi = useApi(fetchMarketSnapshot);

  useEffect(() => {
    if (initialSymbol && initialSymbol.trim()) {
      setTickerInput(initialSymbol.trim().toUpperCase());
    }
  }, [initialSymbol]);

  const handleLoadTicker = async () => {
    setFormError(null);
    const cleaned = tickerInput.trim();
    if (!cleaned) return setFormError("Enter a ticker symbol or company name.");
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

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setApiError(null);

    if (!Number.isFinite(S0) || S0 <= 0) return setFormError("Spot S0 must be > 0.");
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

    const seed = seedInput.trim() === "" ? null : Number(seedInput.trim());
    if (seed !== null && (!Number.isInteger(seed) || seed < 0)) {
      return setFormError("Seed must be a non-negative integer or blank.");
    }

    setLoading(true);
    try {
      const base = { S0, K, r, q, sigma, T, option_type: optionType, pairs, seed };
      const [gRes, sRes] = await Promise.all([
        fetchGreeksAnalysis(base),
        fetchSensitivityAnalysis({
          ...base,
          spot_shock_pct: spotShockPct,
          vol_shock_abs: volShockAbs,
          rate_shock_bps: rateShockBps,
        }),
      ]);
      setGreeksData(gRes);
      setSensData(sRes);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : "Risk analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  const greekColumns: ColumnDef<GreekComparison>[] = [
    {
      key: "name",
      header: "Greek",
      render: (row) => <span className="font-semibold text-[#EEF2FF]">{row.name}</span>,
    },
    {
      key: "mc_value",
      header: "Monte Carlo",
      align: "right",
      render: (row) =>
        row.mc_value !== null ? (
          <span className="font-semibold text-[#38BDF8]">{formatNumber(row.mc_value, 5)}</span>
        ) : (
          <StatusBadge label="Unavailable" variant="neutral" />
        ),
    },
    {
      key: "bs_value",
      header: "Analytical BS",
      align: "right",
      render: (row) => <span className="text-[#22C55E]">{formatNumber(row.bs_value, 5)}</span>,
    },
    {
      key: "abs_diff",
      header: "Abs Diff",
      align: "right",
      render: (row) => (row.abs_diff !== null ? formatNumber(row.abs_diff, 5) : "—"),
    },
    {
      key: "unit",
      header: "Unit Convention",
      render: (row) => <span className="text-[#7F8EA8]">{row.unit}</span>,
    },
    {
      key: "method",
      header: "Estimation Method",
      render: (row) => <span className="text-[#7F8EA8]">{row.method}</span>,
    },
  ];

  const stressColumns: ColumnDef<StressScenarioResult>[] = [
    {
      key: "scenario",
      header: "Scenario",
      render: (row) => <span className="font-semibold text-[#EEF2FF]">{row.scenario}</span>,
    },
    {
      key: "desc",
      header: "Shock Applied",
      render: (row) => <span className="text-[#7F8EA8]">{row.description}</span>,
    },
    {
      key: "mc",
      header: "Shocked MC",
      align: "right",
      render: (row) => (
        <span className="font-semibold text-[#38BDF8]">{formatNumber(row.shocked_mc, 4)}</span>
      ),
    },
    {
      key: "mc_chg",
      header: "MC Change",
      align: "right",
      render: (row) => (
        <span className={row.mc_change >= 0 ? "text-[#22C55E]" : "text-[#EF4444]"}>
          {row.mc_change >= 0 ? "+" : ""}
          {formatNumber(row.mc_change, 4)}
          {row.mc_pct_change !== null ? ` (${row.mc_pct_change >= 0 ? "+" : ""}${row.mc_pct_change.toFixed(1)}%)` : ""}
        </span>
      ),
    },
    {
      key: "bs",
      header: "Shocked BS",
      align: "right",
      render: (row) => formatNumber(row.shocked_bs, 4),
    },
    {
      key: "bs_chg",
      header: "BS Change",
      align: "right",
      render: (row) => (
        <span className={row.bs_change >= 0 ? "text-[#22C55E]" : "text-[#EF4444]"}>
          {row.bs_change >= 0 ? "+" : ""}
          {formatNumber(row.bs_change, 4)}
        </span>
      ),
    },
    {
      key: "se",
      header: "MC SE",
      align: "right",
      render: (row) => <span className="text-[#7F8EA8]">{formatNumber(row.mc_se, 4)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Greeks & Risk Analytics"
        subtitle="Analytical vs. Pathwise/CRN Monte Carlo Greeks, 1D/2D sensitivities, and stress scenarios"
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
              disabled={marketApi.loading}
              className="inline-flex items-center gap-1.5 rounded border border-[#1A2338] bg-[#0D1322] px-3 py-1.5 text-xs font-medium text-[#EEF2FF] hover:border-[#38BDF8] disabled:opacity-50"
            >
              <DownloadCloud className="h-3.5 w-3.5 text-[#38BDF8]" />
              {marketApi.loading ? "Loading..." : "Prefill from Market"}
            </button>
          </div>
        }
      />

      <form
        onSubmit={handleAnalyze}
        className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4"
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Spot (S₀)</label>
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
            <label className="mb-1 block text-xs text-[#7F8EA8]">Rate (r)</label>
            <input
              type="number"
              step="0.005"
              value={r}
              onChange={(e) => setR(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Dividend (q)</label>
            <input
              type="number"
              step="0.005"
              value={q}
              onChange={(e) => setQ(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">MC Pairs</label>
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
            <label className="mb-1 block text-xs text-[#7F8EA8]">Spot Shock (%)</label>
            <input
              type="number"
              min={1}
              max={50}
              value={spotShockPct}
              onChange={(e) => setSpotShockPct(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Vol Shock (dec)</label>
            <input
              type="number"
              step="0.01"
              min={0.01}
              max={1}
              value={volShockAbs}
              onChange={(e) => setVolShockAbs(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Rate Shock (bps)</label>
            <input
              type="number"
              min={1}
              max={1000}
              value={rateShockBps}
              onChange={(e) => setRateShockBps(Number(e.target.value))}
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
              {loading ? "Computing..." : "Run Risk Analysis"}
            </button>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-4 text-xs text-[#7F8EA8]">
          <label className="flex items-center gap-2">
            Seed:
            <input
              type="number"
              min={0}
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              className="w-24 rounded border border-[#1A2338] bg-[#060911] px-2 py-0.5 text-xs text-[#EEF2FF]"
            />
          </label>
          <span>Assumptions remain visible on all sensitivity & stress panels.</span>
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

      {loading && <LoadingState message="Computing Greeks, sweeps, heatmaps, and stress tests..." />}

      {!loading && !greeksData && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[#1A2338] bg-[#0D1322] p-10 text-center">
          <BarChart3 className="h-8 w-8 text-[#38BDF8]" />
          <p className="mt-3 text-sm font-medium text-[#EEF2FF]">
            Click Run Risk Analysis to compute Greeks & Stress Scenarios
          </p>
          <p className="mt-1 text-xs text-[#7F8EA8]">
            Uses mc_pricer.engine.mc_greeks(), bs_greeks(), european_mc(), and bs_price().
          </p>
        </div>
      )}

      {!loading && greeksData && sensData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label={`MC ${greeksData.option_type.toUpperCase()} Price`}
              value={formatNumber(greeksData.mc_price, 4)}
              sublabel={`SE: ${greeksData.mc_se.toFixed(4)}`}
              tone="blue"
            />
            <MetricCard
              label="Black-Scholes Price"
              value={formatNumber(greeksData.bs_price, 4)}
              sublabel={`S₀=${greeksData.S0}, K=${greeksData.K}, σ=${(greeksData.sigma * 100).toFixed(1)}%`}
              tone="positive"
            />
            <MetricCard
              label="FD Bump Conventions"
              value={`ΔS=${greeksData.conventions.spot_bump}`}
              sublabel={`Δσ=${greeksData.conventions.vol_bump} • ΔT=${greeksData.conventions.time_bump_years}y`}
            />
            <MetricCard
              label="Compute Time"
              value={`${(greeksData.execution_time_ms + sensData.execution_time_ms).toFixed(1)} ms`}
              sublabel="Greeks + 5 sweeps + 2 heatmaps + 8 stress tests"
            />
          </div>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-[#EEF2FF]">
              Analytical vs. Monte Carlo Greeks (S₀={greeksData.S0}, K={greeksData.K}, T={greeksData.T}y)
            </h2>
            <DataTable
              columns={greekColumns}
              rows={greeksData.comparisons}
              rowKey={(row) => row.name}
            />
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-[#EEF2FF]">
              Greeks Across Strike Grid
            </h2>
            <GreeksChart strikeProfile={greeksData.strike_profile} />
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-[#EEF2FF]">
              1D Parameter Sensitivity Curves (MC vs. Black-Scholes)
            </h2>
            <SensitivitySweepCharts
              spotSweep={sensData.spot_sweep}
              volSweep={sensData.vol_sweep}
              maturitySweep={sensData.maturity_sweep}
              rateSweep={sensData.rate_sweep}
              dividendSweep={sensData.dividend_sweep}
            />
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-[#EEF2FF]">
              Interactive 2D Pricing Heatmaps
            </h2>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <SensitivityHeatmap
                grid={sensData.spot_vs_vol_heatmap}
                formatX={(v) => v.toFixed(1)}
                formatY={(v) => `${(v * 100).toFixed(1)}%`}
              />
              <SensitivityHeatmap
                grid={sensData.strike_vs_maturity_heatmap}
                formatX={(v) => v.toFixed(1)}
                formatY={(v) => `${v.toFixed(2)}y`}
              />
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-[#EEF2FF]">
              Market Stress Testing (Baseline BS={sensData.stress_scenarios[0]?.baseline_bs.toFixed(4)}, MC={sensData.stress_scenarios[0]?.baseline_mc.toFixed(4)})
            </h2>
            <DataTable
              columns={stressColumns}
              rows={sensData.stress_scenarios}
              rowKey={(row) => row.scenario}
            />
          </section>
        </div>
      )}
    </div>
  );
}
