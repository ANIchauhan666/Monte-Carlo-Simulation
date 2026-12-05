export type CheckStatus = "PASS" | "WARNING" | "FAIL";

export interface ValidationRequest {
  S0: number;
  K: number;
  r: number;
  q: number;
  sigma: number;
  T: number;
  pairs: number;
  seed: number;
  coverage_trials: number;
}

export interface ValidationCheckItem {
  id: string;
  title: string;
  status: CheckStatus;
  metric_label: string;
  metric_value: string;
  threshold: string;
  detail: string;
}

export interface ValidationConvergenceRow {
  pairs: number;
  paths: number;
  call_mc: number;
  call_bs: number;
  call_pct_error: number | null;
  call_se: number;
  put_mc: number;
  put_bs: number;
  put_pct_error: number | null;
  put_se: number;
}

export interface ValidationGreekRow {
  greek: string;
  mc_value: number;
  bs_value: number;
  abs_diff: number;
  rel_diff_pct: number | null;
  status: CheckStatus;
}

export interface ValidationCoverageSummary {
  trials: number;
  pairs_per_trial: number;
  call_coverage_pct: number;
  put_coverage_pct: number;
  nominal_pct: number;
  passed: boolean;
}

export interface ValidationResponse {
  overall_status: CheckStatus;
  pass_count: number;
  warning_count: number;
  fail_count: number;
  checks: ValidationCheckItem[];
  convergence: ValidationConvergenceRow[];
  greeks: ValidationGreekRow[];
  coverage: ValidationCoverageSummary;
  execution_time_ms: number;
}
