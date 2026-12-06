import { useCallback, useEffect, useRef, useState } from "react";

import { ControlRail } from "./components/layout/ControlRail";
import { Sidebar, type AppRoute } from "./components/layout/Sidebar";
import { Topbar } from "./components/layout/Topbar";
import { Dashboard, type RecentRunEntry } from "./pages/Dashboard";
import { EquitySimulator } from "./pages/EquitySimulator";
import { GreeksRisk } from "./pages/GreeksRisk";
import { Help } from "./pages/Help";
import { ModelComparison } from "./pages/ModelComparison";
import { OptionPricer } from "./pages/OptionPricer";
import { ReportsHistory } from "./pages/ReportsHistory";
import { SimulationLab } from "./pages/SimulationLab";
import { ValidationSuite } from "./pages/ValidationSuite";
import { fetchHistory } from "./services/history";
import { fetchMarketSnapshot, fetchSymbolExpiries } from "./services/market";
import { fetchHealth, runOptionPricing } from "./services/pricing";
import type { ExpiryItem, MarketSnapshotResponse } from "./types/market";
import type { PricingResponse } from "./types/pricing";
import type { SimulationRunSummary } from "./types/reports";

function mapSummaryToRecentEntry(item: SimulationRunSummary): RecentRunEntry {
  return {
    id: `db-${item.id}`,
    runId: item.id,
    symbol: item.symbol,
    currency: item.currency,
    optionType: item.option_type,
    strike: item.strike,
    expiry: item.expiry_label,
    days: item.maturity_days,
    mcEuro: item.mc_euro,
    bsEuro: item.bs_euro,
    mcEuroSe: item.mc_euro_se,
    paths: item.total_paths,
    executionTimeMs: item.execution_time_ms,
    timestamp: item.created_at,
  };
}

function pricingToRecentEntry(response: PricingResponse): RecentRunEntry | null {
  const firstExpiry = response.results[0];
  if (!firstExpiry || firstExpiry.rows.length === 0) return null;
  const spot = response.context.spot;
  const atmRow = firstExpiry.rows.reduce((best, curr) =>
    Math.abs(curr.strike - spot) < Math.abs(best.strike - spot) ? curr : best
  );
  return {
    id: response.run_id
      ? `db-${response.run_id}`
      : `${response.retrieved_at}-${atmRow.symbol}-${atmRow.strike}`,
    runId: response.run_id,
    symbol: response.context.symbol,
    currency: response.context.currency,
    optionType: atmRow.type,
    strike: atmRow.strike,
    expiry: firstExpiry.meta.expiry,
    days: firstExpiry.meta.days,
    mcEuro: atmRow.mc_euro,
    bsEuro: atmRow.bs_euro,
    mcEuroSe: atmRow.mc_euro_se,
    paths: firstExpiry.meta.paths,
    executionTimeMs: response.execution_time_ms,
    timestamp: response.retrieved_at,
  };
}

const DEFAULT_QUICK_SYMBOLS = ["AAPL", "TSLA", "MSFT", "NVDA", "RELIANCE.NS"];
const QUICK_SYMBOLS_STORAGE_KEY = "quantlab_quick_symbols";
const MAX_QUICK_SYMBOLS = 10;

function loadInitialQuickSymbols(): string[] {
  try {
    const raw = window.localStorage.getItem(QUICK_SYMBOLS_STORAGE_KEY);
    if (!raw) return DEFAULT_QUICK_SYMBOLS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_QUICK_SYMBOLS;
    const cleaned = parsed
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .map((item) => item.trim().toUpperCase());
    return cleaned.length > 0 ? Array.from(new Set(cleaned)).slice(0, MAX_QUICK_SYMBOLS) : DEFAULT_QUICK_SYMBOLS;
  } catch {
    return DEFAULT_QUICK_SYMBOLS;
  }
}

