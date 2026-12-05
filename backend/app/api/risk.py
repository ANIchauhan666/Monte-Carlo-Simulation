"""Greeks, sensitivity sweeps, heatmaps, and stress-testing endpoints."""

import asyncio

from fastapi import APIRouter

from backend.app.config import settings
from backend.app.core.exceptions import SimulationTimeoutError
from backend.app.schemas.risk import (
    GreeksResponse,
    RiskBaseRequest,
    SensitivityRequest,
    SensitivityResponse,
)
from backend.app.services.risk_service import (
    run_greeks_analysis,
    run_sensitivity_analysis,
)

router = APIRouter(prefix="/risk", tags=["risk"])


@router.post("/greeks", response_model=GreeksResponse)
async def calculate_greeks(request: RiskBaseRequest) -> GreeksResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(run_greeks_analysis, request),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Greeks analysis timed out.") from exc


@router.post("/sensitivity", response_model=SensitivityResponse)
async def calculate_sensitivity(request: SensitivityRequest) -> SensitivityResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(run_sensitivity_analysis, request),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Sensitivity analysis timed out.") from exc
