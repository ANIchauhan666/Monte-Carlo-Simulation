"""Market data fetching, yield curves, option chains, and expiry parsing."""

from concurrent.futures import ThreadPoolExecutor
import csv
import math
import re
import threading
import time
import warnings
from datetime import date, datetime, timezone

import numpy as np
import pandas as pd
import requests
import yfinance as yf

try:
    from zoneinfo import ZoneInfo
except ImportError:                      # very old Python
    ZoneInfo = None

from .engine import _finite_value


# ========== Configuration ==========
BASE_URLS = (
    "https://query1.finance.yahoo.com/v8/finance/chart/",
    "https://query2.finance.yahoo.com/v8/finance/chart/",
    "https://query1.finance.yahoo.co.in/v8/finance/chart/",
)
YAHOO_SEARCH_URLS = (
    "https://query1.finance.yahoo.com/v1/finance/search",
    "https://query2.finance.yahoo.com/v1/finance/search",
)
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 Chrome/124 Safari/537.36"
    )
}
FRED_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv"
FRED_MAX_AGE_DAYS = {"USD": 14, "INR": 60}
YAHOO_TIMEOUT = (3.0, 5.0)
FRED_TIMEOUT = (3.0, 4.0)
_FALLBACK_CURVE_TTL_S = 300.0

# Quoted-yield proxies per currency: (tenor in years, FRED series id). USD CMT quotes are
# par-yield proxies, not zero-coupon rates; "m" is the assumed annual compounding frequency.
# INR uses one 3-month interbank-rate proxy flat across tenors, not a sovereign yield curve.
CURVES = {
    "USD": {
        "m": 2,
        "points": [
            (1 / 12, "DGS1MO"),
            (3 / 12, "DGS3MO"),
            (6 / 12, "DGS6MO"),
            (1.0, "DGS1"),
            (2.0, "DGS2"),
        ],
    },
    "INR": {"m": 1, "points": [(0.25, "IR3TIB01INM156N")]},
}
# Exchange close used to measure time to expiry: currency -> (timezone, hour, minute)
MARKET_CLOSE = {"USD": ("America/New_York", 16, 0), "INR": ("Asia/Kolkata", 15, 30)}

AUTO_DAYS = (7, 30, 90, 180)   # 'ladder': 1 week, 1 month, 3 months, 6 months
PICK_DAYS = 30                 # 'pick': the listed expiry closest to 1 month

_HTTP_SESSION = requests.Session()
_HTTP_SESSION.headers.update(HEADERS)
_THREAD_LOCAL = threading.local()

_curve_cache = {}
_curve_cache_expiry = {}
_curve_cache_lock = threading.Lock()
_search_cache = {}
_search_cache_lock = threading.Lock()
_SEARCH_CACHE_TTL_S = 600.0


def _get_http_session() -> requests.Session:
    """Return a thread-local HTTP session configured with default headers."""
    session = getattr(_THREAD_LOCAL, "session", None)
    if session is None:
        session = requests.Session()
        session.headers.update(HEADERS)
        _THREAD_LOCAL.session = session
    return session

_UNIT_DAYS = {"d": 1, "w": 7, "m": 30, "y": 365}
_DAYS_HELP = (
    "Use a number of days (30), shorthand (2w, 3m, 1y), a date (2026-12-18), "
    "a list (7,30,90), 'pick' or 'ladder'."
)


def _get_market_tz(currency: str):
    """Return the exchange ZoneInfo for currency, or None if unavailable."""
    spec = MARKET_CLOSE.get(currency)
    if spec and ZoneInfo is not None:
        try:
            return ZoneInfo(spec[0])
        except (KeyError, OSError):
            return None
    return None


def _market_today(currency: str = None) -> date:
    """Current date in the exchange timezone when available, else local date."""
    tz = _get_market_tz(currency) if currency else None
    return datetime.now(tz).date() if tz is not None else date.today()


