"""Simulation Lab endpoints."""

import asyncio

from fastapi import APIRouter

from backend.app.config import settings
from backend.app.core.exceptions import SimulationTimeoutError
from backend.app.schemas.simulation import (
    ConvergenceRequest,
    ConvergenceResponse,
    SimulationPathsRequest,
    SimulationPathsResponse,
)
from backend.app.services.simulation_service import (
    run_convergence_analysis,
    run_simulation_paths,
)

router = APIRouter(prefix="/simulation", tags=["simulation"])


@router.post("/paths", response_model=SimulationPathsResponse)
async def simulate_gbm_paths(request: SimulationPathsRequest) -> SimulationPathsResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(run_simulation_paths, request),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("GBM simulation timed out.") from exc


@router.post("/convergence", response_model=ConvergenceResponse)
async def analyze_convergence(request: ConvergenceRequest) -> ConvergenceResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(run_convergence_analysis, request),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Convergence analysis timed out.") from exc
