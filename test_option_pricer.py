"""Offline tests for monte_carlo_option_pricer.py (no network needed).

Run from the project folder:
    pip install pytest
    pytest test_option_pricer.py -v
"""
import math
import sys
import types

import numpy as np
import pytest

# The pricer imports yfinance at module level; tests never call it, so a stub is enough
# if it isn't installed.
try:
    import yfinance  # noqa: F401
except ImportError:
    sys.modules["yfinance"] = types.ModuleType("yfinance")

import monte_carlo_option_pricer as m

BASE = dict(S0=100.0, K=100.0, r=0.05, q=0.02, sigma=0.20, T=1.0)


def paths(pairs=20_000, seed=42, steps=1, **kw):
    p = {**BASE, **kw}
    return m.simulate_paths(p["S0"], p["r"], p["q"], p["sigma"], p["T"], steps, pairs, seed)


# ---------- 1. The benchmark itself is right ----------
def test_black_scholes_known_value():
    # Textbook check: S=K=100, r=5%, q=0, sigma=20%, T=1  ->  call = 10.4506
    assert m.bs_price(100, 100, 0.05, 0.0, 0.2, 1.0, "call") == pytest.approx(10.4506, abs=1e-3)


@pytest.mark.parametrize("K", [80, 100, 120])
def test_put_call_parity_exact(K):
    c = m.bs_price(100, K, 0.05, 0.02, 0.2, 1.0, "call")
    p = m.bs_price(100, K, 0.05, 0.02, 0.2, 1.0, "put")
    assert c - p == pytest.approx(100 * math.exp(-0.02) - K * math.exp(-0.05), abs=1e-10)


def test_implied_vol_round_trip():
    price = m.bs_price(100, 110, 0.05, 0.02, 0.37, 0.5, "call")
    assert m.implied_vol(price, 100, 110, 0.05, 0.02, 0.5, "call") == pytest.approx(0.37, abs=1e-4)


# ---------- 2. Path generator ----------
def test_same_seed_is_reproducible():
    assert np.array_equal(paths(seed=7), paths(seed=7))
    assert not np.array_equal(paths(seed=7), paths(seed=8))


def test_terminal_mean_matches_forward():
    """Risk-neutral: E[S_T] = S0 * exp((r-q)T)."""
    st = paths(pairs=100_000)[-1]
    fwd = 100 * math.exp((0.05 - 0.02) * 1.0)
    assert st.mean() == pytest.approx(fwd, rel=0.003)


def test_terminal_log_return_moments():
    st = paths(pairs=100_000)[-1]
    lr = np.log(st / 100)
    assert lr.mean() == pytest.approx((0.05 - 0.02 - 0.5 * 0.04) * 1.0, abs=0.004)
    assert lr.std() == pytest.approx(0.2, rel=0.01)


# ---------- 3. MC European price vs Black-Scholes ----------
@pytest.mark.parametrize("kind", ["call", "put"])
@pytest.mark.parametrize("K", [80, 100, 120])
def test_european_within_four_standard_errors(kind, K):
    pr, se, _, _ = m.european_mc(paths(), 100, K, 0.05, 0.02, 1.0, kind)
    bs = m.bs_price(100, K, 0.05, 0.02, 0.2, 1.0, kind)
    assert abs(pr - bs) < 4 * se


def test_confidence_interval_coverage_is_near_95_percent():
    """Repeat the experiment with many seeds; ~95% of 95% intervals should contain the truth."""
    bs = m.bs_price(100, 100, 0.05, 0.02, 0.2, 1.0, "call")
    hits, n = 0, 150
    for seed in range(n):
        pr, se, _, _ = m.european_mc(paths(pairs=1500, seed=seed), 100, 100, 0.05, 0.02, 1.0, "call")
        hits += abs(pr - bs) <= 1.96 * se
    assert 0.89 <= hits / n <= 0.99


def test_standard_error_shrinks_like_inverse_sqrt_n():
    se_small = m.european_mc(paths(pairs=2_000), 100, 100, 0.05, 0.02, 1.0, "call")[1]
    se_big = m.european_mc(paths(pairs=32_000), 100, 100, 0.05, 0.02, 1.0, "call")[1]
    assert se_small / se_big == pytest.approx(4.0, rel=0.25)    # 16x paths -> 4x smaller SE


