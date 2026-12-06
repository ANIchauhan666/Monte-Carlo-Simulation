"""API tests for /api/stock-sim and /api/validate endpoints."""

from fastapi.testclient import TestClient
import numpy as np

from backend.app.main import app
import backend.app.services.stock_sim_service as stock_sim_service
from monte_carlo_stock_simulator import simulate_stock_paths

client = TestClient(app)


def test_stock_sim_prefill_uses_parkinson_and_capm(monkeypatch):
    monkeypatch.setattr(
        stock_sim_service,
        "get_ohlc",
        lambda sym: {
            "symbol": sym,
            "currency": "USD",
            "open": 195.0,
            "log_high_low": np.full(30, 0.02),
            "from": "2025-12-05",
            "to": "2026-12-05",
        },
    )
    monkeypatch.setattr(
        stock_sim_service,
        "get_fundamentals",
        lambda _sym: {
            "current_price": 198.5,
            "dividend_per_share": 1.0,
            "dividend_yield": 0.005,
            "pe_ratio": 28.4,
            "eps": 6.98,
            "beta": 1.2,
        },
    )

    resp = client.get("/api/stock-sim/prefill/aapl")
    assert resp.status_code == 200
    data = resp.json()
    assert data["symbol"] == "AAPL"
    assert data["current_price"] == 198.5
    assert abs(data["expected_return"] - (0.045 + 1.2 * 0.05)) < 1e-9
    assert data["parkinson_vol"] > 0
    assert data["beta"] == 1.2


def test_stock_sim_matches_standalone_simulator_math():
    payload = {
        "initial_price": 150.0,
        "expected_return": 0.10,
        "sigma": 0.24,
        "years": 1.0,
        "steps": 63,
        "simulations": 400,
        "sample_paths": 10,
        "seed": 17,
    }
    resp = client.post("/api/stock-sim", json=payload)
    assert resp.status_code == 200
    body = resp.json()

    direct_paths = simulate_stock_paths(
        initial_price=150.0,
        expected_return=0.10,
        sigma=0.24,
        years=1.0,
        steps=63,
        simulations=400,
        seed=17,
    )
    assert abs(body["summary"]["terminal_mean"] - float(np.mean(direct_paths[-1]))) < 1e-9
    assert len(body["sample_paths"]) == 10
    assert len(body["terminal_histogram"]) == 24


def test_stock_sim_returns_all_paths_when_sample_paths_omitted():
    resp = client.post(
        "/api/stock-sim",
        json={
            "initial_price": 150.0,
            "expected_return": 0.10,
            "sigma": 0.24,
            "years": 1.0,
            "steps": 40,
            "simulations": 600,
            "seed": 17,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["sample_paths"]) == 600
    assert len(body["sample_paths"][0]) == len(body["days_grid"])


def test_validation_suite_endpoint_returns_all_eight_checks():
    resp = client.post(
        "/api/validate",
        json={
            "S0": 100.0,
            "K": 100.0,
            "r": 0.05,
            "q": 0.02,
            "sigma": 0.20,
            "T": 1.0,
            "pairs": 2500,
            "seed": 42,
            "coverage_trials": 10,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["checks"]) == 8
    assert data["pass_count"] >= 6
    assert data["fail_count"] == 0
    assert len(data["greeks"]) == 4
    assert len(data["convergence"]) >= 4
    assert data["coverage"]["trials"] == 10


def test_validation_suite_deep_otm_handles_zero_se_without_inf_or_div_zero():
    resp = client.post(
        "/api/validate",
        json={
            "S0": 100.0,
            "K": 500.0,
            "r": 0.05,
            "q": 0.02,
            "sigma": 0.05,
            "T": 0.1,
            "pairs": 500,
            "seed": 42,
            "coverage_trials": 5,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["checks"]) == 8
