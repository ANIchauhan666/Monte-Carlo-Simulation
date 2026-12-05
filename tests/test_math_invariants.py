"""Mathematical invariant and closed-form benchmark tests for the Monte Carlo engine."""

import math
import sys
import types

import numpy as np
import pytest

try:
    import yfinance  # noqa: F401
except ImportError:
    sys.modules["yfinance"] = types.ModuleType("yfinance")

import monte_carlo_option_pricer as m


def _kemna_vorst_geometric_asian(S0, K, r, q, sigma, T, steps, kind):
    """Exact closed-form price of a discretely monitored geometric Asian option (steps >= 1)."""
    sigma_g = sigma * math.sqrt((steps + 1) * (2 * steps + 1) / (6.0 * steps**2))
    mu_g = (r - q - 0.5 * sigma**2) * (steps + 1) / (2.0 * steps) + 0.5 * sigma_g**2
    return m.bs_price(S0, K, r, r - mu_g, sigma_g, T, kind)


def _continuous_down_and_out_call(S0, K, B, r, q, sigma, T):
    """Reiner-Rubinstein closed-form price for a continuous down-and-out call (B <= K, B < S0)."""
    assert B < S0 and B <= K
    lam = (r - q + 0.5 * sigma**2) / (sigma**2)
    sq = sigma * math.sqrt(T)
    y = math.log((B**2) / (S0 * K)) / sq + lam * sq
    c_di = (
        S0 * math.exp(-q * T) * ((B / S0) ** (2 * lam)) * m.norm_cdf(y)
        - K * math.exp(-r * T) * ((B / S0) ** (2 * lam - 2)) * m.norm_cdf(y - sq)
    )
    return m.bs_price(S0, K, r, q, sigma, T, "call") - c_di


def _crr_american(S, K, r, q, sigma, T, kind, n=600):
    dt = T / n
    u = math.exp(sigma * math.sqrt(dt))
    d = 1.0 / u
    p = (math.exp((r - q) * dt) - d) / (u - d)
    disc = math.exp(-r * dt)
    pay = (lambda s: max(s - K, 0.0)) if kind == "call" else (lambda s: max(K - s, 0.0))
    v = [pay(S * (u**j) * (d ** (n - j))) for j in range(n + 1)]
    for i in range(n - 1, -1, -1):
        v = [
            max(pay(S * (u**j) * (d ** (i - j))), disc * (p * v[j + 1] + (1.0 - p) * v[j]))
            for j in range(i + 1)
        ]
    return v[0]


# ---------- 1. Black-Scholes-Merton PDE & Greek identities ----------
@pytest.mark.parametrize("kind", ["call", "put"])
@pytest.mark.parametrize("S,K,r,q,sigma,T", [
    (100.0, 100.0, 0.05, 0.02, 0.20, 1.0),
    (115.0, 95.0, 0.03, 0.04, 0.35, 0.5),
    (85.0, 110.0, 0.07, 0.00, 0.15, 2.0),
])
def test_bsm_pde_residual_is_zero(S, K, r, q, sigma, T, kind):
    V = m.bs_price(S, K, r, q, sigma, T, kind)
    g = m.bs_greeks(S, K, r, q, sigma, T, kind)
    theta_annual = g["theta"] * 365.0
    residual = theta_annual + (r - q) * S * g["delta"] + 0.5 * (sigma**2) * (S**2) * g["gamma"] - r * V
    assert residual == pytest.approx(0.0, abs=1e-9)


