"""Service wrapper for market data and option-expiry discovery."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import warnings

import yfinance as yf

from backend.app.core.exceptions import MarketDataError, SymbolNotFoundError
from backend.app.schemas.market import (
    CurvePoint,
    ExpiriesResponse,
    ExpiryItem,
    MarketSnapshotResponse,
    SymbolSearchItem,
    SymbolSearchResponse,
)
from mc_pricer.engine import ewma_vol, rate_at
from mc_pricer.market_data import (
    get_dividend_yield,
    get_history,
    get_rate_curve,
    list_expiries,
    resolve_symbol,
    search_symbols,
)


def _format_warnings(caught: list[warnings.WarningMessage]) -> list[str]:
    messages: list[str] = []
    seen: set[str] = set()
    for item in caught:
        text = str(item.message).strip()
        if text and text not in seen:
            seen.add(text)
            messages.append(text)
    return messages


def _load_history_with_company_fallback(query: str) -> dict:
    """Resolve a ticker or company name to historical market data."""
    cleaned = query.strip()
    if not cleaned:
        raise SymbolNotFoundError("Ticker symbol or company name cannot be empty.")

    if " " in cleaned:
        resolved = resolve_symbol(cleaned)
        return get_history(resolved)

    upper = cleaned.upper()
    try:
        return get_history(upper)
    except ValueError as direct_err:
        resolved = resolve_symbol(cleaned)
        if resolved.upper() == upper:
            raise direct_err
        return get_history(resolved)


def search_market_companies(query: str, limit: int = 8) -> SymbolSearchResponse:
    cleaned = query.strip()
    items = [
        SymbolSearchItem(**row) for row in search_symbols(cleaned, limit=limit)
    ] if cleaned else []
    return SymbolSearchResponse(query=cleaned, results=items, count=len(items))


def fetch_expiries(symbol: str) -> ExpiriesResponse:
    cleaned = symbol.strip()
    if not cleaned:
        raise SymbolNotFoundError("Ticker symbol or company name cannot be empty.")

    currency: str | None = None
    try:
        hist = _load_history_with_company_fallback(cleaned)
        resolved_sym = hist["symbol"]
        currency = hist["currency"]
    except ValueError as exc:
        raise SymbolNotFoundError(str(exc)) from exc
    except Exception as exc:
        raise MarketDataError(f"Could not retrieve market metadata for '{cleaned}'.") from exc

    expiries = [
        ExpiryItem(expiry=exp, days=int(days))
        for exp, days in list_expiries(resolved_sym, currency=currency)
    ]
    return ExpiriesResponse(
        symbol=resolved_sym,
        currency=currency,
        expiries=expiries,
        count=len(expiries),
        retrieved_at=datetime.now(timezone.utc).isoformat(),
    )


def _load_dividend_with_warnings(
    symbol: str, spot: float
) -> tuple[float, str, list[warnings.WarningMessage]]:
    """Fetch dividend yield on a worker thread while capturing runtime warnings."""
    ticker = yf.Ticker(symbol)
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always", RuntimeWarning)
        try:
            q = float(get_dividend_yield(symbol, spot, ticker=ticker))
            q_source = "Yahoo trailing-12-month dividends / spot (continuous-yield proxy)"
        except ValueError:
            q = 0.0
            q_source = "Fallback zero dividend yield (Yahoo dividend history unavailable)"
            warnings.warn(
                f"{symbol}: Yahoo dividend history unavailable; assuming 0.00% dividend yield.",
                RuntimeWarning,
                stacklevel=2,
            )
    return q, q_source, caught


def _load_curve_with_warnings(
    currency: str,
) -> tuple[dict, float, list[warnings.WarningMessage]]:
    """Fetch currency yield curve on a worker thread while capturing runtime warnings."""
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always", RuntimeWarning)
        curve = get_rate_curve(currency)
        r_1y = float(rate_at(curve, 1.0))
    return curve, r_1y, caught


def fetch_market_snapshot(symbol: str) -> MarketSnapshotResponse:
    cleaned = symbol.strip()
    if not cleaned:
        raise SymbolNotFoundError("Ticker symbol or company name cannot be empty.")

    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always", RuntimeWarning)
        try:
            hist = _load_history_with_company_fallback(cleaned)
        except ValueError as exc:
            raise SymbolNotFoundError(str(exc)) from exc
        except Exception as exc:
            raise MarketDataError(f"Market history unavailable for '{cleaned}'.") from exc

        resolved_sym = hist["symbol"]
        spot = float(hist["spot"])
        currency = hist["currency"]
        hist_vol = float(ewma_vol(hist["close"]))

        with ThreadPoolExecutor(max_workers=2) as pool:
            div_future = pool.submit(_load_dividend_with_warnings, resolved_sym, spot)
            curve_future = pool.submit(_load_curve_with_warnings, currency)
            q, q_source, div_warnings = div_future.result()
            try:
                curve, r_1y, curve_warnings = curve_future.result()
            except ValueError as exc:
                raise MarketDataError(str(exc)) from exc

        all_warnings = [*caught, *div_warnings, *curve_warnings]

    return MarketSnapshotResponse(
        symbol=resolved_sym,
        currency=currency,
        spot=spot,
        spot_source=hist["spot_source"],
        is_live_quote="regular-market quote" in hist["spot_source"].lower(),
        close_source=hist["close_source"],
        hist_vol=hist_vol,
        dividend_yield=q,
        dividend_source=q_source,
        risk_free_rate_1y=r_1y,
        curve_source=curve["source"],
        curve_points=[CurvePoint(tenor_years=float(t), rate=float(r)) for t, r in curve["points"]],
        retrieved_at=datetime.now(timezone.utc).isoformat(),
        warnings=_format_warnings(all_warnings),
    )
