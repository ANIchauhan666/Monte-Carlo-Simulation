import { useEffect, useState } from "react";
import { DownloadCloud, GitCompare, Info, Play } from "lucide-react";

import { ModelComparisonChart } from "../components/charts/ModelComparisonChart";
import { DataTable, type ColumnDef } from "../components/common/DataTable";
import { ErrorState } from "../components/common/ErrorState";
import { LoadingState } from "../components/common/LoadingState";
import { MetricCard } from "../components/common/MetricCard";
import { StatusBadge } from "../components/common/StatusBadge";
import { PageHeader } from "../components/layout/PageHeader";
import { useApi } from "../hooks/useApi";
import { fetchModelComparison } from "../services/compare";
import { fetchMarketSnapshot } from "../services/market";
import type { ModelMetricRow, StrikeComparisonPoint } from "../types/compare";
import { formatNumber } from "../utils/formatting";

interface ModelComparisonProps {
  initialSymbol?: string;
  onSymbolUsed?: (symbol: string) => void;
}

export function ModelComparison({ initialSymbol, onSymbolUsed }: ModelComparisonProps) {
  const [tickerInput, setTickerInput] = useState(initialSymbol ?? "AAPL");
  const [S0, setS0] = useState(100);
  const [K, setK] = useState(100);
  const [r, setR] = useState(0.05);
  const [q, setQ] = useState(0.02);
  const [sigma, setSigma] = useState(0.2);
  const [T, setT] = useState(1.0);
  const [optionType, setOptionType] = useState<"call" | "put">("put");
  const [pairs, setPairs] = useState(10000);
  const [steps, setSteps] = useState(60);
  const [binomialSteps, setBinomialSteps] = useState(400);
  const [seedInput, setSeedInput] = useState("42");

  const [formError, setFormError] = useState<string | null>(null);
  const marketApi = useApi(fetchMarketSnapshot);
  const compareApi = useApi(fetchModelComparison);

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

  const handleRunCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!Number.isFinite(S0) || S0 <= 0) return setFormError("S0 must be > 0.");
    if (!Number.isFinite(K) || K <= 0) return setFormError("K must be > 0.");
    if (!Number.isFinite(sigma) || sigma <= 0 || sigma > 5) {
      return setFormError("Volatility must be in (0, 5].");
    }
    if (!Number.isFinite(T) || T <= 0 || T > 30) {
      return setFormError("Maturity T must be in (0, 30].");
    }
    const seed = seedInput.trim() === "" ? null : Number(seedInput.trim());
    if (seed !== null && (!Number.isInteger(seed) || seed < 0)) {
      return setFormError("Seed must be a non-negative integer or blank.");
    }

    await compareApi.execute({
      S0,
      K,
      r,
      q,
      sigma,
      T,
      option_type: optionType,
      pairs,
      steps,
      binomial_steps: binomialSteps,
      seed,
    });
  };

  const modelColumns: ColumnDef<ModelMetricRow>[] = [
    {
      key: "model",
      header: "Model",
      render: (row) => <span className="font-semibold text-[#EEF2FF]">{row.model}</span>,
    },
    {
      key: "style",
      header: "Style",
      render: (row) => (
        <StatusBadge
          label={row.exercise_style}
          variant={row.exercise_style === "European" ? "blue" : "violet"}
        />
      ),
    },
    {
      key: "benchmark",
      header: "Benchmark",
      render: (row) => <span className="text-[#7F8EA8]">{row.benchmark_name}</span>,
    },
    {
      key: "price",
      header: "Model Price",
      align: "right",
      render: (row) => <span className="font-semibold text-[#EEF2FF]">{formatNumber(row.price, 4)}</span>,
    },
    {
      key: "abs_err",
      header: "Abs Error",
      align: "right",
      render: (row) => formatNumber(row.abs_error, 4),
    },
    {
      key: "rel_err",
      header: "Rel Error",
      align: "right",
      render: (row) => (row.rel_error_pct !== null ? `${row.rel_error_pct.toFixed(3)}%` : "—"),
    },
    {
      key: "se",
      header: "Std Error",
      align: "right",
      render: (row) => (row.se !== null ? formatNumber(row.se, 4) : "Deterministic"),
    },
    {
      key: "ci",
      header: "95% CI",
      align: "right",
      render: (row) =>
        row.ci_lower !== null && row.ci_upper !== null
          ? `[${row.ci_lower.toFixed(4)}, ${row.ci_upper.toFixed(4)}]`
          : "—",
    },
    {
      key: "time",
      header: "Exec Time",
      align: "right",
      render: (row) => <span className="text-[#22C55E]">{row.execution_time_ms.toFixed(2)} ms</span>,
    },
  ];

  const strikeDiffColumns: ColumnDef<StrikeComparisonPoint>[] = [
    { key: "strike", header: "Strike", align: "right", render: (r) => formatNumber(r.strike, 2) },
    { key: "mc_euro", header: "MC Euro", align: "right", render: (r) => formatNumber(r.mc_euro, 4) },
    { key: "bs_euro", header: "BS Euro", align: "right", render: (r) => formatNumber(r.bs_euro, 4) },
    { key: "eu_err", header: "|MC − BS|", align: "right", render: (r) => formatNumber(r.euro_abs_error, 4) },
    { key: "mc_am", header: "LSM Amer", align: "right", render: (r) => formatNumber(r.mc_american, 4) },
    { key: "crr_am", header: "CRR Amer", align: "right", render: (r) => formatNumber(r.crr_american, 4) },
    { key: "am_err", header: "|LSM − CRR|", align: "right", render: (r) => formatNumber(r.amer_abs_error, 4) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Model Comparison"
        subtitle="Compare European MC vs. Black–Scholes and American Longstaff–Schwartz vs. CRR Binomial Tree"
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
              className="inline-flex items-center gap-1.5 rounded border border-[#1A2338] bg-[#0D1322] px-3 py-1.5 text-xs font-medium text-[#EEF2FF] hover:border-[#38BDF8]"
            >
              <DownloadCloud className="h-3.5 w-3.5 text-[#38BDF8]" />
              {marketApi.loading ? "Loading..." : "Prefill from Market"}
            </button>
          </div>
        }
      />

      <form
        onSubmit={handleRunCompare}
        className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4"
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Spot (S₀)</label>
            <input type="number" step="any" value={S0} onChange={(e) => setS0(Number(e.target.value))} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Strike (K)</label>
            <input type="number" step="any" value={K} onChange={(e) => setK(Number(e.target.value))} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Option Type</label>
            <select value={optionType} onChange={(e) => setOptionType(e.target.value as "call" | "put")} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]">
              <option value="put">Put</option>
              <option value="call">Call</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Volatility (σ)</label>
            <input type="number" step="0.01" value={sigma} onChange={(e) => setSigma(Number(e.target.value))} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Maturity T (yrs)</label>
            <input type="number" step="0.05" value={T} onChange={(e) => setT(Number(e.target.value))} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Rate (r)</label>
            <input type="number" step="0.005" value={r} onChange={(e) => setR(Number(e.target.value))} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Dividend (q)</label>
            <input type="number" step="0.005" value={q} onChange={(e) => setQ(Number(e.target.value))} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">MC Pairs</label>
            <input type="number" min={4} max={50000} value={pairs} onChange={(e) => setPairs(Number(e.target.value))} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">LSM Steps</label>
            <input type="number" min={10} max={252} value={steps} onChange={(e) => setSteps(Number(e.target.value))} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">CRR Tree Steps</label>
            <input type="number" min={50} max={1000} value={binomialSteps} onChange={(e) => setBinomialSteps(Number(e.target.value))} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Seed</label>
            <input type="number" min={0} value={seedInput} onChange={(e) => setSeedInput(e.target.value)} className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]" />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={compareApi.loading} className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-[#6D5BFF] to-[#8B5CF6] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50">
              <Play className="h-4 w-4" />
              {compareApi.loading ? "Comparing..." : "Run Comparison"}
            </button>
          </div>
        </div>
      </form>

      {(formError || compareApi.error || marketApi.error) && (
        <ErrorState
          message={formError ?? compareApi.error ?? marketApi.error ?? ""}
          onDismiss={() => {
            setFormError(null);
            compareApi.clearError();
            marketApi.clearError();
          }}
        />
      )}

      {compareApi.loading && <LoadingState message="Benchmarking European & American pricing models..." />}

      {!compareApi.loading && !compareApi.data && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[#1A2338] bg-[#0D1322] p-10 text-center">
          <GitCompare className="h-8 w-8 text-[#38BDF8]" />
          <p className="mt-3 text-sm font-medium text-[#EEF2FF]">
            Click Run Comparison to benchmark MC, Black-Scholes, LSM, and CRR Binomial
          </p>
        </div>
      )}

      {!compareApi.loading && compareApi.data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {compareApi.data.models.map((m) => (
              <MetricCard
                key={m.model}
                label={m.model}
                value={formatNumber(m.price, 4)}
                sublabel={`Abs Err: ${m.abs_error.toFixed(4)} • ${m.execution_time_ms.toFixed(2)} ms`}
                tone={m.exercise_style === "European" ? "blue" : "violet"}
              />
            ))}
          </div>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-[#EEF2FF]">
              Model Benchmark Table ({compareApi.data.option_type.toUpperCase()}, {compareApi.data.total_paths.toLocaleString()} paths)
            </h2>
            <DataTable
              columns={modelColumns}
              rows={compareApi.data.models}
              rowKey={(m) => m.model}
            />
          </section>

          <ModelComparisonChart
            models={compareApi.data.models}
            strikeComparison={compareApi.data.strike_comparison}
          />

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-[#EEF2FF]">
              Pricing Difference Across Strikes
            </h2>
            <DataTable
              columns={strikeDiffColumns}
              rows={compareApi.data.strike_comparison}
              rowKey={(r) => String(r.strike)}
            />
          </section>

          <div className="rounded-lg border border-[#1A2338] bg-[#060911] p-4 text-xs text-[#7F8EA8]">
            <div className="mb-1.5 flex items-center gap-2 font-semibold text-[#EEF2FF]">
              <Info className="h-4 w-4 text-[#38BDF8]" />
              Benchmark & Assumption Notes
            </div>
            <ul className="list-disc space-y-1 pl-5">
              {compareApi.data.methodology_notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
