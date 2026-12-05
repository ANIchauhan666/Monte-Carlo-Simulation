"""Core analytical and Monte Carlo option pricing engine.

Includes Black-Scholes-Merton pricing and Greeks, implied-volatility bisection,
EWMA volatility, antithetic GBM path simulation with cross-fitted control
variates, Longstaff-Schwartz American option valuation, pathwise/CRN Greeks,
and discrete-monitoring exotics.
"""

import math
import warnings

import numpy as np

from .bounded_path_cache import BoundedPathCache


# ========== Validation helpers ==========
def _finite_value(name, value) -> float:
    try:
        result = float(value)
    except (TypeError, ValueError) as error:
        raise ValueError(f"{name} must be a finite number.") from error
    if not math.isfinite(result):
        raise ValueError(f"{name} must be a finite number.")
    return result


def _validate_market_inputs(S, r, q, sigma, T) -> None:
    S = _finite_value("Stock price", S)
    r = _finite_value("Risk-free rate", r)
    q = _finite_value("Dividend yield", q)
    sigma = _finite_value("Volatility", sigma)
    T = _finite_value("Time to maturity", T)
    if S <= 0:
        raise ValueError("Stock price must be greater than zero.")
    if sigma < 0:
        raise ValueError("Volatility cannot be negative.")
    if T < 0:
        raise ValueError("Time to maturity cannot be negative.")


def _validate_option_inputs(S, K, r, q, sigma, T, kind) -> None:
    _validate_market_inputs(S, r, q, sigma, T)
    K = _finite_value("Strike price", K)
    if K <= 0:
        raise ValueError("Strike price must be greater than zero.")
    if kind not in ("call", "put"):
        raise ValueError("Option kind must be 'call' or 'put'.")


# ========== Volatility & yield-curve interpolation ==========
def ewma_vol(close, lam: float = 0.94) -> float:
    """RiskMetrics EWMA volatility, initialized once from the first 20 daily returns."""
    prices = np.asarray(close, dtype=float)
    if prices.ndim != 1 or prices.size < 21 or not np.all(np.isfinite(prices)) or np.any(prices <= 0):
        raise ValueError("EWMA volatility requires at least 21 finite, positive closing prices.")
    if not math.isfinite(float(lam)) or not 0 <= lam < 1:
        raise ValueError("EWMA lambda must be finite and in the interval [0, 1).")
    ret = np.diff(np.log(prices))
    var = float(np.var(ret[:20], ddof=1))
    one_minus_lam = 1.0 - lam
    for x in ret[20:]:
        var = lam * var + one_minus_lam * (x * x)
    if not math.isfinite(var) or var < 0:
        raise ValueError("EWMA variance calculation was not finite and non-negative.")
    return math.sqrt(var * 252)


def rate_at(curve: dict, T: float) -> float:
    """Linearly interpolate a continuously compounded rate curve with flat extrapolation."""
    if not math.isfinite(float(T)) or T < 0:
        raise ValueError("Rate-curve maturity must be finite and non-negative.")
    if not curve.get("points"):
        raise ValueError("Rate curve must contain at least one tenor/rate point.")
    xs, ys = zip(*curve["points"])
    return float(np.interp(T, xs, ys))


# ========== Black-Scholes-Merton, Greeks, implied volatility ==========
def norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def norm_pdf(x: float) -> float:
    return math.exp(-0.5 * x * x) / math.sqrt(2.0 * math.pi)


def bs_price(S, K, r, q, sigma, T, kind):
    _validate_option_inputs(S, K, r, q, sigma, T, kind)
    if sigma <= 0 or T <= 0:
        fwd = S * math.exp(-q * T) - K * math.exp(-r * T)
        return max(fwd if kind == "call" else -fwd, 0.0)
    sq = sigma * math.sqrt(T)
    d1 = (math.log(S / K) + (r - q + 0.5 * sigma**2) * T) / sq
    d2 = d1 - sq
    dq, dr = math.exp(-q * T), math.exp(-r * T)
    if kind == "call":
        return S * dq * norm_cdf(d1) - K * dr * norm_cdf(d2)
    return K * dr * norm_cdf(-d2) - S * dq * norm_cdf(-d1)


