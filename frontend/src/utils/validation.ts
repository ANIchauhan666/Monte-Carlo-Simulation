import type { PricingRequest } from "../types/pricing";

export function parseStrikeList(raw: string): number[] {
  const tokens = raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (tokens.length === 0) {
    throw new Error("Enter at least one positive strike.");
  }
  const parsed = tokens.map((token) => {
    const num = Number(token);
    if (!Number.isFinite(num) || num <= 0) {
      throw new Error(`Invalid strike '${token}': must be a positive number.`);
    }
    return num;
  });
  if (new Set(parsed).size !== parsed.length) {
    throw new Error("Custom strikes cannot contain duplicates.");
  }
  return parsed;
}

export function validatePricingRequest(req: PricingRequest): string | null {
  if (!req.symbol.trim()) {
    return "Ticker symbol is required.";
  }
  if (!Number.isInteger(req.pairs) || req.pairs < 4 || req.pairs > 50_000) {
    return "Antithetic simulation pairs must be an integer between 4 and 50,000.";
  }
  if (!Number.isInteger(req.nstrikes) || req.nstrikes < 1 || req.nstrikes > 25) {
    return "Number of strikes must be between 1 and 25.";
  }
  if (req.seed !== null && (!Number.isInteger(req.seed) || req.seed < 0)) {
    return "Random seed must be a non-negative integer or blank for unseeded.";
  }
  if (req.sigma !== undefined && req.sigma !== null && (!Number.isFinite(req.sigma) || req.sigma <= 0 || req.sigma > 5)) {
    return "Volatility override must be between 0 and 5.0 (500%).";
  }
  if (req.spot !== undefined && req.spot !== null && (!Number.isFinite(req.spot) || req.spot <= 0)) {
    return "Spot override must be greater than zero.";
  }
  if (req.strike !== undefined && req.strike !== null && (!Number.isFinite(req.strike) || req.strike <= 0)) {
    return "Strike price must be greater than zero.";
  }
  return null;
}
