"""Statistical Validation Suite endpoint (/api/validate)."""

import asyncio

from fastapi import APIRouter

from backend.app.config import settings
from backend.app.core.exceptions import SimulationTimeoutError
from backend.app.schemas.validation import ValidationRequest, ValidationResponse
from backend.app.services.validation_service import run_validation_suite

router = APIRouter(prefix="/validate", tags=["validate"])


@router.post("", response_model=ValidationResponse)
async def execute_validation_suite(request: ValidationRequest) -> ValidationResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(run_validation_suite, request),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Validation suite timed out.") from exc
