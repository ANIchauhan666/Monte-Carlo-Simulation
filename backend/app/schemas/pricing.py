"""Option pricing request and response schemas."""

import math
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from backend.app.config import settings


class PricingRequest(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=80, description="Ticker symbol or company name, e.g. AAPL or Apple")
    days: str | None = Field(
        default="pick",
        description="Expiry specification: days ('30'), shorthand ('2w','3m','1y'), ISO date ('2026-12-18'), list ('7,30,90'), 'pick', or 'ladder'",
    )
    option_type: Literal["auto", "call", "put"] = Field(
        default="auto",
        description="'auto' matches CLI convention (puts < spot, calls >= spot); 'call' or 'put' prices that contract type",
    )
    exercise_style: Literal["both", "european", "american"] = Field(
        default="both",
        description="Which exercise styles to highlight/display; engine prices European + American LSM",
    )
    strike: float | None = Field(default=None, gt=0, description="Single strike override")
    strikes: list[float] | None = Field(default=None, description="Explicit list of strike overrides")
    nstrikes: int = Field(default=9, ge=1, le=settings.max_nstrikes)
    pairs: int = Field(default=10_000, ge=4, le=settings.max_pairs)
    seed: int | None = Field(default=42, ge=0)
    spot: float | None = Field(default=None, gt=0, description="Optional spot price override")
    r: float | None = Field(default=None, ge=-0.2, le=1.0, description="Optional continuous risk-free rate override")
    q: float | None = Field(default=None, ge=-0.2, le=1.0, description="Optional continuous dividend yield override")
    sigma: float | None = Field(default=None, gt=0.0, le=5.0, description="Optional flat volatility override")
    use_market_chain: bool = Field(
        default=True,
        description="Use Yahoo listed option chain & IV smile when available; false uses model-only strike grid",
    )
    steps: int | None = Field(
        default=None,
        ge=1,
        le=504,
        description="Optional monitoring time steps override; defaults to engine.monitoring_steps(T)",
    )

    @field_validator("symbol")
    @classmethod
    def normalize_symbol(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if not cleaned:
            raise ValueError("Symbol cannot be empty.")
        return cleaned

    @field_validator("spot", "r", "q", "sigma", "strike")
    @classmethod
    def check_finite_scalar(cls, value: float | None) -> float | None:
        if value is not None and not math.isfinite(value):
            raise ValueError("Numeric override must be finite.")
        return value

    @field_validator("strikes")
    @classmethod
    def check_strikes(cls, value: list[float] | None) -> list[float] | None:
        if value is None:
            return None
        if not value:
            raise ValueError("Strikes list cannot be empty.")
        if len(value) > settings.max_nstrikes:
            raise ValueError(f"At most {settings.max_nstrikes} strikes may be requested at once.")
        for k in value:
            if not math.isfinite(k) or k <= 0:
                raise ValueError("Every strike must be finite and greater than zero.")
        if len(set(value)) != len(value):
            raise ValueError("Strikes cannot contain duplicates.")
        return sorted(float(k) for k in value)

    @model_validator(mode="after")
    def validate_strike_modes(self) -> "PricingRequest":
        if self.strike is not None and self.strikes is not None:
            raise ValueError("Provide either 'strike' or 'strikes', not both.")
        return self


class StrikeRow(BaseModel):
    symbol: str
    expiry: str
    days: int
    T_years: float
    spot: float
    type: Literal["call", "put"]
    strike: float
    mkt_price: float | None
    mkt_source: str | None
    iv: float
    mc_euro: float
    mc_euro_se: float
    mc_euro_ci95: float
    bs_euro: float
    mc_american: float
    mc_american_se: float
    mc_american_ci95: float
    early_ex_premium: float
    diff_mc_bs: float
    pct_diff_mc_bs: float | None
    mc_delta: float
    mc_gamma: float
    mc_vega: float
    mc_theta: float
    bs_delta: float
    bs_gamma: float
    bs_vega: float
    bs_theta: float
    bs_rho: float
    r: float
    q: float
    vol_source: str


class ExoticPrice(BaseModel):
    name: str
    price: float
    se: float
    ci95: float


class ExpiryMeta(BaseModel):
    expiry: str
    days: int
    T: float
    r: float
    steps: int
    vol_source: str
    sigma_atm: float
    n_quotes: int
    model_only: bool
    paths: int


class ExpiryPricingResult(BaseModel):
    meta: ExpiryMeta
    rows: list[StrikeRow]
    exotics: list[ExoticPrice]


class PricingContext(BaseModel):
    symbol: str
    currency: str
    spot: float
    q: float
    spot_source: str
    is_live_quote: bool
    close_source: str
    q_source: str
    hist_vol: float
    curve_source: str


class PricingResponse(BaseModel):
    run_id: int | None = None
    context: PricingContext
    results: list[ExpiryPricingResult]
    warnings: list[str]
    execution_time_ms: float
    retrieved_at: str
    engine_version: str
    notes: str
