"""Statistical validation suite service executing all 8 quantitative checks cleanly."""

import math
import time

from backend.app.schemas.validation import (
    CheckStatus,
    ValidationCheckItem,
    ValidationConvergenceRow,
    ValidationCoverageSummary,
    ValidationGreekRow,
    ValidationRequest,
    ValidationResponse,
)
from mc_pricer.engine import bs_greeks, bs_price, european_mc, mc_greeks, simulate_paths


def _pct_err(estimate: float, benchmark: float) -> float | None:
    err = abs(estimate - benchmark)
    if abs(benchmark) > 1e-12:
        return err / abs(benchmark) * 100.0
    return 0.0 if err <= 1e-12 else None


def _fmt_pct(value: float | None, decimals: int = 3) -> str:
    return f"{value:.{decimals}f}%" if value is not None else "n/a"


def _fmt_z(mc: float, bs: float, se: float) -> str:
    diff = abs(mc - bs)
    if se > 1e-15:
        return f"{diff / se:.2f}σ"
    return "0.00σ" if diff <= 1e-12 else "∞"


def _euro_stats(paths, S0: float, K: float, r: float, q: float, T: float, kind: str) -> tuple[float, float, float]:
    price, se, _values, _delta = european_mc(paths, S0, K, r, q, T, kind)
    return float(price), float(se), 1.96 * float(se)


