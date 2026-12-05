import type {
  StockSimPrefillResponse,
  StockSimRequest,
  StockSimResponse,
} from "../types/stockSim";
import { apiRequest } from "./api";

export function fetchStockSimPrefill(symbol: string): Promise<StockSimPrefillResponse> {
  return apiRequest<StockSimPrefillResponse>(
    `/api/stock-sim/prefill/${encodeURIComponent(symbol.trim().toUpperCase())}`
  );
}

export function runStockSimulation(payload: StockSimRequest): Promise<StockSimResponse> {
  return apiRequest<StockSimResponse>("/api/stock-sim", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
