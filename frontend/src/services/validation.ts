import type { ValidationRequest, ValidationResponse } from "../types/validation";
import { apiRequest } from "./api";

export function runValidationSuite(payload: ValidationRequest): Promise<ValidationResponse> {
  return apiRequest<ValidationResponse>("/api/validate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
