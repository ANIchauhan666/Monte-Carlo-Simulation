"""Service adapter invoking mc_pricer.engine without altering its math."""

from datetime import datetime, timezone
import math
import time
from types import SimpleNamespace
import warnings

import numpy as np
import yfinance as yf

from backend.app.config import settings
from backend.app.core.exceptions import (
    InvalidRequestError,
    MarketDataError,
    SymbolNotFoundError,
)
from backend.app.schemas.pricing import (
    ExoticPrice,
    ExpiryMeta,
    ExpiryPricingResult,
    PricingContext,
    PricingRequest,
    PricingResponse,
    StrikeRow,
)
from mc_pricer.bounded_path_cache import BoundedPathCache
from mc_pricer.engine import (
    _finite_value,
    _validate_market_inputs,
    american_cv,
    bs_greeks,
    bs_price,
    build_smile,
    european_mc,
    ewma_vol,
    lsm_values,
    mc_greeks,
    monitoring_steps,
    price_exotics,
    price_expiry,
    rate_at,
    simulate_paths,
    smile_iv,
)
from mc_pricer.market_data import (
    get_dividend_yield,
    get_history,
    get_option_chain,
    get_rate_curve,
    parse_days,
    resolve_symbol,
)

MODEL_NOTES = (
    "IV uses a quoted bid/ask mid when available; Monte Carlo and Black-Scholes "
    "prices agree within simulation error, not by construction. MC Greeks report delta, "
    "gamma, vega (per vol point), and theta (per calendar day); analytical Black-Scholes "
    "additionally reports rho (per 1% rate). USD FRED constant-maturity yields are quoted-yield "
    "proxies, not zero-coupon Treasury rates; INR uses a 3-month interbank proxy. Asian "
    "averages exclude S0; the 90% down-and-out barrier is discretely monitored with no rebate. "
    "American-style market contracts use European Black-Scholes IV inference, which can bias "
    "the fitted volatility."
)


def _collect_warnings(caught: list[warnings.WarningMessage]) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for w in caught:
        msg = str(w.message).strip()
        if msg and msg not in seen:
            seen.add(msg)
            out.append(msg)
    return out


def _enrich_row(row: dict) -> StrikeRow:
    mc_eu = float(row["mc_euro"])
    bs_eu = float(row["bs_euro"])
    diff = round(mc_eu - bs_eu, 4)
    pct_diff = round((mc_eu - bs_eu) / abs(bs_eu) * 100.0, 4) if abs(bs_eu) > 1e-12 else None
    mc_euro_se = float(row.get("mc_euro_se", round(float(row["mc_euro_ci95"]) / 1.96, 4)))
    mc_american_se = float(row.get("mc_american_se", round(float(row["mc_american_ci95"]) / 1.96, 4)))
    return StrikeRow(
        **{k: v for k, v in row.items() if k not in ("mc_euro_se", "mc_american_se")},
        mc_euro_se=mc_euro_se,
        mc_american_se=mc_american_se,
        diff_mc_bs=diff,
        pct_diff_mc_bs=pct_diff,
    )