def bs_greeks(S, K, r, q, sigma, T, kind) -> dict:
    """Delta, gamma, vega (per vol point), theta (per calendar day), rho (per 1% rate)."""
    _validate_option_inputs(S, K, r, q, sigma, T, kind)
    if sigma <= 0 or T <= 0:
        raise ValueError("Black-Scholes Greeks require positive volatility and time to maturity.")
    sq = sigma * math.sqrt(T)
    d1 = (math.log(S / K) + (r - q + 0.5 * sigma**2) * T) / sq
    d2 = d1 - sq
    dq, dr, pdf = math.exp(-q * T), math.exp(-r * T), norm_pdf(d1)
    gamma = dq * pdf / (S * sq)
    vega = S * dq * pdf * math.sqrt(T) / 100
    decay = -S * dq * pdf * sigma / (2 * math.sqrt(T))
    if kind == "call":
        delta = dq * norm_cdf(d1)
        theta = decay - r * K * dr * norm_cdf(d2) + q * S * dq * norm_cdf(d1)
        rho = K * T * dr * norm_cdf(d2) / 100
    else:
        delta = -dq * norm_cdf(-d1)
        theta = decay + r * K * dr * norm_cdf(-d2) - q * S * dq * norm_cdf(-d1)
        rho = -K * T * dr * norm_cdf(-d2) / 100
    return {"delta": delta, "gamma": gamma, "vega": vega, "theta": theta / 365, "rho": rho}


def implied_vol(price, S, K, r, q, T, kind):
    """Bisection on the (monotone) Black-Scholes price. None if the quote is arbitrage-violating."""
    _validate_option_inputs(S, K, r, q, sigma=0.0, T=T, kind=kind)
    price = _finite_value("Option price", price)
    if price < 0 or T <= 0:
        return None
    dq, dr = math.exp(-q * T), math.exp(-r * T)
    fwd = S * dq - K * dr
    lower = max(fwd if kind == "call" else -fwd, 0.0)
    upper = S * dq if kind == "call" else K * dr
    if not (lower + 1e-8 < price < upper - 1e-8):
        return None
    lo, hi = 1e-4, 5.0
    if bs_price(S, K, r, q, hi, T, kind) < price:
        return None
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        if bs_price(S, K, r, q, mid, T, kind) > price:
            hi = mid
        else:
            lo = mid
        if hi - lo < 1e-7:
            break
    return 0.5 * (lo + hi)


def _num(row, col) -> float:
    try:
        x = float(row[col])
    except (KeyError, TypeError, ValueError):
        return 0.0
    return x if math.isfinite(x) else 0.0


def quote_price(row):
    """Bid/ask mid if the quote is two-sided and not too wide; else last trade; else None."""
    bid, ask, last = _num(row, "bid"), _num(row, "ask"), _num(row, "lastPrice")
    if bid > 0 and ask >= bid:
        mid = (bid + ask) / 2
        if (ask - bid) / mid <= 0.5:
            return mid, "mid"
        return (last, "last") if last > 0 else (None, "wide")
    return (last, "last") if last > 0 else (None, "none")


def build_smile(chain, S0, r, q, T) -> list:
    """Implied vols from OTM options only (puts below spot, calls at/above), the market standard."""
    pts = []
    for kind, df in (("call", chain["calls"]), ("put", chain["puts"])):
        for K, row in df.iterrows():
            if (kind == "put") != (K < S0):
                continue
            price, src = quote_price(row)
            if price is None or price < 0.01:
                continue
            iv = implied_vol(price, S0, float(K), r, q, T, kind)
            if iv is None or not 0.02 < iv < 4.0:
                continue
            pts.append({"strike": float(K), "iv": iv, "price": price, "kind": kind, "source": src})
    return sorted(pts, key=lambda p: p["strike"])


def smile_iv(pts, K) -> float:
    return float(np.interp(K, [p["strike"] for p in pts], [p["iv"] for p in pts]))


