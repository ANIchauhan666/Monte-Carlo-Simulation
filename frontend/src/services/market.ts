import { apiRequest } from "./api";
import type {
  ExpiriesResponse,
  MarketSnapshotResponse,
  SymbolSearchResponse,
} from "../types/market";

export function fetchMarketSnapshot(symbolOrName: string): Promise<MarketSnapshotResponse> {
  return apiRequest<MarketSnapshotResponse>(`/api/market/${encodeURIComponent(symbolOrName.trim())}`);
}

export function fetchSymbolExpiries(symbolOrName: string): Promise<ExpiriesResponse> {
  return apiRequest<ExpiriesResponse>(`/api/expiries/${encodeURIComponent(symbolOrName.trim())}`);
}

export function searchMarketSymbols(query: string, limit = 7): Promise<SymbolSearchResponse> {
  const params = new URLSearchParams({ q: query.trim(), limit: String(limit) });
  return apiRequest<SymbolSearchResponse>(`/api/market/search?${params.toString()}`);
}
