"""Model comparison service: MC Euro vs BS Euro, and LSM American vs CRR Binomial."""

import math
import time

import numpy as np

from backend.app.core.exceptions import InvalidRequestError
from backend.app.schemas.compare import (
    CompareRequest,
    CompareResponse,
    ModelMetricRow,
    StrikeComparisonPoint,
)
from mc_pricer.engine import (
    american_cv,
    bs_price,
    european_mc,
    lsm_values,
    simulate_paths,
)


def crr_binomial_price(
    S0: float,
    K: float,
    r: float,
    q: float,
    sigma: float,
    T: float,
    kind: str,
    style: str = "american",
    steps: int = 400,
) -> float:
    """Vectorized Cox-Ross-Rubinstein binomial tree benchmark."""
    dt = T / steps
    u = math.exp(sigma * math.sqrt(dt))
    d = 1.0 / u
    growth = math.exp((r - q) * dt)
    p = (growth - d) / (u - d)
    if not (0.0 <= p <= 1.0):
        raise ValueError(
            f"CRR risk-neutral probability out of [0, 1] (p={p:.4f}); increase binomial_steps."
        )
    disc = math.exp(-r * dt)

    j = np.arange(steps + 1, dtype=float)
    spots = S0 * (u**j) * (d ** (steps - j))
    values = np.maximum(spots - K, 0.0) if kind == "call" else np.maximum(K - spots, 0.0)

    for step in range(steps - 1, -1, -1):
        values = disc * (p * values[1:] + (1.0 - p) * values[:-1])
        if style == "american":
            j_step = np.arange(step + 1, dtype=float)
            step_spots = S0 * (u**j_step) * (d ** (step - j_step))
            intrinsic = (
                np.maximum(step_spots - K, 0.0)
                if kind == "call"
                else np.maximum(K - step_spots, 0.0)
            )
            values = np.maximum(values, intrinsic)

    return float(values[0])


