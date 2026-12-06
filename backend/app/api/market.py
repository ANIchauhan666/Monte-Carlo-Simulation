"""Market snapshot and option-expiry endpoints."""

import asyncio

from fastapi import APIRouter, Query

from backend.app.config import settings
from backend.app.core.exceptions import SimulationTimeoutError
from backend.app.schemas.market import (
    ExpiriesResponse,
    MarketSnapshotResponse,
    SymbolSearchResponse,
)
from backend.app.services.market_service import (
    fetch_expiries,
    fetch_market_snapshot,
    search_market_companies,
)

router = APIRouter(tags=["market"])


@router.get("/market/search", response_model=SymbolSearchResponse)
async def search_market_symbols(
    q: str = Query(..., min_length=1, max_length=80),
    limit: int = Query(default=8, ge=1, le=20),
) -> SymbolSearchResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(search_market_companies, q, limit),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Symbol search timed out.") from exc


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
