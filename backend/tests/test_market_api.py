"""Tests for /api/market/{symbol} and /api/expiries/{symbol}."""

import warnings

from fastapi.testclient import TestClient
import numpy as np

from backend.app.main import app
import backend.app.services.market_service as market_service

client = TestClient(app)


def _fake_history(symbol="AAPL"):
    closes = np.linspace(180.0, 200.0, 60)
    return {
        "symbol": symbol,
        "currency": "USD",
        "close": closes,
        "spot": 200.0,
        "spot_source": "Yahoo regular-market quote",
        "close_source": "Yahoo adjusted close",
    }


def test_market_snapshot_returns_provenance_and_warnings(monkeypatch):
    def fake_history(sym):
        warnings.warn(f"{sym}: Yahoo latest close used as spot.", RuntimeWarning)
        out = _fake_history(sym)
        out["spot_source"] = "Yahoo latest close (live quote unavailable)"
        return out

    monkeypatch.setattr(market_service, "get_history", fake_history)
    monkeypatch.setattr(market_service, "get_dividend_yield", lambda sym, spot, ticker=None: 0.005)
    monkeypatch.setattr(
        market_service,
        "get_rate_curve",
        lambda cur: {"points": [(0.25, 0.044), (1.0, 0.045)], "source": "FRED USD test"},
    )

    resp = client.get("/api/market/aapl")
    assert resp.status_code == 200
    data = resp.json()
    assert data["symbol"] == "AAPL"
    assert data["spot"] == 200.0
    assert data["is_live_quote"] is False
    assert data["risk_free_rate_1y"] == 0.045
    assert len(data["warnings"]) == 1


def test_market_snapshot_404_when_symbol_missing(monkeypatch):
    def missing(_sym):
        raise ValueError("No Yahoo data found for 'BADTICKER'.")

    monkeypatch.setattr(market_service, "get_history", missing)
    resp = client.get("/api/market/BADTICKER")
    assert resp.status_code == 404
    err = resp.json()["error"]
    assert err["code"] == "SYMBOL_NOT_FOUND"
    assert "BADTICKER" in err["message"]


def test_expiries_endpoint(monkeypatch):
    monkeypatch.setattr(market_service, "get_history", _fake_history)
    monkeypatch.setattr(
        market_service,
        "list_expiries",
        lambda sym, currency=None: [("2026-12-18", 12), ("2027-01-15", 40)],
    )

    resp = client.get("/api/expiries/AAPL")
    assert resp.status_code == 200
    data = resp.json()
    assert data["symbol"] == "AAPL"
    assert data["count"] == 2
    assert data["expiries"][0] == {"expiry": "2026-12-18", "days": 12}


def test_market_search_and_company_name_resolution(monkeypatch):
    monkeypatch.setattr(
        market_service,
        "search_symbols",
        lambda q, limit=8: [
            {
                "symbol": "AAPL",
                "name": "Apple Inc.",
                "exchange": "NASDAQ",
                "quote_type": "EQUITY",
            }
        ],
    )
    search_resp = client.get("/api/market/search", params={"q": "Apple"})
    assert search_resp.status_code == 200
    body = search_resp.json()
    assert body["count"] == 1
    assert body["results"][0]["symbol"] == "AAPL"
    assert body["results"][0]["name"] == "Apple Inc."

    monkeypatch.setattr(market_service, "resolve_symbol", lambda _q: "AAPL")
    monkeypatch.setattr(market_service, "get_history", lambda sym: _fake_history(sym))
    monkeypatch.setattr(market_service, "get_dividend_yield", lambda sym, spot, ticker=None: 0.005)
    monkeypatch.setattr(
        market_service,
        "get_rate_curve",
        lambda cur: {"points": [(1.0, 0.045)], "source": "FRED USD test"},
    )

    snap_resp = client.get("/api/market/Apple Inc")
    assert snap_resp.status_code == 200
    assert snap_resp.json()["symbol"] == "AAPL"
