"""Market snapshot and option-expiry endpoints."""

import asyncio

from fastapi import APIRouter

from backend.app.config import settings
from backend.app.core.exceptions import SimulationTimeoutError
from backend.app.schemas.market import ExpiriesResponse, MarketSnapshotResponse
from backend.app.services.market_service import fetch_expiries, fetch_market_snapshot

router = APIRouter(tags=["market"])


@router.get("/market/{symbol}", response_model=MarketSnapshotResponse)
async def get_market_snapshot(symbol: str) -> MarketSnapshotResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(fetch_market_snapshot, symbol),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Market data lookup timed out.") from exc


@router.get("/expiries/{symbol}", response_model=ExpiriesResponse)
async def get_symbol_expiries(symbol: str) -> ExpiriesResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(fetch_expiries, symbol),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Option expiry lookup timed out.") from exc
