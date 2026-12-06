"""Service wrapper for standalone CAPM + Parkinson real-world equity GBM simulation."""

from concurrent.futures import ThreadPoolExecutor
import math
import time

import numpy as np

from backend.app.core.exceptions import MarketDataError, SymbolNotFoundError
from backend.app.schemas.simulation import HistogramBin
from backend.app.schemas.stock_sim import (
    StockSimPrefillResponse,
    StockSimRequest,
    StockSimResponse,
    StockSimSummary,
)
from mc_pricer.market_data import resolve_symbol
from monte_carlo_stock_simulator import (
    estimate_expected_return,
    estimate_parkinson_vol,
    get_fundamentals,
    get_ohlc,
    simulate_stock_paths,
)


def fetch_stock_sim_prefill(symbol: str) -> StockSimPrefillResponse:
    cleaned = symbol.strip()
    if not cleaned:
        raise SymbolNotFoundError("Ticker symbol or company name cannot be empty.")

    target = cleaned.upper()
    if " " in cleaned:
        try:
            target = resolve_symbol(cleaned)
        except ValueError as exc:
            raise SymbolNotFoundError(str(exc)) from exc

    with ThreadPoolExecutor(max_workers=2) as pool:
        ohlc_future = pool.submit(get_ohlc, target)
        fund_future = pool.submit(get_fundamentals, target)
        try:
            ohlc = ohlc_future.result()
        except ValueError as exc:
            if " " not in cleaned:
                try:
                    resolved = resolve_symbol(cleaned)
                    if resolved.upper() != target:
                        ohlc = get_ohlc(resolved)
                        fund_future = pool.submit(get_fundamentals, resolved)
                    else:
                        raise SymbolNotFoundError(str(exc)) from exc
                except ValueError as resolve_err:
                    raise SymbolNotFoundError(str(resolve_err)) from resolve_err
            else:
                raise SymbolNotFoundError(str(exc)) from exc
        except Exception as exc:
            raise MarketDataError(f"OHLC history unavailable for '{cleaned}'.") from exc
        try:
            fundamentals = fund_future.result()
        except Exception:
            fundamentals = {}

    currency = ohlc.get("currency") or "USD"
    parkinson_vol = float(estimate_parkinson_vol(ohlc["log_high_low"]))
    expected_return, expected_source = estimate_expected_return(fundamentals, currency=currency)

    notes: list[str] = []
    if fundamentals.get("beta") is None:
        notes.append(f"{cleaned}: Beta unavailable from Yahoo fundamentals; CAPM defaults beta=1.00.")

    current_price = fundamentals.get("current_price")
    spot_source = (
        "Yahoo Finance regularMarketPrice"
        if current_price is not None
        else f"Latest Yahoo daily open ({ohlc['to']})"
    )

    return StockSimPrefillResponse(
        symbol=ohlc["symbol"],
        currency=currency,
        open_price=float(ohlc["open"]),
        current_price=float(current_price) if current_price is not None else None,
        spot_source=spot_source,
        parkinson_vol=parkinson_vol,
        expected_return=float(expected_return),
        expected_return_source=expected_source,
        beta=fundamentals.get("beta"),
        pe_ratio=fundamentals.get("pe_ratio"),
        eps=fundamentals.get("eps"),
        dividend_yield=fundamentals.get("dividend_yield"),
        history_from=ohlc["from"],
        history_to=ohlc["to"],
        warnings=notes,
    )


def run_stock_simulation(request: StockSimRequest) -> StockSimResponse:
    t0 = time.perf_counter()
    seed = 42 if request.seed is None else int(request.seed)
    paths = simulate_stock_paths(
        initial_price=request.initial_price,
        expected_return=request.expected_return,
        sigma=request.sigma,
        years=request.years,
        steps=request.steps,
        simulations=request.simulations,
        seed=seed,
    )

    ST = paths[-1]
    total_paths = int(paths.shape[1])
    n_samples = total_paths if request.sample_paths is None else min(request.sample_paths, total_paths)
    max_grid = 90 if n_samples <= 100 else (50 if n_samples <= 2_000 else (30 if n_samples <= 20_000 else 20))
    step_indices = np.unique(np.linspace(0, request.steps, min(request.steps + 1, max_grid), dtype=int))
    days_grid = np.round(step_indices * (request.years * 365.0) / request.steps, 2).tolist()
    decimals = 2 if n_samples > 500 else 4
    sample_paths = np.round(paths[step_indices, :n_samples].T, decimals).tolist()

    counts, edges = np.histogram(ST, bins=24)
    widths = np.diff(edges)
    total = float(ST.size)

    if request.sigma > 0:
        mu_ln = math.log(request.initial_price) + (request.expected_return - 0.5 * request.sigma**2) * request.years
        sd_ln = request.sigma * math.sqrt(request.years)
    else:
        mu_ln = math.log(request.initial_price) + request.expected_return * request.years
        sd_ln = 0.0

    terminal_histogram: list[HistogramBin] = []
    for idx in range(len(counts)):
        width = float(widths[idx]) if widths[idx] > 0 else 1.0
        mid = float(0.5 * (edges[idx] + edges[idx + 1]))
        density = float(counts[idx] / (total * width))
        if mid > 0 and sd_ln > 0:
            z = (math.log(mid) - mu_ln) / sd_ln
            theo = math.exp(-0.5 * z * z) / (mid * sd_ln * math.sqrt(2.0 * math.pi))
        else:
            theo = 0.0
        terminal_histogram.append(
            HistogramBin(
                bin_start=round(float(edges[idx]), 4),
                bin_end=round(float(edges[idx + 1]), 4),
                bin_mid=round(mid, 4),
                count=int(counts[idx]),
                density=round(density, 8),
                theoretical_density=round(float(theo), 8),
            )
        )

    terminal_mean = float(np.mean(ST))
    p5, p25, p50, p75, p95 = (float(x) for x in np.percentile(ST, [5, 25, 50, 75, 95]))
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    return StockSimResponse(
        days_grid=days_grid,
        sample_paths=sample_paths,
        terminal_histogram=terminal_histogram,
        summary=StockSimSummary(
            initial_price=request.initial_price,
            expected_return=request.expected_return,
            sigma=request.sigma,
            years=request.years,
            steps=request.steps,
            simulations=request.simulations,
            terminal_mean=terminal_mean,
            terminal_median=p50,
            terminal_std=float(np.std(ST, ddof=1)) if ST.size > 1 else 0.0,
            percentile_5=p5,
            percentile_25=p25,
            percentile_75=p75,
            percentile_95=p95,
            prob_gain=float(np.mean(ST > request.initial_price)),
            expected_gain_pct=((terminal_mean / request.initial_price) - 1.0) * 100.0,
            execution_time_ms=round(elapsed_ms, 2),
        ),
    )