export function App() {
  const [activeRoute, setActiveRoute] = useState<AppRoute>("dashboard");
  const [selectedSymbol, setSelectedSymbol] = useState("AAPL");
  const [quickSymbols, setQuickSymbols] = useState<string[]>(loadInitialQuickSymbols);
  const [daysPreset, setDaysPreset] = useState("pick");
  const [nstrikes, setNstrikes] = useState(9);
  const [autoSimulate, setAutoSimulate] = useState(true);

  const [marketSnapshot, setMarketSnapshot] = useState<MarketSnapshotResponse | null>(null);
  const [expiries, setExpiries] = useState<ExpiryItem[]>([]);
  const [latestPricing, setLatestPricing] = useState<PricingResponse | null>(null);
  const [marketLoading, setMarketLoading] = useState(false);
  const [simulatingChain, setSimulatingChain] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);

  const [recentRuns, setRecentRuns] = useState<RecentRunEntry[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [engineVersion, setEngineVersion] = useState<string | null>(null);

  const requestSeqRef = useRef(0);

  const checkHealth = useCallback(async () => {
    try {
      const res = await fetchHealth();
      setApiOnline(res.status === "ok");
      setEngineVersion(res.engine_version);
    } catch {
      setApiOnline(false);
      setEngineVersion(null);
    }
  }, []);

  const rememberQuickSymbol = useCallback((sym: string) => {
    const cleaned = sym.trim().toUpperCase();
    if (!cleaned) return;
    setQuickSymbols((prev) => {
      if (prev.includes(cleaned)) return prev;
      const next = [cleaned, ...prev].slice(0, MAX_QUICK_SYMBOLS);
      try {
        window.localStorage.setItem(QUICK_SYMBOLS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors in restricted environments
      }
      return next;
    });
  }, []);

  const refreshRecentHistory = useCallback(async () => {
    try {
      const res = await fetchHistory(undefined, 20);
      setRecentRuns(res.items.map(mapSummaryToRecentEntry));
      const historySymbols = Array.from(
        new Set(res.items.map((item) => item.symbol.trim().toUpperCase()).filter(Boolean))
      );
      if (historySymbols.length > 0) {
        setQuickSymbols((prev) => {
          const extras = historySymbols.filter((s) => !prev.includes(s));
          if (extras.length === 0) return prev;
          const next = [...extras, ...prev].slice(0, MAX_QUICK_SYMBOLS);
          try {
            window.localStorage.setItem(QUICK_SYMBOLS_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Ignore storage errors
          }
          return next;
        });
      }
    } catch {
      // Keep current session runs if history endpoint is temporarily unreachable
    }
  }, []);

  const handlePricingComplete = useCallback(
    (response: PricingResponse) => {
      rememberQuickSymbol(response.context.symbol);
      setLatestPricing(response);
      const entry = pricingToRecentEntry(response);
      if (!entry) return;
      setRecentRuns((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 20));
    },
    [rememberQuickSymbol]
  );

  const refreshMarketContext = useCallback(
    async (overrideSymbol?: string, overrideDays?: string, overrideGrid?: number) => {
      const query = (overrideSymbol ?? selectedSymbol).trim();
      if (!query) return;

      const reqId = ++requestSeqRef.current;
      const daysVal = overrideDays ?? daysPreset;
      const gridVal = overrideGrid ?? nstrikes;

      setMarketLoading(true);
      setMarketError(null);

      try {
        const snap = await fetchMarketSnapshot(query);
        if (requestSeqRef.current !== reqId) return;
        const resolved = snap.symbol;
        const expRes = await fetchSymbolExpiries(resolved).catch(() => null);
        if (requestSeqRef.current !== reqId) return;
        setSelectedSymbol(resolved);
        rememberQuickSymbol(resolved);
        setMarketSnapshot(snap);
        setExpiries(expRes?.expiries ?? []);
        setMarketLoading(false);

        if (autoSimulate) {
          setSimulatingChain(true);
          try {
            const pricingRes = await runOptionPricing({
              symbol: resolved,
              days: daysVal,
              option_type: "auto",
              exercise_style: "both",
              nstrikes: gridVal,
              pairs: 2000,
              seed: 42,
              use_market_chain: true,
            });
            if (requestSeqRef.current !== reqId) return;
            handlePricingComplete(pricingRes);
          } catch {
            // Preserve live market snapshot even if background chain preview fails
          } finally {
            if (requestSeqRef.current === reqId) {
              setSimulatingChain(false);
            }
          }
        }
      } catch (err) {
        if (requestSeqRef.current !== reqId) return;
        setMarketError(err instanceof Error ? err.message : "Failed to fetch market data.");
        setMarketLoading(false);
      }
    },
    [autoSimulate, daysPreset, handlePricingComplete, nstrikes, rememberQuickSymbol, selectedSymbol]
  );

  useEffect(() => {
    void checkHealth();
    void refreshRecentHistory();
    void refreshMarketContext("AAPL", "pick", 9);
    // Initial boot fetch only; subsequent refreshes trigger explicitly from user actions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleNavigate = useCallback((route: AppRoute, symbol?: string) => {
    if (symbol && symbol.trim()) {
      setSelectedSymbol(symbol.trim().toUpperCase());
    }
    setActiveRoute(route);
  }, []);

  const handleSelectSymbol = useCallback(
    (sym: string) => {
      const cleaned = sym.trim();
      if (!cleaned) return;
      void refreshMarketContext(cleaned);
    },
    [refreshMarketContext]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#060911] text-[#EEF2FF]">
      <Topbar
        onOpenMobile={() => setMobileOpen(true)}
        apiOnline={apiOnline}
        engineVersion={engineVersion}
        onRefreshHealth={() => void checkHealth()}
        activeSymbol={selectedSymbol}
        snapshot={marketSnapshot}
        latestPricing={latestPricing}
      />

      <Sidebar activeRoute={activeRoute} onSelectRoute={setActiveRoute} />

      <div className="flex min-h-0 flex-1">
        <ControlRail
          activeSymbol={selectedSymbol}
          quickSymbols={quickSymbols}
          onSelectSymbol={handleSelectSymbol}
          daysPreset={daysPreset}
          onChangeDaysPreset={setDaysPreset}
          nstrikes={nstrikes}
          onChangeNstrikes={setNstrikes}
          autoSimulate={autoSimulate}
          onToggleAutoSimulate={setAutoSimulate}
          onRefreshAll={() => void refreshMarketContext()}
          loading={marketLoading || simulatingChain}
          expiries={expiries}
          snapshot={marketSnapshot}
          latestPricing={latestPricing}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />

        <main className="min-w-0 flex-1 p-4 lg:p-5">
          {activeRoute === "dashboard" && (
            <Dashboard
              activeSymbol={selectedSymbol}
              quickSymbols={quickSymbols}
              snapshot={marketSnapshot}
              latestPricing={latestPricing}
              loading={marketLoading}
              simulatingChain={simulatingChain}
              error={marketError}
              onDismissError={() => setMarketError(null)}
              onInspectSymbol={handleSelectSymbol}
              recentRuns={recentRuns}
              onNavigate={handleNavigate}
            />
          )}
          {activeRoute === "pricer" && (
            <OptionPricer
              initialSymbol={selectedSymbol}
              onPricingComplete={handlePricingComplete}
              onSymbolUsed={rememberQuickSymbol}
            />
          )}
          {activeRoute === "simulation" && (
            <SimulationLab initialSymbol={selectedSymbol} onSymbolUsed={rememberQuickSymbol} />
          )}
          {activeRoute === "equity-sim" && (
            <EquitySimulator initialSymbol={selectedSymbol} onSymbolUsed={rememberQuickSymbol} />
          )}
          {activeRoute === "risk" && (
            <GreeksRisk initialSymbol={selectedSymbol} onSymbolUsed={rememberQuickSymbol} />
          )}
          {activeRoute === "compare" && (
            <ModelComparison initialSymbol={selectedSymbol} onSymbolUsed={rememberQuickSymbol} />
          )}
          {activeRoute === "validation" && <ValidationSuite />}
          {activeRoute === "history" && (
            <ReportsHistory onHistoryChanged={() => void refreshRecentHistory()} />
          )}
          {activeRoute === "help" && <Help onNavigate={setActiveRoute} />}
        </main>
      </div>
    </div>
  );
}

export default App;
