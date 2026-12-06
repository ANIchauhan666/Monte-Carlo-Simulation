import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Calculator, Clock, Download, Search } from "lucide-react";

import { PricesByStrikeChart } from "../components/charts/PricesByStrikeChart";
import { DataTable, type ColumnDef } from "../components/common/DataTable";
import { ErrorState } from "../components/common/ErrorState";
import { LoadingState } from "../components/common/LoadingState";
import { MetricCard } from "../components/common/MetricCard";
import { StatusBadge } from "../components/common/StatusBadge";
import { PageHeader } from "../components/layout/PageHeader";
import { useApi } from "../hooks/useApi";
import { usePricing } from "../hooks/usePricing";
import { fetchSymbolExpiries } from "../services/market";
import type {
  ExerciseStyle,
  OptionTypeMode,
  PricingRequest,
  PricingResponse,
  StrikeRow,
} from "../types/pricing";
import {
  formatCurrency,
  formatNumber,
  formatPercent,
  formatTimestamp,
} from "../utils/formatting";
import { parseStrikeList, validatePricingRequest } from "../utils/validation";

type StrikeMode = "grid" | "single" | "custom";

interface OptionPricerProps {
  initialSymbol?: string;
  onPricingComplete?: (response: PricingResponse) => void;
  onSymbolUsed?: (symbol: string) => void;
}