# ========== Monte Carlo simulation and pricing ==========
def simulate_paths(S0, r, q, sigma, T, steps, n_pairs, seed):
    """Risk-neutral GBM with exact log steps and memory-bounded antithetic paths."""
    _validate_market_inputs(S0, r, q, sigma, T)
    if T <= 0:
        raise ValueError("Monte Carlo time to maturity must be greater than zero.")
    if not isinstance(steps, (int, np.integer)) or steps < 1:
        raise ValueError("Number of time steps must be a positive integer.")
    if not isinstance(n_pairs, (int, np.integer)) or n_pairs < 4:
        raise ValueError("Number of antithetic pairs must be an integer of at least four.")
    if seed is not None and (not isinstance(seed, (int, np.integer)) or seed < 0):
        raise ValueError("Random seed must be a non-negative integer or None.")
    rng = np.random.default_rng(seed)
    dt = T / steps
    drift = (r - q - 0.5 * sigma**2) * dt
    diffusion = sigma * math.sqrt(dt)
    paths = np.empty((steps + 1, 2 * n_pairs), dtype=float)
    paths[0] = S0
    log_diff = np.zeros(n_pairs, dtype=float)
    for step in range(steps):
        z = rng.standard_normal(n_pairs)
        log_diff += diffusion * z
        base = S0 * math.exp(drift * (step + 1))
        with np.errstate(over="ignore", invalid="ignore", divide="ignore"):
            exp_diff = np.exp(log_diff)
            paths[step + 1, :n_pairs] = base * exp_diff
            paths[step + 1, n_pairs:] = base / exp_diff
    if not np.all(np.isfinite(paths)):
        raise ValueError("GBM simulation overflowed; review volatility, rates, or maturity.")
    return paths


def pair_mean_se(x):
    values = np.asarray(x, dtype=float)
    if values.ndim != 1 or values.size < 4 or values.size % 2:
        raise ValueError("Antithetic estimates require an even 1D array with at least two pairs.")
    if not np.all(np.isfinite(values)):
        raise ValueError("Antithetic estimates contain non-finite values.")
    half = values.size // 2
    p = 0.5 * (values[:half] + values[half:])
    return float(p.mean()), float(p.std(ddof=1) / math.sqrt(half))


def cv_estimate(values, control, control_mean):
    """Cross-fitted control variate after antithetic pair averaging."""
    values = np.asarray(values, dtype=float)
    control = np.asarray(control, dtype=float)
    control_mean = _finite_value("Control expectation", control_mean)
    if values.ndim != 1 or control.ndim != 1 or values.size != control.size:
        raise ValueError("Payoff and control arrays must be 1D arrays of equal length.")
    if values.size < 8 or values.size % 2:
        raise ValueError("Control-variate estimates require at least four antithetic pairs.")
    if not np.all(np.isfinite(values)) or not np.all(np.isfinite(control)):
        raise ValueError("Payoff and control arrays must contain only finite values.")
    half = values.size // 2
    v = 0.5 * (values[:half] + values[half:])
    c = 0.5 * (control[:half] + control[half:])
    if v.size < 4:
        raise ValueError("Control-variate estimates require at least four antithetic pairs.")

    split = v.size // 2

    def estimate_beta(v_fit, c_fit):
        dc = c_fit - c_fit.mean()
        denom = float(np.dot(dc, dc))
        if denom <= 0:
            return 0.0
        dv = v_fit - v_fit.mean()
        return float(np.dot(dv, dc)) / denom

    adj = np.empty_like(v)
    adj[:split] = v[:split] - estimate_beta(v[split:], c[split:]) * (
        c[:split] - control_mean
    )
    adj[split:] = v[split:] - estimate_beta(v[:split], c[:split]) * (
        c[split:] - control_mean
    )
    return float(adj.mean()), float(adj.std(ddof=1) / math.sqrt(half))


def payoff_fn(K, kind):
    if not math.isfinite(float(K)) or K <= 0:
        raise ValueError("Strike price must be finite and greater than zero.")
    if kind == "call":
        return lambda s: np.maximum(s - K, 0.0)
    if kind == "put":
        return lambda s: np.maximum(K - s, 0.0)
    raise ValueError("Option kind must be 'call' or 'put'.")


