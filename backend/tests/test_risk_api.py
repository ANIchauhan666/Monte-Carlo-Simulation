"""Tests for /api/risk/greeks and /api/risk/sensitivity."""

from fastapi.testclient import TestClient

from backend.app.main import app
from mc_pricer.engine import bs_greeks, mc_greeks, simulate_paths

client = TestClient(app)


def test_greeks_endpoint_matches_engine_and_never_fakes_mc_rho():
    resp = client.post(
        "/api/risk/greeks",
        json={
            "S0": 100.0,
            "K": 100.0,
            "r": 0.05,
            "q": 0.02,
            "sigma": 0.20,
            "T": 1.0,
            "option_type": "call",
            "pairs": 5000,
            "seed": 42,
        },
    )
    assert resp.status_code == 200
    data = resp.json()

    paths = simulate_paths(100.0, 0.05, 0.02, 0.20, 1.0, 1, 5000, 42)
    ref_mc = mc_greeks(paths, 100.0, 100.0, 0.05, 0.02, 0.20, 1.0, "call")
    ref_bs = bs_greeks(100.0, 100.0, 0.05, 0.02, 0.20, 1.0, "call")

    by_name = {c["name"]: c for c in data["comparisons"]}
    assert by_name["Delta (Δ)"]["mc_value"] == round(ref_mc["delta"], 5)
    assert by_name["Delta (Δ)"]["bs_value"] == round(ref_bs["delta"], 5)
    assert by_name["Gamma (Γ)"]["mc_value"] == round(ref_mc["gamma"], 5)
    assert by_name["Rho (ρ)"]["mc_value"] is None
    assert by_name["Rho (ρ)"]["bs_value"] == round(ref_bs["rho"], 5)
    assert len(data["strike_profile"]) == 9


def test_sensitivity_endpoint_returns_sweeps_heatmaps_and_stress():
    resp = client.post(
        "/api/risk/sensitivity",
        json={
            "S0": 100.0,
            "K": 100.0,
            "r": 0.05,
            "q": 0.02,
            "sigma": 0.20,
            "T": 1.0,
            "option_type": "call",
            "pairs": 2000,
            "seed": 42,
        },
    )
    assert resp.status_code == 200
    data = resp.json()

    assert len(data["spot_sweep"]) == 9
    assert len(data["vol_sweep"]) == 9
    assert len(data["maturity_sweep"]) == 9
    assert len(data["rate_sweep"]) == 9
    assert len(data["dividend_sweep"]) == 9

    # Call option price must strictly increase with spot and volatility
    assert data["spot_sweep"][-1]["bs_price"] > data["spot_sweep"][0]["bs_price"]
    assert data["vol_sweep"][-1]["bs_price"] > data["vol_sweep"][0]["bs_price"]

    assert len(data["spot_vs_vol_heatmap"]["values"]) == 7
    assert len(data["strike_vs_maturity_heatmap"]["values"]) == 7
    assert len(data["stress_scenarios"]) == 8
