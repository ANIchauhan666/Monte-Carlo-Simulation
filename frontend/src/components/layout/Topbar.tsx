import { Menu, RefreshCw } from "lucide-react";
import type { MarketSnapshotResponse } from "../../types/market";
import type { PricingResponse } from "../../types/pricing";
import { formatCurrency, formatNumber, formatPercent } from "../../utils/formatting";
import { StatusBadge } from "../common/StatusBadge";

interface TopbarProps {
  onOpenMobile: () => void;
  apiOnline: boolean | null;
  engineVersion: string | null;
  onRefreshHealth: () => void;
  activeSymbol: string;
  snapshot: MarketSnapshotResponse | null;
  latestPricing: PricingResponse | null;
}

export function Topbar({
  onOpenMobile,
  apiOnline,
  engineVersion,
  onRefreshHealth,
  activeSymbol,
  snapshot,
  latestPricing,
}: TopbarProps) {
  const firstExpiry = latestPricing?.results[0] ?? null;
  const spotVal = snapshot?.spot ?? latestPricing?.context.spot ?? null;
  const currency = snapshot?.currency ?? latestPricing?.context.currency ?? "USD";
  const atmRow =
    firstExpiry && firstExpiry.rows.length > 0 && spotVal !== null
      ? firstExpiry.rows.reduce((best, curr) =>
          Math.abs(curr.strike - spotVal) < Math.abs(best.strike - spotVal) ? curr : best
        )
      : null;

  return (
    <header className="border-b border-[#1A2338] bg-[#080C17]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 lg:px-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobile}
            className="rounded border border-[#1A2338] bg-[#0D1322] p-1.5 text-[#EEF2FF] hover:border-[#7C5CFF] lg:hidden"
            aria-label="Open controls drawer"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-[#7C5CFF] to-[#38BDF8] text-[10px] font-bold text-white shadow-sm">
              Q
            </span>
            <span className="text-sm font-bold tracking-tight text-[#EEF2FF]">
              QuantLab
            </span>
            <span className="text-xs font-medium text-[#7F8EA8]">Terminal</span>
          </div>

          <div className="hidden items-center gap-1.5 xl:flex">
            <span className="rounded border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 px-2 py-0.5 text-[10px] font-semibold text-[#C4B5FD]">
              MC Engine LIVE
            </span>
            <span className="rounded border border-[#1A2338] bg-[#0D1322] px-2 py-0.5 text-[10px] text-[#7F8EA8]">
              Antithetic + CV + LSM
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#7F8EA8]">
            {snapshot?.symbol ?? activeSymbol}
          </span>
          <span className="font-mono text-base font-bold tabular-nums text-[#22C55E]">
            {spotVal !== null ? formatCurrency(spotVal, currency, 2) : "—"}
          </span>
          {snapshot && (
            <StatusBadge
              label={snapshot.is_live_quote ? "LIVE QUOTE" : "CLOSE PROXY"}
              variant={snapshot.is_live_quote ? "positive" : "blue"}
            />
          )}
        </div>

        <div className="flex items-center gap-2">
          {apiOnline === null ? (
            <StatusBadge label="Checking API..." variant="neutral" />
          ) : apiOnline ? (
            <StatusBadge
              label={`FastAPI Connected${engineVersion ? ` (v${engineVersion})` : ""}`}
              variant="positive"
            />
          ) : (
            <StatusBadge label="Backend Offline" variant="negative" />
          )}
          <span className="hidden rounded border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 px-2 py-0.5 text-[10px] font-medium text-[#C4B5FD] sm:inline-block">
            Obsidian Dark
          </span>
          <button
            type="button"
            onClick={onRefreshHealth}
            className="rounded border border-[#1A2338] bg-[#0D1322] p-1.5 text-[#7F8EA8] hover:border-[#7C5CFF] hover:text-[#EEF2FF]"
            title="Recheck backend connection"
            aria-label="Recheck backend connection"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-[#1A2338]/80 bg-[#060911] px-4 py-1.5 text-[11px] font-mono tabular-nums text-[#7F8EA8] lg:px-5">
        <span>
          EWMA VOL{" "}
          <strong className="text-[#A78BFA]">
            {snapshot ? formatPercent(snapshot.hist_vol, 2) : "—"}
          </strong>
        </span>
        <span>
          1Y RATE{" "}
          <strong className="text-[#38BDF8]">
            {snapshot ? formatPercent(snapshot.risk_free_rate_1y, 2) : "—"}
          </strong>
        </span>
        <span>
          DIV YIELD{" "}
          <strong className="text-[#F59E0B]">
            {snapshot ? formatPercent(snapshot.dividend_yield, 2) : "—"}
          </strong>
        </span>
        <span>
          MC ATM{" "}
          <strong className="text-[#22C55E]">
            {atmRow ? formatNumber(atmRow.mc_euro, 4) : "—"}
          </strong>
        </span>
        <span>
          BS BENCH{" "}
          <strong className="text-[#EEF2FF]">
            {atmRow ? formatNumber(atmRow.bs_euro, 4) : "—"}
          </strong>
        </span>
        <span>
          EARLY EX{" "}
          <strong className="text-[#38BDF8]">
            {atmRow ? formatNumber(atmRow.early_ex_premium, 4) : "—"}
          </strong>
        </span>
        <span className="hidden md:inline">
          EXPIRY{" "}
          <strong className="text-[#EEF2FF]">
            {firstExpiry ? `${firstExpiry.meta.expiry} (${firstExpiry.meta.days}d)` : "—"}
          </strong>
        </span>
      </div>
    </header>
  );
}