export function OptionPricer({ initialSymbol, onPricingComplete, onSymbolUsed }: OptionPricerProps) {
  const [symbol, setSymbol] = useState(initialSymbol ?? "AAPL");
  const [daysInput, setDaysInput] = useState("pick");
  const [optionType, setOptionType] = useState<OptionTypeMode>("auto");
  const [exerciseStyle, setExerciseStyle] = useState<ExerciseStyle>("both");
  const [strikeMode, setStrikeMode] = useState<StrikeMode>("grid");
  const [singleStrike, setSingleStrike] = useState("");
  const [customStrikes, setCustomStrikes] = useState("");
  const [nstrikes, setNstrikes] = useState(9);
  const [pairs, setPairs] = useState(10000);
  const [seedInput, setSeedInput] = useState("42");
  const [stepsInput, setStepsInput] = useState("");

  const [useMarketChain, setUseMarketChain] = useState(true);
  const [spotOverride, setSpotOverride] = useState("");
  const [rOverride, setROverride] = useState("");
  const [qOverride, setQOverride] = useState("");
  const [sigmaOverride, setSigmaOverride] = useState("");

  const [formError, setFormError] = useState<string | null>(null);
  const [selectedExpiryIdx, setSelectedExpiryIdx] = useState(0);

  const expiriesApi = useApi(fetchSymbolExpiries);
  const pricing = usePricing();

  useEffect(() => {
    if (initialSymbol && initialSymbol.trim()) {
      setSymbol(initialSymbol.trim().toUpperCase());
    }
  }, [initialSymbol]);

  useEffect(() => {
    setSelectedExpiryIdx(0);
  }, [pricing.data]);

  const handleLoadExpiries = async () => {
    setFormError(null);
    const cleaned = symbol.trim();
    if (!cleaned) {
      setFormError("Enter a ticker symbol or company name before loading expiries.");
      return;
    }
    setSymbol(cleaned);
    const res = await expiriesApi.execute(cleaned);
    if (res) {
      setSymbol(res.symbol);
      onSymbolUsed?.(res.symbol);
    }
  };

  const handleRunPricing = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    let parsedStrike: number | null = null;
    let parsedStrikes: number[] | null = null;
    try {
      if (strikeMode === "single") {
        const val = Number(singleStrike.trim());
        if (!Number.isFinite(val) || val <= 0) {
          throw new Error("Single strike must be a positive number.");
        }
        parsedStrike = val;
      } else if (strikeMode === "custom") {
        parsedStrikes = parseStrikeList(customStrikes);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Invalid strike input.");
      return;
    }

    const parseOptionalFloat = (raw: string, label: string): number | null => {
      const trimmed = raw.trim();
      if (!trimmed) return null;
      const val = Number(trimmed);
      if (!Number.isFinite(val)) {
        throw new Error(`${label} must be a valid finite number.`);
      }
      return val;
    };

    let req: PricingRequest;
    try {
      const seed = seedInput.trim() === "" ? null : Number(seedInput.trim());
      const steps = stepsInput.trim() === "" ? null : Number(stepsInput.trim());
      if (steps !== null && (!Number.isInteger(steps) || steps < 1 || steps > 504)) {
        throw new Error("Time steps must be an integer between 1 and 504.");
      }
      req = {
        symbol: symbol.trim(),
        days: daysInput.trim() || "pick",
        option_type: optionType,
        exercise_style: exerciseStyle,
        strike: parsedStrike,
        strikes: parsedStrikes,
        nstrikes,
        pairs,
        seed,
        spot: parseOptionalFloat(spotOverride, "Spot override"),
        r: parseOptionalFloat(rOverride, "Risk-free rate override"),
        q: parseOptionalFloat(qOverride, "Dividend yield override"),
        sigma: parseOptionalFloat(sigmaOverride, "Volatility override"),
        use_market_chain: useMarketChain,
        steps,
      };
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Invalid parameter.");
      return;
    }

    const validationError = validatePricingRequest(req);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const result = await pricing.execute(req);
    if (result && onPricingComplete) {
      onPricingComplete(result);
    }
  };

  const activeResult = useMemo(() => {
    if (!pricing.data || pricing.data.results.length === 0) return null;
    return pricing.data.results[selectedExpiryIdx] ?? pricing.data.results[0];
  }, [pricing.data, selectedExpiryIdx]);

  const featuredRow = useMemo(() => {
    if (!activeResult || activeResult.rows.length === 0 || !pricing.data) return null;
    const spot = pricing.data.context.spot;
    return activeResult.rows.reduce((best, curr) =>
      Math.abs(curr.strike - spot) < Math.abs(best.strike - spot) ? curr : best
    );
  }, [activeResult, pricing.data]);

  const handleDownloadCsv = () => {
    if (!activeResult) return;
    const rows = activeResult.rows;
    if (rows.length === 0) return;
    const headers = Object.keys(rows[0]) as Array<keyof StrikeRow>;
    const csvLines = [
      headers.join(","),
      ...rows.map((row) =>
        headers
          .map((key) => {
            const val = row[key];
            if (val === null || val === undefined) return "";
            const str = String(val);
            return str.includes(",") ? `"${str.replaceAll('"', '""')}"` : str;
          })
          .join(",")
      ),
    ];
    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${rows[0].symbol}_${activeResult.meta.days}d_pricing.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const tableColumns = useMemo<ColumnDef<StrikeRow>[]>(() => {
    const currency = pricing.data?.context.currency ?? "";
    const cols: ColumnDef<StrikeRow>[] = [
      {
        key: "type",
        header: "Type",
        render: (r) => (
          <StatusBadge
            label={r.type.toUpperCase()}
            variant={r.type === "call" ? "blue" : "violet"}
          />
        ),
      },
      {
        key: "strike",
        header: "Strike",
        align: "right",
        render: (r) => <span className="font-medium text-[#EEF2FF]">{formatNumber(r.strike, 2)}</span>,
      },
      {
        key: "mkt",
        header: "Market",
        align: "right",
        render: (r) => (
          <span className="text-[#7F8EA8]">
            {r.mkt_price !== null ? formatNumber(r.mkt_price, 3) : "—"}
          </span>
        ),
      },
      {
        key: "iv",
        header: "Vol",
        align: "right",
        render: (r) => formatPercent(r.iv, 2),
      },
    ];

    if (exerciseStyle !== "american") {
      cols.push(
        {
          key: "mc_euro",
          header: "MC Euro",
          align: "right",
          render: (r) => (
            <span className="font-semibold text-[#38BDF8]">
              {formatNumber(r.mc_euro, 4)}
            </span>
          ),
        },
        {
          key: "ci95",
          header: "±95% CI",
          align: "right",
          render: (r) => <span className="text-[#7F8EA8]">±{formatNumber(r.mc_euro_ci95, 4)}</span>,
        },
        {
          key: "bs_euro",
          header: "BS Euro",
          align: "right",
          render: (r) => <span className="text-[#22C55E]">{formatNumber(r.bs_euro, 4)}</span>,
        }
      );
    }

    if (exerciseStyle !== "european") {
      cols.push(
        {
          key: "mc_american",
          header: "MC Amer (LSM)",
          align: "right",
          render: (r) => (
            <span className="font-semibold text-[#9B8CFF]">
              {formatNumber(r.mc_american, 4)}
            </span>
          ),
        },
        {
          key: "eep",
          header: "EEP",
          align: "right",
          render: (r) => formatNumber(r.early_ex_premium, 4),
        }
      );
    }

    cols.push(
      {
        key: "delta",
        header: "MC Δ (BS Δ)",
        align: "right",
        render: (r) => `${formatNumber(r.mc_delta, 3)} (${formatNumber(r.bs_delta, 3)})`,
      },
      {
        key: "gamma",
        header: "MC Γ (BS Γ)",
        align: "right",
        render: (r) => `${formatNumber(r.mc_gamma, 4)} (${formatNumber(r.bs_gamma, 4)})`,
      },
      {
        key: "vega",
        header: "MC ν",
        align: "right",
        render: (r) => formatNumber(r.mc_vega, 3),
      },
      {
        key: "theta",
        header: "MC θ/day",
        align: "right",
        render: (r) => (
          <span className={r.mc_theta < 0 ? "text-[#EF4444]" : "text-[#22C55E]"}>
            {formatNumber(r.mc_theta, 4)}
          </span>
        ),
      }
    );

    void currency;
    return cols;
  }, [exerciseStyle, pricing.data]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Option Pricer"
        subtitle="Risk-neutral Monte Carlo European & Longstaff-Schwartz American pricing backed by mc_pricer"
        actions={
          activeResult && (
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-2 rounded-md border border-[#1A2338] bg-[#0D1322] px-3 py-1.5 text-xs font-medium text-[#EEF2FF] hover:border-[#38BDF8]"
            >
              <Download className="h-3.5 w-3.5 text-[#38BDF8]" />
              Export CSV
            </button>
          )
        }
      />

      <form
        onSubmit={handleRunPricing}
        className="grid grid-cols-1 gap-4 rounded-lg border border-[#1A2338] bg-[#0D1322] p-4 lg:grid-cols-12"
      >
        <div className="space-y-4 lg:col-span-7">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#38BDF8]">
            A. Contract Configuration
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[#7F8EA8]">Ticker Symbol</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  placeholder="AAPL or Apple"
                  className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleLoadExpiries}
                  disabled={expiriesApi.loading}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-xs text-[#EEF2FF] hover:border-[#38BDF8] disabled:opacity-50"
                  title="Fetch listed option expiries"
                >
                  <Search className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Expiries
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#7F8EA8]">Option Type</label>
              <select
                value={optionType}
                onChange={(e) => setOptionType(e.target.value as OptionTypeMode)}
                className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
              >
                <option value="auto">Auto (OTM Put / Call)</option>
                <option value="call">Call</option>
                <option value="put">Put</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#7F8EA8]">Exercise Style</label>
              <select
                value={exerciseStyle}
                onChange={(e) => setExerciseStyle(e.target.value as ExerciseStyle)}
                className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
              >
                <option value="both">European + American (LSM)</option>
                <option value="european">European</option>
                <option value="american">American (LSM)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[#7F8EA8]">
                Maturity / Expiry (e.g. pick, 30, 2w, ladder)
              </label>
              <input
                type="text"
                value={daysInput}
                onChange={(e) => setDaysInput(e.target.value)}
                className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
              />
              {expiriesApi.data &&
                expiriesApi.data.symbol === symbol.trim().toUpperCase() &&
                expiriesApi.data.expiries.length > 0 && (
                <select
                  aria-label="Select listed expiry"
                  onChange={(e) => {
                    if (e.target.value) setDaysInput(e.target.value);
                  }}
                  value=""
                  className="mt-1.5 w-full rounded border border-[#1A2338] bg-[#060911] px-2 py-1 text-xs text-[#7F8EA8]"
                >
                  <option value="">
                    Pick from {expiriesApi.data.count} listed expiries...
                  </option>
                  {expiriesApi.data.expiries.map((item) => (
                    <option key={item.expiry} value={item.expiry}>
                      {item.expiry} ({item.days}d)
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#7F8EA8]">Strike Selection</label>
              <select
                value={strikeMode}
                onChange={(e) => setStrikeMode(e.target.value as StrikeMode)}
                className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
              >
                <option value="grid">Auto Strike Grid</option>
                <option value="single">Single Strike</option>
                <option value="custom">Custom Strike List</option>
              </select>
            </div>

            <div>
              {strikeMode === "grid" && (
                <>
                  <label className="mb-1 block text-xs text-[#7F8EA8]">Strikes Count</label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={nstrikes}
                    onChange={(e) => setNstrikes(Number(e.target.value))}
                    className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
                  />
                </>
              )}
              {strikeMode === "single" && (
                <>
                  <label className="mb-1 block text-xs text-[#7F8EA8]">Strike Price</label>
                  <input
                    type="number"
                    step="any"
                    value={singleStrike}
                    onChange={(e) => setSingleStrike(e.target.value)}
                    placeholder="e.g. 200"
                    className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
                  />
                </>
              )}
              {strikeMode === "custom" && (
                <>
                  <label className="mb-1 block text-xs text-[#7F8EA8]">
                    Strikes (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={customStrikes}
                    onChange={(e) => setCustomStrikes(e.target.value)}
                    placeholder="190, 200, 210"
                    className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
                  />
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[#7F8EA8]">
                Antithetic Pairs (2× paths)
              </label>
              <input
                type="number"
                min={4}
                max={50000}
                value={pairs}
                onChange={(e) => setPairs(Number(e.target.value))}
                className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#7F8EA8]">
                Random Seed (blank = random)
              </label>
              <input
                type="number"
                min={0}
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#7F8EA8]">
                Time Steps (blank = auto)
              </label>
              <input
                type="number"
                min={1}
                max={504}
                value={stepsInput}
                onChange={(e) => setStepsInput(e.target.value)}
                placeholder="auto (≤252)"
                className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-4 border-t border-[#1A2338] pt-4 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#9B8CFF]">
                B. Model & Market Overrides
              </span>
              <label className="flex items-center gap-2 text-xs text-[#7F8EA8]">
                <input
                  type="checkbox"
                  checked={useMarketChain}
                  onChange={(e) => setUseMarketChain(e.target.checked)}
                  className="rounded border-[#1A2338] bg-[#060911] accent-[#38BDF8]"
                />
                Use Market IV Smile
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-[#7F8EA8]">Spot Override</label>
                <input
                  type="number"
                  step="any"
                  value={spotOverride}
                  onChange={(e) => setSpotOverride(e.target.value)}
                  placeholder="Auto (Yahoo)"
                  className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#7F8EA8]">
                  Volatility σ (decimal)
                </label>
                <input
                  type="number"
                  step="any"
                  value={sigmaOverride}
                  onChange={(e) => setSigmaOverride(e.target.value)}
                  placeholder={useMarketChain ? "Auto (IV/EWMA)" : "Auto (EWMA)"}
                  className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#7F8EA8]">
                  Risk-free Rate r (decimal)
                </label>
                <input
                  type="number"
                  step="any"
                  value={rOverride}
                  onChange={(e) => setROverride(e.target.value)}
                  placeholder="Auto (FRED)"
                  className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#7F8EA8]">
                  Dividend Yield q (decimal)
                </label>
                <input
                  type="number"
                  step="any"
                  value={qOverride}
                  onChange={(e) => setQOverride(e.target.value)}
                  placeholder="Auto (TTM)"
                  className="w-full rounded border border-[#1A2338] bg-[#060911] px-2.5 py-1.5 text-sm text-[#EEF2FF] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={pricing.loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#7C5CFF] px-4 py-2.5 text-sm font-semibold text-[#060911] transition-colors hover:bg-[#7C5CFF]/90 disabled:opacity-50"
          >
            <Calculator className="h-4 w-4" />
            {pricing.loading ? "Running Simulation..." : "Run Pricing"}
          </button>
        </div>
      </form>

      {(formError || pricing.error || expiriesApi.error) && (
        <ErrorState
          message={formError ?? pricing.error ?? expiriesApi.error ?? ""}
          onDismiss={() => {
            setFormError(null);
            pricing.clearError();
            expiriesApi.clearError();
          }}
        />
      )}

      {pricing.loading && <LoadingState />}

      {!pricing.loading && pricing.data && activeResult && featuredRow && (
        <div className="space-y-6">
          {pricing.data.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                Market & Model Notices
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {pricing.data.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1A2338] bg-[#060911] px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-[#EEF2FF]">
                {pricing.data.context.symbol}
              </span>
              <span className="tabular-nums text-[#EEF2FF]">
                Spot: {formatCurrency(pricing.data.context.spot, pricing.data.context.currency, 2)}
              </span>
              <StatusBadge
                label={pricing.data.context.spot_source}
                variant={pricing.data.context.is_live_quote ? "positive" : "neutral"}
              />
              <StatusBadge
                label={`EWMA HV: ${formatPercent(pricing.data.context.hist_vol, 2)}`}
                variant="blue"
              />
            </div>
            <div className="flex items-center gap-2 text-[#7F8EA8]">
              <Clock className="h-3.5 w-3.5" />
              <span>{formatTimestamp(pricing.data.retrieved_at)}</span>
              <span>• {pricing.data.execution_time_ms.toFixed(1)} ms</span>
            </div>
          </div>

          {pricing.data.results.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {pricing.data.results.map((res, idx) => (
                <button
                  key={`${res.meta.expiry}-${res.meta.days}`}
                  type="button"
                  onClick={() => setSelectedExpiryIdx(idx)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    idx === selectedExpiryIdx
                      ? "border-[#38BDF8] bg-[#7C5CFF]/15 text-[#EEF2FF]"
                      : "border-[#1A2338] bg-[#0D1322] text-[#7F8EA8] hover:text-[#EEF2FF]"
                  }`}
                >
                  {res.meta.expiry} ({res.meta.days}d)
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard
              label={`MC Euro (${featuredRow.type.toUpperCase()} K=${featuredRow.strike})`}
              value={formatCurrency(featuredRow.mc_euro, pricing.data.context.currency, 4)}
              sublabel={`95% CI: ±${formatNumber(featuredRow.mc_euro_ci95, 4)}`}
              tone="blue"
            />
            <MetricCard
              label="Black-Scholes Benchmark"
              value={formatCurrency(featuredRow.bs_euro, pricing.data.context.currency, 4)}
              sublabel={`Diff: ${featuredRow.diff_mc_bs >= 0 ? "+" : ""}${formatNumber(featuredRow.diff_mc_bs, 4)} (${featuredRow.pct_diff_mc_bs !== null ? `${featuredRow.pct_diff_mc_bs.toFixed(3)}%` : "n/a"})`}
              tone="positive"
            />
            <MetricCard
              label="MC American (LSM)"
              value={formatCurrency(featuredRow.mc_american, pricing.data.context.currency, 4)}
              sublabel={`Early Exercise Prem: ${formatNumber(featuredRow.early_ex_premium, 4)}`}
              tone="violet"
            />
            <MetricCard
              label="Simulation & Steps"
              value={`${activeResult.meta.paths.toLocaleString()} paths`}
              sublabel={`${activeResult.meta.steps} steps • Vol: ${activeResult.meta.vol_source}`}
            />
            <MetricCard
              label="Rates & Dividend"
              value={`r=${formatPercent(activeResult.meta.r, 2)} | q=${formatPercent(pricing.data.context.q, 2)}`}
              sublabel={pricing.data.context.curve_source}
            />
          </div>

          <PricesByStrikeChart
            rows={activeResult.rows}
            currency={pricing.data.context.currency}
            exerciseStyle={exerciseStyle}
          />

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#EEF2FF]">
                Strike-Level Results ({activeResult.meta.expiry} • {activeResult.meta.days}d • T={activeResult.meta.T.toFixed(4)}y)
              </h2>
              <span className="text-xs text-[#7F8EA8]">
                Analytical ρ (BS) available; MC ρ omitted where unsupported
              </span>
            </div>
            <DataTable
              columns={tableColumns}
              rows={activeResult.rows}
              rowKey={(r, i) => `${r.type}-${r.strike}-${i}`}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {activeResult.exotics.map((ex) => (
              <MetricCard
                key={ex.name}
                label={ex.name}
                value={formatCurrency(ex.price, pricing.data?.context.currency ?? "", 4)}
                sublabel={`95% CI: ±${formatNumber(ex.ci95, 4)} (SE ${formatNumber(ex.se, 4)})`}
              />
            ))}
          </div>

          <p className="rounded-lg border border-[#1A2338] bg-[#060911] p-3 text-xs leading-relaxed text-[#7F8EA8]">
            {pricing.data.notes}
          </p>
        </div>
      )}
    </div>
  );
}
