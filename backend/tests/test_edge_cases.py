"""Edge-case, cache-eviction, large-request, and DB-portability tests."""

from datetime import date, timedelta
import time
import warnings

from fastapi.testclient import TestClient
import numpy as np

from backend.app.database.connection import create_db_engine
from backend.app.main import app
import backend.app.services.market_service as market_service
from mc_pricer.bounded_path_cache import BoundedPathCache
import mc_pricer.market_data as market_data

client = TestClient(app)


def test_bounded_path_cache_lru_eviction_and_oversized_bypass():
    arr_size = np.zeros((10, 10), dtype=float).nbytes  # 800 bytes
    cache = BoundedPathCache(max_bytes=arr_size * 2)

    a = cache.get_or_create("a", lambda: np.full((10, 10), 1.0))
    b = cache.get_or_create("b", lambda: np.full((10, 10), 2.0))
    assert cache.cached_bytes == arr_size * 2

    # Touch 'a' so 'b' becomes LRU, then insert 'c' -> 'b' should be evicted
    assert cache.get_or_create("a", lambda: np.zeros((10, 10))) is a
    c = cache.get_or_create("c", lambda: np.full((10, 10), 3.0))
    assert cache.cached_bytes == arr_size * 2
    assert cache.get_or_create("c", lambda: np.zeros((10, 10))) is c
    assert cache.get_or_create("b", lambda: np.full((10, 10), 9.0)) is not b

    # Oversized array is returned without blowing the budget
    huge = cache.get_or_create("huge", lambda: np.ones((100, 100)))
    assert huge.shape == (100, 100)
    assert cache.cached_bytes <= arr_size * 2


def test_rate_curve_cache_is_date_isolated_and_handles_network_failure(monkeypatch):
    market_data._curve_cache.clear()
    monkeypatch.setattr(market_data, "fetch_fred", lambda _sid: (_ for _ in ()).throw(OSError("offline")))

    today = date(2026, 12, 5)
    monkeypatch.setattr(market_data, "_market_today", lambda _cur=None: today)
    c1 = market_data.get_rate_curve("USD")
    assert "EDUCATIONAL USD placeholder" in c1["source"]

    # Advancing date invalidates previous day's cache entry cleanly
    monkeypatch.setattr(market_data, "_market_today", lambda _cur=None: today + timedelta(days=1))
    called = []
    monkeypatch.setattr(market_data, "fetch_fred", lambda sid: called.append(sid) or ((today + timedelta(days=1)).isoformat(), 4.25))
    c2 = market_data.get_rate_curve("USD")
    assert len(called) > 0
    assert "FRED USD quoted-yield proxy" in c2["source"]
    market_data._curve_cache.clear()


def test_market_provider_unexpected_error_returns_502_without_stack_trace(monkeypatch):
    def boom(_sym):
        raise RuntimeError("upstream socket reset secret_token_123")

    monkeypatch.setattr(market_service, "get_history", boom)
    resp = client.get("/api/market/AAPL")
    assert resp.status_code == 502
    body = resp.json()
    assert body["error"]["code"] == "MARKET_DATA_UNAVAILABLE"
    assert "secret_token_123" not in resp.text
    assert "Traceback" not in resp.text


def test_large_simulation_request_at_configured_limit():
    resp = client.post(
        "/api/simulation/paths",
        json={
            "S0": 100.0,
            "K": 100.0,
            "r": 0.05,
            "q": 0.02,
            "sigma": 0.20,
            "T": 1.0,
            "option_type": "call",
            "pairs": 50000,
            "steps": 60,
            "sample_paths": 20,
            "seed": 42,
        },
    )
    assert resp.status_code == 200
    assert resp.json()["summary"]["total_paths"] == 100000


def test_postgres_url_builder_omits_sqlite_connect_args():
    # Validate SQLAlchemy URL configuration without connecting to a live Postgres server
    try:
        eng = create_db_engine("postgresql+psycopg://user:pass@localhost:5432/quantlab")
        assert eng.dialect.name == "postgresql"
        eng.dispose()
    except ModuleNotFoundError:
        # psycopg driver is optional unless deploying to PostgreSQL
        pass


def test_rate_curve_fetches_fred_tenors_in_parallel_and_expires_fallback(monkeypatch):
    market_data._curve_cache.clear()
    market_data._curve_cache_expiry.clear()
    today = date(2026, 12, 5)
    monkeypatch.setattr(market_data, "_market_today", lambda _cur=None: today)

    def slow_fred(_sid):
        time.sleep(0.12)
        return today.isoformat(), 4.25

    monkeypatch.setattr(market_data, "fetch_fred", slow_fred)
    t0 = time.perf_counter()
    curve = market_data.get_rate_curve("USD")
    elapsed = time.perf_counter() - t0
    assert len(curve["points"]) == 5
    # Five 0.12s calls sequentially would take >= 0.60s; concurrent execution finishes much faster
    assert elapsed < 0.45

    market_data._curve_cache.clear()
    market_data._curve_cache_expiry.clear()
    monkeypatch.setattr(market_data, "_FALLBACK_CURVE_TTL_S", 0.05)
    monkeypatch.setattr(market_data, "fetch_fred", lambda _sid: (_ for _ in ()).throw(OSError("offline")))
    fallback = market_data.get_rate_curve("USD")
    assert "EDUCATIONAL USD placeholder" in fallback["source"]

    time.sleep(0.08)
    monkeypatch.setattr(market_data, "fetch_fred", lambda _sid: (today.isoformat(), 4.30))
    recovered = market_data.get_rate_curve("USD")
    assert "FRED USD quoted-yield proxy" in recovered["source"]
    market_data._curve_cache.clear()
    market_data._curve_cache_expiry.clear()


def test_market_snapshot_collects_worker_warnings_from_concurrent_lookups(monkeypatch):
    def fake_history(sym):
        return {
            "symbol": sym,
            "currency": "USD",
            "close": np.linspace(180.0, 200.0, 60),
            "spot": 200.0,
            "spot_source": "Yahoo regular-market quote",
            "close_source": "Yahoo adjusted close",
        }

    def fake_dividend(sym, _spot, ticker=None):
        warnings.warn(f"{sym}: simulated dividend fallback warning", RuntimeWarning)
        return 0.0

    def fake_curve(_cur):
        warnings.warn("Simulated FRED rate fallback warning", RuntimeWarning)
        return {"points": [(1.0, 0.045)], "source": "EDUCATIONAL USD placeholder 4.50% (FRED unavailable)"}

    monkeypatch.setattr(market_service, "get_history", fake_history)
    monkeypatch.setattr(market_service, "get_dividend_yield", fake_dividend)
    monkeypatch.setattr(market_service, "get_rate_curve", fake_curve)

    resp = client.get("/api/market/AAPL")
    assert resp.status_code == 200
    warns = resp.json()["warnings"]
    assert any("simulated dividend fallback warning" in w for w in warns)
    assert any("Simulated FRED rate fallback warning" in w for w in warns)
