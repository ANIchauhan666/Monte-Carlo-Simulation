import { apiRequest } from "./api";
import type { HealthResponse, PricingRequest, PricingResponse } from "../types/pricing";

export function fetchHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/api/health");
}

export function runOptionPricing(payload: PricingRequest): Promise<PricingResponse> {
  return apiRequest<PricingResponse>("/api/price", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
