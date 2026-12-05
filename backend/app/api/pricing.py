"""Option pricing endpoint with automatic database history persistence."""

import asyncio

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.exceptions import SimulationTimeoutError
from backend.app.database.connection import get_db
from backend.app.database.repository import save_pricing_run
from backend.app.schemas.pricing import PricingRequest, PricingResponse
from backend.app.services.pricing_service import run_pricing_request

router = APIRouter(tags=["pricing"])


@router.post("/price", response_model=PricingResponse)
async def price_options(
    request: PricingRequest,
    db: Session = Depends(get_db),
) -> PricingResponse:
    try:
        response = await asyncio.wait_for(
            asyncio.to_thread(run_pricing_request, request),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Pricing simulation timed out.") from exc

    saved = save_pricing_run(db, request, response)
    response.run_id = saved.id
    return response
