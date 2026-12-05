"""Pydantic schemas for Greeks, sensitivity analysis, heatmaps, and stress tests."""

import math
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from backend.app.config import settings


class RiskBaseRequest(BaseModel):
    S0: float = Field(default=100.0, gt=0, le=1_000_000)
    K: float = Field(default=100.0, gt=0, le=1_000_000)
    r: float = Field(default=0.05, ge=-0.2, le=1.0)
    q: float = Field(default=0.02, ge=-0.2, le=1.0)
    sigma: float = Field(default=0.20, gt=0.0, le=5.0)
    T: float = Field(default=1.0, gt=0.0, le=30.0)
    option_type: Literal["call", "put"] = "call"
    pairs: int = Field(default=5_000, ge=4, le=settings.max_pairs)
    seed: int | None = Field(default=42, ge=0)

    @field_validator("S0", "K", "r", "q", "sigma", "T")
    @classmethod
    def check_finite(cls, value: float) -> float:
        if not math.isfinite(value):
            raise ValueError("Risk parameter must be finite.")
        return float(value)


class GreekComparison(BaseModel):
    name: str
    mc_value: float | None
    bs_value: float
    abs_diff: float | None
    method: str
    unit: str


class StrikeGreekPoint(BaseModel):
    strike: float
    mc_delta: float
    bs_delta: float
    mc_gamma: float
    bs_gamma: float
    mc_vega: float
    bs_vega: float
    mc_theta: float
    bs_theta: float
    bs_rho: float


class GreeksConventions(BaseModel):
    delta: str
    gamma: str
    vega: str
    theta: str
    rho: str
    spot_bump: float
    vol_bump: float
    time_bump_years: float


class GreeksResponse(BaseModel):
    S0: float
    K: float
    r: float
    q: float
    sigma: float
    T: float
    option_type: Literal["call", "put"]
    mc_price: float
    mc_se: float
    bs_price: float
    comparisons: list[GreekComparison]
    strike_profile: list[StrikeGreekPoint]
    conventions: GreeksConventions
    execution_time_ms: float


class SensitivityRequest(RiskBaseRequest):
    spot_shock_pct: float = Field(default=15.0, ge=1.0, le=50.0)
    vol_shock_abs: float = Field(default=0.10, gt=0.0, le=1.0)
    rate_shock_bps: float = Field(default=100.0, gt=0.0, le=1000.0)


class SweepPoint(BaseModel):
    x: float
    bs_price: float
    mc_price: float
    se: float


class HeatmapGrid(BaseModel):
    title: str
    x_label: str
    y_label: str
    x_values: list[float]
    y_values: list[float]
    values: list[list[float]]


class StressScenarioResult(BaseModel):
    scenario: str
    description: str
    baseline_bs: float
    shocked_bs: float
    bs_change: float
    bs_pct_change: float | None
    baseline_mc: float
    shocked_mc: float
    mc_change: float
    mc_pct_change: float | None
    mc_se: float


class SensitivityResponse(BaseModel):
    spot_sweep: list[SweepPoint]
    vol_sweep: list[SweepPoint]
    maturity_sweep: list[SweepPoint]
    rate_sweep: list[SweepPoint]
    dividend_sweep: list[SweepPoint]
    spot_vs_vol_heatmap: HeatmapGrid
    strike_vs_maturity_heatmap: HeatmapGrid
    stress_scenarios: list[StressScenarioResult]
    execution_time_ms: float