def test_control_variate_reduces_variance():
    p = paths()
    st = p[-1]
    disc = math.exp(-0.05)
    values = disc * np.maximum(st - 100, 0)
    _, plain_se = m.pair_mean_se(values)
    _, cv_se = m.cv_estimate(values, disc * st, 100 * math.exp(-0.02))
    assert cv_se < plain_se


# ---------- 4. Greeks ----------
def test_mc_greeks_match_black_scholes():
    p = paths(pairs=50_000)
    g = m.mc_greeks(p, 100, 100, 0.05, 0.02, 0.2, 1.0, "call")
    ref = m.bs_greeks(100, 100, 0.05, 0.02, 0.2, 1.0, "call")
    assert g["delta"] == pytest.approx(ref["delta"], abs=0.01)
    assert g["gamma"] == pytest.approx(ref["gamma"], rel=0.10)
    assert g["vega"] == pytest.approx(ref["vega"], rel=0.05)
    assert g["theta"] == pytest.approx(ref["theta"], rel=0.10)


# ---------- 5. American options (Longstaff-Schwartz) ----------
def _american_put(q=0.02):
    train = paths(pairs=10_000, seed=1, steps=50, q=q)
    evalp = paths(pairs=10_000, seed=2, steps=50, q=q)
    return m.lsm_values(train, 100, 0.05, 1.0, "put", evaluation_paths=evalp, q=q).mean()


def test_american_put_between_european_and_upper_bound():
    amer = _american_put()
    euro = m.bs_price(100, 100, 0.05, 0.02, 0.2, 1.0, "put")
    assert amer > euro - 0.05          # early exercise can only add value (small MC slack)
    assert amer < 100                  # cannot exceed the strike


def test_american_put_close_to_binomial_tree():
    def crr(S, K, r, q, sig, T, n=600):
        dt = T / n
        u = math.exp(sig * math.sqrt(dt)); d = 1 / u
        p = (math.exp((r - q) * dt) - d) / (u - d); disc = math.exp(-r * dt)
        v = [max(K - S * u**j * d**(n - j), 0) for j in range(n + 1)]
        for i in range(n - 1, -1, -1):
            v = [max(K - S * u**j * d**(i - j), disc * (p * v[j + 1] + (1 - p) * v[j]))
                 for j in range(i + 1)]
        return v[0]
    assert _american_put() == pytest.approx(crr(100, 100, 0.05, 0.02, 0.2, 1.0), abs=0.12)


def test_american_call_without_dividends_equals_european():
    train = paths(pairs=5_000, seed=1, steps=20, q=0.0)
    evalp = paths(pairs=5_000, seed=2, steps=20, q=0.0)
    amer = m.lsm_values(train, 100, 0.05, 1.0, "call", evaluation_paths=evalp, q=0.0).mean()
    euro = math.exp(-0.05) * np.maximum(evalp[-1] - 100, 0).mean()
    assert amer == pytest.approx(euro, rel=1e-9)


# ---------- 6. Exotics sanity ----------
def test_asian_call_cheaper_than_european_and_barrier_cheaper_than_vanilla():
    p = paths(pairs=20_000, steps=50)
    out = m.price_exotics(100, 0.05, 0.02, 1.0, p)
    vanilla = m.bs_price(100, 100, 0.05, 0.02, 0.2, 1.0, "call")
    asian = next(v for k, v in out.items() if k.startswith("Asian call"))[0]
    barrier = next(v for k, v in out.items() if k.startswith("Down-and-out"))[0]
    assert asian < vanilla          # averaging lowers volatility
    assert barrier < vanilla        # knock-out can only remove payoff


# ---------- 7. Bad input is rejected ----------
@pytest.mark.parametrize("bad", [
    dict(S0=-1), dict(sigma=-0.2), dict(T=0), dict(seed=-5),
])
def test_invalid_inputs_raise(bad):
    args = dict(S0=100, r=0.05, q=0.02, sigma=0.2, T=1.0, steps=1, n_pairs=100, seed=1)
    args.update(bad)
    with pytest.raises(ValueError):
        m.simulate_paths(args["S0"], args["r"], args["q"], args["sigma"], args["T"],
                         args["steps"], args["n_pairs"], args["seed"])