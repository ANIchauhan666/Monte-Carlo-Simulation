import type { CompareResponse } from "../types/compare";
import type { ExpiriesResponse, MarketSnapshotResponse } from "../types/market";
import type { HealthResponse, PricingResponse } from "../types/pricing";
import type {
  HistoryListResponse,
  SimulationRunDetail,
  SimulationRunSummary,
} from "../types/reports";
import type { GreeksResponse, SensitivityResponse } from "../types/risk";
import type {
  ConvergenceResponse,
  SimulationPathsResponse,
} from "../types/simulation";
import type { StockSimPrefillResponse, StockSimResponse } from "../types/stockSim";
import type { ValidationResponse } from "../types/validation";

export const HEALTH_FIXTURE: HealthResponse = {
  status: "ok",
  service: "quantlab-api",
  engine_version: "1.0.0",
  timestamp: "2026-12-05T19:30:00Z",
};

export function makeMarketSnapshot(symbol: string): MarketSnapshotResponse {
  const isTsla = symbol === "TSLA";
  return {
    symbol,
    currency: "USD",
    spot: isTsla ? 410.65 : 345.87,
    spot_source: "Yahoo regular-market quote",
    is_live_quote: true,
    close_source: "Yahoo adjusted close",
    hist_vol: isTsla ? 0.48 : 0.245,
    dividend_yield: isTsla ? 0 : 0.0048,
    dividend_source: "Yahoo trailing-12-month dividends / spot (continuous-yield proxy)",
    risk_free_rate_1y: 0.045,
    curve_source: "EDUCATIONAL USD placeholder 4.50% (FRED unavailable)",
    curve_points: [{ tenor_years: 1.0, rate: 0.045 }],
    retrieved_at: "2026-12-05T19:32:10Z",
    warnings: [
      "FRED rate fetch failed for USD; using the educational placeholder 4.50%.",
    ],
  };
}

export const EXPIRIES_FIXTURE: ExpiriesResponse = {
  symbol: "AAPL",
  currency: "USD",
  expiries: [
    { expiry: "2027-01-15", days: 40 },
    { expiry: "2027-02-19", days: 75 },
  ],
  count: 2,
  retrieved_at: "2026-12-05T19:32:10Z",
};

export const PRICING_FIXTURE: PricingResponse = {
  run_id: 101,
  context: {
    symbol: "AAPL",
    currency: "USD",
    spot: 345.87,
    q: 0.0048,
    spot_source: "Yahoo regular-market quote",
    is_live_quote: true,
    close_source: "Yahoo adjusted close",
    q_source: "Yahoo trailing-12-month dividends / spot",
    hist_vol: 0.245,
    curve_source: "EDUCATIONAL USD placeholder 4.50%",
  },
  results: [
    {
      meta: {
        expiry: "2027-01-15",
        days: 40,
        T: 40 / 365,
        r: 0.045,
        steps: 28,
        vol_source: "Yahoo chain IV (interpolated)",
        sigma_atm: 0.251,
        n_quotes: 18,
        model_only: false,
        paths: 20000,
      },
      rows: [
        {
          symbol: "AAPL",
          expiry: "2027-01-15",
          days: 40,
          T_years: 40 / 365,
          spot: 345.87,
          type: "call",
          strike: 345.0,
          mkt_price: 13.4,
          mkt_source: "mid",
          iv: 0.251,
          mc_euro: 13.5214,
          mc_euro_se: 0.0142,
          mc_euro_ci95: 0.0278,
          bs_euro: 13.5101,
          mc_american: 13.541,
          mc_american_se: 0.0195,
          mc_american_ci95: 0.0382,
          early_ex_premium: 0.0196,
          diff_mc_bs: 0.0113,
          pct_diff_mc_bs: 0.0836,
          mc_delta: 0.5421,
          mc_gamma: 0.0138,
          mc_vega: 0.4512,
          mc_theta: -0.142,
          bs_delta: 0.5419,
          bs_gamma: 0.0137,
          bs_vega: 0.4508,
          bs_theta: -0.1415,
          bs_rho: 0.1904,
          r: 0.045,
          q: 0.0048,
          vol_source: "Yahoo chain IV",
        },
      ],
      exotics: [
        { name: "Arithmetic Asian Call", price: 7.821, se: 0.011, ci95: 0.0216 },
        { name: "Up-and-Out Call (H=1.20*S0)", price: 11.204, se: 0.019, ci95: 0.0372 },
      ],
    },
  ],
  warnings: [],
  execution_time_ms: 142.5,
  retrieved_at: "2026-12-05T19:33:00Z",
  engine_version: "1.0.0",
  notes: "Risk-neutral MC with antithetic + control variates.",
};

