import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Calculator,
  Clock,
  FileSpreadsheet,
  GitCompare,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";

import { StrikeExposureGrid } from "../components/charts/StrikeExposureGrid";
import { DataTable, type ColumnDef } from "../components/common/DataTable";
import { ErrorState } from "../components/common/ErrorState";
import { LoadingState } from "../components/common/LoadingState";
import { MetricCard } from "../components/common/MetricCard";
import { StatusBadge } from "../components/common/StatusBadge";
import { SymbolSearchInput } from "../components/common/SymbolSearchInput";
import { PageHeader } from "../components/layout/PageHeader";
import type { AppRoute } from "../components/layout/Sidebar";
import type { MarketSnapshotResponse } from "../types/market";
import type { PricingResponse } from "../types/pricing";
import {
  formatCurrency,
  formatNumber,
  formatPercent,
  formatTimestamp,
} from "../utils/formatting";

export interface RecentRunEntry {
  id: string;
  runId?: number | null;
  symbol: string;
  currency: string;
  optionType: string;
  strike: number;
  expiry: string;
  days: number;
  mcEuro: number;
  bsEuro: number;
  mcEuroSe: number;
  paths: number;
  executionTimeMs: number;
  timestamp: string;
}

interface DashboardProps {
  activeSymbol: string;
  quickSymbols: string[];
  snapshot: MarketSnapshotResponse | null;
  latestPricing: PricingResponse | null;
  loading: boolean;
  simulatingChain: boolean;
  error: string | null;
  onDismissError: () => void;
  onInspectSymbol: (symbol: string) => void;
  recentRuns: RecentRunEntry[];
  onNavigate: (route: AppRoute, symbol?: string) => void;
}

