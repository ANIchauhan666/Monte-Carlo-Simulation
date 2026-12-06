import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import {
  COMPARE_FIXTURE,
  CONVERGENCE_FIXTURE,
  EXPIRIES_FIXTURE,
  GREEKS_FIXTURE,
  HEALTH_FIXTURE,
  HISTORY_LIST_FIXTURE,
  PRICING_FIXTURE,
  RUN_DETAIL_FIXTURE,
  SENSITIVITY_FIXTURE,
  SIM_PATHS_FIXTURE,
  STOCK_SIM_FIXTURE,
  STOCK_SIM_PREFILL_FIXTURE,
  VALIDATION_FIXTURE,
  makeMarketSnapshot,
} from "./fixtures";

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as Response;
}

function createFetchMock(options?: { failMarket?: boolean }) {
  let historyItems = [...HISTORY_LIST_FIXTURE.items];

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method ?? "GET").toUpperCase();

    if (url.endsWith("/api/health")) {
      return jsonResponse(HEALTH_FIXTURE);
    }
    if (url.includes("/api/market/search")) {
      const q = new URL(url, "http://localhost").searchParams.get("q") ?? "";
      if (q.toLowerCase().includes("alphabet") || q.toLowerCase().includes("google")) {
        return jsonResponse({
          query: q,
          results: [{ symbol: "GOOGL", name: "Alphabet Inc.", exchange: "NASDAQ", quote_type: "EQUITY" }],
          count: 1,
        });
      }
      return jsonResponse({ query: q, results: [], count: 0 });
    }
    if (url.includes("/api/market/")) {
      if (options?.failMarket) {
        return jsonResponse(
          { error: { code: "SIMULATION_TIMEOUT", message: "Market data lookup timed out." } },
          504
        );
      }
      const raw = decodeURIComponent(url.split("/api/market/")[1] ?? "AAPL");
      if (raw.toUpperCase() === "BADTICKER") {
        return jsonResponse(
          { error: { code: "SYMBOL_NOT_FOUND", message: "No Yahoo data found for 'BADTICKER'." } },
          404
        );
      }
      const sym = raw.toLowerCase().includes("alphabet") ? "GOOGL" : raw.toUpperCase();
      return jsonResponse(makeMarketSnapshot(sym));
    }
    if (url.includes("/api/expiries/")) {
      return jsonResponse(EXPIRIES_FIXTURE);
    }
    if (url.endsWith("/api/price") && method === "POST") {
      return jsonResponse(PRICING_FIXTURE);
    }
    if (url.endsWith("/api/simulation/paths") && method === "POST") {
      return jsonResponse(SIM_PATHS_FIXTURE);
    }
    if (url.endsWith("/api/simulation/convergence") && method === "POST") {
      return jsonResponse(CONVERGENCE_FIXTURE);
    }
    if (url.endsWith("/api/risk/greeks") && method === "POST") {
      return jsonResponse(GREEKS_FIXTURE);
    }
    if (url.endsWith("/api/risk/sensitivity") && method === "POST") {
      return jsonResponse(SENSITIVITY_FIXTURE);
    }
    if (url.endsWith("/api/compare") && method === "POST") {
      return jsonResponse(COMPARE_FIXTURE);
    }
    if (url.includes("/api/stock-sim/prefill/")) {
      return jsonResponse(STOCK_SIM_PREFILL_FIXTURE);
    }
    if (url.endsWith("/api/stock-sim") && method === "POST") {
      return jsonResponse(STOCK_SIM_FIXTURE);
    }
    if (url.endsWith("/api/validate") && method === "POST") {
      return jsonResponse(VALIDATION_FIXTURE);
    }
    if (url.match(/\/api\/history\/\d+$/) && method === "GET") {
      return jsonResponse(RUN_DETAIL_FIXTURE);
    }
    if (url.match(/\/api\/history\/\d+$/) && method === "DELETE") {
      const id = Number(url.split("/").pop());
      historyItems = historyItems.filter((item) => item.id !== id);
      return jsonResponse({ deleted: true, id });
    }
    if (url.includes("/api/history")) {
      return jsonResponse({ items: historyItems, count: historyItems.length });
    }

    return jsonResponse({ error: { code: "NOT_FOUND", message: `Unmocked URL: ${url}` } }, 404);
  };
}

