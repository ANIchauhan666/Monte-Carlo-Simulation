import { apiRequest } from "./api";
import type { CompareRequest, CompareResponse } from "../types/compare";

export function fetchModelComparison(payload: CompareRequest): Promise<CompareResponse> {
  return apiRequest<CompareResponse>("/api/compare", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
