"""Tests for /api/simulation/paths and /api/simulation/convergence."""

from fastapi.testclient import TestClient

from backend.app.main import app
from mc_pricer.engine import bs_price, european_mc, simulate_paths

client = TestClient(app)


def test_simulation_paths_returns_bounded_sample_and_exact_engine_match():
    payload = {
        "S0": 100.0,
        "K": 100.0,
        "r": 0.05,
        "q": 0.02,
        "sigma": 0.20,
        "T": 1.0,
        "option_type": "call",
        "pairs": 5000,
        "steps": 50,
        "sample_paths": 15,
        "seed": 42,
    }
    resp = client.post("/api/simulation/paths", json=payload)
    assert resp.status_code == 200
    data = resp.json()

    assert len(data["sample_paths"]) == 15
    assert len(data["sample_paths"][0]) == len(data["days_grid"])
    assert len(data["terminal_histogram"]) == 32
    assert len(data["payoff_histogram"]) == 24

    # Compare directly with mc_pricer.engine
    paths = simulate_paths(100.0, 0.05, 0.02, 0.20, 1.0, 50, 5000, 42)
    mc, se, _, _ = european_mc(paths, 100.0, 100.0, 0.05, 0.02, 1.0, "call")
    bs = bs_price(100.0, 100.0, 0.05, 0.02, 0.20, 1.0, "call")

    assert data["summary"]["mc_price"] == round(mc, 4)
    assert data["summary"]["se"] == round(se, 4)
    assert data["summary"]["bs_price"] == round(bs, 4)
    assert data["summary"]["total_paths"] == 10000


def test_convergence_endpoint_shrinks_standard_error():
    resp = client.post(
        "/api/simulation/convergence",
        json={
            "S0": 100.0,
            "K": 100.0,
            "r": 0.05,
            "q": 0.02,
            "sigma": 0.20,
            "T": 1.0,
            "option_type": "put",
            "max_pairs": 10000,
            "seed": 42,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    pts = data["points"]
    assert pts[0]["pairs"] == 100
    assert pts[-1]["pairs"] == 10000
    assert pts[-1]["se"] < pts[0]["se"]
    assert data["bs_price"] == round(bs_price(100.0, 100.0, 0.05, 0.02, 0.20, 1.0, "put"), 4)


def test_simulation_rejects_excessive_pairs_or_invalid_inputs():
    bad = client.post("/api/simulation/paths", json={"pairs": 1_000_000})
    assert bad.status_code == 422


def test_simulation_paths_returns_all_engine_paths_when_sample_paths_omitted():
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
            "pairs": 1500,
            "steps": 40,
            "seed": 42,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["summary"]["total_paths"] == 3000
    assert len(data["sample_paths"]) == 3000
    assert len(data["sample_paths"][0]) == len(data["days_grid"])
