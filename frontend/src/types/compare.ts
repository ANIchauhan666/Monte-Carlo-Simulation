export interface CompareRequest {
  S0: number;
  K: number;
  r: number;
  q: number;
  sigma: number;
  T: number;
  option_type: "call" | "put";
  pairs: number;
  steps: number;
  binomial_steps: number;
  seed: number | null;
}

export interface ModelMetricRow {
  model: string;
  exercise_style: "European" | "American";
  benchmark_name: string;
  price: number;
  benchmark_price: number;
  abs_error: number;
  rel_error_pct: number | null;
  se: number | null;
  ci_lower: number | null;
  ci_upper: number | null;
  execution_time_ms: number;
  assumptions_note: string;
}

export interface StrikeComparisonPoint {
  strike: number;
  mc_euro: number;
  bs_euro: number;
  mc_american: number;
  crr_american: number;
  euro_abs_error: number;
  amer_abs_error: number;
}

export interface CompareResponse {
  S0: number;
  K: number;
  r: number;
  q: number;
  sigma: number;
  T: number;
  option_type: "call" | "put";
  total_paths: number;
  mc_steps: number;
  binomial_steps: number;
  models: ModelMetricRow[];
  strike_comparison: StrikeComparisonPoint[];
  methodology_notes: string[];
  total_execution_time_ms: number;
}
