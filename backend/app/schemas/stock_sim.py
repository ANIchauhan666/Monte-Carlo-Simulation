"""Pydantic schemas for Standalone Equity Simulator (/api/stock-sim) endpoints."""

import math

from pydantic import BaseModel, Field, field_validator

from backend.app.schemas.simulation import HistogramBin


class StockSimPrefillResponse(BaseModel):
    symbol: str
    currency: str
    open_price: float
    current_price: float | None
    spot_source: str
    parkinson_vol: float
    expected_return: float
    expected_return_source: str
    beta: float | None
    pe_ratio: float | None
    eps: float | None
    dividend_yield: float | None
    history_from: str
    history_to: str
    warnings: list[str] = Field(default_factory=list)


class StockSimRequest(BaseModel):
    initial_price: float = Field(default=100.0, gt=0, le=1_000_000)
    expected_return: float = Field(default=0.095, ge=-0.9, le=3.0)
    sigma: float = Field(default=0.25, ge=0.0, le=5.0)
    years: float = Field(default=1.0, gt=0.0, le=30.0)
    steps: int = Field(default=252, ge=1, le=1008)
    simulations: int = Field(default=5_000, ge=10, le=50_000)
    sample_paths: int | None = Field(default=None, ge=1, le=50_000)
    seed: int | None = Field(default=42, ge=0)

    @field_validator("initial_price", "expected_return", "sigma", "years")
    @classmethod
    def check_finite(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Equity simulator parameter must be finite.")
        return float(value)


class StockSimSummary(BaseModel):
    initial_price: float
    expected_return: float
    sigma: float
    years: float
    steps: int
    simulations: int
    terminal_mean: float
    terminal_median: float
    terminal_std: float
    percentile_5: float
    percentile_25: float
    percentile_75: float
    percentile_95: float
    prob_gain: float
    expected_gain_pct: float
    execution_time_ms: float


class StockSimResponse(BaseModel):
    days_grid: list[float]
    sample_paths: list[list[float]]
    terminal_histogram: list[HistogramBin]
    summary: StockSimSummary
