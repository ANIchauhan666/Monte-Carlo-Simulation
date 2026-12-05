import { apiRequest } from "./api";
import type { ExpiriesResponse, MarketSnapshotResponse } from "../types/market";

export function fetchMarketSnapshot(symbol: string): Promise<MarketSnapshotResponse> {
  return apiRequest<MarketSnapshotResponse>(`/api/market/${encodeURIComponent(symbol.trim().toUpperCase())}`);
}

export function fetchSymbolExpiries(symbol: string): Promise<ExpiriesResponse> {
  return apiRequest<ExpiriesResponse>(`/api/expiries/${encodeURIComponent(symbol.trim().toUpperCase())}`);
}