def test_bs_greeks_match_finite_differences_and_parity():
    S, K, r, q, sigma, T = 105.0, 100.0, 0.05, 0.02, 0.24, 0.8
    gc = m.bs_greeks(S, K, r, q, sigma, T, "call")
    gp = m.bs_greeks(S, K, r, q, sigma, T, "put")

    # Put-call Greek parity
    assert gc["delta"] - gp["delta"] == pytest.approx(math.exp(-q * T), abs=1e-12)
    assert gc["gamma"] == pytest.approx(gp["gamma"], abs=1e-12)
    assert gc["vega"] == pytest.approx(gp["vega"], abs=1e-12)
    expected_theta_diff = (q * S * math.exp(-q * T) - r * K * math.exp(-r * T)) / 365.0
    assert gc["theta"] - gp["theta"] == pytest.approx(expected_theta_diff, abs=1e-12)

    # Central finite-difference verification on bs_price
    dS, dS_gamma, dsig, dT, dr = 1e-4, 1e-2, 1e-5, 1e-5, 1e-5
    v0 = m.bs_price(S, K, r, q, sigma, T, "call")
    fd_delta = (m.bs_price(S + dS, K, r, q, sigma, T, "call") - m.bs_price(S - dS, K, r, q, sigma, T, "call")) / (2 * dS)
    fd_gamma = (m.bs_price(S + dS_gamma, K, r, q, sigma, T, "call") - 2 * v0 + m.bs_price(S - dS_gamma, K, r, q, sigma, T, "call")) / (dS_gamma**2)
    fd_vega = (m.bs_price(S, K, r, q, sigma + dsig, T, "call") - m.bs_price(S, K, r, q, sigma - dsig, T, "call")) / (2 * dsig) / 100.0
    fd_theta = -(m.bs_price(S, K, r, q, sigma, T + dT, "call") - m.bs_price(S, K, r, q, sigma, T - dT, "call")) / (2 * dT) / 365.0
    fd_rho = (m.bs_price(S, K, r + dr, q, sigma, T, "call") - m.bs_price(S, K, r - dr, q, sigma, T, "call")) / (2 * dr) / 100.0

    assert gc["delta"] == pytest.approx(fd_delta, rel=1e-6)
    assert gc["gamma"] == pytest.approx(fd_gamma, rel=1e-5)
    assert gc["vega"] == pytest.approx(fd_vega, rel=1e-6)
    assert gc["theta"] == pytest.approx(fd_theta, rel=1e-6)
    assert gc["rho"] == pytest.approx(fd_rho, rel=1e-6)


# ---------- 2. GBM exact antithetic symmetry & martingale/variance scaling ----------
def test_antithetic_log_symmetry_and_stepwise_martingale():
    S0, r, q, sigma, T, steps, n_pairs = 100.0, 0.05, 0.02, 0.22, 1.0, 12, 25_000
    paths = m.simulate_paths(S0, r, q, sigma, T, steps, n_pairs, seed=42)

    for step in range(1, steps + 1):
        t = T * step / steps
        log_ret_pos = np.log(paths[step, :n_pairs] / S0)
        log_ret_neg = np.log(paths[step, n_pairs:] / S0)
        expected_drift = (r - q - 0.5 * sigma**2) * t
        # Exact cancellation of +Z and -Z at every step
        assert np.allclose(0.5 * (log_ret_pos + log_ret_neg), expected_drift, atol=1e-12)
        # Martingale check: E[S_t] = S0 * exp((r-q)t)
        assert paths[step].mean() == pytest.approx(S0 * math.exp((r - q) * t), rel=0.005)
        # Linear variance growth: Var(log(S_t/S0)) = sigma^2 * t
        all_lr = np.log(paths[step] / S0)
        assert np.var(all_lr, ddof=1) == pytest.approx((sigma**2) * t, rel=0.02)


# ---------- 3. Linear homogeneity & strike convexity ----------
def test_price_homogeneity_and_strike_convexity():
    scale = 3.5
    S0, r, q, sigma, T, steps, pairs = 100.0, 0.04, 0.01, 0.20, 0.5, 25, 10_000
    p1 = m.simulate_paths(S0, r, q, sigma, T, steps, pairs, seed=7)
    p2 = m.simulate_paths(scale * S0, r, q, sigma, T, steps, pairs, seed=7)

    # European homogeneity
    c1, _, _, _ = m.european_mc(p1, S0, 105.0, r, q, T, "call")
    c2, _, _, _ = m.european_mc(p2, scale * S0, scale * 105.0, r, q, T, "call")
    assert c2 == pytest.approx(scale * c1, rel=1e-10)

    # Exotic homogeneity (barrier is proportional: 0.9 * S0)
    ex1 = m.price_exotics(S0, r, q, T, p1)
    ex2 = m.price_exotics(scale * S0, r, q, T, p2)
    for (p_small, _), (p_large, _) in zip(ex1.values(), ex2.values()):
        assert p_large == pytest.approx(scale * p_small, rel=1e-10)

    # Strike convexity (butterfly spread >= 0) across calls and puts
    for kind in ("call", "put"):
        v_lo, _, _, _ = m.european_mc(p1, S0, 90.0, r, q, T, kind)
        v_mid, _, _, _ = m.european_mc(p1, S0, 100.0, r, q, T, kind)
        v_hi, _, _, _ = m.european_mc(p1, S0, 110.0, r, q, T, kind)
        assert v_lo - 2.0 * v_mid + v_hi >= -1e-9


