import { useState } from "react";
import { Play, ShieldCheck } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { DataTable, type ColumnDef } from "../components/common/DataTable";
import { ErrorState } from "../components/common/ErrorState";
import { LoadingState } from "../components/common/LoadingState";
import { MetricCard } from "../components/common/MetricCard";
import { StatusBadge } from "../components/common/StatusBadge";
import { PageHeader } from "../components/layout/PageHeader";
import { useApi } from "../hooks/useApi";
import { runValidationSuite } from "../services/validation";
import type {
  CheckStatus,
  ValidationCheckItem,
  ValidationGreekRow,
} from "../types/validation";
import { formatNumber } from "../utils/formatting";

function statusVariant(status: CheckStatus): "positive" | "negative" | "violet" {
  if (status === "PASS") return "positive";
  if (status === "FAIL") return "negative";
  return "violet";
}

export function ValidationSuite() {
  const [S0, setS0] = useState(100);
  const [K, setK] = useState(100);
  const [r, setR] = useState(0.05);
  const [q, setQ] = useState(0.02);
  const [sigma, setSigma] = useState(0.2);
  const [T, setT] = useState(1.0);
  const [pairs, setPairs] = useState(10000);
  const [coverageTrials, setCoverageTrials] = useState(20);
  const [seed, setSeed] = useState(42);
  const [formError, setFormError] = useState<string | null>(null);

  const validationApi = useApi(runValidationSuite);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!Number.isFinite(S0) || S0 <= 0) return setFormError("Spot S0 must be > 0.");
    if (!Number.isFinite(K) || K <= 0) return setFormError("Strike K must be > 0.");
    if (!Number.isFinite(sigma) || sigma <= 0 || sigma > 5) {
      return setFormError("Volatility must be in (0, 5].");
    }
    if (!Number.isFinite(T) || T <= 0 || T > 30) {
      return setFormError("Maturity T must be in (0, 30] years.");
    }

    await validationApi.execute({
      S0,
      K,
      r,
      q,
      sigma,
      T,
      pairs,
      seed,
      coverage_trials: coverageTrials,
    });
  };

  const checkColumns: ColumnDef<ValidationCheckItem>[] = [
    {
      key: "title",
      header: "Validation Check",
      render: (row) => <span className="font-semibold text-[#EEF2FF]">{row.title}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <StatusBadge label={row.status} variant={statusVariant(row.status)} />,
    },
    {
      key: "metric",
      header: "Observed Metric",
      render: (row) => (
        <span className="text-[#38BDF8]">
          {row.metric_label}: {row.metric_value}
        </span>
      ),
    },
    {
      key: "threshold",
      header: "Criterion",
      render: (row) => <span className="text-[#7F8EA8]">{row.threshold}</span>,
    },
    {
      key: "detail",
      header: "Diagnostics",
      render: (row) => <span className="text-xs text-[#7F8EA8]">{row.detail}</span>,
    },
  ];

  const greekColumns: ColumnDef<ValidationGreekRow>[] = [
    {
      key: "greek",
      header: "Greek",
      render: (row) => <span className="font-semibold text-[#EEF2FF]">{row.greek}</span>,
    },
    {
      key: "mc_value",
      header: "Monte Carlo",
      align: "right",
      render: (row) => formatNumber(row.mc_value, 5),
    },
    {
      key: "bs_value",
      header: "Analytical BS",
      align: "right",
      render: (row) => formatNumber(row.bs_value, 5),
    },
    {
      key: "abs_diff",
      header: "Abs Diff",
      align: "right",
      render: (row) => formatNumber(row.abs_diff, 5),
    },
    {
      key: "rel_diff",
      header: "Rel Diff",
      align: "right",
      render: (row) => (row.rel_diff_pct !== null ? `${row.rel_diff_pct.toFixed(3)}%` : "—"),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <StatusBadge label={row.status} variant={statusVariant(row.status)} />,
    },
  ];

  const result = validationApi.data;
  const activeError = formError ?? validationApi.error;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Statistical Validation Suite"
        subtitle="8-part verification suite testing MC convergence, put-call parity, no-arbitrage bounds, 95% CI coverage, and Greeks"
      />

      <form
        onSubmit={handleRun}
        className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4"
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 lg:grid-cols-9">
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Spot S0</label>
            <input
              type="number"
              step="any"
              value={S0}
              onChange={(e) => setS0(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Strike K</label>
            <input
              type="number"
              step="any"
              value={K}
              onChange={(e) => setK(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Rate r</label>
            <input
              type="number"
              step="any"
              value={r}
              onChange={(e) => setR(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Yield q</label>
            <input
              type="number"
              step="any"
              value={q}
              onChange={(e) => setQ(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Vol σ</label>
            <input
              type="number"
              step="any"
              value={sigma}
              onChange={(e) => setSigma(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Maturity T</label>
            <input
              type="number"
              step="any"
              value={T}
              onChange={(e) => setT(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">Pairs</label>
            <input
              type="number"
              min={500}
              max={50000}
              value={pairs}
              onChange={(e) => setPairs(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#7F8EA8]">CI Trials</label>
            <input
              type="number"
              min={5}
              max={50}
              value={coverageTrials}
              onChange={(e) => setCoverageTrials(Number(e.target.value))}
              className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF]"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={validationApi.loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-[#6D5BFF] to-[#8B5CF6] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {validationApi.loading ? "Validating..." : "Run Validation"}
            </button>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-4 text-xs text-[#7F8EA8]">
          <label className="flex items-center gap-2">
            Seed:
            <input
              type="number"
              min={0}
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value))}
              className="w-20 rounded border border-[#1A2338] bg-[#060911] px-2 py-1 text-xs text-[#EEF2FF]"
            />
          </label>
        </div>
      </form>

      {activeError && (
        <ErrorState
          message={activeError}
          onDismiss={() => {
            setFormError(null);
            validationApi.clearError();
          }}
        />
      )}

      {validationApi.loading && (
        <LoadingState message="Executing 8-part Monte Carlo statistical validation suite..." />
      )}

      {!result && !validationApi.loading && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[#1A2338] bg-[#0D1322] p-10 text-center">
          <ShieldCheck className="h-8 w-8 text-[#38BDF8]" />
          <p className="mt-3 text-sm font-medium text-[#EEF2FF]">
            Click Run Validation to execute all 8 Monte Carlo statistical checks
          </p>
          <p className="mt-1 text-xs text-[#7F8EA8]">
            Benchmarks European MC, Greeks, parity invariants, convergence rate, and empirical 95% CI coverage.
          </p>
        </div>
      )}

      {result && !validationApi.loading && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Overall Verdict"
              value={result.overall_status}
              sublabel={`${result.pass_count} passed · ${result.warning_count} warnings · ${result.fail_count} failed`}
              tone={result.overall_status === "PASS" ? "positive" : result.overall_status === "FAIL" ? "negative" : "violet"}
            />
            <MetricCard
              label="Call CI Coverage"
              value={`${result.coverage.call_coverage_pct.toFixed(1)}%`}
              sublabel={`Nominal ${result.coverage.nominal_pct}% (${result.coverage.trials} trials)`}
              tone="blue"
            />
            <MetricCard
              label="Put CI Coverage"
              value={`${result.coverage.put_coverage_pct.toFixed(1)}%`}
              sublabel={`${result.coverage.pairs_per_trial.toLocaleString()} pairs / trial`}
              tone="violet"
            />
            <MetricCard
              label="Suite Execution Time"
              value={`${result.execution_time_ms.toFixed(1)} ms`}
              sublabel="8 quantitative invariants verified"
              tone="default"
            />
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[#EEF2FF]">
              8-Part Statistical Validation Scoreboard
            </h3>
            <DataTable
              columns={checkColumns}
              rows={result.checks}
              rowKey={(row) => row.id}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#EEF2FF]">
                  Percentage Pricing Error vs. Path Count
                </h3>
                <span className="text-xs text-[#7F8EA8]">Antithetic + Control Variates</span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.convergence}>
                    <CartesianGrid stroke="#1A2338" strokeDasharray="3 3" />
                    <XAxis dataKey="paths" stroke="#7F8EA8" tick={{ fill: "#7F8EA8", fontSize: 11 }} />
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
                    <Line
                      type="monotone"
                      dataKey="call_pct_error"
                      name="Call % Error"
                      stroke="#38BDF8"
                      strokeWidth={2}
                    />
                    <Line
                      type="monotone"
                      dataKey="put_pct_error"
                      name="Put % Error"
                      stroke="#9B8CFF"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#EEF2FF]">
                MC vs. Analytical Black-Scholes Greeks
              </h3>
              <DataTable
                columns={greekColumns}
                rows={result.greeks}
                rowKey={(row) => row.greek}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