export const SIM_PATHS_FIXTURE: SimulationPathsResponse = {
  days_grid: [0, 90, 180, 270, 365],
  sample_paths: [
    [100, 102, 105, 108, 112],
    [100, 98, 97, 99, 103],
  ],
  terminal_histogram: [
    { bin_start: 80, bin_end: 100, bin_mid: 90, count: 4200, density: 0.021, theoretical_density: 0.02 },
    { bin_start: 100, bin_end: 120, bin_mid: 110, count: 5800, density: 0.029, theoretical_density: 0.028 },
  ],
  payoff_histogram: [
    { bin_start: 0, bin_end: 10, bin_mid: 5, count: 6500, share_pct: 65 },
    { bin_start: 10, bin_end: 30, bin_mid: 20, count: 3500, share_pct: 35 },
  ],
  summary: {
    S0: 100,
    K: 100,
    r: 0.05,
    q: 0.02,
    sigma: 0.2,
    T: 1.0,
    option_type: "call",
    total_paths: 10000,
    steps: 126,
    mc_price: 9.2245,
    se: 0.0215,
    ci_lower: 9.1824,
    ci_upper: 9.2666,
    bs_price: 9.227,
    terminal_mean: 103.04,
    terminal_median: 101.0,
    terminal_std: 20.8,
    theoretical_forward: 103.045,
    prob_itm: 0.521,
    execution_time_ms: 88.2,
  },
};

export const CONVERGENCE_FIXTURE: ConvergenceResponse = {
  bs_price: 9.227,
  option_type: "call",
  points: [
    { pairs: 500, paths: 1000, mc_price: 9.31, se: 0.072, ci_lower: 9.168, ci_upper: 9.452, abs_error: 0.083, pct_error: 0.9 },
    { pairs: 5000, paths: 10000, mc_price: 9.2245, se: 0.0215, ci_lower: 9.1824, ci_upper: 9.2666, abs_error: 0.0025, pct_error: 0.027 },
  ],
  execution_time_ms: 42.1,
};

export const GREEKS_FIXTURE: GreeksResponse = {
  S0: 100,
  K: 100,
  r: 0.05,
  q: 0.02,
  sigma: 0.2,
  T: 1.0,
  option_type: "call",
  mc_price: 9.2245,
  mc_se: 0.0215,
  bs_price: 9.227,
  comparisons: [
    { name: "Delta", mc_value: 0.5985, bs_value: 0.5987, abs_diff: 0.0002, method: "Pathwise", unit: "per $1 S" },
    { name: "Rho", mc_value: null, bs_value: 0.5064, abs_diff: null, method: "Analytical BSM only", unit: "per 1% r" },
  ],
  strike_profile: [
    {
      strike: 100,
      mc_delta: 0.5985,
      bs_delta: 0.5987,
      mc_gamma: 0.019,
      bs_gamma: 0.0191,
      mc_vega: 0.379,
      bs_vega: 0.3795,
      mc_theta: -0.013,
      bs_theta: -0.0131,
      bs_rho: 0.5064,
    },
  ],
  conventions: {
    delta: "dV/dS",
    gamma: "d2V/dS2",
    vega: "dV/d(vol) per 1%",
    theta: "per calendar day",
    rho: "per 1% rate",
    spot_bump: 0.01,
    vol_bump: 0.01,
    time_bump_years: 1 / 365,
  },
  execution_time_ms: 54.0,
};