def run_validation_suite(req: ValidationRequest) -> ValidationResponse:
    t0 = time.perf_counter()
    S0, K, r, q, sigma, T = req.S0, req.K, req.r, req.q, req.sigma, req.T
    pairs, seed = req.pairs, req.seed
    checks: list[ValidationCheckItem] = []

    paths = simulate_paths(S0, r, q, sigma, T, steps=1, n_pairs=pairs, seed=seed)
    call_mc, call_se, call_ci = _euro_stats(paths, S0, K, r, q, T, "call")
    put_mc, put_se, put_ci = _euro_stats(paths, S0, K, r, q, T, "put")
    call_bs = float(bs_price(S0, K, r, q, sigma, T, "call"))
    put_bs = float(bs_price(S0, K, r, q, sigma, T, "put"))

    # 1. MC vs BS prices
    err_c = _pct_err(call_mc, call_bs)
    err_p = _pct_err(put_mc, put_bs)
    finite_price_errs = [e for e in (err_c, err_p) if e is not None]
    max_price_err = max(finite_price_errs) if finite_price_errs else None
    max_abs_err = max(abs(call_mc - call_bs), abs(put_mc - put_bs))
    s1: CheckStatus = (
        "PASS"
        if (max_price_err is not None and max_price_err < 2.0) or max_abs_err <= 1e-4
        else "WARNING"
    )
    checks.append(
        ValidationCheckItem(
            id="mc_vs_bs",
            title="1. MC vs. Black-Scholes Prices",
            status=s1,
            metric_label="Max Rel Error",
            metric_value=_fmt_pct(max_price_err, 4),
            threshold="< 2.00%",
            detail=(
                f"Call MC={call_mc:.4f} vs BS={call_bs:.4f} ({_fmt_pct(err_c)}); "
                f"Put MC={put_mc:.4f} vs BS={put_bs:.4f} ({_fmt_pct(err_p)})"
            ),
        )
    )

    # 2. Convergence ladder
    ladder = sorted({n for n in (250, 500, 1000, 2500, 5000, pairs) if n <= pairs})
    convergence: list[ValidationConvergenceRow] = []
    for n_pairs in ladder:
        p_n = simulate_paths(S0, r, q, sigma, T, steps=1, n_pairs=n_pairs, seed=seed)
        c_m, c_s, _ = _euro_stats(p_n, S0, K, r, q, T, "call")
        p_m, p_s, _ = _euro_stats(p_n, S0, K, r, q, T, "put")
        convergence.append(
            ValidationConvergenceRow(
                pairs=n_pairs,
                paths=2 * n_pairs,
                call_mc=c_m,
                call_bs=call_bs,
                call_pct_error=_pct_err(c_m, call_bs),
                call_se=c_s,
                put_mc=p_m,
                put_bs=put_bs,
                put_pct_error=_pct_err(p_m, put_bs),
                put_se=p_s,
            )
        )
    se_shrank = convergence[-1].call_se <= convergence[0].call_se and convergence[-1].put_se <= convergence[0].put_se
    last_errs = [e for e in (convergence[-1].call_pct_error, convergence[-1].put_pct_error) if e is not None]
    last_err_ok = (max(last_errs) < 1.0) if last_errs else (max_abs_err <= 1e-4)
    s2: CheckStatus = "PASS" if se_shrank and last_err_ok else "WARNING"
    checks.append(
        ValidationCheckItem(
            id="convergence",
            title="2. O(1/√N) Standard Error Convergence",
            status=s2,
            metric_label="Final Call / Put SE",
            metric_value=f"{convergence[-1].call_se:.4f} / {convergence[-1].put_se:.4f}",
            threshold="Monotonic SE reduction",
            detail=f"From N={ladder[0]} pairs (SE {convergence[0].call_se:.4f}) to N={ladder[-1]} pairs (SE {convergence[-1].call_se:.4f}).",
        )
    )

    # 3. 95% Confidence Interval Containment
    c_in = (call_mc - call_ci) <= call_bs <= (call_mc + call_ci)
    p_in = (put_mc - put_ci) <= put_bs <= (put_mc + put_ci)
    s3: CheckStatus = "PASS" if (c_in and p_in) else "WARNING"
    checks.append(
        ValidationCheckItem(
            id="ci_containment",
            title="3. Analytical BS Inside 95% CI",
            status=s3,
            metric_label="Call / Put In CI",
            metric_value=f"{'Yes' if c_in else 'No'} / {'Yes' if p_in else 'No'}",
            threshold="Both within ±1.96 SE",
            detail=f"Call z={_fmt_z(call_mc, call_bs, call_se)}; Put z={_fmt_z(put_mc, put_bs, put_se)}.",
        )
    )

    # 4. Put-Call Parity
    lhs = call_mc - put_mc
    rhs = S0 * math.exp(-q * T) - K * math.exp(-r * T)
    parity_diff = abs(lhs - rhs)
    parity_se = math.sqrt(call_se**2 + put_se**2)
    s4: CheckStatus = "PASS" if parity_diff <= max(2.58 * parity_se, 1e-6) else "WARNING"
    checks.append(
        ValidationCheckItem(
            id="put_call_parity",
            title="4. Put-Call Parity Verification",
            status=s4,
            metric_label="Parity Discrepancy",
            metric_value=f"{parity_diff:.5f}",
            threshold=f"≤ 2.58 SE ({2.58 * parity_se:.5f})",
            detail=f"MC (C − P) = {lhs:.4f} vs Forward Parity = {rhs:.4f}.",
        )
    )

    # 5. No-Arbitrage Bounds
    disc_S = S0 * math.exp(-q * T)
    disc_K = K * math.exp(-r * T)
    c_lower = max(0.0, disc_S - disc_K)
    p_lower = max(0.0, disc_K - disc_S)
    bounds_ok = (c_lower - 1e-6 <= call_mc <= disc_S + 1e-6) and (p_lower - 1e-6 <= put_mc <= disc_K + 1e-6)
    s5: CheckStatus = "PASS" if bounds_ok else "FAIL"
    checks.append(
        ValidationCheckItem(
            id="no_arbitrage",
            title="5. No-Arbitrage Price Bounds",
            status=s5,
            metric_label="Bounds Check",
            metric_value="Satisfied" if bounds_ok else "Violated",
            threshold="Lower ≤ MC ≤ Upper",
            detail=f"Call ∈ [{c_lower:.2f}, {disc_S:.2f}]; Put ∈ [{p_lower:.2f}, {disc_K:.2f}].",
        )
    )

    # 6. Multi-Scenario Sweep
    scenarios = [
        ("ATM Base", S0, K, sigma, T),
        ("ITM Call", S0 * 1.15, K, sigma, T),
        ("OTM Call", S0 * 0.85, K, sigma, T),
        ("High Vol (40%)", S0, K, 0.40, T),
        ("Short Maturity (30d)", S0, K, sigma, 30.0 / 365.0),
    ]
    finite_scen_errs: list[float] = []
    scen_failures = 0
    for idx, (_name, sc_s, sc_k, sc_sig, sc_t) in enumerate(scenarios):
        sc_paths = simulate_paths(sc_s, r, q, sc_sig, sc_t, steps=1, n_pairs=min(pairs, 5000), seed=seed + idx + 10)
        sc_mc, _, _ = _euro_stats(sc_paths, sc_s, sc_k, r, q, sc_t, "call")
        sc_bs = float(bs_price(sc_s, sc_k, r, q, sc_sig, sc_t, "call"))
        rel = _pct_err(sc_mc, sc_bs)
        if rel is not None:
            finite_scen_errs.append(rel)
        if (rel is None or rel > 3.0) and abs(sc_mc - sc_bs) > 0.05:
            scen_failures += 1
    worst_scen_err = max(finite_scen_errs) if finite_scen_errs else None
    s6: CheckStatus = "PASS" if scen_failures == 0 else ("WARNING" if scen_failures == 1 else "FAIL")
    checks.append(
        ValidationCheckItem(
            id="multi_scenario",
            title="6. Multi-Scenario Moneyness & Vol Matrix",
            status=s6,
            metric_label="Max Scenario Error",
            metric_value=_fmt_pct(worst_scen_err),
            threshold="All regimes < 3% or $0.05",
            detail=f"Evaluated 5 market regimes (ATM, ITM, OTM, High Vol, 30d) with {scen_failures} outlier(s).",
        )
    )

    # 7. Empirical 95% CI Coverage
    cov_pairs = min(pairs, 2500)
    call_hits = 0
    put_hits = 0
    for t_idx in range(req.coverage_trials):
        t_paths = simulate_paths(S0, r, q, sigma, T, steps=1, n_pairs=cov_pairs, seed=seed + 1000 + t_idx)
        cm, _, cci = _euro_stats(t_paths, S0, K, r, q, T, "call")
        pm, _, pci = _euro_stats(t_paths, S0, K, r, q, T, "put")
        if abs(cm - call_bs) <= cci:
            call_hits += 1
        if abs(pm - put_bs) <= pci:
            put_hits += 1
    call_cov = call_hits / req.coverage_trials * 100.0
    put_cov = put_hits / req.coverage_trials * 100.0
    cov_ok = call_cov >= 80.0 and put_cov >= 80.0
    s7: CheckStatus = "PASS" if cov_ok else "WARNING"
    checks.append(
        ValidationCheckItem(
            id="empirical_coverage",
            title="7. Empirical 95% Confidence Interval Coverage",
            status=s7,
            metric_label="Call / Put Coverage",
            metric_value=f"{call_cov:.1f}% / {put_cov:.1f}%",
            threshold="Nominal ~95% (≥ 80% over finite sample)",
            detail=f"Across {req.coverage_trials} independent seeds ({cov_pairs:,} pairs/trial).",
        )
    )

    # 8. Greeks Agreement
    g_bs = bs_greeks(S0, K, r, q, sigma, T, "call")
    g_mc = mc_greeks(paths, S0, K, r, q, sigma, T, "call")
    greek_rows: list[ValidationGreekRow] = []
    worst_greek_ok = True
    for g_name, tol in (("delta", 0.02), ("gamma", 0.01), ("vega", 0.03), ("theta", 0.03)):
        mc_val = float(g_mc[g_name])
        bs_val = float(g_bs[g_name])
        diff = abs(mc_val - bs_val)
        rel = _pct_err(mc_val, bs_val)
        g_stat: CheckStatus = "PASS" if (diff <= tol or (rel is not None and rel <= 5.0)) else "WARNING"
        if g_stat != "PASS":
            worst_greek_ok = False
        greek_rows.append(
            ValidationGreekRow(
                greek=g_name.capitalize(),
                mc_value=mc_val,
                bs_value=bs_val,
                abs_diff=diff,
                rel_diff_pct=rel,
                status=g_stat,
            )
        )
    s8: CheckStatus = "PASS" if worst_greek_ok else "WARNING"
    checks.append(
        ValidationCheckItem(
            id="greeks_agreement",
            title="8. Pathwise/CRN Greeks vs. Analytical BSM",
            status=s8,
            metric_label="Delta Abs Diff",
            metric_value=f"{greek_rows[0].abs_diff:.5f}",
            threshold="Within tolerance across Δ/Γ/ν/Θ",
            detail="Verifies pathwise Delta & CRN finite-difference Gamma, Vega, and Theta against exact BSM.",
        )
    )

    pass_count = sum(1 for c in checks if c.status == "PASS")
    warn_count = sum(1 for c in checks if c.status == "WARNING")
    fail_count = sum(1 for c in checks if c.status == "FAIL")
    overall: CheckStatus = "FAIL" if fail_count > 0 else ("WARNING" if warn_count > 0 else "PASS")

    return ValidationResponse(
        overall_status=overall,
        pass_count=pass_count,
        warning_count=warn_count,
        fail_count=fail_count,
        checks=checks,
        convergence=convergence,
        greeks=greek_rows,
        coverage=ValidationCoverageSummary(
            trials=req.coverage_trials,
            pairs_per_trial=cov_pairs,
            call_coverage_pct=round(call_cov, 1),
            put_coverage_pct=round(put_cov, 1),
            nominal_pct=95.0,
            passed=cov_ok,
        ),
        execution_time_ms=round((time.perf_counter() - t0) * 1000.0, 2),
    )
