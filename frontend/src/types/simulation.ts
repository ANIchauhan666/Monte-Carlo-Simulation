export interface SimulationPathsRequest {
  S0: number;
  K: number;
  r: number;
  q: number;
  sigma: number;
  T: number;
  option_type: "call" | "put";
  pairs: number;
  steps: number;
  sample_paths: number | null;
  seed: number | null;
}

export interface HistogramBin {
  bin_start: number;
  bin_end: number;
  bin_mid: number;
  count: number;
  density: number;
  theoretical_density: number;
}

export interface PayoffBin {
  bin_start: number;
  bin_end: number;
  bin_mid: number;
  count: number;
  share_pct: number;
}

export interface SimulationSummary {
  S0: number;
  K: number;
  r: number;
  q: number;
  sigma: number;
  T: number;
  option_type: "call" | "put";
  total_paths: number;
  steps: number;
  mc_price: number;
  se: number;
  ci_lower: number;
  ci_upper: number;
  bs_price: number;
  terminal_mean: number;
  terminal_median: number;
  terminal_std: number;
  theoretical_forward: number;
  prob_itm: number;
  execution_time_ms: number;
}

export interface SimulationPathsResponse {
  days_grid: number[];
  sample_paths: number[][];
  terminal_histogram: HistogramBin[];
  payoff_histogram: PayoffBin[];
  summary: SimulationSummary;
}

export interface ConvergenceRequest {
  S0: number;
  K: number;
  r: number;
  q: number;
  sigma: number;
  T: number;
  option_type: "call" | "put";
  max_pairs: number;
  seed: number | null;
}

export interface ConvergencePoint {
  pairs: number;
  paths: number;
  mc_price: number;
  se: number;
  ci_lower: number;
  ci_upper: number;
  abs_error: number;
  pct_error: number;
}

export interface ConvergenceResponse {
  bs_price: number;
  option_type: "call" | "put";
  points: ConvergencePoint[];
  execution_time_ms: number;
}
