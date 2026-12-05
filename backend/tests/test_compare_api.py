"""Tests for CRR binomial benchmark and /api/compare."""

from fastapi.testclient import TestClient
import pytest

from backend.app.main import app
from backend.app.services.comparison_service import crr_binomial_price
from mc_pricer.engine import bs_price

client = TestClient(app)


def test_crr_european_converges_to_black_scholes():
    for kind in ("call", "put"):
        bs = bs_price(100.0, 100.0, 0.05, 0.02, 0.20, 1.0, kind)
        crr = crr_binomial_price(100.0, 100.0, 0.05, 0.02, 0.20, 1.0, kind, style="european", steps=400)
        assert crr == pytest.approx(bs, abs=0.015)


def test_compare_endpoint_returns_european_and_american_benchmarks():
    resp = client.post(
        "/api/compare",
        json={
            "S0": 100.0,
            "K": 100.0,
            "r": 0.05,
            "q": 0.02,
            "sigma": 0.20,
            "T": 1.0,
            "option_type": "put",
            "pairs": 5000,
            "steps": 50,
            "binomial_steps": 300,
            "seed": 42,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["models"]) == 4
    assert len(data["strike_comparison"]) == 7

    by_model = {m["model"]: m for m in data["models"]}
    bs_row = by_model["Black-Scholes (Analytical)"]
    mc_eu_row = by_model["Monte Carlo (Antithetic + CV)"]
    crr_row = by_model["CRR Binomial Tree (300 steps)"]
    lsm_row = by_model["Longstaff-Schwartz LSM (50 steps)"]

    assert bs_row["se"] is None
    assert mc_eu_row["se"] is not None
    assert abs(mc_eu_row["price"] - bs_row["price"]) < 0.10
    assert crr_row["price"] > bs_row["price"]
    assert abs(lsm_row["price"] - crr_row["price"]) < 0.15


def test_compare_rejects_invalid_binomial_steps():
    bad = client.post("/api/compare", json={"binomial_steps": 5})
    assert bad.status_code == 422