# ---------- 4. Dividend-paying American call vs CRR binomial tree ----------
def test_american_call_with_high_dividend_exceeds_european_and_matches_crr():
    S0, K, r, q, sigma, T, steps = 100.0, 100.0, 0.02, 0.08, 0.25, 1.0, 60
    train = m.simulate_paths(S0, r, q, sigma, T, steps, 20_000, seed=11)
    evalp = m.simulate_paths(S0, r, q, sigma, T, steps, 20_000, seed=12)
    _, _, v_eu, _ = m.european_mc(evalp, S0, K, r, q, T, "call")
    v_am = m.lsm_values(train, K, r, T, "call", evaluation_paths=evalp, q=q)
    bs_eu = m.bs_price(S0, K, r, q, sigma, T, "call")
    am_price, am_se, eep = m.american_cv(v_am, v_eu, bs_eu)
    crr_ref = _crr_american(S0, K, r, q, sigma, T, "call", n=600)

    assert eep > 0.05
    assert am_price > bs_eu
    assert abs(am_price - crr_ref) <= max(0.15, 3.5 * am_se)


# ---------- 5. Closed-form Exotic bounds (Kemna-Vorst Asian & Reiner-Rubinstein Barrier) ----------
def test_exotics_respect_closed_form_asian_and_barrier_bounds():
    S0, r, q, sigma, T, steps, pairs = 100.0, 0.05, 0.02, 0.20, 1.0, 52, 25_000
    paths = m.simulate_paths(S0, r, q, sigma, T, steps, pairs, seed=42)
    exotics = m.price_exotics(S0, r, q, T, paths)

    # First verify Kemna-Vorst closed form against MC geometric Asian on the same paths
    disc = math.exp(-r * T)
    geom_avg = np.exp(np.log(paths[1:]).mean(axis=0))
    ctrl = disc * paths[-1]
    ctrl_mean = S0 * math.exp(-q * T)
    for kind in ("call", "put"):
        pay = np.maximum(geom_avg - S0, 0.0) if kind == "call" else np.maximum(S0 - geom_avg, 0.0)
        mc_geo, se_geo = m.cv_estimate(disc * pay, ctrl, ctrl_mean)
        exact_geo = _kemna_vorst_geometric_asian(S0, S0, r, q, sigma, T, steps, kind)
        assert abs(mc_geo - exact_geo) < 3.5 * se_geo

    # AM-GM bound: arithmetic call >= geometric call; arithmetic put <= geometric put
    arith_call, se_ac = exotics["Asian call (arithmetic, ATM)"]
    arith_put, se_ap = exotics["Asian put (arithmetic, ATM)"]
    geo_call = _kemna_vorst_geometric_asian(S0, S0, r, q, sigma, T, steps, "call")
    geo_put = _kemna_vorst_geometric_asian(S0, S0, r, q, sigma, T, steps, "put")
    assert arith_call >= geo_call - 3.0 * se_ac
    assert arith_put <= geo_put + 3.0 * se_ap

    # Discrete barrier price converges downward toward continuous Reiner-Rubinstein limit
    barrier_key = next(k for k in exotics if k.startswith("Down-and-out"))
    do_52, _ = exotics[barrier_key]
    paths_fine = m.simulate_paths(S0, r, q, sigma, T, 500, pairs, seed=42)
    do_500, se_500 = m.price_exotics(S0, r, q, T, paths_fine)[barrier_key]
    cont_do = _continuous_down_and_out_call(S0, S0, 0.9 * S0, r, q, sigma, T)

    assert do_52 > do_500
    assert do_500 >= cont_do - 3.0 * se_500
    assert abs(do_500 - cont_do) < 0.35
