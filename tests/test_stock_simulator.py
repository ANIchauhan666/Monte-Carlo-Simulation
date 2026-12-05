"""Offline unit tests for monte_carlo_stock_simulator.py."""

import builtins
import math
import sys
import types

import numpy as np
import pytest

try:
    import yfinance  # noqa: F401
except ImportError:
    sys.modules["yfinance"] = types.ModuleType("yfinance")

import monte_carlo_stock_simulator as sim


def test_estimate_expected_return_uses_capm_not_dividend_only():
    # Even when trailingPE * trailingEps == current_price, drift must reflect CAPM, not ~0% dividend yield
    fundamentals = {
        "current_price": 200.0,
        "dividend_per_share": 1.0,
        "pe_ratio": 40.0,
        "eps": 5.0,
        "beta": 1.2,
    }
    mu, source = sim.estimate_expected_return(fundamentals, currency="USD")
    assert mu == pytest.approx(0.045 + 1.2 * 0.05)
    assert "beta=1.20" in source


def test_estimate_expected_return_fallback_without_beta():
    mu_usd, src_usd = sim.estimate_expected_return({"beta": None}, currency="USD")
    mu_inr, src_inr = sim.estimate_expected_return({"beta": None}, currency="INR")
    assert mu_usd == pytest.approx(0.095)
    assert mu_inr == pytest.approx(0.115)
    assert "fallback" in src_usd and "fallback" in src_inr


def test_estimate_parkinson_vol_matches_analytical():
    k = 0.02
    vol = sim.estimate_parkinson_vol(np.full(50, k))
    expected = math.sqrt(252.0 * (k**2) / (4.0 * math.log(2.0)))
    assert vol == pytest.approx(expected)


def test_simulate_stock_paths_reproducible_and_unbiased_mean():
    p1 = sim.simulate_stock_paths(100.0, 0.08, 0.20, 1.0, 252, 20_000, seed=42)
    p2 = sim.simulate_stock_paths(100.0, 0.08, 0.20, 1.0, 252, 20_000, seed=42)
    assert p1.shape == (253, 20_000)
    assert np.array_equal(p1, p2)
    assert np.all(p1[0] == 100.0)
    assert p1[-1].mean() == pytest.approx(100.0 * math.exp(0.08), rel=0.01)


@pytest.mark.parametrize(
    "kwargs",
    [
        dict(initial_price=0.0),
        dict(sigma=-0.1),
        dict(years=0.0),
        dict(steps=0),
        dict(simulations=0),
        dict(expected_return=float("nan")),
    ],
)
def test_simulate_stock_paths_rejects_invalid_inputs(kwargs):
    params = dict(
        initial_price=100.0,
        expected_return=0.08,
        sigma=0.2,
        years=1.0,
        steps=10,
        simulations=100,
        seed=42,
    )
    params.update(kwargs)
    with pytest.raises(ValueError):
        sim.simulate_stock_paths(**params)


def test_get_input_default_and_validation(monkeypatch):
    answers = iter(["", "abc", "-3", "0", "2.5"])
    monkeypatch.setattr(builtins, "input", lambda _: next(answers))

    assert sim.get_input("Horizon", 1.0, cast=float, min_value=0.0) == 1.0
    assert sim.get_input("Horizon", 1.0, cast=float, min_value=0.0) == 2.5
