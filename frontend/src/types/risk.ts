export interface RiskBaseRequest {
  S0: number;
  K: number;
  r: number;
  q: number;
  sigma: number;
  T: number;
  option_type: "call" | "put";
  pairs: number;
  seed: number | null;
}

export interface GreekComparison {
  name: string;
  mc_value: number | null;
  bs_value: number;
  abs_diff: number | null;
  method: string;
  unit: string;
}

export interface StrikeGreekPoint {
  strike: number;
  mc_delta: number;
  bs_delta: number;
  mc_gamma: number;
  bs_gamma: number;
  mc_vega: number;
  bs_vega: number;
  mc_theta: number;
  bs_theta: number;
  bs_rho: number;
}

export interface GreeksConventions {
  delta: string;
  gamma: string;
  vega: string;
  theta: string;
  rho: string;
  spot_bump: number;
  vol_bump: number;
  time_bump_years: number;
}

export interface GreeksResponse {
  S0: number;
  K: number;
  r: number;
  q: number;
  sigma: number;
  T: number;
  option_type: "call" | "put";
  mc_price: number;
  mc_se: number;
  bs_price: number;
  comparisons: GreekComparison[];
  strike_profile: StrikeGreekPoint[];
  conventions: GreeksConventions;
  execution_time_ms: number;
}

export interface SensitivityRequest extends RiskBaseRequest {
  spot_shock_pct: number;
  vol_shock_abs: number;
  rate_shock_bps: number;
}

export interface SweepPoint {
  x: number;
  bs_price: number;
  mc_price: number;
  se: number;
}

export interface HeatmapGrid {
  title: string;
  x_label: string;
  y_label: string;
  x_values: number[];
  y_values: number[];
  values: number[][];
}

export interface StressScenarioResult {
  scenario: string;
  description: string;
  baseline_bs: number;
  shocked_bs: number;
  bs_change: number;
  bs_pct_change: number | null;
  baseline_mc: number;
  shocked_mc: number;
  mc_change: number;
  mc_pct_change: number | null;
  mc_se: number;
}

export interface SensitivityResponse {
  spot_sweep: SweepPoint[];
  vol_sweep: SweepPoint[];
  maturity_sweep: SweepPoint[];
  rate_sweep: SweepPoint[];
  dividend_sweep: SweepPoint[];
  spot_vs_vol_heatmap: HeatmapGrid;
  strike_vs_maturity_heatmap: HeatmapGrid;
  stress_scenarios: StressScenarioResult[];
  execution_time_ms: number;
}