def european_mc(paths, S0, K, r, q, T, kind):
    _validate_option_inputs(S0, K, r, q, sigma=0.0, T=T, kind=kind)
    if T <= 0:
        raise ValueError("Monte Carlo time to maturity must be greater than zero.")
    paths = np.asarray(paths, dtype=float)
    if paths.ndim != 2 or paths.shape[0] < 2 or paths.shape[1] < 8 or paths.shape[1] % 2:
        raise ValueError("Paths must be a 2D array with an even number of at least eight paths.")
    if not np.all(np.isfinite(paths)) or np.any(paths <= 0):
        raise ValueError("Simulated paths must contain only finite, positive prices.")
    if not np.allclose(paths[0], S0, rtol=0, atol=1e-10):
        raise ValueError("Every path must start at the supplied stock price.")
    ST, disc = paths[-1], math.exp(-r * T)
    values = disc * payoff_fn(K, kind)(ST)
    price, se = cv_estimate(values, disc * ST, S0 * math.exp(-q * T))
    indicator = (ST > K).astype(float) if kind == "call" else -(ST < K).astype(float)
    delta, _ = pair_mean_se(disc * (ST / S0) * indicator)                   # pathwise delta
    return price, se, values, delta


def mc_greeks(paths, S0, K, r, q, sigma, T, kind, delta=None):
    """Estimate European Greeks using pathwise delta and common-random-number differences."""
    _validate_option_inputs(S0, K, r, q, sigma, T, kind)
    if sigma <= 0 or T <= 0:
        raise ValueError("Monte Carlo Greeks require positive volatility and time to maturity.")
    paths = np.asarray(paths, dtype=float)
    if paths.ndim != 2 or paths.shape[0] < 2 or paths.shape[1] < 8 or paths.shape[1] % 2:
        raise ValueError("Greek estimation requires an even 2D path array with at least eight paths.")
    if not np.all(np.isfinite(paths)) or np.any(paths <= 0):
        raise ValueError("Greek estimation paths must contain only finite, positive prices.")
    if not np.allclose(paths[0], S0, rtol=0, atol=1e-10):
        raise ValueError("Every path must start at the supplied stock price.")

    ST = paths[-1]
    log_return = np.log(ST / S0)
    z = (log_return - (r - q - 0.5 * sigma**2) * T) / (sigma * math.sqrt(T))
    pay = payoff_fn(K, kind)

    def price_at(spot, vol, maturity):
        terminal = spot * np.exp(
            (r - q - 0.5 * vol**2) * maturity + vol * math.sqrt(maturity) * z
        )
        discount = math.exp(-r * maturity)
        payoff = discount * pay(terminal)
        control = discount * terminal
        return cv_estimate(payoff, control, spot * math.exp(-q * maturity))[0]

    if delta is None:
        _, _, _, delta = european_mc(paths, S0, K, r, q, T, kind)

    # Second central difference for Gamma: the linear control variate S_T has zero second
    # derivative w.r.t. S0, so direct antithetic pair averaging avoids spurious beta-shift noise.
    spot_bump = max(S0 * 0.005, 1e-4)
    disc_T = math.exp(-r * T)
    unit_terminal = ST / S0
    gamma_diff = disc_T * (
        pay((S0 + spot_bump) * unit_terminal)
        - 2.0 * pay(ST)
        + pay((S0 - spot_bump) * unit_terminal)
    ) / (spot_bump**2)
    gamma, _ = pair_mean_se(gamma_diff)

    vol_bump = min(0.01, sigma * 0.49)
    vega = (
        price_at(S0, sigma + vol_bump, T) - price_at(S0, sigma - vol_bump, T)
    ) / (2 * vol_bump) * 0.01

    time_bump = min(1 / 365, T / 2)
    theta = -(
        price_at(S0, sigma, T + time_bump) - price_at(S0, sigma, T - time_bump)
    ) / (2 * time_bump * 365)
    return {"delta": float(delta), "gamma": float(gamma), "vega": float(vega), "theta": float(theta)}