# ========== Historical prices & dividends ==========
_PREFERRED_QUOTE_TYPES = {"EQUITY", "ETF", "INDEX", "MUTUALFUND"}


def search_symbols(query: str, limit: int = 8) -> list[dict]:
    """Search Yahoo Finance by company name or ticker symbol."""
    cleaned = query.strip()
    if not cleaned:
        return []
    limit = max(1, min(int(limit), 20))
    cache_key = (cleaned.upper(), limit)
    now = time.monotonic()
    with _search_cache_lock:
        cached = _search_cache.get(cache_key)
        if cached is not None and now < cached[0]:
            return list(cached[1])

    raw_quotes = []
    params = {"q": cleaned, "quotesCount": max(limit * 2, 10), "newsCount": 0}
    for search_url in YAHOO_SEARCH_URLS:
        try:
            resp = _get_http_session().get(search_url, params=params, timeout=YAHOO_TIMEOUT)
        except requests.RequestException:
            continue
        if resp.status_code == 200:
            try:
                raw_quotes = resp.json().get("quotes") or []
            except ValueError:
                raw_quotes = []
            break

    ranked: list[tuple[tuple[int, int, int], dict]] = []
    seen_syms: set[str] = set()
    cleaned_upper = cleaned.upper()
    for idx, q in enumerate(raw_quotes):
        sym = str(q.get("symbol") or "").strip()
        if not sym or sym in seen_syms:
            continue
        seen_syms.add(sym)
        qtype = str(q.get("quoteType") or "").upper()
        name = str(q.get("shortname") or q.get("longname") or sym).strip()
        exchange = str(q.get("exchDisp") or q.get("exchange") or "").strip()
        exact_rank = 0 if sym.upper() == cleaned_upper else 1
        type_rank = 0 if qtype in _PREFERRED_QUOTE_TYPES else 1
        ranked.append(
            (
                (exact_rank, type_rank, idx),
                {
                    "symbol": sym,
                    "name": name,
                    "exchange": exchange,
                    "quote_type": qtype or "EQUITY",
                },
            )
        )

    ranked.sort(key=lambda item: item[0])
    results = [item[1] for item in ranked[:limit]]
    if results:
        with _search_cache_lock:
            if len(_search_cache) > 64:
                _search_cache.clear()
            _search_cache[cache_key] = (now + _SEARCH_CACHE_TTL_S, results)
    return results


def resolve_symbol(query: str) -> str:
    """Resolve a company name or ticker string to its best matching ticker symbol."""
    cleaned = query.strip()
    if not cleaned:
        raise ValueError("Ticker symbol or company name cannot be empty.")
    matches = search_symbols(cleaned, limit=5)
    if not matches:
        raise ValueError(f"No matching company or ticker found for '{cleaned}'.")
    return matches[0]["symbol"]


