export type OptionTypeMode = "auto" | "call" | "put";
export type ExerciseStyle = "both" | "european" | "american";

export interface PricingRequest {
  symbol: string;
  days: string | null;
  option_type: OptionTypeMode;
  exercise_style: ExerciseStyle;
  strike?: number | null;
  strikes?: number[] | null;
  nstrikes: number;
  pairs: number;
  seed: number | null;
  spot?: number | null;
  r?: number | null;
  q?: number | null;
  sigma?: number | null;
  use_market_chain: boolean;
  steps?: number | null;
}

export interface StrikeRow {
  symbol: string;
  expiry: string;
  days: number;
  T_years: number;
  spot: number;
  type: "call" | "put";
  strike: number;
  mkt_price: number | null;
  mkt_source: string | null;
  iv: number;
  mc_euro: number;
  mc_euro_se: number;
  mc_euro_ci95: number;
  bs_euro: number;
  mc_american: number;
  mc_american_se: number;
  mc_american_ci95: number;
  early_ex_premium: number;
  diff_mc_bs: number;
  pct_diff_mc_bs: number | null;
  mc_delta: number;
  mc_gamma: number;
  mc_vega: number;
  mc_theta: number;
  bs_delta: number;
  bs_gamma: number;
  bs_vega: number;
  bs_theta: number;
  bs_rho: number;
  r: number;
  q: number;
  vol_source: string;
}

export interface ExoticPrice {
  name: string;
  price: number;
  se: number;
  ci95: number;
}

export interface ExpiryMeta {
  expiry: string;
  days: number;
  T: number;
  r: number;
  steps: number;
  vol_source: string;
  sigma_atm: number;
  n_quotes: number;
  model_only: boolean;
  paths: number;
}

export interface ExpiryPricingResult {
  meta: ExpiryMeta;
  rows: StrikeRow[];
  exotics: ExoticPrice[];
}

export interface PricingContext {
  symbol: string;
  currency: string;
  spot: number;
  q: number;
  spot_source: string;
  is_live_quote: boolean;
  close_source: string;
  q_source: string;
  hist_vol: number;
  curve_source: string;
}

export interface PricingResponse {
  run_id?: number | null;
  context: PricingContext;
  results: ExpiryPricingResult[];
  warnings: string[];
  execution_time_ms: number;
  retrieved_at: string;
  engine_version: string;
  notes: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  engine_version: string;
  timestamp: string;
}