def _fit_continuation(moneyness, cashflows, degree):
    degree = min(degree, len(cashflows) - 1)
    scaled = (moneyness - 1.0) / (moneyness + 1.0)
    basis = np.polynomial.legendre.legvander(scaled, degree)
    coefficients, _, _, _ = np.linalg.lstsq(basis, cashflows, rcond=None)
    return coefficients, degree


def _predict_continuation(moneyness, model):
    coefficients, degree = model
    scaled = (moneyness - 1.0) / (moneyness + 1.0)
    return np.polynomial.legendre.legval(scaled, coefficients[:degree + 1])


def lsm_values(paths, K, r, T, kind, degree=3, evaluation_paths=None, q=0.0):
    """Train a Longstaff-Schwartz exercise policy and value it on separate paths."""
    _validate_option_inputs(1.0, K, r, q, sigma=0.0, T=T, kind=kind)
    if T <= 0:
        raise ValueError("Longstaff-Schwartz time to maturity must be greater than zero.")
    if not isinstance(degree, (int, np.integer)) or degree < 0:
        raise ValueError("Regression degree must be a non-negative integer.")
    paths = np.asarray(paths, dtype=float)
    if paths.ndim != 2 or paths.shape[0] < 2 or not np.all(np.isfinite(paths)) or np.any(paths <= 0):
        raise ValueError("Training paths must be a finite, positive 2D price array.")
    if evaluation_paths is None:
        warnings.warn(
            "LSM is using its training paths for valuation; an independent evaluation_paths "
            "array is preferable to reduce look-ahead bias.",
            RuntimeWarning,
            stacklevel=2,
        )
        evaluation_paths = paths
    else:
        evaluation_paths = np.asarray(evaluation_paths, dtype=float)
    if (
        evaluation_paths.ndim != 2
        or evaluation_paths.shape[0] != paths.shape[0]
        or evaluation_paths.shape[1] < 4
        or evaluation_paths.shape[1] % 2
        or not np.all(np.isfinite(evaluation_paths))
        or np.any(evaluation_paths <= 0)
    ):
        raise ValueError("Evaluation paths must match training steps and have an even, finite path set.")
    if not np.allclose(paths[0], paths[0, 0], rtol=0, atol=1e-10):
        raise ValueError("Every Longstaff-Schwartz training path must share its initial spot.")
    if not np.allclose(evaluation_paths[0], paths[0, 0], rtol=0, atol=1e-10):
        raise ValueError("Training and evaluation paths must share the same initial spot.")

    steps = paths.shape[0] - 1
    disc = math.exp(-r * T / steps)
    pay = payoff_fn(K, kind)
    if kind == "call" and q <= 0 and r >= 0:
        return math.exp(-r * T) * pay(evaluation_paths[-1])

    cash = pay(paths[-1])
    models = {}
    for t in range(steps - 1, 0, -1):
        cash *= disc
        exercise = pay(paths[t])
        itm = np.flatnonzero(exercise > 0)
        if itm.size < 2:
            continue
        moneyness = paths[t, itm] / K
        model = _fit_continuation(moneyness, cash[itm], degree)
        models[t] = model
        continuation = _predict_continuation(moneyness, model)
        exercise_now = exercise[itm] > continuation
        cash[itm[exercise_now]] = exercise[itm[exercise_now]]

    spot = float(paths[0, 0])
    continuation_at_zero = float(np.mean(cash * disc))
    intrinsic_at_zero = float(pay(np.array([spot]))[0])
    if intrinsic_at_zero > continuation_at_zero:
        return np.full(evaluation_paths.shape[1], intrinsic_at_zero, dtype=float)

    discounted_values = np.zeros(evaluation_paths.shape[1], dtype=float)
    alive = np.ones(evaluation_paths.shape[1], dtype=bool)
    for t in range(1, steps):
        model = models.get(t)
        if model is None:
            continue
        spots = evaluation_paths[t]
        exercise = pay(spots)
        candidates = np.flatnonzero(alive & (exercise > 0))
        if candidates.size == 0:
            continue
        continuation = _predict_continuation(spots[candidates] / K, model)
        exercise_now = candidates[exercise[candidates] > continuation]
        if exercise_now.size:
            discounted_values[exercise_now] = exercise[exercise_now] * math.exp(-r * T * t / steps)
            alive[exercise_now] = False
    discounted_values[alive] = pay(evaluation_paths[-1, alive]) * math.exp(-r * T)
    return discounted_values


