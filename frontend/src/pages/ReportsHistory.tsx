import { useCallback, useEffect, useState } from "react";
import {
  Download,
  Eye,
  FileSpreadsheet,
  GitCompare,
  RefreshCw,
  Trash2,
} from "lucide-react";

import { DataTable, type ColumnDef } from "../components/common/DataTable";
import { ErrorState } from "../components/common/ErrorState";
import { LoadingState } from "../components/common/LoadingState";
import { StatusBadge } from "../components/common/StatusBadge";
import { PageHeader } from "../components/layout/PageHeader";
import {
  deleteHistoryRun,
  fetchHistory,
  fetchRunDetail,
  getReportUrl,
} from "../services/history";
import type { StrikeRow } from "../types/pricing";
import type {
  SimulationRunDetail,
  SimulationRunSummary,
} from "../types/reports";
import {
  formatCurrency,
  formatNumber,
  formatPercent,
  formatTimestamp,
} from "../utils/formatting";

interface ReportsHistoryProps {
  onHistoryChanged?: () => void;
}

export function ReportsHistory({ onHistoryChanged }: ReportsHistoryProps) {
  const [symbolFilter, setSymbolFilter] = useState("");
  const [runs, setRuns] = useState<SimulationRunSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedDetail, setSelectedDetail] = useState<SimulationRunDetail | null>(null);
  const [compareAId, setCompareAId] = useState<string>("");
  const [compareBId, setCompareBId] = useState<string>("");

  const loadRuns = useCallback(async (filterSym?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchHistory(filterSym);
      setRuns(res.items);
      if (res.items.length >= 2) {
        setCompareAId((prev) => prev || String(res.items[0].id));
        setCompareBId((prev) => prev || String(res.items[1].id));
      } else if (res.items.length === 1) {
        setCompareAId(String(res.items[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load simulation history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadRuns(symbolFilter);
  };

  const handleInspect = async (id: number) => {
    setError(null);
    try {
      const detail = await fetchRunDetail(id);
      setSelectedDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load run detail.");
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await deleteHistoryRun(id);
      setRuns((prev) => prev.filter((item) => item.id !== id));
      if (selectedDetail?.summary.id === id) {
        setSelectedDetail(null);
      }
      if (onHistoryChanged) {
        onHistoryChanged();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete run.");
    }
  };

  const runA = runs.find((r) => String(r.id) === compareAId) ?? null;
  const runB = runs.find((r) => String(r.id) === compareBId) ?? null;

  const historyColumns: ColumnDef<SimulationRunSummary>[] = [
    { key: "id", header: "ID", render: (r) => <span className="text-[#7F8EA8]">#{r.id}</span> },
    {
      key: "symbol",
      header: "Ticker",
      render: (r) => <span className="font-semibold text-[#EEF2FF]">{r.symbol}</span>,
    },
    {
      key: "contract",
      header: "Contract",
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge
            label={r.option_type.toUpperCase()}
            variant={r.option_type === "call" ? "blue" : "violet"}
          />
          <span className="text-[#7F8EA8]">
            K={formatNumber(r.strike, 2)} ({r.maturity_days}d)
          </span>
        </div>
      ),
    },
    {
      key: "mc",
      header: "MC Euro",
      align: "right",
      render: (r) => (
        <span className="font-semibold text-[#38BDF8]">
          {formatCurrency(r.mc_euro, r.currency, 4)}
        </span>
      ),
    },
    {
      key: "bs",
      header: "BS Euro",
      align: "right",
      render: (r) => <span className="text-[#22C55E]">{formatCurrency(r.bs_euro, r.currency, 4)}</span>,
    },
    {
      key: "paths",
      header: "Paths",
      align: "right",
      render: (r) => r.total_paths.toLocaleString(),
    },
    {
      key: "time",
      header: "Timestamp",
      render: (r) => <span className="text-[#7F8EA8]">{formatTimestamp(r.created_at)}</span>,
    },
    {
      key: "actions",
      header: "Reports & Actions",
      align: "right",
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleInspect(r.id)}
            className="inline-flex items-center gap-1 rounded border border-[#1A2338] bg-[#060911] px-2 py-1 text-[11px] text-[#EEF2FF] hover:border-[#38BDF8]"
            title="Inspect full run"
          >
            <Eye className="h-3 w-3 text-[#38BDF8]" />
            Open
          </button>
          <a
            href={getReportUrl(r.id, "csv")}
            className="rounded border border-[#1A2338] bg-[#060911] px-2 py-1 text-[11px] text-[#7F8EA8] hover:border-[#38BDF8] hover:text-[#EEF2FF]"
          >
            CSV
          </a>
          <a
            href={getReportUrl(r.id, "json")}
            className="rounded border border-[#1A2338] bg-[#060911] px-2 py-1 text-[11px] text-[#7F8EA8] hover:border-[#38BDF8] hover:text-[#EEF2FF]"
          >
            JSON
          </a>
          <a
            href={getReportUrl(r.id, "pdf")}
            className="inline-flex items-center gap-1 rounded border border-[#1A2338] bg-[#060911] px-2 py-1 text-[11px] text-[#22C55E] hover:border-[#22C55E]"
          >
            <Download className="h-3 w-3" />
            PDF
          </a>
          <button
            type="button"
            onClick={() => void handleDelete(r.id)}
            className="rounded border border-[#1A2338] bg-[#060911] p-1 text-[#7F8EA8] hover:border-[#EF4444] hover:text-[#EF4444]"
            title="Delete saved run"
            aria-label={`Delete run ${r.id}`}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      ),
    },
  ];

  const detailRowColumns: ColumnDef<StrikeRow>[] = [
    { key: "type", header: "Type", render: (r) => r.type.toUpperCase() },
    { key: "strike", header: "Strike", align: "right", render: (r) => formatNumber(r.strike, 2) },
    { key: "iv", header: "Vol", align: "right", render: (r) => formatPercent(r.iv, 2) },
    { key: "mc_euro", header: "MC Euro", align: "right", render: (r) => formatNumber(r.mc_euro, 4) },
    { key: "ci", header: "95% CI", align: "right", render: (r) => `±${formatNumber(r.mc_euro_ci95, 4)}` },
    { key: "bs_euro", header: "BS Euro", align: "right", render: (r) => formatNumber(r.bs_euro, 4) },
    { key: "mc_am", header: "MC Amer", align: "right", render: (r) => formatNumber(r.mc_american, 4) },
    { key: "delta", header: "MC Δ", align: "right", render: (r) => formatNumber(r.mc_delta, 4) },
    { key: "gamma", header: "MC Γ", align: "right", render: (r) => formatNumber(r.mc_gamma, 4) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Simulation History"
        subtitle="SQLite/PostgreSQL-backed simulation ledger with CSV, JSON, and PDF report generation"
        actions={
          <form onSubmit={handleFilterSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value.toUpperCase())}
              placeholder="Filter ticker..."
              className="w-32 rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-xs text-[#EEF2FF]"
            />
            <button
              type="submit"
              className="rounded border border-[#1A2338] bg-[#0D1322] px-3 py-1.5 text-xs font-medium text-[#EEF2FF] hover:border-[#38BDF8]"
            >
              Filter
            </button>
            <button
              type="button"
              onClick={() => void loadRuns(symbolFilter)}
              className="rounded border border-[#1A2338] bg-[#0D1322] p-1.5 text-[#7F8EA8] hover:border-[#38BDF8] hover:text-[#EEF2FF]"
              title="Refresh history"
              aria-label="Refresh history"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </form>
        }
      />

      {error && <ErrorState message={error} onDismiss={() => setError(null)} />}

      {loading && <LoadingState message="Loading persisted simulation history..." />}

      {!loading && runs.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-[#1A2338] bg-[#0D1322] p-10 text-center">
          <FileSpreadsheet className="h-8 w-8 text-[#38BDF8]" />
          <p className="mt-3 text-sm font-medium text-[#EEF2FF]">
            No persisted simulation runs found
          </p>
          <p className="mt-1 text-xs text-[#7F8EA8]">
            Every pricing run executed in Option Pricer is automatically saved to the database.
          </p>
        </div>
      )}

      {!loading && runs.length > 0 && (
        <div className="space-y-6">
          <DataTable
            columns={historyColumns}
            rows={runs}
            rowKey={(r) => String(r.id)}
          />

          {selectedDetail && (
            <section className="space-y-3 rounded-lg border border-[#38BDF8]/40 bg-[#0D1322] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#EEF2FF]">
                    Run #{selectedDetail.summary.id} Details — {selectedDetail.summary.symbol} ({selectedDetail.summary.expiry_label})
                  </h2>
                  <p className="text-xs text-[#7F8EA8]">
                    Spot: {formatCurrency(selectedDetail.summary.spot, selectedDetail.summary.currency, 2)} ({selectedDetail.summary.spot_source}) • Engine v{selectedDetail.summary.engine_version}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={getReportUrl(selectedDetail.summary.id, "pdf")}
                    className="inline-flex items-center gap-1.5 rounded bg-[#22C55E] px-3 py-1.5 text-xs font-semibold text-[#060911] hover:bg-[#22C55E]/90"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF Report
                  </a>
                  <button
                    type="button"
                    onClick={() => setSelectedDetail(null)}
                    className="rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-xs text-[#7F8EA8] hover:text-[#EEF2FF]"
                  >
                    Close
                  </button>
                </div>
              </div>
              {selectedDetail.pricing.results[0] && (
                <DataTable
                  columns={detailRowColumns}
                  rows={selectedDetail.pricing.results[0].rows}
                  rowKey={(r, i) => `${r.type}-${r.strike}-${i}`}
                />
              )}
            </section>
          )}

          {runs.length >= 2 && (
            <section className="space-y-3 rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <GitCompare className="h-4 w-4 text-[#9B8CFF]" />
                  <h2 className="text-sm font-semibold text-[#EEF2FF]">
                    Compare Two Historical Runs
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    aria-label="Select Run A"
                    value={compareAId}
                    onChange={(e) => setCompareAId(e.target.value)}
                    className="rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1 text-[#EEF2FF]"
                  >
                    {runs.map((r) => (
                      <option key={r.id} value={r.id}>
                        Run #{r.id} ({r.symbol} K={r.strike} {r.maturity_days}d)
                      </option>
                    ))}
                  </select>
                  <span className="text-[#7F8EA8]">vs</span>
                  <select
                    aria-label="Select Run B"
                    value={compareBId}
                    onChange={(e) => setCompareBId(e.target.value)}
                    className="rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1 text-[#EEF2FF]"
                  >
                    {runs.map((r) => (
                      <option key={r.id} value={r.id}>
                        Run #{r.id} ({r.symbol} K={r.strike} {r.maturity_days}d)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {runA && runB && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-[#1A2338] text-left text-[#7F8EA8]">
                        <th className="py-2 pr-3">Metric / Input</th>
                        <th className="py-2 pr-3">Run #{runA.id} ({runA.symbol})</th>
                        <th className="py-2 pr-3">Run #{runB.id} ({runB.symbol})</th>
                        <th className="py-2 text-right">Delta (A − B)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1A2338]/60">
                      {[
                        ["Spot", runA.spot, runB.spot, 2],
                        ["Strike", runA.strike, runB.strike, 2],
                        ["Maturity (days)", runA.maturity_days, runB.maturity_days, 0],
                        ["Volatility Used", runA.vol_used, runB.vol_used, 4],
                        ["Risk-Free Rate r", runA.r, runB.r, 4],
                        ["Dividend Yield q", runA.q, runB.q, 4],
                        ["MC European", runA.mc_euro, runB.mc_euro, 4],
                        ["BS European", runA.bs_euro, runB.bs_euro, 4],
                        ["MC American (LSM)", runA.mc_american, runB.mc_american, 4],
                        ["MC Std Error", runA.mc_euro_se, runB.mc_euro_se, 4],
                      ].map(([label, aVal, bVal, dec]) => {
                        const a = Number(aVal);
                        const b = Number(bVal);
                        const d = Number(dec);
                        const diff = a - b;
                        return (
                          <tr key={String(label)}>
                            <td className="py-2 pr-3 font-medium text-[#EEF2FF]">{label}</td>
                            <td className="py-2 pr-3 text-[#7F8EA8]">{a.toFixed(d)}</td>
                            <td className="py-2 pr-3 text-[#7F8EA8]">{b.toFixed(d)}</td>
                            <td className={`py-2 text-right ${diff >= 0 ? "text-[#22C55E]" : "text-[#EF4444]"}`}>
                              {diff >= 0 ? "+" : ""}
                              {diff.toFixed(d)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
