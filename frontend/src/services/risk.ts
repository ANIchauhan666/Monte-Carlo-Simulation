import { apiRequest } from "./api";
import type {
  GreeksResponse,
  RiskBaseRequest,
  SensitivityRequest,
  SensitivityResponse,
} from "../types/risk";

export function fetchGreeksAnalysis(payload: RiskBaseRequest): Promise<GreeksResponse> {
  return apiRequest<GreeksResponse>("/api/risk/greeks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchSensitivityAnalysis(
  payload: SensitivityRequest
): Promise<SensitivityResponse> {
  return apiRequest<SensitivityResponse>("/api/risk/sensitivity", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
