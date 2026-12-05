"""Service wrappers for Greeks, 1D/2D sensitivities, and stress testing."""

import time

import numpy as np

from backend.app.core.exceptions import InvalidRequestError
from backend.app.schemas.risk import (
    GreekComparison,
    GreeksConventions,
    GreeksResponse,
    HeatmapGrid,
    RiskBaseRequest,
    SensitivityRequest,
    SensitivityResponse,
    StressScenarioResult,
    StrikeGreekPoint,
    SweepPoint,
)
from mc_pricer.engine import (
    bs_greeks,
    bs_price,
    european_mc,
    mc_greeks,
    simulate_paths,
)


def run_greeks_analysis(req: RiskBaseRequest) -> GreeksResponse:
    started = time.perf_counter()
    try:
        paths = simulate_paths(
            req.S0, req.r, req.q, req.sigma, req.T, 1, req.pairs, req.seed
        )
        mc_p, mc_se, _, mc_delta = european_mc(
            paths, req.S0, req.K, req.r, req.q, req.T, req.option_type
        )
        bs_p = bs_price(req.S0, req.K, req.r, req.q, req.sigma, req.T, req.option_type)
        mc_g = mc_greeks(
            paths,
            req.S0,
            req.K,
            req.r,
            req.q,
            req.sigma,
            req.T,
            req.option_type,
            delta=mc_delta,
        )
        bs_g = bs_greeks(req.S0, req.K, req.r, req.q, req.sigma, req.T, req.option_type)

        spot_bump = max(req.S0 * 0.005, 1e-4)
        vol_bump = min(0.01, req.sigma * 0.49)
        time_bump = min(1.0 / 365.0, req.T / 2.0)

        comparisons = [
            GreekComparison(
                name="Delta (Δ)",
                mc_value=round(float(mc_g["delta"]), 5),
                bs_value=round(float(bs_g["delta"]), 5),
                abs_diff=round(abs(float(mc_g["delta"]) - float(bs_g["delta"])), 5),
                method="Pathwise derivative (MC) vs. closed-form (BS)",
                unit="Price change per +1.00 spot",
            ),
            GreekComparison(
                name="Gamma (Γ)",
                mc_value=round(float(mc_g["gamma"]), 5),
                bs_value=round(float(bs_g["gamma"]), 5),
                abs_diff=round(abs(float(mc_g["gamma"]) - float(bs_g["gamma"])), 5),
                method=f"Central CRN FD (ΔS={spot_bump:.4g}) vs. closed-form (BS)",
                unit="Delta change per +1.00 spot",
            ),
            GreekComparison(
                name="Vega (ν)",
                mc_value=round(float(mc_g["vega"]), 5),
                bs_value=round(float(bs_g["vega"]), 5),
                abs_diff=round(abs(float(mc_g["vega"]) - float(bs_g["vega"])), 5),
                method=f"Central CRN FD + CV (Δσ={vol_bump:.4g}) vs. closed-form (BS)",
                unit="Price change per +1% (+0.01) volatility",
            ),
            GreekComparison(
                name="Theta (Θ)",
                mc_value=round(float(mc_g["theta"]), 5),
                bs_value=round(float(bs_g["theta"]), 5),
                abs_diff=round(abs(float(mc_g["theta"]) - float(bs_g["theta"])), 5),
                method=f"Central CRN FD + CV (ΔT={time_bump:.5f}y) vs. closed-form (BS)",
                unit="Price change per calendar day (1/365y)",
            ),
            GreekComparison(
                name="Rho (ρ)",
                mc_value=None,
                bs_value=round(float(bs_g["rho"]), 5),
                abs_diff=None,
                method="Analytical Black-Scholes only (MC Rho not implemented)",
                unit="Price change per +1% (+0.01) rate",
            ),
        ]

        strikes = np.linspace(0.80 * req.S0, 1.20 * req.S0, 9)
        strike_profile: list[StrikeGreekPoint] = []
        for strike in strikes:
            k_val = round(float(strike), 2)
            mg = mc_greeks(paths, req.S0, k_val, req.r, req.q, req.sigma, req.T, req.option_type)
            bg = bs_greeks(req.S0, k_val, req.r, req.q, req.sigma, req.T, req.option_type)
            strike_profile.append(
                StrikeGreekPoint(
                    strike=k_val,
                    mc_delta=round(float(mg["delta"]), 5),
                    bs_delta=round(float(bg["delta"]), 5),
                    mc_gamma=round(float(mg["gamma"]), 5),
                    bs_gamma=round(float(bg["gamma"]), 5),
                    mc_vega=round(float(mg["vega"]), 5),
                    bs_vega=round(float(bg["vega"]), 5),
                    mc_theta=round(float(mg["theta"]), 5),
                    bs_theta=round(float(bg["theta"]), 5),
                    bs_rho=round(float(bg["rho"]), 5),
                )
            )
    except ValueError as exc:
        raise InvalidRequestError(str(exc)) from exc

    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
    return GreeksResponse(
        S0=req.S0,
        K=req.K,
        r=req.r,
        q=req.q,
        sigma=req.sigma,
        T=req.T,
        option_type=req.option_type,
        mc_price=round(float(mc_p), 4),
        mc_se=round(float(mc_se), 4),
        bs_price=round(float(bs_p), 4),
        comparisons=comparisons,
        strike_profile=strike_profile,
        conventions=GreeksConventions(
            delta="Pathwise MC estimator; analytical BS ∂V/∂S",
            gamma="Antithetic CRN central difference; analytical BS ∂²V/∂S²",
            vega="Scaled per +0.01 (1 vol point)",
            theta="Scaled per calendar day (-∂V/∂T / 365)",
            rho="Analytical BS only; scaled per +0.01 (100 bps)",
            spot_bump=round(spot_bump, 6),
            vol_bump=round(vol_bump, 6),
            time_bump_years=round(time_bump, 6),
        ),
        execution_time_ms=elapsed_ms,
    )


