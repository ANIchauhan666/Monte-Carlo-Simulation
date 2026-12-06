import type { HistogramBin } from "./simulation";

export interface StockSimPrefillResponse {
  symbol: string;
  currency: string;
  open_price: number;
  current_price: number | null;
  spot_source: string;
  parkinson_vol: number;
  expected_return: number;
  expected_return_source: string;
  beta: number | null;
  pe_ratio: number | null;
  eps: number | null;
  dividend_yield: number | null;
  history_from: string;
  history_to: string;
  warnings: string[];
}

export interface StockSimRequest {
  initial_price: number;
  expected_return: number;
  sigma: number;
  years: number;
  steps: number;
  simulations: number;
  sample_paths: number | null;
  seed: number | null;
}

export interface StockSimSummary {
  initial_price: number;
  expected_return: number;
  sigma: number;
  years: number;
  steps: number;
  simulations: number;
  terminal_mean: number;
  terminal_median: number;
  terminal_std: number;
  percentile_5: number;
  percentile_25: number;
  percentile_75: number;
  percentile_95: number;
  prob_gain: number;
  expected_gain_pct: number;
  execution_time_ms: number;
}

export interface StockSimResponse {
  days_grid: number[];
  sample_paths: number[][];
  terminal_histogram: HistogramBin[];
  summary: StockSimSummary;
}