def american_cv(v_amer, v_euro, bs_euro):
    """American = BS European + E[V_amer - V_euro]; the European leg is an excellent control variate."""
    v_amer, v_euro = np.asarray(v_amer, dtype=float), np.asarray(v_euro, dtype=float)
    if v_amer.shape != v_euro.shape:
        raise ValueError("American and European payoff arrays must have matching shapes.")
    prem, prem_se = pair_mean_se(v_amer - v_euro)
    bs_euro = _finite_value("European control price", bs_euro)
    prem = max(prem, 0.0)                       # early-exercise premium cannot be negative
    return bs_euro + prem, prem_se, prem


def price_exotics(S0, r, q, T, paths):
    """ATM arithmetic Asians and a 90% down-and-out call monitored at every time step."""
    _validate_market_inputs(S0, r, q, sigma=0.0, T=T)
    if T <= 0:
        raise ValueError("Exotic-option time to maturity must be greater than zero.")
    paths = np.asarray(paths, dtype=float)
    if paths.ndim != 2 or paths.shape[0] < 2 or paths.shape[1] < 8 or paths.shape[1] % 2:
        raise ValueError("Exotic pricing requires an even 2D path array with at least eight paths.")
    if not np.all(np.isfinite(paths)) or np.any(paths <= 0):
        raise ValueError("Exotic-option paths must contain only finite, positive prices.")
    disc, ST = math.exp(-r * T), paths[-1]
    avg, low = paths[1:].mean(axis=0), paths[1:].min(axis=0)
    barrier = 0.9 * S0
    alive = low > barrier                       # discretely monitored once per step
    control, cmean = disc * ST, S0 * math.exp(-q * T)
    out = {
        "Asian call (arithmetic, ATM)": np.maximum(avg - S0, 0.0),
        "Asian put (arithmetic, ATM)": np.maximum(S0 - avg, 0.0),
        f"Down-and-out call (ATM, B={barrier:,.2f})": np.maximum(ST - S0, 0.0) * alive,
    }
    return {name: cv_estimate(disc * v, control, cmean) for name, v in out.items()}


def monitoring_steps(T: float) -> int:
    """Use one step per trading day where practical, capped at 252 steps per expiry."""
    T = _finite_value("Time to maturity", T)
    if T <= 0:
        raise ValueError("Time to maturity must be greater than zero.")
    return min(252, max(1, math.ceil(T * 252)))