def _eval_pair(s0: float, k: float, r: float, q: float, sig: float, t: float, kind: str, pairs: int, seed: int | None) -> tuple[float, float, float]:
    paths = simulate_paths(s0, r, q, sig, t, 1, pairs, seed)
    mc, se, _, _ = european_mc(paths, s0, k, r, q, t, kind)
    bs = bs_price(s0, k, r, q, sig, t, kind)
    return round(float(bs), 4), round(float(mc), 4), round(float(se), 4)


def run_sensitivity_analysis(req: SensitivityRequest) -> SensitivityResponse:
    started = time.perf_counter()
    # Cap sweep pairs for snappy multi-point evaluation while using exact engine calls
    sweep_pairs = min(req.pairs, 5000)

    try:
        spot_grid = np.linspace(0.75 * req.S0, 1.25 * req.S0, 9)
        spot_sweep = [
            SweepPoint(
                x=round(float(s), 2),
                **dict(zip(("bs_price", "mc_price", "se"), _eval_pair(float(s), req.K, req.r, req.q, req.sigma, req.T, req.option_type, sweep_pairs, req.seed))),
            )
            for s in spot_grid
        ]

        vol_lo = max(0.05, req.sigma * 0.4)
        vol_hi = min(2.0, max(req.sigma * 2.0, req.sigma + 0.25))
        vol_grid = np.linspace(vol_lo, vol_hi, 9)
        vol_sweep = [
            SweepPoint(
                x=round(float(v), 4),
                **dict(zip(("bs_price", "mc_price", "se"), _eval_pair(req.S0, req.K, req.r, req.q, float(v), req.T, req.option_type, sweep_pairs, req.seed))),
            )
            for v in vol_grid
        ]

        mat_grid = np.linspace(max(0.05, req.T * 0.15), max(req.T * 2.0, 0.5), 9)
        maturity_sweep = [
            SweepPoint(
                x=round(float(t), 4),
                **dict(zip(("bs_price", "mc_price", "se"), _eval_pair(req.S0, req.K, req.r, req.q, req.sigma, float(t), req.option_type, sweep_pairs, req.seed))),
            )
            for t in mat_grid
        ]

        rate_grid = np.linspace(max(-0.02, req.r - 0.04), req.r + 0.04, 9)
        rate_sweep = [
            SweepPoint(
                x=round(float(rv), 4),
                **dict(zip(("bs_price", "mc_price", "se"), _eval_pair(req.S0, req.K, float(rv), req.q, req.sigma, req.T, req.option_type, sweep_pairs, req.seed))),
            )
            for rv in rate_grid
        ]

        div_grid = np.linspace(max(0.0, req.q - 0.03), req.q + 0.05, 9)
        dividend_sweep = [
            SweepPoint(
                x=round(float(qv), 4),
                **dict(zip(("bs_price", "mc_price", "se"), _eval_pair(req.S0, req.K, req.r, float(qv), req.sigma, req.T, req.option_type, sweep_pairs, req.seed))),
            )
            for qv in div_grid
        ]

        # Heatmaps evaluated with mc_pricer.engine.bs_price
        hm_spots = [round(float(x), 2) for x in np.linspace(0.80 * req.S0, 1.20 * req.S0, 7)]
        hm_vols = [round(float(y), 4) for y in np.linspace(max(0.05, req.sigma * 0.5), min(1.5, req.sigma * 1.8), 7)]
        spot_vol_vals = [
            [round(float(bs_price(sx, req.K, req.r, req.q, vy, req.T, req.option_type)), 3) for sx in hm_spots]
            for vy in hm_vols
        ]

        hm_strikes = [round(float(x), 2) for x in np.linspace(0.80 * req.K, 1.20 * req.K, 7)]
        hm_mats = [round(float(y), 3) for y in np.linspace(max(0.08, req.T * 0.25), req.T * 2.0, 7)]
        strike_mat_vals = [
            [round(float(bs_price(req.S0, kx, req.r, req.q, req.sigma, ty, req.option_type)), 3) for kx in hm_strikes]
            for ty in hm_mats
        ]

        # Stress scenarios (full requested pairs with CRN seed)
        base_bs, base_mc, _ = _eval_pair(req.S0, req.K, req.r, req.q, req.sigma, req.T, req.option_type, req.pairs, req.seed)
        s_pct = req.spot_shock_pct / 100.0
        r_delta = req.rate_shock_bps / 10_000.0
        v_delta = req.vol_shock_abs

        specs = [
            ("Spot Crash", f"S0 -{req.spot_shock_pct:.0f}%", req.S0 * (1.0 - s_pct), req.r, req.q, req.sigma),
            ("Spot Rally", f"S0 +{req.spot_shock_pct:.0f}%", req.S0 * (1.0 + s_pct), req.r, req.q, req.sigma),
            ("Vol Spike", f"σ +{v_delta * 100:.1f}pp", req.S0, req.r, req.q, req.sigma + v_delta),
            ("Vol Crush", f"σ -{min(v_delta, req.sigma * 0.8) * 100:.1f}pp", req.S0, req.r, req.q, max(0.02, req.sigma - v_delta)),
            ("Rate Hike", f"r +{req.rate_shock_bps:.0f} bps", req.S0, req.r + r_delta, req.q, req.sigma),
            ("Rate Cut", f"r -{req.rate_shock_bps:.0f} bps", req.S0, req.r - r_delta, req.q, req.sigma),
            ("Dividend Increase", "q +100 bps", req.S0, req.r, req.q + 0.01, req.sigma),
            ("Market Selloff (Crash + Vol)", f"S0 -{req.spot_shock_pct:.0f}%, σ +{v_delta * 100:.1f}pp", req.S0 * (1.0 - s_pct), req.r, req.q, req.sigma + v_delta),
        ]

        stress_scenarios: list[StressScenarioResult] = []
        for name, desc, s_val, r_val, q_val, sig_val in specs:
            sh_bs, sh_mc, sh_se = _eval_pair(s_val, req.K, r_val, q_val, sig_val, req.T, req.option_type, req.pairs, req.seed)
            bs_chg = round(sh_bs - base_bs, 4)
            mc_chg = round(sh_mc - base_mc, 4)
            bs_pct = round(bs_chg / abs(base_bs) * 100.0, 2) if abs(base_bs) > 1e-12 else None
            mc_pct = round(mc_chg / abs(base_mc) * 100.0, 2) if abs(base_mc) > 1e-12 else None
            stress_scenarios.append(
                StressScenarioResult(
                    scenario=name,
                    description=desc,
                    baseline_bs=base_bs,
                    shocked_bs=sh_bs,
                    bs_change=bs_chg,
                    bs_pct_change=bs_pct,
                    baseline_mc=base_mc,
                    shocked_mc=sh_mc,
                    mc_change=mc_chg,
                    mc_pct_change=mc_pct,
                    mc_se=sh_se,
                )
            )
    except ValueError as exc:
        raise InvalidRequestError(str(exc)) from exc

    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
    return SensitivityResponse(
        spot_sweep=spot_sweep,
        vol_sweep=vol_sweep,
        maturity_sweep=maturity_sweep,
        rate_sweep=rate_sweep,
        dividend_sweep=dividend_sweep,
        spot_vs_vol_heatmap=HeatmapGrid(
            title="Option Price Heatmap: Spot (x) × Volatility (y)",
            x_label="Spot S₀",
            y_label="Volatility σ",
            x_values=hm_spots,
            y_values=hm_vols,
            values=spot_vol_vals,
        ),
        strike_vs_maturity_heatmap=HeatmapGrid(
            title="Option Price Heatmap: Strike (x) × Maturity (y)",
            x_label="Strike K",
            y_label="Maturity T (yrs)",
            x_values=hm_strikes,
            y_values=hm_mats,
            values=strike_mat_vals,
        ),
        stress_scenarios=stress_scenarios,
        execution_time_ms=elapsed_ms,
    )