def get_history(symbol: str, period: str = "1y") -> dict:
    """Fetch a quote and adjusted daily closes; disclose when a fallback is required."""
    params = {"range": period, "interval": "1d"}
    response = None
    status_codes = []
    for base_url in BASE_URLS:
        try:
            candidate = _get_http_session().get(base_url + symbol, params=params, timeout=YAHOO_TIMEOUT)
        except requests.RequestException:
            continue
        status_codes.append(candidate.status_code)
        if candidate.status_code == 200:
            response = candidate
            break
    if response is None:
        detail = f" HTTP statuses: {status_codes}." if status_codes else ""
        raise ValueError(f"No Yahoo data found for '{symbol}'. Check the symbol or network.{detail}")

    try:
        chart = response.json()["chart"]
        if chart.get("error"):
            raise ValueError(chart["error"])
        result = chart["result"][0]
        raw_closes = [
            float(value)
            for value in result["indicators"]["quote"][0]["close"]
            if value is not None and math.isfinite(float(value)) and float(value) > 0
        ]
        if len(raw_closes) < 30:
            raise ValueError("Not enough usable observations")
        meta = result["meta"]
        live = meta.get("regularMarketPrice")
        if isinstance(live, (int, float)) and math.isfinite(float(live)) and live > 0:
            spot = float(live)
            spot_source = "Yahoo regular-market quote"
        else:
            spot = float(raw_closes[-1])
            spot_source = "Yahoo latest close (live quote unavailable)"
            warnings.warn(f"{symbol}: {spot_source} used as spot.", RuntimeWarning, stacklevel=2)

        currency = meta.get("currency")
        if not isinstance(currency, str) or not currency.strip():
            raise ValueError("Yahoo did not provide the instrument currency")

        adjusted_data = result.get("indicators", {}).get("adjclose") or []
        adjusted = adjusted_data[0].get("adjclose") if adjusted_data else None
        adjusted_closes = []
        if adjusted:
            adjusted_closes = [
                float(value)
                for value in adjusted
                if value is not None and math.isfinite(float(value)) and float(value) > 0
            ]
        if len(adjusted_closes) >= 30:
            history_closes = adjusted_closes
            close_source = "Yahoo adjusted close"
        else:
            history_closes = raw_closes
            close_source = "Yahoo unadjusted close"
            warnings.warn(
                f"{symbol}: adjusted closes unavailable; historical volatility uses unadjusted closes.",
                RuntimeWarning,
                stacklevel=2,
            )
        return {
            "symbol": meta.get("symbol", symbol),
            "currency": currency,
            "close": np.array(history_closes, dtype=float),
            "spot": spot,
            "spot_source": spot_source,
            "close_source": close_source,
        }
    except (KeyError, IndexError, TypeError, ValueError) as error:
        raise ValueError(f"Yahoo returned no usable price data for '{symbol}'.") from error


def get_dividend_yield(symbol: str, spot: float, ticker=None) -> float:
    """Trailing-12-month dividends / spot, a proxy for a continuous dividend yield."""
    spot = _finite_value("Spot price", spot)
    if spot <= 0:
        raise ValueError("Spot price must be finite and greater than zero.")
    try:
        tk = ticker if ticker is not None else yf.Ticker(symbol)
        divs = tk.dividends
    except Exception as error:
        raise ValueError(f"Could not retrieve Yahoo dividend history for '{symbol}'.") from error
    if divs is None or len(divs) == 0:
        warnings.warn(
            f"{symbol}: Yahoo returned no dividend history; assuming zero dividend yield.",
            RuntimeWarning,
            stacklevel=2,
        )
        return 0.0
    try:
        cutoff = pd.Timestamp.now(tz=divs.index.tz) - pd.Timedelta(days=365)
        amount = float(divs[divs.index >= cutoff].sum())
        if not math.isfinite(amount):
            raise ValueError("Yahoo dividend history contains a non-finite total")
        return amount / float(spot)
    except (AttributeError, TypeError, ValueError) as error:
        raise ValueError(f"Yahoo returned unusable dividend history for '{symbol}'.") from error


# ========== Risk-free rate (yield curve) ==========
def default_rate(currency: str) -> float:
    """Educational fallback levels, never represented as current market observations."""
    if currency == "INR":
        return 0.065
    if currency == "USD":
        return 0.045
    raise ValueError(
        f"No configured risk-free proxy for {currency!r}; provide --r explicitly."
    )


def fetch_fred(series_id: str):
    """Latest valid observation of a FRED series -> (date string, percent)."""
    resp = _get_http_session().get(FRED_URL, params={"id": series_id}, timeout=FRED_TIMEOUT)
    resp.raise_for_status()
    latest = None
    for parts in csv.reader(resp.text.strip().splitlines()):
        if len(parts) >= 2 and parts[0] != "observation_date":
            try:
                value = float(parts[1])
            except ValueError:
                continue
            if math.isfinite(value):
                latest = (parts[0], value)
    if latest is None:
        raise ValueError(f"No data in FRED series {series_id}")
    return latest


