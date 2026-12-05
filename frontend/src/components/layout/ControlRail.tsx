import { useEffect, useState } from "react";
import { RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";

import type { ExpiryItem, MarketSnapshotResponse } from "../../types/market";
import type { PricingResponse } from "../../types/pricing";
import { formatCurrency, formatNumber, formatPercent } from "../../utils/formatting";

interface ControlRailProps {
  activeSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  daysPreset: string;
  onChangeDaysPreset: (days: string) => void;
  nstrikes: number;
  onChangeNstrikes: (n: number) => void;
  autoSimulate: boolean;
  onToggleAutoSimulate: (val: boolean) => void;
  onRefreshAll: (overrideSymbol?: string) => void;
  loading: boolean;
  expiries: ExpiryItem[];
  snapshot: MarketSnapshotResponse | null;
  latestPricing: PricingResponse | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const QUICK_SYMBOLS = ["AAPL", "TSLA", "MSFT", "NVDA", "RELIANCE.NS"];
const DAYS_PRESETS = ["pick", "7", "30", "90", "180", "ladder"];

export function ControlRail({
  activeSymbol,
  onSelectSymbol,
  daysPreset,
  onChangeDaysPreset,
  nstrikes,
  onChangeNstrikes,
  autoSimulate,
  onToggleAutoSimulate,
  onRefreshAll,
  loading,
  expiries,
  snapshot,
  latestPricing,
  mobileOpen,
  onCloseMobile,
}: ControlRailProps) {
  const [symbolDraft, setSymbolDraft] = useState(activeSymbol);

  useEffect(() => {
    setSymbolDraft(activeSymbol);
  }, [activeSymbol]);

  const firstExpiry = latestPricing?.results[0] ?? null;
  const spotVal = snapshot?.spot ?? latestPricing?.context.spot ?? null;
  const currency = snapshot?.currency ?? latestPricing?.context.currency ?? "USD";
  const atmRow =
    firstExpiry && firstExpiry.rows.length > 0 && spotVal !== null
      ? firstExpiry.rows.reduce((best, curr) =>
          Math.abs(curr.strike - spotVal) < Math.abs(best.strike - spotVal) ? curr : best
        )
      : null;

  const submitSymbol = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = symbolDraft.trim().toUpperCase();
    if (!cleaned) return;
    onSelectSymbol(cleaned);
    onCloseMobile();
  };

  const railBody = (
    <div className="flex h-full flex-col gap-3 overflow-y-auto border-r border-[#1A2338] bg-[#090E1A] p-3.5 text-xs">
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/40 bg-[#22C55E]/10 px-2.5 py-1 text-[11px] font-medium text-[#22C55E]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
          Market Feed Active
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded p-1 text-[#7F8EA8] hover:bg-[#0D1322] hover:text-[#EEF2FF] lg:hidden"
          aria-label="Close controls"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <section className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-3">
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[#EEF2FF]">
          <span>Symbol Selection</span>
          <SlidersHorizontal className="h-3 w-3 text-[#7C5CFF]" />
        </div>

        <form onSubmit={submitSymbol} className="mb-2.5 flex gap-1.5">
          <input
            type="text"
            value={symbolDraft}
            onChange={(e) => setSymbolDraft(e.target.value.toUpperCase())}
            placeholder="Ticker (AAPL)"
            aria-label="Control rail symbol input"
            className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-xs text-[#EEF2FF] placeholder-[#7F8EA8] focus:border-[#7C5CFF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded border border-[#1A2338] bg-[#11192C] px-2 text-[#EEF2FF] hover:border-[#7C5CFF] disabled:opacity-50"
            title="Fetch symbol"
            aria-label="Fetch symbol"
          >
            <Search className="h-3.5 w-3.5 text-[#A78BFA]" />
          </button>
        </form>

        <div className="mb-2.5 flex flex-wrap gap-1">
          {QUICK_SYMBOLS.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => {
                onSelectSymbol(sym);
                onCloseMobile();
              }}
              className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                activeSymbol === sym
                  ? "border-[#7C5CFF]/70 bg-[#7C5CFF]/20 text-[#EEF2FF]"
                  : "border-[#1A2338] bg-[#060911] text-[#7F8EA8] hover:text-[#EEF2FF]"
              }`}
            >
              {sym}
            </button>
          ))}
        </div>

        <div className="rounded border border-[#1A2338] bg-[#060911] px-2.5 py-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#EEF2FF]">{snapshot?.symbol ?? activeSymbol}</span>
            <span className="rounded bg-[#38BDF8]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#38BDF8]">
              {currency}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[10px] text-[#7F8EA8]">
            {snapshot?.spot_source ?? "Yahoo Finance + FRED Curve"}
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-3">
        <div className="mb-2 text-[11px] font-semibold text-[#EEF2FF]">
          Expiration & Strike Grid
        </div>

        <label className="mb-1 block text-[10px] uppercase tracking-wider text-[#7F8EA8]">
          Primary Expiration / Days
        </label>
        <select
          value={daysPreset}
          onChange={(e) => onChangeDaysPreset(e.target.value)}
          className="mb-2.5 w-full rounded border border-[#1A2338] bg-[#060911] px-2 py-1.5 text-xs text-[#EEF2FF] focus:border-[#7C5CFF] focus:outline-none"
        >
          <option value="pick">pick (Nearest ~30d Expiry)</option>
          <option value="ladder">ladder (7d / 30d / 90d / 180d)</option>
          {expiries.slice(0, 8).map((item) => (
            <option key={item.expiry} value={String(item.days)}>
              {item.expiry} ({item.days} DTE)
            </option>
          ))}
        </select>

        <div className="mb-2.5 flex flex-wrap gap-1">
          {DAYS_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeDaysPreset(preset)}
              className={`rounded border px-2 py-0.5 text-[10px] font-medium ${
                daysPreset === preset
                  ? "border-[#7C5CFF]/70 bg-[#7C5CFF]/20 text-[#EEF2FF]"
                  : "border-[#1A2338] bg-[#060911] text-[#7F8EA8] hover:text-[#EEF2FF]"
              }`}
            >
              {/^\d+$/.test(preset) ? `${preset}DTE` : preset}
            </button>
          ))}
        </div>

        <label className="mb-1 block text-[10px] uppercase tracking-wider text-[#7F8EA8]">
          Strikes Grid Around Spot
        </label>
        <select
          value={nstrikes}
          onChange={(e) => onChangeNstrikes(Number(e.target.value))}
          className="mb-3 w-full rounded border border-[#1A2338] bg-[#060911] px-2 py-1.5 text-xs text-[#EEF2FF] focus:border-[#7C5CFF] focus:outline-none"
        >
          {[5, 9, 13, 17, 21].map((count) => (
            <option key={count} value={count}>
              {count} strikes
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => onRefreshAll()}
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-gradient-to-r from-[#6D5BFF] to-[#8B5CF6] px-3 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Refreshing..." : "Refresh Data"}
        </button>
      </section>

      <section className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-3">
        <div className="mb-1.5 text-[11px] font-semibold text-[#EEF2FF]">Auto-Simulate</div>
        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#7F8EA8]">
          <input
            type="checkbox"
            checked={autoSimulate}
            onChange={(e) => onToggleAutoSimulate(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#7C5CFF]"
          />
          Auto-simulate chain on fetch
        </label>
      </section>

      <section className="rounded-lg border border-[#1A2338] bg-[#0D1322] p-3">
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[#EEF2FF]">
          <span>Key Levels</span>
          <span className="text-[10px] font-normal text-[#7F8EA8]">Monospace</span>
        </div>
        <dl className="space-y-1.5 font-mono text-[11px] tabular-nums">
          <div className="flex items-center justify-between">
            <dt className="text-[#7F8EA8]">SPOT PRICE</dt>
            <dd className="font-semibold text-[#22C55E]">
              {spotVal !== null ? formatCurrency(spotVal, currency, 2) : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#7F8EA8]">MC ATM CALL</dt>
            <dd className="font-semibold text-[#22C55E]">
              {atmRow ? formatNumber(atmRow.mc_euro, 4) : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#7F8EA8]">BS BENCHMARK</dt>
            <dd className="text-[#38BDF8]">
              {atmRow ? formatNumber(atmRow.bs_euro, 4) : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#7F8EA8]">HIST VOL</dt>
            <dd className="text-[#A78BFA]">
              {snapshot ? formatPercent(snapshot.hist_vol, 2) : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#7F8EA8]">1Y RATE</dt>
            <dd className="text-[#38BDF8]">
              {snapshot ? formatPercent(snapshot.risk_free_rate_1y, 2) : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#7F8EA8]">DIV YIELD</dt>
            <dd className="text-[#F59E0B]">
              {snapshot ? formatPercent(snapshot.dividend_yield, 2) : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#7F8EA8]">EARLY EX PREM</dt>
            <dd className="text-[#EF4444]">
              {atmRow ? formatNumber(atmRow.early_ex_premium, 4) : "—"}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:block">{railBody}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full w-64">{railBody}</div>
        </div>
      )}
    </>
  );
}
