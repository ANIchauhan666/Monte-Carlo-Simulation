export interface SymbolSearchItem {
  symbol: string;
  name: string;
  exchange: string;
  quote_type: string;
}

export interface SymbolSearchResponse {
  query: string;
  results: SymbolSearchItem[];
  count: number;
}

export interface ExpiryItem {
  expiry: string;
  days: number;
}

export interface ExpiriesResponse {
  symbol: string;
  currency: string | null;
  expiries: ExpiryItem[];
  count: number;
  retrieved_at: string;
}

export interface CurvePoint {
  tenor_years: number;
  rate: number;
}

export interface MarketSnapshotResponse {
  symbol: string;
  currency: string;
  spot: number;
  spot_source: string;
  is_live_quote: boolean;
  close_source: string;
  hist_vol: number;
  dividend_yield: number;
  dividend_source: string;
  risk_free_rate_1y: number;
  curve_source: string;
  curve_points: CurvePoint[];
  retrieved_at: string;
  warnings: string[];
}