def run_model_comparison(req: CompareRequest) -> CompareResponse:
    started_all = time.perf_counter()
    try:
        # 1. Black-Scholes European benchmark
        t0 = time.perf_counter()
        bs_val = bs_price(req.S0, req.K, req.r, req.q, req.sigma, req.T, req.option_type)
        bs_ms = round((time.perf_counter() - t0) * 1000.0, 3)

        # 2. Shared path generation (common random numbers)
        t_paths0 = time.perf_counter()
        eval_paths = simulate_paths(
            req.S0, req.r, req.q, req.sigma, req.T, req.steps, req.pairs, req.seed
        )
        train_seed = None if req.seed is None else req.seed + 1
        train_paths = simulate_paths(
            req.S0, req.r, req.q, req.sigma, req.T, req.steps, req.pairs, train_seed
        )
        path_gen_ms = (time.perf_counter() - t_paths0) * 1000.0

        # 3. Monte Carlo European
        t_eu0 = time.perf_counter()
        mc_eu, se_eu, v_eu, _ = european_mc(
            eval_paths, req.S0, req.K, req.r, req.q, req.T, req.option_type
        )
        mc_eu_ms = round((time.perf_counter() - t_eu0) * 1000.0 + path_gen_ms * 0.5, 3)

        # 4. CRR Binomial American benchmark
        t_crr0 = time.perf_counter()
        crr_amer = crr_binomial_price(
            req.S0,
            req.K,
            req.r,
            req.q,
            req.sigma,
            req.T,
            req.option_type,
            style="american",
            steps=req.binomial_steps,
        )
        crr_ms = round((time.perf_counter() - t_crr0) * 1000.0, 3)

        # 5. Longstaff-Schwartz American (trained & evaluated on separate paths + European CV)
        t_lsm0 = time.perf_counter()
        v_amer = lsm_values(
            train_paths,
            req.K,
            req.r,
            req.T,
            req.option_type,
            evaluation_paths=eval_paths,
            q=req.q,
        )
        mc_am, se_am, _ = american_cv(v_amer, v_eu, bs_val)
        lsm_ms = round((time.perf_counter() - t_lsm0) * 1000.0 + path_gen_ms, 3)

        def rel_pct(val: float, bench: float) -> float | None:
            return round(abs(val - bench) / abs(bench) * 100.0, 3) if abs(bench) > 1e-12 else None

        models = [
            ModelMetricRow(
                model="Black-Scholes (Analytical)",
                exercise_style="European",
                benchmark_name="Self (Closed-Form Benchmark)",
                price=round(float(bs_val), 4),
                benchmark_price=round(float(bs_val), 4),
                abs_error=0.0,
                rel_error_pct=0.0,
                se=None,
                ci_lower=None,
                ci_upper=None,
                execution_time_ms=bs_ms,
                assumptions_note="Continuous-time GBM closed form; European exercise only.",
            ),
            ModelMetricRow(
                model="Monte Carlo (Antithetic + CV)",
                exercise_style="European",
                benchmark_name="Black-Scholes (Analytical)",
                price=round(float(mc_eu), 4),
                benchmark_price=round(float(bs_val), 4),
                abs_error=round(abs(float(mc_eu) - float(bs_val)), 4),
                rel_error_pct=rel_pct(mc_eu, bs_val),
                se=round(float(se_eu), 4),
                ci_lower=round(float(mc_eu - 1.96 * se_eu), 4),
                ci_upper=round(float(mc_eu + 1.96 * se_eu), 4),
                execution_time_ms=mc_eu_ms,
                assumptions_note="Identical GBM parameters; antithetic variates + cross-fitted spot CV.",
            ),
            ModelMetricRow(
                model=f"CRR Binomial Tree ({req.binomial_steps} steps)",
                exercise_style="American",
                benchmark_name="Self (Lattice Benchmark)",
                price=round(float(crr_amer), 4),
                benchmark_price=round(float(crr_amer), 4),
                abs_error=0.0,
                rel_error_pct=0.0,
                se=None,
                ci_lower=None,
                ci_upper=None,
                execution_time_ms=crr_ms,
                assumptions_note=f"Discrete recombining lattice with {req.binomial_steps} exercise opportunities.",
            ),
            ModelMetricRow(
                model=f"Longstaff-Schwartz LSM ({req.steps} steps)",
                exercise_style="American",
                benchmark_name=f"CRR Binomial Tree ({req.binomial_steps} steps)",
                price=round(float(mc_am), 4),
                benchmark_price=round(float(crr_amer), 4),
                abs_error=round(abs(float(mc_am) - float(crr_amer)), 4),
                rel_error_pct=rel_pct(mc_am, crr_amer),
                se=round(float(se_am), 4),
                ci_lower=round(float(mc_am - 1.96 * se_am), 4),
                ci_upper=round(float(mc_am + 1.96 * se_am), 4),
                execution_time_ms=lsm_ms,
                assumptions_note=(
                    f"Bermudan {req.steps}-step exercise policy trained on split paths with Legendre basis + BS European CV."
                ),
            ),
        ]

        # Multi-strike comparison reusing the simulated CRN path matrices
        strike_grid = np.linspace(0.85 * req.K, 1.15 * req.K, 7)
        strike_comparison: list[StrikeComparisonPoint] = []
        for k_raw in strike_grid:
            k_val = round(float(k_raw), 2)
            b_eu = bs_price(req.S0, k_val, req.r, req.q, req.sigma, req.T, req.option_type)
            m_eu, _, v_eu_k, _ = european_mc(
                eval_paths, req.S0, k_val, req.r, req.q, req.T, req.option_type
            )
            v_am_k = lsm_values(
                train_paths,
                k_val,
                req.r,
                req.T,
                req.option_type,
                evaluation_paths=eval_paths,
                q=req.q,
            )
            m_am, _, _ = american_cv(v_am_k, v_eu_k, b_eu)
            c_am = crr_binomial_price(
                req.S0,
                k_val,
                req.r,
                req.q,
                req.sigma,
                req.T,
                req.option_type,
                style="american",
                steps=req.binomial_steps,
            )
            strike_comparison.append(
                StrikeComparisonPoint(
                    strike=k_val,
                    mc_euro=round(float(m_eu), 4),
                    bs_euro=round(float(b_eu), 4),
                    mc_american=round(float(m_am), 4),
                    crr_american=round(float(c_am), 4),
                    euro_abs_error=round(abs(float(m_eu) - float(b_eu)), 4),
                    amer_abs_error=round(abs(float(m_am) - float(c_am)), 4),
                )
            )
    except ValueError as exc:
        raise InvalidRequestError(str(exc)) from exc

    total_ms = round((time.perf_counter() - started_all) * 1000.0, 2)
    return CompareResponse(
        S0=req.S0,
        K=req.K,
        r=req.r,
        q=req.q,
        sigma=req.sigma,
        T=req.T,
        option_type=req.option_type,
        total_paths=2 * req.pairs,
        mc_steps=req.steps,
        binomial_steps=req.binomial_steps,
        models=models,
        strike_comparison=strike_comparison,
        methodology_notes=[
            "European MC and Black-Scholes share identical continuous GBM assumptions (S0, K, r, q, sigma, T); differences reflect finite-sample Monte Carlo error only.",
            f"American LSM monitors early exercise at {req.steps} discrete dates (Bermudan approximation), whereas the CRR Binomial benchmark monitors {req.binomial_steps} steps; discrete vs. finer-grid exercise contributes a small positive discretization gap alongside MC variance.",
            "European MC and American LSM share common random numbers (CRN) across strikes for smooth curve comparison, while LSM training uses an independent seed (seed + 1) to eliminate look-ahead bias.",
        ],
        total_execution_time_ms=total_ms,
    )
