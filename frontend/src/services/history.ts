import { apiRequest } from "./api";
import type {
  DeleteRunResponse,
  HistoryListResponse,
  SimulationRunDetail,
} from "../types/reports";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

export function fetchHistory(symbol?: string, limit = 50): Promise<HistoryListResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (symbol && symbol.trim()) {
    params.set("symbol", symbol.trim().toUpperCase());
  }
  return apiRequest<HistoryListResponse>(`/api/history?${params.toString()}`);
}

export function fetchRunDetail(runId: number): Promise<SimulationRunDetail> {
  return apiRequest<SimulationRunDetail>(`/api/history/${runId}`);
}

export function deleteHistoryRun(runId: number): Promise<DeleteRunResponse> {
  return apiRequest<DeleteRunResponse>(`/api/history/${runId}`, {
    method: "DELETE",
  });
}

export function getReportUrl(runId: number, format: "csv" | "json" | "pdf"): string {
  return `${API_BASE}/api/reports/${runId}/${format}`;
}
