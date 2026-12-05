"""Tests for /api/price including direct CLI numerical parity."""

from types import SimpleNamespace

from fastapi.testclient import TestClient
import numpy as np
import pandas as pd
import pytest

from backend.app.main import app
import backend.app.services.pricing_service as pricing_service
from mc_pricer.engine import bs_price, ewma_vol, price_expiry

client = TestClient(app)


def _synthetic_history(symbol="AAPL", spot=200.0):
    closes = np.array([190.0 * (1.001**i) * (1.0 + 0.005 * ((-1) ** i)) for i in range(60)])
    return {
        "symbol": symbol,
        "currency": "USD",
        "close": closes,
        "spot": spot,
        "spot_source": "Yahoo regular-market quote",
        "close_source": "Yahoo adjusted close",
    }


def _synthetic_chain(spot=200.0, T=30 / 365.0, r=0.045, q=0.01):
    strikes = [180.0, 190.0, 200.0, 210.0, 220.0]
    calls, puts = [], []
    for idx, k in enumerate(strikes):
        iv = 0.24 - 0.01 * idx
        for kind, rows in (("call", calls), ("put", puts)):
            mid = bs_price(spot, k, r, q, iv, T, kind)
            rows.append({"strike": k, "bid": max(mid - 0.05, 0.01), "ask": mid + 0.05, "lastPrice": mid})
    return {
        "expiry": "2027-01-15",
        "days": 30,
        "T": T,
        "calls": pd.DataFrame(calls).set_index("strike"),
        "puts": pd.DataFrame(puts).set_index("strike"),
    }


@pytest.mark.parametrize("pairs,seed,sigma,r,q", [
    (1000, 42, None, None, None),
    (2500, 99, 0.28, 0.06, 0.015),
])
def test_api_matches_cli_price_expiry_exactly(monkeypatch, pairs, seed, sigma, r, q):
    hist = _synthetic_history("AAPL", spot=200.0)
    chain = _synthetic_chain(spot=200.0)
    curve = {"points": [(1.0, 0.045)], "source": "FRED test"}
    div_q = 0.012

    monkeypatch.setattr(pricing_service, "get_history", lambda _s: hist)
    monkeypatch.setattr(pricing_service, "get_dividend_yield", lambda _s, _spot, ticker=None: div_q)
    monkeypatch.setattr(pricing_service, "get_rate_curve", lambda _cur: curve)
    monkeypatch.setattr(pricing_service, "get_option_chain", lambda *args, **kwargs: chain)

    payload = {
        "symbol": "AAPL",
        "days": "30",
        "option_type": "auto",
        "nstrikes": 5,
        "pairs": pairs,
        "seed": seed,
        "sigma": sigma,
        "r": r,
        "q": q,
    }
    resp = client.post("/api/price", json=payload)
    assert resp.status_code == 200
    api_data = resp.json()

    # Run mc_pricer.engine.price_expiry directly with the exact same CLI inputs
    eff_q = q if q is not None else div_q
    eff_curve = {"points": [(1.0, r)], "source": "user override"} if r is not None else curve
    ctx = {"symbol": "AAPL", "currency": "USD", "spot": 200.0, "q": eff_q, "hist_vol": ewma_vol(hist["close"])}
    opt = SimpleNamespace(pairs=pairs, nstrikes=5, sigma=sigma, strikes=None, seed=seed)
    cli_res = price_expiry(ctx, chain, chain["days"], chain["T"], eff_curve, opt)

    assert len(api_data["results"]) == 1
    api_rows = api_data["results"][0]["rows"]
    assert len(api_rows) == len(cli_res["rows"])

    for api_r, cli_r in zip(api_rows, cli_res["rows"]):
        assert api_r["type"] == cli_r["type"]
        assert api_r["strike"] == cli_r["strike"]
        assert api_r["mc_euro"] == cli_r["mc_euro"]
        assert api_r["mc_euro_se"] == pytest.approx(cli_r["mc_euro_ci95"] / 1.96, abs=1e-3)
        assert api_r["bs_euro"] == cli_r["bs_euro"]
        assert api_r["mc_american"] == cli_r["mc_american"]
        assert api_r["mc_delta"] == cli_r["mc_delta"]
        assert api_r["bs_rho"] == cli_r["bs_rho"]


def test_explicit_itm_call_and_put_pricing(monkeypatch):
    hist = _synthetic_history("AAPL", spot=200.0)
    monkeypatch.setattr(pricing_service, "get_history", lambda _s: hist)
    monkeypatch.setattr(pricing_service, "get_dividend_yield", lambda _s, _spot, ticker=None: 0.01)
    monkeypatch.setattr(
        pricing_service,
        "get_rate_curve",
        lambda _cur: {"points": [(1.0, 0.05)], "source": "FRED test"},
    )

    for opt_type, expected_sign in (("call", 1), ("put", -1)):
        resp = client.post(
            "/api/price",
            json={
                "symbol": "AAPL",
                "days": "45",
                "option_type": opt_type,
                "strike": 185.0,
                "pairs": 1000,
                "seed": 42,
                "sigma": 0.25,
                "use_market_chain": False,
            },
        )
        assert resp.status_code == 200
        row = resp.json()["results"][0]["rows"][0]
        assert row["type"] == opt_type
        assert row["strike"] == 185.0
        assert (row["mc_delta"] > 0) is (expected_sign > 0)


def test_invalid_inputs_return_422_or_400():
    bad_pairs = client.post("/api/price", json={"symbol": "AAPL", "pairs": 2})
    assert bad_pairs.status_code == 422
    assert bad_pairs.json()["error"]["code"] == "VALIDATION_ERROR"

    both_strikes = client.post(
        "/api/price",
        json={"symbol": "AAPL", "strike": 100.0, "strikes": [95.0, 105.0]},
    )
    assert both_strikes.status_code == 422

    bad_days = client.post(
        "/api/price",
        json={"symbol": "AAPL", "days": "not-a-date", "spot": 100.0, "sigma": 0.2},
    )
    assert bad_days.status_code == 400
    assert bad_days.json()["error"]["code"] == "INVALID_REQUEST"