export const SENSITIVITY_FIXTURE: SensitivityResponse = {
  spot_sweep: [
    { x: 90, bs_price: 4.15, mc_price: 4.14, se: 0.02 },
    { x: 100, bs_price: 9.227, mc_price: 9.224, se: 0.02 },
  ],
  vol_sweep: [{ x: 0.2, bs_price: 9.227, mc_price: 9.224, se: 0.02 }],
  maturity_sweep: [{ x: 1.0, bs_price: 9.227, mc_price: 9.224, se: 0.02 }],
  rate_sweep: [{ x: 0.05, bs_price: 9.227, mc_price: 9.224, se: 0.02 }],
  dividend_sweep: [{ x: 0.02, bs_price: 9.227, mc_price: 9.224, se: 0.02 }],
  spot_vs_vol_heatmap: {
    title: "Spot vs Volatility Price Grid",
    x_label: "Spot",
    y_label: "Vol",
    x_values: [90, 100],
    y_values: [0.15, 0.25],
    values: [
      [2.8, 6.9],
      [5.5, 11.2],
    ],
  },
  strike_vs_maturity_heatmap: {
    title: "Strike vs Maturity Price Grid",
    x_label: "Strike",
    y_label: "Maturity",
    x_values: [95, 105],
    y_values: [0.5, 1.0],
    values: [
      [8.1, 11.4],
      [3.9, 7.1],
    ],
  },
  stress_scenarios: [
    {
      scenario: "Spot Crash",
      description: "-15% spot move",
      baseline_bs: 9.227,
      shocked_bs: 2.95,
      bs_change: -6.277,
      bs_pct_change: -68.03,
      baseline_mc: 9.224,
      shocked_mc: 2.94,
      mc_change: -6.284,
      mc_pct_change: -68.12,
      mc_se: 0.015,
    },
  ],
  execution_time_ms: 91.5,
};

export const COMPARE_FIXTURE: CompareResponse = {
  S0: 100,
  K: 100,
  r: 0.05,
  q: 0.02,
  sigma: 0.2,
  T: 1.0,
  option_type: "put",
  total_paths: 20000,
  mc_steps: 60,
  binomial_steps: 400,
  models: [
    {
      model: "Monte Carlo European",
      exercise_style: "European",
      benchmark_name: "Black-Scholes",
      price: 6.329,
      benchmark_price: 6.33,
      abs_error: 0.001,
      rel_error_pct: 0.016,
      se: 0.012,
      ci_lower: 6.305,
      ci_upper: 6.353,
      execution_time_ms: 48.0,
      assumptions_note: "Antithetic + CV",
    },
    {
      model: "Monte Carlo American (LSM)",
      exercise_style: "American",
      benchmark_name: "CRR Binomial (N=400)",
      price: 6.642,
      benchmark_price: 6.661,
      abs_error: 0.019,
      rel_error_pct: 0.285,
      se: 0.018,
      ci_lower: 6.607,
      ci_upper: 6.677,
      execution_time_ms: 112.0,
      assumptions_note: "Laguerre regression",
    },
  ],
  strike_comparison: [
    {
      strike: 100,
      mc_euro: 6.329,
      bs_euro: 6.33,
      mc_american: 6.642,
      crr_american: 6.661,
      euro_abs_error: 0.001,
      amer_abs_error: 0.019,
    },
  ],
  methodology_notes: ["CRR tree steps N=400 used as American benchmark."],
  total_execution_time_ms: 175.4,
};