describe("QuantLab 9-tab UI integration suite", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchMock());
  });

  it("renders Dashboard with live health badge, AAPL provenance, warnings, and TSLA quick lookup", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/FastAPI Connected \(v1\.0\.0\)/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Terminal Dashboard" })).toBeInTheDocument();
    expect((await screen.findAllByText(/345\.87 USD/)).length).toBeGreaterThan(0);
    expect(await screen.findByText(/Aggregate Option Valuation by Strike/i)).toBeInTheDocument();
    expect(
      screen.getByText(/FRED rate fetch failed for USD; using the educational placeholder 4\.50%\./i)
    ).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "TSLA" })[0]);
    expect((await screen.findAllByText(/410\.65 USD/)).length).toBeGreaterThan(0);

    // Searching a valid custom symbol adds it dynamically to Quick Lookup buttons
    const railInput = screen.getByLabelText("Control rail symbol input");
    await user.clear(railInput);
    await user.type(railInput, "META");
    await user.click(screen.getByRole("button", { name: "Fetch symbol" }));
    expect((await screen.findAllByRole("button", { name: "META" })).length).toBeGreaterThanOrEqual(2);

    // Searching by company name resolves via backend/suggestions and adds resolved ticker
    await user.clear(railInput);
    await user.type(railInput, "Alphabet");
    expect(await screen.findByText("Alphabet Inc.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Fetch symbol" }));
    expect((await screen.findAllByRole("button", { name: "GOOGL" })).length).toBeGreaterThanOrEqual(2);

    // Searching an invalid symbol shows error and does NOT add it to Quick Lookup
    await user.clear(railInput);
    await user.type(railInput, "BADTICKER");
    await user.click(screen.getByRole("button", { name: "Fetch symbol" }));
    expect(await screen.findByText("No Yahoo data found for 'BADTICKER'.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "BADTICKER" })).not.toBeInTheDocument();
  });

  it("surfaces backend error alerts cleanly on Dashboard when market lookup fails", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(createFetchMock({ failMarket: true }));

    render(<App />);
    expect(await screen.findByText("Market data lookup timed out.")).toBeInTheDocument();
  });

  it("navigates across Option Pricer, Simulation Lab, Equity Simulator, Greeks & Risk, Model Comparison, Validation Suite, and Reports & History", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/FastAPI Connected/i)).toBeInTheDocument();
    const sidebarNav = screen.getByRole("navigation");

    // 1. Option Pricer tab
    await user.click(within(sidebarNav).getByRole("button", { name: /Option Pricer/i }));
    expect(screen.getByRole("heading", { name: "Option Pricer" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Expiries/i }));
    expect((await screen.findAllByText(/2027-01-15/i)).length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: /Run Pricing/i }));
    expect(await screen.findByText(/Arithmetic Asian Call/i)).toBeInTheDocument();
    expect(screen.getAllByText(/13\.5214/).length).toBeGreaterThan(0);

    // 2. Simulation Lab tab
    await user.click(within(sidebarNav).getByRole("button", { name: /Simulation Lab/i }));
    expect(screen.getByRole("heading", { name: "Simulation Lab" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Run Simulation/i }));
    expect(await screen.findByText("Simulated Terminal Mean")).toBeInTheDocument();
    expect(screen.getAllByText(/103\.04/).length).toBeGreaterThan(0);

    // 2b. Equity Simulator tab
    await user.click(within(sidebarNav).getByRole("button", { name: /Equity Simulator/i }));
    expect(screen.getByRole("heading", { name: "Equity Simulator" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Prefill Ticker/i }));
    expect(await screen.findByText("23.10%")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Run Equity Sim/i }));
    expect(await screen.findByText("Simulated Mean Price")).toBeInTheDocument();
    expect(screen.getAllByText(/384\.12/).length).toBeGreaterThan(0);

    // 3. Greeks & Risk tab
    await user.click(within(sidebarNav).getByRole("button", { name: /Greeks & Risk/i }));
    expect(screen.getByRole("heading", { name: "Greeks & Risk Analytics" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Run Risk Analysis/i }));
    expect(await screen.findByText("Spot Crash")).toBeInTheDocument();
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
    expect(screen.getByText("0.59850")).toBeInTheDocument();

    // 4. Model Comparison tab
    await user.click(within(sidebarNav).getByRole("button", { name: /Model Comparison/i }));
    expect(screen.getByRole("heading", { name: "Model Comparison" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Run Comparison/i }));
    expect((await screen.findAllByText("Monte Carlo European")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Monte Carlo American (LSM)").length).toBeGreaterThan(0);

    // 4b. Validation Suite tab
    await user.click(within(sidebarNav).getByRole("button", { name: /Validation Suite/i }));
    expect(screen.getByRole("heading", { name: "Statistical Validation Suite" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Run Validation/i }));
    expect(await screen.findByText("1. MC vs. Black-Scholes Prices")).toBeInTheDocument();
    expect(screen.getByText(/8 passed · 0 warnings · 0 failed/i)).toBeInTheDocument();

    // 5. Reports & History tab
    await user.click(within(sidebarNav).getByRole("button", { name: /Reports & History/i }));
    expect(screen.getByRole("heading", { name: "Reports & Simulation History" })).toBeInTheDocument();
    expect(await screen.findByText("#101")).toBeInTheDocument();

    const csvLink = screen.getByRole("link", { name: "CSV" });
    expect(csvLink).toHaveAttribute("href", expect.stringContaining("/api/reports/101/csv"));
    const pdfLink = screen.getByRole("link", { name: "PDF" });
    expect(pdfLink).toHaveAttribute("href", expect.stringContaining("/api/reports/101/pdf"));

    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(await screen.findByText(/Run #101/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete run 101" }));
    await waitFor(() => {
      expect(screen.queryByText("#101")).not.toBeInTheDocument();
    });
    expect(screen.getByText(/No persisted simulation runs found/i)).toBeInTheDocument();

    // 6. Help tab
    await user.click(within(sidebarNav).getByRole("button", { name: "Help" }));
    expect(screen.getByRole("heading", { name: "Help & Quantitative Reference" })).toBeInTheDocument();
    expect(screen.getByText("Spot Price")).toBeInTheDocument();
    expect(screen.getByText("Volatility (Implied, EWMA & Parkinson)")).toBeInTheDocument();
    expect(screen.getByText(/How All QuantLab Tabs Work & Why Each Is Important/i)).toBeInTheDocument();
    expect(screen.getAllByText("Why It Is Important").length).toBeGreaterThanOrEqual(8);

    const searchBox = screen.getByLabelText("Search glossary terms");
    await user.type(searchBox, "Parkinson");
    expect(screen.getByText("Volatility (Implied, EWMA & Parkinson)")).toBeInTheDocument();
    expect(screen.queryByText("Spot Price")).not.toBeInTheDocument();
  });
});
