"""Service wrappers for bounded GBM simulation and convergence analysis."""

import math
import time

import numpy as np

from backend.app.core.exceptions import InvalidRequestError
from backend.app.schemas.simulation import (
    ConvergencePoint,
    ConvergenceRequest,
    ConvergenceResponse,
    HistogramBin,
    PayoffBin,
    SimulationPathsRequest,
    SimulationPathsResponse,
    SimulationSummary,
)
from mc_pricer.engine import bs_price, european_mc, simulate_paths


def run_simulation_paths(req: SimulationPathsRequest) -> SimulationPathsResponse:
    started = time.perf_counter()
    try:
        paths = simulate_paths(
            req.S0, req.r, req.q, req.sigma, req.T, req.steps, req.pairs, req.seed
        )
        mc_price, se, discounted_payoffs, _ = european_mc(
            paths, req.S0, req.K, req.r, req.q, req.T, req.option_type
        )
        bs = bs_price(req.S0, req.K, req.r, req.q, req.sigma, req.T, req.option_type)
    except ValueError as exc:
        raise InvalidRequestError(str(exc)) from exc

    total_paths = int(paths.shape[1])
    shown = total_paths if req.sample_paths is None else min(req.sample_paths, total_paths)

    # Adapt time-axis resolution to keep full-population JSON payloads compact and fast
    max_grid = 90 if shown <= 100 else (50 if shown <= 2_000 else (30 if shown <= 20_000 else 20))
    step_indices = np.unique(np.linspace(0, req.steps, min(req.steps + 1, max_grid), dtype=int))
    days_grid = [round(float(idx * (req.T * 365.0) / req.steps), 2) for idx in step_indices]
    decimals = 2 if shown > 500 else 4
    sampled = np.round(paths[step_indices, :shown].T, decimals).tolist()

    terminal = paths[-1]
    counts, edges = np.histogram(terminal, bins=32)
    densities, _ = np.histogram(terminal, bins=edges, density=True)

    mu = math.log(req.S0) + (req.r - req.q - 0.5 * req.sigma**2) * req.T
    s = req.sigma * math.sqrt(req.T)
    denom = s * math.sqrt(2.0 * math.pi)

    terminal_histogram: list[HistogramBin] = []
    for i in range(len(counts)):
        lo, hi = float(edges[i]), float(edges[i + 1])
        mid = 0.5 * (lo + hi)
        theo = (
            math.exp(-((math.log(mid) - mu) ** 2) / (2.0 * s * s)) / (mid * denom)
            if mid > 0 and s > 0
            else 0.0
        )
        terminal_histogram.append(
            HistogramBin(
                bin_start=round(lo, 3),
                bin_end=round(hi, 3),
                bin_mid=round(mid, 3),
                count=int(counts[i]),
                density=round(float(densities[i]), 6),
                theoretical_density=round(float(theo), 6),
            )
        )

    pay_counts, pay_edges = np.histogram(discounted_payoffs, bins=24)
    payoff_histogram: list[PayoffBin] = []
    for i in range(len(pay_counts)):
        lo, hi = float(pay_edges[i]), float(pay_edges[i + 1])
        mid = 0.5 * (lo + hi)
        payoff_histogram.append(
            PayoffBin(
                bin_start=round(lo, 3),
                bin_end=round(hi, 3),
                bin_mid=round(mid, 3),
                count=int(pay_counts[i]),
                share_pct=round(float(pay_counts[i]) / total_paths * 100.0, 2),
            )
        )

    prob_itm = (
        float(np.mean(terminal > req.K))
        if req.option_type == "call"
        else float(np.mean(terminal < req.K))
    )
    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)

    return SimulationPathsResponse(
        days_grid=days_grid,
        sample_paths=sampled,
        terminal_histogram=terminal_histogram,
        payoff_histogram=payoff_histogram,
        summary=SimulationSummary(
            S0=req.S0,
            K=req.K,
            r=req.r,
            q=req.q,
            sigma=req.sigma,
            T=req.T,
            option_type=req.option_type,
            total_paths=total_paths,
            steps=req.steps,
            mc_price=round(float(mc_price), 4),
            se=round(float(se), 4),
            ci_lower=round(float(mc_price - 1.96 * se), 4),
            ci_upper=round(float(mc_price + 1.96 * se), 4),
            bs_price=round(float(bs), 4),
            terminal_mean=round(float(np.mean(terminal)), 4),
            terminal_median=round(float(np.median(terminal)), 4),
            terminal_std=round(float(np.std(terminal, ddof=1)), 4),
            theoretical_forward=round(float(req.S0 * math.exp((req.r - req.q) * req.T)), 4),
            prob_itm=round(prob_itm, 4),
            execution_time_ms=elapsed_ms,
        ),
    )


def run_convergence_analysis(req: ConvergenceRequest) -> ConvergenceResponse:
    started = time.perf_counter()
    ladder = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000]
    counts = [n for n in ladder if n < req.max_pairs]
    counts.append(req.max_pairs)

    try:
        bs = bs_price(req.S0, req.K, req.r, req.q, req.sigma, req.T, req.option_type)
    except ValueError as exc:
        raise InvalidRequestError(str(exc)) from exc

    points: list[ConvergencePoint] = []
    for n_pairs in counts:
        paths = simulate_paths(req.S0, req.r, req.q, req.sigma, req.T, 1, n_pairs, req.seed)
        mc, se, _, _ = european_mc(
            paths, req.S0, req.K, req.r, req.q, req.T, req.option_type
        )
        abs_err = abs(mc - bs)
        pct_err = (abs_err / abs(bs) * 100.0) if abs(bs) > 1e-12 else 0.0
        points.append(
            ConvergencePoint(
                pairs=n_pairs,
                paths=2 * n_pairs,
                mc_price=round(float(mc), 4),
                se=round(float(se), 5),
                ci_lower=round(float(mc - 1.96 * se), 4),
                ci_upper=round(float(mc + 1.96 * se), 4),
                abs_error=round(float(abs_err), 4),
                pct_error=round(float(pct_err), 3),
            )
        )

    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
    return ConvergenceResponse(
        bs_price=round(float(bs), 4),
        option_type=req.option_type,
        points=points,
        execution_time_ms=elapsed_ms,
    )
