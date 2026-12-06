"""Pydantic schemas for Simulation Lab endpoints."""

import math
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from backend.app.config import settings


class SimulationPathsRequest(BaseModel):
    S0: float = Field(default=100.0, gt=0, le=1_000_000)
    K: float = Field(default=100.0, gt=0, le=1_000_000)
    r: float = Field(default=0.05, ge=-0.2, le=1.0)
    q: float = Field(default=0.02, ge=-0.2, le=1.0)
    sigma: float = Field(default=0.20, gt=0.0, le=5.0)
    T: float = Field(default=1.0, gt=0.0, le=30.0)
    option_type: Literal["call", "put"] = "call"
    pairs: int = Field(default=5_000, ge=4, le=settings.max_pairs)
    steps: int = Field(default=126, ge=1, le=252)
    sample_paths: int | None = Field(default=None, ge=1, le=settings.max_pairs * 2)
    seed: int | None = Field(default=42, ge=0)

    @field_validator("S0", "K", "r", "q", "sigma", "T")
    @classmethod
    def check_finite(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Simulation parameter must be finite.")
        return float(value)


class HistogramBin(BaseModel):
    bin_start: float
    bin_end: float
    bin_mid: float
    count: int
    density: float
    theoretical_density: float


class PayoffBin(BaseModel):
    bin_start: float
    bin_end: float
    bin_mid: float
    count: int
    share_pct: float


class SimulationSummary(BaseModel):
    S0: float
    K: float
    r: float
    q: float
    sigma: float
    T: float
    option_type: Literal["call", "put"]
    total_paths: int
    steps: int
    mc_price: float
    se: float
    ci_lower: float
    ci_upper: float
    bs_price: float
    terminal_mean: float
    terminal_median: float
    terminal_std: float
    theoretical_forward: float
    prob_itm: float
    execution_time_ms: float


class SimulationPathsResponse(BaseModel):
    days_grid: list[float]
    sample_paths: list[list[float]]
    terminal_histogram: list[HistogramBin]
    payoff_histogram: list[PayoffBin]
    summary: SimulationSummary


class ConvergenceRequest(BaseModel):
    S0: float = Field(default=100.0, gt=0, le=1_000_000)
    K: float = Field(default=100.0, gt=0, le=1_000_000)
    r: float = Field(default=0.05, ge=-0.2, le=1.0)
    q: float = Field(default=0.02, ge=-0.2, le=1.0)
    sigma: float = Field(default=0.20, gt=0.0, le=5.0)
    T: float = Field(default=1.0, gt=0.0, le=30.0)
    option_type: Literal["call", "put"] = "call"
    max_pairs: int = Field(default=25_000, ge=500, le=settings.max_pairs)
    seed: int | None = Field(default=42, ge=0)

    @field_validator("S0", "K", "r", "q", "sigma", "T")
    @classmethod
    def check_finite(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Convergence parameter must be finite.")
        return float(value)


class ConvergencePoint(BaseModel):
    pairs: int
    paths: int
    mc_price: float
    se: float
    ci_lower: float
    ci_upper: float
    abs_error: float
    pct_error: float


class ConvergenceResponse(BaseModel):
    bs_price: float
    option_type: Literal["call", "put"]
    points: list[ConvergencePoint]
    execution_time_ms: float