def price_expiry(ctx, chain, days, T, curve, opt, cache_factory=BoundedPathCache) -> dict:
    """Price European, American, Greeks, and ATM exotics across strikes for one expiry."""
    S0, q, hv = ctx["spot"], ctx["q"], ctx["hist_vol"]
    _validate_market_inputs(S0, 0.0, q, hv, T)
    if T <= 0:
        raise ValueError("Time to maturity must be greater than zero.")
    r = rate_at(curve, T)
    pts = build_smile(chain, S0, r, q, T) if chain else []
    use_chain = len(pts) >= 3
    steps = monitoring_steps(T)
    if opt.pairs < 4:
        raise ValueError("Number of antithetic pairs must be at least four.")
    if opt.nstrikes < 1:
        raise ValueError("Number of displayed strikes must be at least one.")
    if opt.sigma is not None and (
        not math.isfinite(float(opt.sigma)) or opt.sigma <= 0
    ):
        raise ValueError("Volatility override must be finite and greater than zero.")

    if opt.sigma is not None:
        vol_source, sigma_of = "user flat vol", (lambda _: opt.sigma)
    elif use_chain:
        vol_source, sigma_of = "market implied-vol smile", (lambda K: smile_iv(pts, K))
    else:
        vol_source, sigma_of = "EWMA historical", (lambda _: hv)

    if opt.strikes is not None:
        strikes = [_finite_value("Strike price", strike) for strike in opt.strikes]
        if not strikes or any(strike <= 0 for strike in strikes):
            raise ValueError("Strike overrides must be a non-empty list of positive values.")
        if len(set(strikes)) != len(strikes):
            raise ValueError("Strike overrides cannot contain duplicates.")
    elif use_chain:
        near = [p for p in pts if 0.8 <= p["strike"] / S0 <= 1.2] or pts
        near = sorted(near, key=lambda p: abs(p["strike"] - S0))[: opt.nstrikes]
        strikes = sorted(p["strike"] for p in near)
    else:
        moneyness = [1.0] if opt.nstrikes == 1 else np.linspace(0.90, 1.10, opt.nstrikes)
        strikes = [float(S0 * m) for m in moneyness]
    market = {p["strike"]: p for p in pts}

    path_cache = cache_factory()

    def get_cached_paths(vol, seed_val):
        key = (round(float(vol), 12), seed_val)
        return path_cache.get_or_create(
            key,
            lambda: simulate_paths(S0, r, q, vol, T, steps, opt.pairs, seed_val),
            cache=seed_val is not None,
        )

    rows = []
    for K in strikes:
        kind = "put" if K < S0 else "call"
        sigma = _finite_value("Volatility", sigma_of(K))
        if sigma <= 0:
            raise ValueError("Pricing volatility must be greater than zero.")
        paths = get_cached_paths(sigma, opt.seed)                           # common random numbers
        mc, se, v_eu, mc_delta = european_mc(paths, S0, K, r, q, T, kind)
        bs = bs_price(S0, K, r, q, sigma, T, kind)
        training_paths = paths
        if not (kind == "call" and q <= 0 and r >= 0):
            training_seed = None if opt.seed is None else opt.seed + 1
            training_paths = get_cached_paths(sigma, training_seed)
        amer_values = lsm_values(
            training_paths, K, r, T, kind, evaluation_paths=paths, q=q
        )
        am, am_se, eep = american_cv(amer_values, v_eu, bs)
        mc_greek_values = mc_greeks(paths, S0, K, r, q, sigma, T, kind, delta=mc_delta)
        analytic_greeks = bs_greeks(S0, K, r, q, sigma, T, kind)
        mk = market.get(float(K))
        row = {
            "symbol": ctx["symbol"],
            "expiry": chain["expiry"] if chain else "n/a",
            "days": days,
            "T_years": round(T, 5),
            "spot": round(S0, 4),
            "type": kind,
            "strike": K,
            "mkt_price": round(mk["price"], 4) if mk else None,
            "mkt_source": mk["source"] if mk else None,
            "iv": round(sigma, 4),
            "mc_euro": round(mc, 4),
            "mc_euro_ci95": round(1.96 * se, 4),
            "bs_euro": round(bs, 4),
            "mc_american": round(am, 4),
            "mc_american_ci95": round(1.96 * am_se, 4),
            "early_ex_premium": round(eep, 4),
            "mc_delta": round(mc_delta, 5),
            "mc_gamma": round(mc_greek_values["gamma"], 5),
            "mc_vega": round(mc_greek_values["vega"], 5),
            "mc_theta": round(mc_greek_values["theta"], 5),
            **{f"bs_{k}": round(v, 5) for k, v in analytic_greeks.items()},
            "r": round(r, 5),
            "q": round(q, 5),
            "vol_source": vol_source,
        }
        rows.append(row)

    sigma_atm = sigma_of(S0)
    exotic_paths = get_cached_paths(sigma_atm, opt.seed)
    exotics = price_exotics(S0, r, q, T, exotic_paths)
    meta = {
        "expiry": chain["expiry"] if chain else "n/a (no chain)",
        "days": days,
        "T": T,
        "r": r,
        "steps": steps,
        "vol_source": vol_source,
        "sigma_atm": sigma_atm,
        "n_quotes": len(pts),
        "model_only": not use_chain,
        "paths": 2 * opt.pairs,
    }
    return {"meta": meta, "rows": rows, "exotics": exotics}
