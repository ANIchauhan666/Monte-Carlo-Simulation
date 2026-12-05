import type { PricingResponse } from "./pricing";

export interface SimulationRunSummary {
  id: number;
  created_at: string;
  symbol: string;
  option_type: string;
  exercise_style: string;
  strike: number;
  maturity_days: number;
  expiry_label: string;
  pairs: number;
  total_paths: number;
  seed: number | null;
  spot: number;
  currency: string;
  r: number;
  q: number;
  hist_vol: number;
  vol_used: number;
  mc_euro: number;
  bs_euro: number;
  mc_american: number;
  mc_euro_se: number;
  mc_euro_ci95: number;
  execution_time_ms: number;
  engine_version: string;
  spot_source: string;
  curve_source: string;
  q_source: string;
}

export interface HistoryListResponse {
  items: SimulationRunSummary[];
  count: number;
}

export interface SimulationRunDetail {
  summary: SimulationRunSummary;
  pricing: PricingResponse;
}

export interface DeleteRunResponse {
  deleted: boolean;
  id: number;
}
