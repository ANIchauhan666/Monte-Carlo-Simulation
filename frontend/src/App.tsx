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

export function App() {
  const [activeRoute, setActiveRoute] = useState<AppRoute>("dashboard");
  const [selectedSymbol, setSelectedSymbol] = useState("AAPL");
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

  const refreshRecentHistory = useCallback(async () => {
    try {
      const res = await fetchHistory(undefined, 20);
      setRecentRuns(res.items.map(mapSummaryToRecentEntry));
    } catch {
      // Keep current session runs if history endpoint is temporarily unreachable
    }
  }, []);

  const handlePricingComplete = useCallback((response: PricingResponse) => {
    setLatestPricing(response);
    const entry = pricingToRecentEntry(response);
    if (!entry) return;
    setRecentRuns((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 20));
  }, []);

  const refreshMarketContext = useCallback(
    async (overrideSymbol?: string, overrideDays?: string, overrideGrid?: number) => {
      const sym = (overrideSymbol ?? selectedSymbol).trim().toUpperCase();
      if (!sym) return;

      const reqId = ++requestSeqRef.current;
      const daysVal = overrideDays ?? daysPreset;
      const gridVal = overrideGrid ?? nstrikes;

      setSelectedSymbol(sym);
      setMarketLoading(true);
      setMarketError(null);

      try {
        const [snap, expRes] = await Promise.all([
          fetchMarketSnapshot(sym),
          fetchSymbolExpiries(sym).catch(() => null),
        ]);
        if (requestSeqRef.current !== reqId) return;
        setMarketSnapshot(snap);
        setExpiries(expRes?.expiries ?? []);
        setMarketLoading(false);

        if (autoSimulate) {
          setSimulatingChain(true);
          try {
            const pricingRes = await runOptionPricing({
              symbol: sym,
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
    [autoSimulate, daysPreset, handlePricingComplete, nstrikes, selectedSymbol]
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
      const cleaned = sym.trim().toUpperCase();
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
            />
          )}
          {activeRoute === "simulation" && (
            <SimulationLab initialSymbol={selectedSymbol} />
          )}
          {activeRoute === "equity-sim" && (
            <EquitySimulator initialSymbol={selectedSymbol} />
          )}
          {activeRoute === "risk" && (
            <GreeksRisk initialSymbol={selectedSymbol} />
          )}
          {activeRoute === "compare" && (
            <ModelComparison initialSymbol={selectedSymbol} />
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
