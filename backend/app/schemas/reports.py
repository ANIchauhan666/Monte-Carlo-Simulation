"""Pydantic schemas for simulation history and report metadata."""

from datetime import datetime

from pydantic import BaseModel

from backend.app.schemas.pricing import PricingResponse


class SimulationRunSummary(BaseModel):
    id: int
    created_at: datetime
    symbol: str
    option_type: str
    exercise_style: str
    strike: float
    maturity_days: int
    expiry_label: str
    pairs: int
    total_paths: int
    seed: int | None
    spot: float
    currency: str
    r: float
    q: float
    hist_vol: float
    vol_used: float
    mc_euro: float
    bs_euro: float
    mc_american: float
    mc_euro_se: float
    mc_euro_ci95: float
    execution_time_ms: float
    engine_version: str
    spot_source: str
    curve_source: str
    q_source: str


class HistoryListResponse(BaseModel):
    items: list[SimulationRunSummary]
    count: int


class SimulationRunDetail(BaseModel):
    summary: SimulationRunSummary
    pricing: PricingResponse


class DeleteRunResponse(BaseModel):
    deleted: bool
    id: int
