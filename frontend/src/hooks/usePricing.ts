import { useCallback } from "react";
import { runOptionPricing } from "../services/pricing";
import type { PricingRequest, PricingResponse } from "../types/pricing";
import { useApi } from "./useApi";

export function usePricing() {
  const runner = useCallback((req: PricingRequest): Promise<PricingResponse> => runOptionPricing(req), []);
  return useApi(runner);
}
