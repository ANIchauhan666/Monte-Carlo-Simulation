"""Standalone Equity Simulator endpoints (/api/stock-sim)."""

import asyncio

from fastapi import APIRouter

from backend.app.config import settings
from backend.app.core.exceptions import SimulationTimeoutError
from backend.app.schemas.stock_sim import (
    StockSimPrefillResponse,
    StockSimRequest,
    StockSimResponse,
)
from backend.app.services.stock_sim_service import (
    fetch_stock_sim_prefill,
    run_stock_simulation,
)

router = APIRouter(prefix="/stock-sim", tags=["stock-sim"])


@router.get("/prefill/{symbol}", response_model=StockSimPrefillResponse)
async def prefill_equity_parameters(symbol: str) -> StockSimPrefillResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(fetch_stock_sim_prefill, symbol),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Equity parameter lookup timed out.") from exc


@router.post("", response_model=StockSimResponse)
async def simulate_equity_gbm(request: StockSimRequest) -> StockSimResponse:
    try:
        return await asyncio.wait_for(
            asyncio.to_thread(run_stock_simulation, request),
            timeout=settings.request_timeout_s,
        )
    except asyncio.TimeoutError as exc:
        raise SimulationTimeoutError("Equity GBM simulation timed out.") from exc