def _fetch_curve_point(
    tenor: float, series: str, today: date, currency: str, compounding: int
) -> tuple[tuple[float, float], str]:
    """Fetch and validate a single FRED curve tenor point."""
    asof, pct = fetch_fred(series)
    observation_date = date.fromisoformat(asof)
    age_days = (today - observation_date).days
    max_age = FRED_MAX_AGE_DAYS[currency]
    if age_days < 0 or age_days > max_age:
        raise ValueError(
            f"observation is {age_days} days old; maximum accepted age is {max_age}"
        )
    y = pct / 100.0
    if not math.isfinite(y) or 1 + y / compounding <= 0:
        raise ValueError(f"invalid quoted yield {pct!r}")
    return (tenor, compounding * math.log1p(y / compounding)), asof


def get_rate_curve(currency: str) -> dict:
    """Build approximate continuously compounded rates from quoted yield proxies."""
    today = _market_today(currency)
    cache_key = (currency, today)
    now = time.monotonic()
    with _curve_cache_lock:
        cached_curve = _curve_cache.get(cache_key)
        if cached_curve is not None:
            expires_at = _curve_cache_expiry.get(cache_key)
            if expires_at is None or now < expires_at:
                return cached_curve
            _curve_cache.pop(cache_key, None)
            _curve_cache_expiry.pop(cache_key, None)
    spec, points, dates, failures = CURVES.get(currency), [], [], []
    if spec is None:
        raise ValueError(
            f"No configured risk-free curve for {currency!r}; provide --r explicitly."
        )
    m = spec["m"]
    specs = spec["points"]
    if len(specs) > 1:
        with ThreadPoolExecutor(max_workers=len(specs)) as pool:
            future_map = {
                pool.submit(_fetch_curve_point, tenor, series, today, currency, m): series
                for tenor, series in specs
            }
            for future, series in future_map.items():
                try:
                    point, asof = future.result()
                    points.append(point)
                    dates.append(asof)
                except Exception as error:
                    failures.append(f"{series}: {error}")
    else:
        for tenor, series in specs:
            try:
                point, asof = _fetch_curve_point(tenor, series, today, currency, m)
                points.append(point)
                dates.append(asof)
            except Exception as error:
                failures.append(f"{series}: {error}")
    if points:
        if failures:
            warnings.warn(
                f"FRED returned only a partial {currency} yield proxy; missing points: "
                + "; ".join(failures),
                RuntimeWarning,
                stacklevel=2,
            )
        curve = {
            "points": sorted(points),
            "source": (
                f"FRED {currency} quoted-yield proxy, continuously compounded "
                f"(latest observation {max(dates)})"
            ),
        }
        fallback_expiry = None
    else:
        fallback = default_rate(currency)
        warnings.warn(
            f"FRED rate fetch failed for {currency}; using the educational placeholder "
            f"{fallback:.2%}. This is not a live market rate; pass --r to override.",
            RuntimeWarning,
            stacklevel=2,
        )
        curve = {
            "points": [(1.0, fallback)],
            "source": f"EDUCATIONAL {currency} placeholder {fallback:.2%} (FRED unavailable)",
        }
        fallback_expiry = time.monotonic() + _FALLBACK_CURVE_TTL_S
    with _curve_cache_lock:
        if len(_curve_cache) > 16:
            _curve_cache.clear()
            _curve_cache_expiry.clear()
        _curve_cache[cache_key] = curve
        if fallback_expiry is not None:
            _curve_cache_expiry[cache_key] = fallback_expiry
        else:
            _curve_cache_expiry.pop(cache_key, None)
    return curve


