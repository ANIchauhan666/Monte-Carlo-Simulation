"""Pydantic schemas for Model Comparison (Module 5)."""

import math
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from backend.app.config import settings


class CompareRequest(BaseModel):
    S0: float = Field(default=100.0, gt=0, le=1_000_000)
    K: float = Field(default=100.0, gt=0, le=1_000_000)
    r: float = Field(default=0.05, ge=-0.2, le=1.0)
    q: float = Field(default=0.02, ge=-0.2, le=1.0)
    sigma: float = Field(default=0.20, gt=0.0, le=5.0)
    T: float = Field(default=1.0, gt=0.0, le=30.0)
    option_type: Literal["call", "put"] = "put"
    pairs: int = Field(default=10_000, ge=4, le=settings.max_pairs)
    steps: int = Field(default=60, ge=10, le=252)
    binomial_steps: int = Field(default=400, ge=50, le=1000)
    seed: int | None = Field(default=42, ge=0)

    @field_validator("S0", "K", "r", "q", "sigma", "T")
    @classmethod
    def check_finite(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Model comparison parameter must be finite.")
        return float(value)


class ModelMetricRow(BaseModel):
    model: str
    exercise_style: Literal["European", "American"]
    benchmark_name: str
    price: float
    benchmark_price: float
    abs_error: float
    rel_error_pct: float | None
    se: float | None
    ci_lower: float | None
    ci_upper: float | None
    execution_time_ms: float
    assumptions_note: str


class StrikeComparisonPoint(BaseModel):
    strike: float
    mc_euro: float
    bs_euro: float
    mc_american: float
    crr_american: float
    euro_abs_error: float
    amer_abs_error: float


class CompareResponse(BaseModel):
    S0: float
    K: float
    r: float
    q: float
    sigma: float
    T: float
    option_type: Literal["call", "put"]
    total_paths: int
    mc_steps: int
    binomial_steps: int
    models: list[ModelMetricRow]
    strike_comparison: list[StrikeComparisonPoint]
    methodology_notes: list[str]
    total_execution_time_ms: float