export const RUN_SUMMARY_FIXTURE: SimulationRunSummary = {
  id: 101,
  created_at: "2026-12-05T19:33:00Z",
  symbol: "AAPL",
  option_type: "call",
  exercise_style: "both",
  strike: 345.0,
  maturity_days: 40,
  expiry_label: "2027-01-15",
  pairs: 10000,
  total_paths: 20000,
  seed: 42,
  spot: 345.87,
  currency: "USD",
  r: 0.045,
  q: 0.0048,
  hist_vol: 0.245,
  vol_used: 0.251,
  mc_euro: 13.5214,
  bs_euro: 13.5101,
  mc_american: 13.541,
  mc_euro_se: 0.0142,
  mc_euro_ci95: 0.0278,
  execution_time_ms: 142.5,
  engine_version: "1.0.0",
  spot_source: "Yahoo regular-market quote",
  curve_source: "EDUCATIONAL USD placeholder 4.50%",
  q_source: "Yahoo trailing-12-month dividends / spot",
};

export const HISTORY_LIST_FIXTURE: HistoryListResponse = {
  items: [RUN_SUMMARY_FIXTURE],
  count: 1,
};

export const RUN_DETAIL_FIXTURE: SimulationRunDetail = {
  summary: RUN_SUMMARY_FIXTURE,
  pricing: PRICING_FIXTURE,
};

export const STOCK_SIM_PREFILL_FIXTURE: StockSimPrefillResponse = {
  symbol: "AAPL",
  currency: "USD",
  open_price: 344.2,
  current_price: 345.87,
  spot_source: "Yahoo Finance regularMarketPrice",
  parkinson_vol: 0.231,
  expected_return: 0.105,
  expected_return_source: "CAPM (r=4.50%, beta=1.20, ERP=5.00%)",
  beta: 1.2,
  pe_ratio: 29.5,
  eps: 11.72,
  dividend_yield: 0.0048,
  history_from: "2025-12-05",
  history_to: "2026-12-05",
  warnings: [],
};

export const STOCK_SIM_FIXTURE: StockSimResponse = {
  days_grid: [0, 182.5, 365],
  sample_paths: [
    [345.87, 360.1, 381.4],
    [345.87, 338.2, 349.0],
  ],
  terminal_histogram: [
    { bin_start: 280, bin_end: 350, bin_mid: 315, count: 1800, density: 0.005, theoretical_density: 0.0048 },
    { bin_start: 350, bin_end: 420, bin_mid: 385, count: 3200, density: 0.009, theoretical_density: 0.0088 },
  ],
  summary: {
    initial_price: 345.87,
    expected_return: 0.105,
    sigma: 0.231,
    years: 1.0,
    steps: 252,
    simulations: 5000,
    terminal_mean: 384.12,
    terminal_median: 374.0,
    terminal_std: 89.2,
    percentile_5: 255.1,
    percentile_25: 321.4,
    percentile_75: 438.9,
    percentile_95: 549.8,
    prob_gain: 0.638,
    expected_gain_pct: 11.06,
    execution_time_ms: 42.3,
  },
};

export const VALIDATION_FIXTURE: ValidationResponse = {
  overall_status: "PASS",
  pass_count: 8,
  warning_count: 0,
  fail_count: 0,
  checks: [
    {
      id: "mc_vs_bs",
      title: "1. MC vs. Black-Scholes Prices",
      status: "PASS",
      metric_label: "Max Rel Error",
      metric_value: "0.0840%",
      threshold: "< 2.00%",
      detail: "Call MC=9.2245 vs BS=9.2270",
    },
  ],
  convergence: [
    {
      pairs: 500,
      paths: 1000,
      call_mc: 9.31,
      call_bs: 9.227,
      call_pct_error: 0.9,
      call_se: 0.072,
      put_mc: 6.4,
      put_bs: 6.33,
      put_pct_error: 1.1,
      put_se: 0.071,
    },
  ],
  greeks: [
    {
      greek: "Delta",
      mc_value: 0.5985,
      bs_value: 0.5987,
      abs_diff: 0.0002,
      rel_diff_pct: 0.033,
      status: "PASS",
    },
  ],
  coverage: {
    trials: 20,
    pairs_per_trial: 2500,
    call_coverage_pct: 95.0,
    put_coverage_pct: 95.0,
    nominal_pct: 95.0,
    passed: true,
  },
  execution_time_ms: 195.4,
};
