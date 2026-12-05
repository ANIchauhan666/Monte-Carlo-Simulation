"""Model Comparison endpoint."""

import asyncio

from fastapi import APIRouter

from backend.app.config import settings
from backend.app.core.exceptions import SimulationTimeoutError
from backend.app.schemas.compare import CompareRequest, CompareResponse
from backend.app.services.comparison_service import run_model_comparison

router = APIRouter(tags=["compare"])


@router.post("/compare", response_model=CompareResponse)
async def compare_models(request: CompareRequest) -> CompareResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(run_model_comparison, request),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Model comparison timed out.") from exc