export function Dashboard({
  activeSymbol,
  quickSymbols,
  snapshot,
  latestPricing,
  loading,
  simulatingChain,
  error,
  onDismissError,
  onInspectSymbol,
  recentRuns,
  onNavigate,
}: DashboardProps) {
  const [symbolInput, setSymbolInput] = useState(activeSymbol);

  useEffect(() => {
    setSymbolInput(activeSymbol);
  }, [activeSymbol]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = symbolInput.trim();
    if (!cleaned) return;
    onInspectSymbol(cleaned);
  };

  const latestRun = recentRuns[0] ?? null;
  const analyzedTickers = Array.from(new Set(recentRuns.map((r) => r.symbol)));
  const displaySymbol = snapshot?.symbol ?? activeSymbol;
  const firstExpiry = latestPricing?.results[0] ?? null;

  const recentColumns: ColumnDef<RecentRunEntry>[] = [
    {
      key: "symbol",
      header: "Ticker",
      render: (r) => <span className="font-semibold text-[#EEF2FF]">{r.symbol}</span>,
    },
    {
      key: "type",
      header: "Contract",
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge
            label={r.optionType.toUpperCase()}
            variant={r.optionType === "call" ? "positive" : "negative"}
          />
          <span className="font-mono text-[#7F8EA8]">
            K={formatNumber(r.strike, 2)} ({r.days}d)
          </span>
        </div>
      ),
    },
    {
      key: "mcEuro",
      header: "MC Euro",
      align: "right",
      render: (r) => (
        <span className="font-mono font-semibold text-[#22C55E]">
          {formatCurrency(r.mcEuro, r.currency, 4)}
        </span>
      ),
    },
    {
      key: "bsEuro",
      header: "BS Euro",
      align: "right",
      render: (r) => (
        <span className="font-mono text-[#38BDF8]">{formatCurrency(r.bsEuro, r.currency, 4)}</span>
      ),
    },
    {
      key: "se",
      header: "Std Error",
      align: "right",
      render: (r) => <span className="font-mono">{formatNumber(r.mcEuroSe, 4)}</span>,
    },
    {
      key: "paths",
      header: "Paths",
      align: "right",
      render: (r) => <span className="font-mono">{r.paths.toLocaleString()}</span>,
    },
    {
      key: "timestamp",
      header: "Timestamp",
      align: "right",
      render: (r) => <span className="text-[#7F8EA8]">{formatTimestamp(r.timestamp)}</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Terminal Dashboard"
        subtitle="Multi-panel strike exposure, live market provenance, and Monte Carlo chain analytics"
        actions={
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <SymbolSearchInput
              value={symbolInput}
              onChange={setSymbolInput}
              onSelectSymbol={onInspectSymbol}
              placeholder="Ticker or company (Apple, AAPL)"
              wrapperClassName="relative w-56"
              inputClassName="w-full rounded-md border border-[#1A2338] bg-[#0D1322] px-3 py-1.5 text-xs text-[#EEF2FF] placeholder-[#7F8EA8] focus:border-[#7C5CFF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#6D5BFF] to-[#8B5CF6] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              {loading ? "Loading..." : "Inspect Market"}
            </button>
          </form>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#7F8EA8]">Quick lookup:</span>
          {quickSymbols.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => {
                setSymbolInput(sym);
                onInspectSymbol(sym);
              }}
              className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                displaySymbol === sym
                  ? "border-[#7C5CFF]/70 bg-[#7C5CFF]/20 text-[#EEF2FF]"
                  : "border-[#1A2338] bg-[#0D1322] text-[#7F8EA8] hover:border-[#7C5CFF]/50 hover:text-[#EEF2FF]"
              }`}
            >
              {sym}
            </button>
          ))}
        </div>
        {simulatingChain && (
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#A78BFA]">
            <Sparkles className="h-3 w-3 animate-pulse" />
            Simulating {displaySymbol} option strike grid...
          </span>
        )}
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard
          label="Live / Reference Spot"
          value={snapshot ? formatCurrency(snapshot.spot, snapshot.currency, 2) : "Unavailable"}
          sublabel={snapshot ? snapshot.spot_source : "Select or search a ticker"}
          tone="positive"
        />
        <MetricCard
          label="Latest MC Option Price"
          value={latestRun ? formatCurrency(latestRun.mcEuro, latestRun.currency, 4) : "Unavailable"}
          sublabel={
            latestRun
              ? `${latestRun.symbol} ${latestRun.optionType.toUpperCase()} K=${formatNumber(latestRun.strike, 2)}`
              : "Auto-simulate or run Option Pricer"
          }
          tone="blue"
        />
        <MetricCard
          label="Latest Black-Scholes"
          value={latestRun ? formatCurrency(latestRun.bsEuro, latestRun.currency, 4) : "Unavailable"}
          sublabel={latestRun ? `${latestRun.expiry} (${latestRun.days}d)` : "Analytical benchmark"}
          tone="positive"
        />
        <MetricCard
          label="Last Simulation / SE"
          value={latestRun ? `${latestRun.paths.toLocaleString()} paths` : "Unavailable"}
          sublabel={latestRun ? `SE ±${formatNumber(latestRun.mcEuroSe, 4)} · ${latestRun.executionTimeMs.toFixed(1)} ms` : "No run yet"}
          tone="violet"
        />
        <MetricCard
          label="Completed Simulations"
          value={String(recentRuns.length)}
          sublabel={`${analyzedTickers.length} ticker(s) stored in ledger`}
          tone="default"
        />
      </section>

      {error && <ErrorState message={error} onDismiss={onDismissError} />}

      {snapshot && (
        <div className="rounded-lg border border-[#1A2338] bg-[#0D1322] px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#22C55E]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#22C55E]">
              MARKET INSIGHT
            </span>
            <span className="text-[#EEF2FF]">
              <strong>{snapshot.symbol}</strong> spot{" "}
              <strong className="font-mono text-[#22C55E]">
                {formatCurrency(snapshot.spot, snapshot.currency, 2)}
              </strong>{" "}
              · EWMA vol{" "}
              <strong className="font-mono text-[#A78BFA]">{formatPercent(snapshot.hist_vol, 2)}</strong> · 1Y rate{" "}
              <strong className="font-mono text-[#38BDF8]">
                {formatPercent(snapshot.risk_free_rate_1y, 2)}
              </strong>{" "}
              ({snapshot.curve_source})
            </span>
          </div>
          {snapshot.warnings.length > 0 && (
            <div className="mt-2 flex items-start gap-2 rounded border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-3 py-1.5 text-[11px] text-[#FDE68A]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
              <div className="space-y-0.5">
                {snapshot.warnings.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {loading && !snapshot && <LoadingState message="Fetching market quote, dividend proxy, and yield curve..." />}

      {firstExpiry && firstExpiry.rows.length > 0 && (
        <StrikeExposureGrid
          symbol={latestPricing?.context.symbol ?? displaySymbol}
          spot={latestPricing?.context.spot ?? snapshot?.spot ?? firstExpiry.rows[0].spot}
          currency={latestPricing?.context.currency ?? snapshot?.currency ?? "USD"}
          expiryResult={firstExpiry}
        />
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7F8EA8]">
              Yield Curve Tenors & Quick Launch
            </h2>
            {snapshot && (
              <span className="flex items-center gap-1 text-[10px] text-[#7F8EA8]">
                <Clock className="h-3 w-3" />
                {formatTimestamp(snapshot.retrieved_at)}
              </span>
            )}
          </div>

          {snapshot && snapshot.curve_points.length > 0 && (
            <div className="mb-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {snapshot.curve_points.map((pt) => (
                <div
                  key={pt.tenor_years}
                  className="flex items-center justify-between rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 font-mono text-[11px]"
                >
                  <span className="text-[#7F8EA8]">{pt.tenor_years.toFixed(2)}Y</span>
                  <span className="font-semibold text-[#38BDF8]">{formatPercent(pt.rate, 2)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
            <button
              type="button"
              onClick={() => onNavigate("pricer", displaySymbol)}
              className="flex items-center justify-between rounded-md border border-[#1A2338] bg-[#060911] px-3 py-2 text-left transition-colors hover:border-[#7C5CFF]"
            >
              <span className="flex items-center gap-2 text-xs font-medium text-[#EEF2FF]">
                <Calculator className="h-3.5 w-3.5 text-[#7C5CFF]" />
                Option Pricer ({displaySymbol})
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#7F8EA8]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("simulation", displaySymbol)}
              className="flex items-center justify-between rounded-md border border-[#1A2338] bg-[#060911] px-3 py-2 text-left transition-colors hover:border-[#38BDF8]"
            >
              <span className="flex items-center gap-2 text-xs font-medium text-[#EEF2FF]">
                <Activity className="h-3.5 w-3.5 text-[#38BDF8]" />
                Simulation Lab
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#7F8EA8]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("equity-sim", displaySymbol)}
              className="flex items-center justify-between rounded-md border border-[#1A2338] bg-[#060911] px-3 py-2 text-left transition-colors hover:border-[#22C55E]"
            >
              <span className="flex items-center gap-2 text-xs font-medium text-[#EEF2FF]">
                <TrendingUp className="h-3.5 w-3.5 text-[#22C55E]" />
                Equity Simulator (CAPM)
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#7F8EA8]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("compare", displaySymbol)}
              className="flex items-center justify-between rounded-md border border-[#1A2338] bg-[#060911] px-3 py-2 text-left transition-colors hover:border-[#7C5CFF]"
            >
              <span className="flex items-center gap-2 text-xs font-medium text-[#EEF2FF]">
                <GitCompare className="h-3.5 w-3.5 text-[#A78BFA]" />
                Compare Models (MC vs CRR)
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#7F8EA8]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("validation", displaySymbol)}
              className="flex items-center justify-between rounded-md border border-[#1A2338] bg-[#060911] px-3 py-2 text-left transition-colors hover:border-[#22C55E]"
            >
              <span className="flex items-center gap-2 text-xs font-medium text-[#EEF2FF]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#22C55E]" />
                8-Part Validation Suite
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#7F8EA8]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("history")}
              className="flex items-center justify-between rounded-md border border-[#1A2338] bg-[#060911] px-3 py-2 text-left transition-colors hover:border-[#38BDF8]"
            >
              <span className="flex items-center gap-2 text-xs font-medium text-[#EEF2FF]">
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#38BDF8]" />
                Reports & Ledger
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#7F8EA8]" />
            </button>
          </div>
        </section>

        <section className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-4 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7F8EA8]">
              Recent Pricing Activity
            </h2>
            <span className="text-[11px] text-[#7F8EA8]">SQLite / PostgreSQL Ledger</span>
          </div>
          <DataTable
            columns={recentColumns}
            rows={recentRuns}
            rowKey={(r) => r.id}
            emptyMessage="No pricing simulations completed yet. Enable Auto-simulate or open Option Pricer."
          />
        </section>
      </div>
    </div>
  );
}