def _price_expiry_explicit(ctx, chain, days, T, curve, opt, option_type: str, steps_override: int | None) -> dict:
    """Price one expiry using mc_pricer.engine primitives when explicit option_type or steps is given."""
    S0, q, hv = ctx["spot"], ctx["q"], ctx["hist_vol"]
    _validate_market_inputs(S0, 0.0, q, hv, T)
    if T <= 0:
        raise ValueError("Time to maturity must be greater than zero.")
    r = rate_at(curve, T)
    pts = build_smile(chain, S0, r, q, T) if chain else []
    use_chain = len(pts) >= 3
    steps = steps_override if steps_override is not None else monitoring_steps(T)

    if opt.sigma is not None:
        vol_source, sigma_of = "user flat vol", (lambda _: opt.sigma)
    elif use_chain:
        vol_source, sigma_of = "market implied-vol smile", (lambda K: smile_iv(pts, K))
    else:
        vol_source, sigma_of = "EWMA historical", (lambda _: hv)

    if opt.strikes is not None:
        strikes = [_finite_value("Strike price", strike) for strike in opt.strikes]
    elif use_chain:
        near = [p for p in pts if 0.8 <= p["strike"] / S0 <= 1.2] or pts
        near = sorted(near, key=lambda p: abs(p["strike"] - S0))[: opt.nstrikes]
        strikes = sorted(p["strike"] for p in near)
    else:
        moneyness = [1.0] if opt.nstrikes == 1 else np.linspace(0.90, 1.10, opt.nstrikes)
        strikes = [float(S0 * m) for m in moneyness]

    market = {p["strike"]: p for p in pts}
    path_cache = BoundedPathCache()

    def get_cached_paths(vol, seed_val):
        key = (round(float(vol), 12), seed_val)
        return path_cache.get_or_create(
            key,
            lambda: simulate_paths(S0, r, q, vol, T, steps, opt.pairs, seed_val),
            cache=seed_val is not None,
        )

    rows = []
    for K in strikes:
        kind = ("put" if K < S0 else "call") if option_type == "auto" else option_type
        sigma = _finite_value("Volatility", sigma_of(K))
        if sigma <= 0:
            raise ValueError("Pricing volatility must be greater than zero.")
        paths = get_cached_paths(sigma, opt.seed)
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
        rows.append(
            {
                "symbol": ctx["symbol"],
                "expiry": chain["expiry"] if chain else "n/a",
                "days": days,
                "T_years": round(T, 5),
                "spot": round(S0, 4),
                "type": kind,
                "strike": K,
                "mkt_price": round(mk["price"], 4) if (mk and mk["kind"] == kind) else None,
                "mkt_source": mk["source"] if (mk and mk["kind"] == kind) else None,
                "iv": round(sigma, 4),
                "mc_euro": round(mc, 4),
                "mc_euro_se": round(se, 4),
                "mc_euro_ci95": round(1.96 * se, 4),
                "bs_euro": round(bs, 4),
                "mc_american": round(am, 4),
                "mc_american_se": round(am_se, 4),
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
        )

    sigma_atm = sigma_of(S0)
    exotics = price_exotics(S0, r, q, T, get_cached_paths(sigma_atm, opt.seed))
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


def run_pricing_request(req: PricingRequest) -> PricingResponse:
    started = time.perf_counter()

    try:
        days_list = parse_days(req.days or "pick", default="pick")
    except ValueError as exc:
        raise InvalidRequestError(str(exc)) from exc

    if len(days_list) > settings.max_expiries:
        raise InvalidRequestError(
            f"At most {settings.max_expiries} expiries can be priced per request (got {len(days_list)})."
        )

    strike_list = [float(req.strike)] if req.strike is not None else req.strikes
    opt = SimpleNamespace(
        pairs=int(req.pairs),
        nstrikes=int(req.nstrikes),
        sigma=float(req.sigma) if req.sigma is not None else None,
        strikes=strike_list,
        seed=int(req.seed) if req.seed is not None else None,
    )

    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always", RuntimeWarning)
        try:
            raw_sym = req.symbol.strip()
            if " " in raw_sym:
                hist = get_history(resolve_symbol(raw_sym))
            else:
                try:
                    hist = get_history(raw_sym.upper())
                except ValueError as direct_err:
                    resolved = resolve_symbol(raw_sym)
                    if resolved.upper() == raw_sym.upper():
                        raise direct_err
                    hist = get_history(resolved)
        except ValueError as exc:
            if req.spot is not None and req.sigma is not None:
                inferred_currency = "INR" if req.symbol.endswith((".NS", ".BO")) else "USD"
                hist = {
                    "symbol": req.symbol,
                    "currency": inferred_currency,
                    "close": np.full(30, float(req.spot), dtype=float),
                    "spot": float(req.spot),
                    "spot_source": "user spot override (market history unavailable)",
                    "close_source": "user volatility override",
                }
                warnings.warn(
                    f"{req.symbol}: market history unavailable; using user spot/vol overrides.",
                    RuntimeWarning,
                    stacklevel=2,
                )
            else:
                raise SymbolNotFoundError(str(exc)) from exc
        except Exception as exc:
            raise MarketDataError(f"Market history unavailable for '{req.symbol}'.") from exc

        resolved_sym = hist["symbol"]
        S0 = float(req.spot) if req.spot is not None else float(hist["spot"])
        spot_source = "user override" if req.spot is not None else hist["spot_source"]
        cur = hist["currency"]
        ticker = yf.Ticker(resolved_sym)

        if req.q is not None:
            q = _finite_value("Dividend-yield override", req.q)
            q_source = "user override"
        else:
            try:
                q = float(get_dividend_yield(resolved_sym, S0, ticker=ticker))
                q_source = "Yahoo trailing-12-month dividends / spot (continuous-yield proxy)"
            except ValueError:
                q = 0.0
                q_source = "Fallback zero dividend yield (Yahoo dividend history unavailable)"
                warnings.warn(
                    f"{resolved_sym}: Yahoo dividend history unavailable; assuming 0.00% dividend yield.",
                    RuntimeWarning,
                    stacklevel=2,
                )

        if req.r is not None:
            risk_free = _finite_value("Risk-free-rate override", req.r)
            curve = {"points": [(1.0, risk_free)], "source": "user override"}
        else:
            try:
                curve = get_rate_curve(cur)
            except ValueError as exc:
                raise InvalidRequestError(str(exc)) from exc

        hist_vol = (
            float(req.sigma)
            if (req.spot is not None and req.sigma is not None and np.ptp(hist["close"]) == 0)
            else float(ewma_vol(hist["close"]))
        )
        ctx = {
            "symbol": hist["symbol"],
            "currency": cur,
            "spot": S0,
            "q": q,
            "spot_source": spot_source,
            "close_source": hist["close_source"],
            "q_source": q_source,
            "hist_vol": hist_vol,
            "curve_source": curve["source"],
        }

        available_expiries = None
        if req.use_market_chain:
            try:
                available_expiries = ticker.options or ()
            except Exception:
                available_expiries = None

        raw_results = []
        seen = set()
        for target in days_list:
            chain = (
                get_option_chain(
                    resolved_sym, target, cur, ticker=ticker, available_expiries=available_expiries
                )
                if req.use_market_chain
                else None
            )
            key = chain["expiry"] if chain else ("grid", target)
            if key in seen:
                continue
            seen.add(key)
            days = int(chain["days"] if chain else target)
            T = float(chain["T"] if chain else target / 365.0)
            try:
                if req.option_type == "auto" and req.steps is None:
                    res = price_expiry(ctx, chain, days, T, curve, opt)
                else:
                    res = _price_expiry_explicit(
                        ctx, chain, days, T, curve, opt, req.option_type, req.steps
                    )
                raw_results.append(res)
            except ValueError as exc:
                raise InvalidRequestError(f"Expiry {days}d failed: {exc}") from exc

    if not raw_results:
        raise MarketDataError(f"No expiries could be priced for '{resolved_sym}'.")

    formatted_results = []
    for res in raw_results:
        m = res["meta"]
        exotics = [
            ExoticPrice(
                name=str(name),
                price=round(float(price), 4),
                se=round(float(se), 4),
                ci95=round(1.96 * float(se), 4),
            )
            for name, (price, se) in res["exotics"].items()
        ]
        formatted_results.append(
            ExpiryPricingResult(
                meta=ExpiryMeta(
                    expiry=str(m["expiry"]),
                    days=int(m["days"]),
                    T=float(m["T"]),
                    r=float(m["r"]),
                    steps=int(m["steps"]),
                    vol_source=str(m["vol_source"]),
                    sigma_atm=float(m["sigma_atm"]),
                    n_quotes=int(m["n_quotes"]),
                    model_only=bool(m["model_only"]),
                    paths=int(m["paths"]),
                ),
                rows=[_enrich_row(r) for r in res["rows"]],
                exotics=exotics,
            )
        )

    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
    return PricingResponse(
        context=PricingContext(
            symbol=ctx["symbol"],
            currency=ctx["currency"],
            spot=round(float(ctx["spot"]), 4),
            q=round(float(ctx["q"]), 6),
            spot_source=ctx["spot_source"],
            is_live_quote="regular-market quote" in ctx["spot_source"].lower(),
            close_source=ctx["close_source"],
            q_source=ctx["q_source"],
            hist_vol=round(float(ctx["hist_vol"]), 6),
            curve_source=ctx["curve_source"],
        ),
        results=formatted_results,
        warnings=_collect_warnings(caught),
        execution_time_ms=elapsed_ms,
        retrieved_at=datetime.now(timezone.utc).isoformat(),
        engine_version=settings.engine_version,
        notes=MODEL_NOTES,
    )
