import { apiRequest } from "./api";
import type {
  ConvergenceRequest,
  ConvergenceResponse,
  SimulationPathsRequest,
  SimulationPathsResponse,
} from "../types/simulation";

export function fetchSimulationPaths(
  payload: SimulationPathsRequest
): Promise<SimulationPathsResponse> {
  return apiRequest<SimulationPathsResponse>("/api/simulation/paths", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchConvergence(
  payload: ConvergenceRequest
): Promise<ConvergenceResponse> {
  return apiRequest<ConvergenceResponse>("/api/simulation/convergence", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