# ========== Option chain & expiry parsing ==========
def years_to_expiry(expiry: str, currency: str) -> float:
    """ACT/365 time from now to the exchange close on expiry day."""
    exp = date.fromisoformat(expiry)
    spec = MARKET_CLOSE.get(currency)
    tz = _get_market_tz(currency)
    if spec and tz is not None:
        close = datetime(exp.year, exp.month, exp.day, spec[1], spec[2], tzinfo=tz)
        now = datetime.now(tz)
        secs = (
            close.astimezone(timezone.utc) - now.astimezone(timezone.utc)
        ).total_seconds()
        if secs <= 0:
            raise ValueError(f"Expiry {expiry} is not in the future at the exchange close.")
        return secs / (365 * 86400)
    days = (exp - date.today()).days
    if days <= 0:
        raise ValueError(f"Expiry {expiry} is not in the future.")
    warnings.warn(
        "Exchange timezone data unavailable; expiry time uses date-based ACT/365 approximation.",
        RuntimeWarning,
        stacklevel=2,
    )
    return days / 365


def get_option_chain(symbol: str, target_days: int, currency: str, ticker=None, available_expiries=None):
    """Listed expiry (at least 1 day out) closest to target_days, or None."""
    if not isinstance(target_days, (int, np.integer)) or target_days < 1:
        raise ValueError("Target expiry must be a positive number of days.")
    try:
        tk = ticker if ticker is not None else yf.Ticker(symbol)
        today = _market_today(currency)
        expiries = available_expiries if available_expiries is not None else (tk.options or ())
        candidates = []
        for exp in expiries:
            d = (date.fromisoformat(exp) - today).days
            if d >= 1:
                candidates.append((abs(d - target_days), exp, d))
        if not candidates:
            return None
        _, exp, d = min(candidates)
        oc = tk.option_chain(exp)
        return {
            "expiry": exp,
            "days": d,
            "T": years_to_expiry(exp, currency),
            "calls": oc.calls.set_index("strike"),
            "puts": oc.puts.set_index("strike"),
        }
    except Exception as error:
        warnings.warn(
            f"{symbol}: Yahoo option-chain retrieval failed ({error}); using model-only pricing.",
            RuntimeWarning,
            stacklevel=2,
        )
        return None


def _parse_day_token(token: str) -> int:
    token = token.strip().lower()
    if re.fullmatch(r"\d+", token):
        days = int(token)
    elif re.fullmatch(r"\d+[dwmy]", token):
        days = int(token[:-1]) * _UNIT_DAYS[token[-1]]
    else:
        try:
            days = (date.fromisoformat(token) - date.today()).days
        except ValueError:
            raise ValueError(f"Cannot read '{token}'. {_DAYS_HELP}") from None
    if days < 1:
        raise ValueError(f"'{token}' is not in the future. {_DAYS_HELP}")
    return days


def parse_days(text, default="ladder") -> list:
    """
    The time(s) to expiry YOU choose, as calendar days:
      '30' -> [30]   '2w' -> [14]   '3m' -> [90]   '1y' -> [365]   '2026-12-18' -> days until then
      '7,30,90' or '1w,1m,2026-12-18' -> a list      'pick' -> ~1 month      'ladder' -> 1w,1m,3m,6m
    """
    text = str(text).strip().lower() or default
    if text in ("ladder", "auto"):
        return list(AUTO_DAYS)
    if text == "pick":
        return [PICK_DAYS]
    tokens = text.replace(" ", "").split(",")
    if any(not token for token in tokens):
        raise ValueError(f"Empty entry in the list. {_DAYS_HELP}")
    return [_parse_day_token(token) for token in tokens]


def is_explicit_days(text) -> bool:
    """True when the user named their own time (so we tell them if it had to be snapped)."""
    return str(text).strip().lower() not in ("", "pick", "ladder", "auto")


def list_expiries(symbol: str, currency: str = None, ticker=None) -> list:
    """Listed option expiries as [(date string, days away)], soonest first."""
    try:
        tk = ticker if ticker is not None else yf.Ticker(symbol)
        today = _market_today(currency)
        out = [(e, (date.fromisoformat(e) - today).days) for e in (tk.options or ())]
        return [(e, d) for e, d in out if d >= 1]
    except Exception:
        return []
