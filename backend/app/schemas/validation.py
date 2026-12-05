"""Pydantic schemas for the 8-part Statistical Validation Suite endpoint."""

import math
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from backend.app.config import settings

CheckStatus = Literal["PASS", "WARNING", "FAIL"]


class ValidationRequest(BaseModel):
    S0: float = Field(default=100.0, gt=0, le=1_000_000)
    K: float = Field(default=100.0, gt=0, le=1_000_000)
    r: float = Field(default=0.05, ge=-0.2, le=1.0)
    q: float = Field(default=0.02, ge=-0.2, le=1.0)
    sigma: float = Field(default=0.20, gt=0.0, le=5.0)
    T: float = Field(default=1.0, gt=0.0, le=30.0)
    pairs: int = Field(default=10_000, ge=500, le=settings.max_pairs)
    seed: int = Field(default=42, ge=0)
    coverage_trials: int = Field(default=20, ge=5, le=50)

    @field_validator("S0", "K", "r", "q", "sigma", "T")
    @classmethod
    def check_finite(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Validation parameter must be finite.")
        return float(value)


class ValidationCheckItem(BaseModel):
    id: str
    title: str
    status: CheckStatus
    metric_label: str
    metric_value: str
    threshold: str
    detail: str


class ValidationConvergenceRow(BaseModel):
    pairs: int
    paths: int
    call_mc: float
    call_bs: float
    call_pct_error: float | None
    call_se: float
    put_mc: float
    put_bs: float
    put_pct_error: float | None
    put_se: float


class ValidationGreekRow(BaseModel):
    greek: str
    mc_value: float
    bs_value: float
    abs_diff: float
    rel_diff_pct: float | None
    status: CheckStatus


class ValidationCoverageSummary(BaseModel):
    trials: int
    pairs_per_trial: int
    call_coverage_pct: float
    put_coverage_pct: float
    nominal_pct: float
    passed: bool


class ValidationResponse(BaseModel):
    overall_status: CheckStatus
    pass_count: int
    warning_count: int
    fail_count: int
    checks: list[ValidationCheckItem]
    convergence: list[ValidationConvergenceRow]
    greeks: list[ValidationGreekRow]
    coverage: ValidationCoverageSummary
    execution_time_ms: float
