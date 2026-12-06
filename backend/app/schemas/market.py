"""Market data and expiry schemas."""

from pydantic import BaseModel


class SymbolSearchItem(BaseModel):
    symbol: str
    name: str
    exchange: str
    quote_type: str


class SymbolSearchResponse(BaseModel):
    query: str
    results: list[SymbolSearchItem]
    count: int


class ExpiryItem(BaseModel):
    expiry: str
    days: int


class ExpiriesResponse(BaseModel):
    symbol: str
    currency: str | None
    expiries: list[ExpiryItem]
    count: int
    retrieved_at: str


class CurvePoint(BaseModel):
    tenor_years: float
    rate: float


class MarketSnapshotResponse(BaseModel):
    symbol: str
    currency: str
    spot: float
    spot_source: str
    is_live_quote: bool
    close_source: str
    hist_vol: float
    dividend_yield: float
    dividend_source: str
    risk_free_rate_1y: float
    curve_source: str
    curve_points: list[CurvePoint]
    retrieved_at: str
    warnings: list[str]
