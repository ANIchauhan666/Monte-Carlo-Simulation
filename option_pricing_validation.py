"""
Statistical validation suite for the Monte Carlo option pricer.

Imports the pricing engine, market data helpers, plotting, and CLI pipeline from
monte_carlo_option_pricer.py and verifies Monte Carlo prices and Greeks against
analytical Black-Scholes benchmarks, put-call parity, no-arbitrage bounds,
convergence stability, and empirical 95% confidence-interval coverage.

Usage:
  python option_pricing_validation.py --validate
  python option_pricing_validation.py AAPL --days 45 --no-show
"""

import math
import os

import numpy as np

from monte_carlo_option_pricer import (
    _prepare_matplotlib,
    bs_greeks,
    bs_price,
    cv_estimate,
    european_mc,
    main as pricer_main,
    mc_greeks,
    simulate_paths,
)


def _percentage_error(estimate, benchmark):
    error = abs(estimate - benchmark)
    if benchmark != 0:
        return error / abs(benchmark) * 100
    return 0.0 if error == 0 else math.inf


def validate_european_prices(S0=100, K=100, r=0.05, q=0.02, sigma=0.20, T=1.0, pairs=25000, seed=42):
    """
    Compare Monte Carlo European option prices against analytical Black-Scholes prices.
    Uses identical parameters for both methods to validate the Monte Carlo implementation.

    Returns a dictionary with MC prices, BS prices, absolute errors, and percentage errors.
    """
    print("\n" + "=" * 80)
    print("VALIDATION: Monte Carlo vs Black-Scholes European Option Prices")
    print("=" * 80)
    print("\nParameters:")
    print(f"  Stock Price (S0):     {S0:.2f}")
    print(f"  Strike Price (K):     {K:.2f}")
    print(f"  Risk-free Rate (r):   {r:.4f} ({r*100:.2f}%)")
    print(f"  Dividend Yield (q):   {q:.4f} ({q*100:.2f}%)")
    print(f"  Volatility (σ):       {sigma:.4f} ({sigma*100:.2f}%)")
    print(f"  Time to Maturity (T): {T:.4f} years")
    print(f"  Simulation Pairs:     {pairs:,}")
    print(f"  Random Seed:          {seed}")

    bs_call = bs_price(S0, K, r, q, sigma, T, "call")
    bs_put = bs_price(S0, K, r, q, sigma, T, "put")

    # European options depend strictly on terminal price S_T; 1 exact log-step is distributionally identical
    paths = simulate_paths(S0, r, q, sigma, T, 1, pairs, seed)

    mc_call, se_call, _, _ = european_mc(paths, S0, K, r, q, T, "call")
    mc_put, se_put, _, _ = european_mc(paths, S0, K, r, q, T, "put")

    abs_error_call = abs(mc_call - bs_call)
    abs_error_put = abs(mc_put - bs_put)
    pct_error_call = _percentage_error(mc_call, bs_call)
    pct_error_put = _percentage_error(mc_put, bs_put)

    print("\n" + "-" * 80)
    print(f"{'Option Type':<15} {'Monte Carlo':>15} {'Black-Scholes':>15} {'Abs Error':>12} {'% Error':>10}")
    print("-" * 80)
    print(f"{'Call':<15} {mc_call:>15.4f} {bs_call:>15.4f} {abs_error_call:>12.4f} {pct_error_call:>9.3f}%")
    print(f"{'Put':<15} {mc_put:>15.4f} {bs_put:>15.4f} {abs_error_put:>12.4f} {pct_error_put:>9.3f}%")
    print("-" * 80)

    print("\nStandard Errors:")
    print(f"  Call: {se_call:.4f}  |  95% CI: [{mc_call - 1.96*se_call:.4f}, {mc_call + 1.96*se_call:.4f}]")
    print(f"  Put:  {se_put:.4f}  |  95% CI: [{mc_put - 1.96*se_put:.4f}, {mc_put + 1.96*se_put:.4f}]")

    print("\nValidation:")
    if pct_error_call < 2.0 and pct_error_put < 2.0:
        print("  ✓ PASS: Monte Carlo prices are within 2% of Black-Scholes analytical prices")
    else:
        print("  ⚠ WARNING: Monte Carlo prices deviate more than 2% from Black-Scholes")
        print("    Consider increasing the number of simulation pairs")

    return {
        "mc_call": mc_call,
        "bs_call": bs_call,
        "abs_error_call": abs_error_call,
        "pct_error_call": pct_error_call,
        "mc_put": mc_put,
        "bs_put": bs_put,
        "abs_error_put": abs_error_put,
        "pct_error_put": pct_error_put,
        "se_call": se_call,
        "se_put": se_put,
    }


def convergence_analysis(S0=100, K=100, r=0.05, q=0.02, sigma=0.20, T=1.0, seed=42, output_dir="charts"):
    """
    Analyze Monte Carlo convergence by testing different simulation counts.
    Generates plots showing how MC prices converge to Black-Scholes prices as simulations increase.
    """
    print("\n" + "=" * 80)
    print("CONVERGENCE ANALYSIS: Monte Carlo Price Stability")
    print("=" * 80)

    sim_counts = [1000, 5000, 10000, 25000, 50000]

    bs_call = bs_price(S0, K, r, q, sigma, T, "call")
    bs_put = bs_price(S0, K, r, q, sigma, T, "put")

    print("\nBlack-Scholes Benchmark Prices:")
    print(f"  Call: {bs_call:.4f}")
    print(f"  Put:  {bs_put:.4f}")

    results = []

    print(
        f"\n{'Sim Pairs':<12} {'MC Call':>12} {'Call SE':>10} {'Call %Err':>12} "
        f"{'MC Put':>12} {'Put SE':>10} {'Put %Err':>12}"
    )
    print("-" * 90)

    for pairs in sim_counts:
        paths = simulate_paths(S0, r, q, sigma, T, 1, pairs, seed)

        mc_call, se_call, _, _ = european_mc(paths, S0, K, r, q, T, "call")
        mc_put, se_put, _, _ = european_mc(paths, S0, K, r, q, T, "put")

        pct_err_call = abs(mc_call - bs_call) / bs_call * 100 if bs_call > 0 else 0.0
        pct_err_put = abs(mc_put - bs_put) / bs_put * 100 if bs_put > 0 else 0.0

        results.append(
            {
                "pairs": pairs,
                "mc_call": mc_call,
                "se_call": se_call,
                "pct_err_call": pct_err_call,
                "mc_put": mc_put,
                "se_put": se_put,
                "pct_err_put": pct_err_put,
            }
        )

        print(
            f"{pairs:<12,} {mc_call:>12.4f} {se_call:>10.4f} {pct_err_call:>11.3f}% "
            f"{mc_put:>12.4f} {se_put:>10.4f} {pct_err_put:>11.3f}%"
        )

    print("-" * 90)

    try:
        plt, can_show = _prepare_matplotlib(True)
        os.makedirs(output_dir, exist_ok=True)

        fig, axes = plt.subplots(1, 2, figsize=(14, 5))

        pairs_list = [r["pairs"] for r in results]
        mc_calls = [r["mc_call"] for r in results]
        mc_puts = [r["mc_put"] for r in results]
        se_calls = [r["se_call"] for r in results]
        se_puts = [r["se_put"] for r in results]

        axes[0].errorbar(
            pairs_list,
            mc_calls,
            yerr=[1.96 * se for se in se_calls],
            marker="o",
            capsize=5,
            linewidth=2,
            markersize=8,
            label="Monte Carlo Call (95% CI)",
        )
        axes[0].axhline(
            bs_call, color="red", linestyle="--", linewidth=2, label=f"Black-Scholes Call ({bs_call:.4f})"
        )
        axes[0].set_xlabel("Number of Simulation Pairs", fontsize=11)
        axes[0].set_ylabel("Call Option Price", fontsize=11)
        axes[0].set_title("Call Option Price Convergence", fontsize=13, fontweight="bold")
        axes[0].legend(fontsize=9)
        axes[0].grid(True, alpha=0.3)
        axes[0].set_xscale("log")

        axes[1].errorbar(
            pairs_list,
            mc_puts,
            yerr=[1.96 * se for se in se_puts],
            marker="s",
            capsize=5,
            linewidth=2,
            markersize=8,
            color="green",
            label="Monte Carlo Put (95% CI)",
        )
        axes[1].axhline(
            bs_put, color="red", linestyle="--", linewidth=2, label=f"Black-Scholes Put ({bs_put:.4f})"
        )
        axes[1].set_xlabel("Number of Simulation Pairs", fontsize=11)
        axes[1].set_ylabel("Put Option Price", fontsize=11)
        axes[1].set_title("Put Option Price Convergence", fontsize=13, fontweight="bold")
        axes[1].legend(fontsize=9)
        axes[1].grid(True, alpha=0.3)
        axes[1].set_xscale("log")

        fig.suptitle(
            f"Monte Carlo Convergence Analysis\nS₀={S0}, K={K}, r={r}, σ={sigma}, T={T}y",
            fontsize=14,
            fontweight="bold",
            y=1.02,
        )
        fig.tight_layout()

        path = os.path.join(output_dir, "convergence_analysis.png")
        fig.savefig(path, dpi=160, bbox_inches="tight")
        print(f"\n✓ Convergence plot saved: {path}")

        if can_show:
            plt.show()
        plt.close("all")

    except Exception as error:
        print(f"\n⚠ Chart generation skipped: {error}")

    return results


def confidence_interval_analysis(S0=100, K=100, r=0.05, q=0.02, sigma=0.20, T=1.0, pairs=25000, seed=42):
    """
    Calculate and display 95% confidence intervals for Monte Carlo option prices.
    Demonstrates the statistical reliability of the Monte Carlo estimates.
    """
    print("\n" + "=" * 80)
    print("95% CONFIDENCE INTERVAL ANALYSIS")
    print("=" * 80)
    print(f"\nParameters: S₀={S0}, K={K}, r={r}, σ={sigma}, T={T}y, Pairs={pairs:,}")

    bs_call = bs_price(S0, K, r, q, sigma, T, "call")
    bs_put = bs_price(S0, K, r, q, sigma, T, "put")

    paths = simulate_paths(S0, r, q, sigma, T, 1, pairs, seed)

    mc_call, se_call, _, _ = european_mc(paths, S0, K, r, q, T, "call")
    mc_put, se_put, _, _ = european_mc(paths, S0, K, r, q, T, "put")

    ci_call_lower = mc_call - 1.96 * se_call
    ci_call_upper = mc_call + 1.96 * se_call
    ci_put_lower = mc_put - 1.96 * se_put
    ci_put_upper = mc_put + 1.96 * se_put

    bs_in_ci_call = ci_call_lower <= bs_call <= ci_call_upper
    bs_in_ci_put = ci_put_lower <= bs_put <= ci_put_upper

    print("\n" + "-" * 80)
    print("CALL OPTION")
    print("-" * 80)
    print(f"  Monte Carlo Price:       {mc_call:.6f}")
    print(f"  Standard Error:          {se_call:.6f}")
    print(f"  95% Confidence Interval: [{ci_call_lower:.6f}, {ci_call_upper:.6f}]")
    print(f"  Interval Width:          {ci_call_upper - ci_call_lower:.6f}")
    print(f"  Black-Scholes Price:     {bs_call:.6f}")
    print(f"  BS in 95% CI?            {'✓ YES' if bs_in_ci_call else '✗ NO'}")

    print("\n" + "-" * 80)
    print("PUT OPTION")
    print("-" * 80)
    print(f"  Monte Carlo Price:       {mc_put:.6f}")
    print(f"  Standard Error:          {se_put:.6f}")
    print(f"  95% Confidence Interval: [{ci_put_lower:.6f}, {ci_put_upper:.6f}]")
    print(f"  Interval Width:          {ci_put_upper - ci_put_lower:.6f}")
    print(f"  Black-Scholes Price:     {bs_put:.6f}")
    print(f"  BS in 95% CI?            {'✓ YES' if bs_in_ci_put else '✗ NO'}")

    print("\n" + "-" * 80)
    print("INTERPRETATION")
    print("-" * 80)
    if bs_in_ci_call and bs_in_ci_put:
        print("  ✓ Both Black-Scholes prices fall within the 95% confidence intervals.")
        print("    This confirms the Monte Carlo implementation is statistically consistent")
        print("    with the analytical Black-Scholes model.")
    else:
        print("  ⚠ One or more Black-Scholes prices fall outside the 95% confidence intervals.")
        print("    This may indicate:")
        print("    - Insufficient simulation pairs (increase for narrower intervals)")
        print("    - Random seed effects (try different seeds)")
        print("    - Implementation issues (review the Monte Carlo engine)")

    print("\n  Note: The 95% confidence interval means that if we repeated the Monte Carlo")
    print("  simulation many times, approximately 95% of the calculated intervals would")
    print("  contain the true option price.")

    return {
        "call": {
            "price": mc_call,
            "se": se_call,
            "ci_lower": ci_call_lower,
            "ci_upper": ci_call_upper,
            "bs_price": bs_call,
            "bs_in_ci": bs_in_ci_call,
        },
        "put": {
            "price": mc_put,
            "se": se_put,
            "ci_lower": ci_put_lower,
            "ci_upper": ci_put_upper,
            "bs_price": bs_put,
            "bs_in_ci": bs_in_ci_put,
        },
    }


def put_call_parity_validation(S0=100, K=100, r=0.05, q=0.02, sigma=0.20, T=1.0, pairs=25000, seed=42):
    """
    Validate put-call parity for European options with continuous dividend yield.

    Put-Call Parity Formula: C - P = S0 × exp(-q × T) - K × exp(-r × T)

    This test verifies that the Monte Carlo prices satisfy the no-arbitrage relationship
    between call and put options with the same strike and maturity.
    """
    print("\n" + "=" * 80)
    print("PUT-CALL PARITY VALIDATION")
    print("=" * 80)
    print(f"\nParameters: S₀={S0}, K={K}, r={r}, q={q}, σ={sigma}, T={T}y, Pairs={pairs:,}")

    paths = simulate_paths(S0, r, q, sigma, T, 1, pairs, seed)

    mc_call, se_call, values_call, _ = european_mc(paths, S0, K, r, q, T, "call")
    mc_put, se_put, values_put, _ = european_mc(paths, S0, K, r, q, T, "put")

    bs_call = bs_price(S0, K, r, q, sigma, T, "call")
    bs_put = bs_price(S0, K, r, q, sigma, T, "put")

    mc_lhs = mc_call - mc_put
    _, mc_lhs_se = cv_estimate(
        values_call - values_put,
        math.exp(-r * T) * paths[-1],
        S0 * math.exp(-q * T),
    )

    bs_lhs = bs_call - bs_put
    rhs = S0 * math.exp(-q * T) - K * math.exp(-r * T)

    mc_parity_error = abs(mc_lhs - rhs)
    bs_parity_error = abs(bs_lhs - rhs)

    tolerance = max(1.96 * mc_lhs_se, 1e-10)
    print("\n" + "-" * 80)
    print("PUT-CALL PARITY EQUATION: C - P = S₀×e^(-qT) - K×e^(-rT)")
    print("-" * 80)
    print("\n  Left-Hand Side (C - P):")
    print(f"    Monte Carlo:          {mc_lhs:>12.6f}  (SE: {mc_lhs_se:.6f})")
    print(f"    Black-Scholes:        {bs_lhs:>12.6f}")

    print("\n  Right-Hand Side:")
    print(f"    S₀×e^(-qT) - K×e^(-rT) = {rhs:>12.6f}")
    print(f"    where: S₀×e^(-qT) = {S0 * math.exp(-q * T):.6f}")
    print(f"           K×e^(-rT)    = {K * math.exp(-r * T):.6f}")

    print("\n  Parity Error (|LHS - RHS|):")
    print(f"    Monte Carlo:          {mc_parity_error:>12.6f}")
    print(f"    Black-Scholes:        {bs_parity_error:>12.6f}")

    print(f"\n  Tolerance (95% CI):     {tolerance:>12.6f}")

    print("\n" + "-" * 80)
    print("VALIDATION RESULT:")
    print("-" * 80)

    if mc_parity_error <= tolerance:
        print("  ✓ PASS: Monte Carlo put-call parity satisfied within numerical tolerance")
        print(f"    Error ({mc_parity_error:.6f}) <= Tolerance ({tolerance:.6f})")
        status = "PASS"
    elif mc_parity_error < 0.10:
        print("  ⚠ WARNING: Put-call parity error is small but exceeds statistical tolerance")
        print(f"    Error ({mc_parity_error:.6f}) > Tolerance ({tolerance:.6f})")
        print("    Consider increasing simulation pairs for tighter confidence intervals")
        status = "WARNING"
    else:
        print("  ✗ FAIL: Put-call parity violation detected")
        print(f"    Error ({mc_parity_error:.6f}) significantly exceeds tolerance ({tolerance:.6f})")
        print("    Review Monte Carlo implementation for potential bugs")
        status = "FAIL"

    return {
        "mc_call": mc_call,
        "mc_put": mc_put,
        "mc_lhs": mc_lhs,
        "mc_lhs_se": mc_lhs_se,
        "bs_call": bs_call,
        "bs_put": bs_put,
        "bs_lhs": bs_lhs,
        "rhs": rhs,
        "mc_parity_error": mc_parity_error,
        "bs_parity_error": bs_parity_error,
        "tolerance": tolerance,
        "status": status,
    }


def no_arbitrage_bounds_validation(S0=100, K=100, r=0.05, q=0.02, sigma=0.20, T=1.0, pairs=25000, seed=42):
    """
    Validate that Monte Carlo option prices satisfy theoretical no-arbitrage bounds.

    European Call Bounds:
      Lower: max(0, S0 × exp(-q × T) - K × exp(-r × T))
      Upper: S0 × exp(-q × T)

    European Put Bounds:
      Lower: max(0, K × exp(-r × T) - S0 × exp(-q × T))
      Upper: K × exp(-r × T)
    """
    print("\n" + "=" * 80)
    print("NO-ARBITRAGE BOUNDS VALIDATION")
    print("=" * 80)
    print(f"\nParameters: S₀={S0}, K={K}, r={r}, q={q}, σ={sigma}, T={T}y, Pairs={pairs:,}")

    discount_q = math.exp(-q * T)
    discount_r = math.exp(-r * T)

    call_lower = max(0.0, S0 * discount_q - K * discount_r)
    call_upper = S0 * discount_q

    put_lower = max(0.0, K * discount_r - S0 * discount_q)
    put_upper = K * discount_r

    paths = simulate_paths(S0, r, q, sigma, T, 1, pairs, seed)
    mc_call, se_call, _, _ = european_mc(paths, S0, K, r, q, T, "call")
    mc_put, se_put, _, _ = european_mc(paths, S0, K, r, q, T, "put")

    bs_call = bs_price(S0, K, r, q, sigma, T, "call")
    bs_put = bs_price(S0, K, r, q, sigma, T, "put")

    call_tolerance = 1.96 * se_call
    put_tolerance = 1.96 * se_put

    print("\n" + "-" * 80)
    print("EUROPEAN CALL OPTION BOUNDS")
    print("-" * 80)
    print(f"  Theoretical Lower Bound:  {call_lower:>12.6f}")
    print(f"  Theoretical Upper Bound:  {call_upper:>12.6f}")
    print(f"\n  Monte Carlo Price:        {mc_call:>12.6f}  (±{call_tolerance:.6f} at 95% CI)")
    print(f"  Black-Scholes Price:      {bs_call:>12.6f}")

    call_lower_ok = mc_call >= call_lower - call_tolerance
    call_upper_ok = mc_call <= call_upper + call_tolerance
    call_status = "PASS" if (call_lower_ok and call_upper_ok) else "FAIL"

    print(f"\n  Lower Bound Check:        {'✓ PASS' if call_lower_ok else '✗ FAIL'}")
    print(f"  Upper Bound Check:        {'✓ PASS' if call_upper_ok else '✗ FAIL'}")

    print("\n" + "-" * 80)
    print("EUROPEAN PUT OPTION BOUNDS")
    print("-" * 80)
    print(f"  Theoretical Lower Bound:  {put_lower:>12.6f}")
    print(f"  Theoretical Upper Bound:  {put_upper:>12.6f}")
    print(f"\n  Monte Carlo Price:        {mc_put:>12.6f}  (±{put_tolerance:.6f} at 95% CI)")
    print(f"  Black-Scholes Price:      {bs_put:>12.6f}")

    put_lower_ok = mc_put >= put_lower - put_tolerance
    put_upper_ok = mc_put <= put_upper + put_tolerance
    put_status = "PASS" if (put_lower_ok and put_upper_ok) else "FAIL"

    print(f"\n  Lower Bound Check:        {'✓ PASS' if put_lower_ok else '✗ FAIL'}")
    print(f"  Upper Bound Check:        {'✓ PASS' if put_upper_ok else '✗ FAIL'}")

    print("\n" + "-" * 80)
    print("OVERALL VALIDATION RESULT:")
    print("-" * 80)

    if call_status == "PASS" and put_status == "PASS":
        print("  ✓ PASS: All no-arbitrage bounds satisfied")
        overall_status = "PASS"
    else:
        print("  ✗ FAIL: One or more bounds violated")
        overall_status = "FAIL"

    return {
        "call": {
            "price": mc_call,
            "lower": call_lower,
            "upper": call_upper,
            "se": se_call,
            "status": call_status,
        },
        "put": {
            "price": mc_put,
            "lower": put_lower,
            "upper": put_upper,
            "se": se_put,
            "status": put_status,
        },
        "overall_status": overall_status,
    }


def multiple_scenario_validation(base_seed=42, pairs=25000):
    """
    Test Monte Carlo pricing robustness across multiple market scenarios.

    Scenarios:
    1. At-the-money: S0=100, K=100
    2. In-the-money call: S0=120, K=100
    3. Out-of-the-money call: S0=80, K=100
    4. Low volatility: σ=0.10
    5. High volatility: σ=0.40
    6. Short maturity: T=0.25
    7. Long maturity: T=2.0
    """
    print("\n" + "=" * 80)
    print("MULTIPLE SCENARIO VALIDATION")
    print("=" * 80)
    print(f"\nTesting 7 market scenarios with {pairs:,} simulation pairs each")

    base_params = {"S0": 100, "K": 100, "r": 0.05, "q": 0.02, "sigma": 0.20, "T": 1.0}

    scenarios = [
        ("1. ATM Option", {"S0": 100, "K": 100}),
        ("2. ITM Call", {"S0": 120, "K": 100}),
        ("3. OTM Call", {"S0": 80, "K": 100}),
        ("4. Low Vol", {"sigma": 0.10}),
        ("5. High Vol", {"sigma": 0.40}),
        ("6. Short Maturity", {"T": 0.25}),
        ("7. Long Maturity", {"T": 2.0}),
    ]

    results = []

    print("\n" + "-" * 120)
    print(
        f"{'Scenario':<20} {'MC Call':>10} {'BS Call':>10} {'Call Err%':>10} "
        f"{'MC Put':>10} {'BS Put':>10} {'Put Err%':>10} {'Status':>8}"
    )
    print("-" * 120)

    for scenario_name, overrides in scenarios:
        params = base_params.copy()
        params.update(overrides)

        S0, K = params["S0"], params["K"]
        r, q = params["r"], params["q"]
        sigma, T = params["sigma"], params["T"]

        bs_call = bs_price(S0, K, r, q, sigma, T, "call")
        bs_put = bs_price(S0, K, r, q, sigma, T, "put")

        paths = simulate_paths(S0, r, q, sigma, T, 1, pairs, base_seed)
        mc_call, se_call, _, _ = european_mc(paths, S0, K, r, q, T, "call")
        mc_put, se_put, _, _ = european_mc(paths, S0, K, r, q, T, "put")

        call_err_pct = _percentage_error(mc_call, bs_call)
        put_err_pct = _percentage_error(mc_put, bs_put)

        call_in_ci = abs(mc_call - bs_call) <= 1.96 * se_call
        put_in_ci = abs(mc_put - bs_put) <= 1.96 * se_put

        if call_in_ci and put_in_ci:
            status = "✓ PASS"
        elif call_err_pct < 5.0 and put_err_pct < 5.0:
            status = "⚠ WARN"
        else:
            status = "✗ FAIL"

        results.append(
            {
                "scenario": scenario_name,
                "params": params,
                "mc_call": mc_call,
                "bs_call": bs_call,
                "call_err_pct": call_err_pct,
                "mc_put": mc_put,
                "bs_put": bs_put,
                "put_err_pct": put_err_pct,
                "se_call": se_call,
                "se_put": se_put,
                "call_in_ci": call_in_ci,
                "put_in_ci": put_in_ci,
                "status": status,
            }
        )

        print(
            f"{scenario_name:<20} {mc_call:>10.4f} {bs_call:>10.4f} {call_err_pct:>9.3f}% "
            f"{mc_put:>10.4f} {bs_put:>10.4f} {put_err_pct:>9.3f}% {status:>8}"
        )

    print("-" * 120)

    pass_count = sum(1 for r in results if "PASS" in r["status"])
    warn_count = sum(1 for r in results if "WARN" in r["status"])
    fail_count = sum(1 for r in results if "FAIL" in r["status"])

    print(f"\nSummary: {pass_count} PASS, {warn_count} WARNING, {fail_count} FAIL")

    if fail_count == 0:
        print("✓ All scenarios produce statistically reasonable results")
    else:
        print(f"⚠ {fail_count} scenario(s) require investigation")

    return results


def empirical_ci_coverage(
    n_experiments=500,
    pairs_per_experiment=10000,
    S0=100,
    K=100,
    r=0.05,
    q=0.02,
    sigma=0.20,
    T=1.0,
    base_seed=42,
    output_dir="charts",
):
    """
    Empirically test whether 95% confidence intervals actually contain the true BS price 95% of the time.

    Runs multiple independent Monte Carlo experiments with different random seeds and checks
    how often the analytical Black-Scholes price falls within the calculated 95% CI.
    """
    print("\n" + "=" * 80)
    print("EMPIRICAL CONFIDENCE INTERVAL COVERAGE TEST")
    print("=" * 80)
    print(f"\nRunning {n_experiments} independent Monte Carlo experiments")
    print(f"Parameters: S₀={S0}, K={K}, r={r}, σ={sigma}, T={T}y")
    print(f"Simulations per experiment: {pairs_per_experiment:,}")

    bs_call = bs_price(S0, K, r, q, sigma, T, "call")
    bs_put = bs_price(S0, K, r, q, sigma, T, "put")

    print("\nTrue Black-Scholes Prices:")
    print(f"  Call: {bs_call:.6f}")
    print(f"  Put:  {bs_put:.6f}")

    call_coverage_count = 0
    put_coverage_count = 0

    call_results = []
    put_results = []

    print(
        f"\n{'Experiment':<12} {'MC Call':>10} {'Call SE':>10} {'Call CI Contains BS?':>20} "
        f"{'MC Put':>10} {'Put SE':>10} {'Put CI Contains BS?':>20}"
    )
    print("-" * 100)

    for exp in range(n_experiments):
        seed = base_seed + exp * 1000

        paths = simulate_paths(S0, r, q, sigma, T, 1, pairs_per_experiment, seed)
        mc_call, se_call, _, _ = european_mc(paths, S0, K, r, q, T, "call")
        mc_put, se_put, _, _ = european_mc(paths, S0, K, r, q, T, "put")

        call_ci_lower = mc_call - 1.96 * se_call
        call_ci_upper = mc_call + 1.96 * se_call
        put_ci_lower = mc_put - 1.96 * se_put
        put_ci_upper = mc_put + 1.96 * se_put

        call_contains = call_ci_lower <= bs_call <= call_ci_upper
        put_contains = put_ci_lower <= bs_put <= put_ci_upper

        if call_contains:
            call_coverage_count += 1
        if put_contains:
            put_coverage_count += 1

        call_results.append({"mc": mc_call, "se": se_call, "contains": call_contains})
        put_results.append({"mc": mc_put, "se": se_put, "contains": put_contains})

        if (exp + 1) % 100 == 0 or exp == 0:
            print(
                f"{exp+1:<12} {mc_call:>10.4f} {se_call:>10.4f} {'✓ YES' if call_contains else '✗ NO':>20} "
                f"{mc_put:>10.4f} {se_put:>10.4f} {'✓ YES' if put_contains else '✗ NO':>20}"
            )

    print("-" * 100)

    call_coverage_pct = (call_coverage_count / n_experiments) * 100
    put_coverage_pct = (put_coverage_count / n_experiments) * 100

    print(f"\n{'='*80}")
    print("EMPIRICAL COVERAGE RESULTS")
    print(f"{'='*80}")
    print(f"\n  Total Experiments:               {n_experiments}")
    print("\n  CALL OPTION:")
    print(f"    Intervals containing BS price: {call_coverage_count}")
    print(f"    Intervals NOT containing BS:   {n_experiments - call_coverage_count}")
    print(f"    Empirical Coverage:            {call_coverage_pct:.2f}%")
    print("    Expected Coverage:             95.00%")
    print(f"    Difference:                    {call_coverage_pct - 95.0:+.2f}%")

    print("\n  PUT OPTION:")
    print(f"    Intervals containing BS price: {put_coverage_count}")
    print(f"    Intervals NOT containing BS:   {n_experiments - put_coverage_count}")
    print(f"    Empirical Coverage:            {put_coverage_pct:.2f}%")
    print("    Expected Coverage:             95.00%")
    print(f"    Difference:                    {put_coverage_pct - 95.0:+.2f}%")

    print(f"\n{'='*80}")
    print("STATISTICAL INTERPRETATION")
    print(f"{'='*80}")

    tolerance = 1.96 * 100 * math.sqrt(0.95 * 0.05 / n_experiments)
    call_status = "PASS" if abs(call_coverage_pct - 95.0) <= tolerance else "WARNING"
    put_status = "PASS" if abs(put_coverage_pct - 95.0) <= tolerance else "WARNING"

    print("\n  Note: Empirical coverage is subject to sampling variation.")
    print(
        f"  With {n_experiments} experiments, the approximate 95% sampling tolerance "
        f"is ±{tolerance:.2f} percentage points around 95%."
    )

    if call_status == "PASS" and put_status == "PASS":
        print("\n  ✓ PASS: Both call and put coverage are within expected range")
        print("    The 95% confidence intervals are statistically valid")
    else:
        print("\n  ⚠ WARNING: Coverage deviates from expected 95% level")
        if call_status != "PASS":
            print(f"    Call coverage ({call_coverage_pct:.2f}%) is outside [{95-tolerance:.2f}%, {95+tolerance:.2f}%]")
        if put_status != "PASS":
            print(f"    Put coverage ({put_coverage_pct:.2f}%) is outside [{95-tolerance:.2f}%, {95+tolerance:.2f}%]")
        print("    Investigate standard error calculation or payoff distribution")

    try:
        plt, can_show = _prepare_matplotlib(True)
        os.makedirs(output_dir, exist_ok=True)

        fig, axes = plt.subplots(1, 2, figsize=(14, 5))

        experiments = np.arange(1, n_experiments + 1)
        call_cumulative = np.cumsum([r["contains"] for r in call_results]) / experiments * 100
        axes[0].plot(experiments, call_cumulative, linewidth=2, label="Empirical Coverage")
        axes[0].axhline(95, color="red", linestyle="--", linewidth=2, label="Expected 95%")
        axes[0].axhline(
            95 + tolerance, color="orange", linestyle=":", linewidth=1, alpha=0.5,
            label=f"±{tolerance:.2f} percentage points",
        )
        axes[0].axhline(95 - tolerance, color="orange", linestyle=":", linewidth=1, alpha=0.5)
        axes[0].set_xlabel("Number of Experiments", fontsize=11)
        axes[0].set_ylabel("Coverage Percentage (%)", fontsize=11)
        axes[0].set_title(
            f"Call Option CI Coverage\nFinal: {call_coverage_pct:.2f}%", fontsize=13, fontweight="bold"
        )
        axes[0].legend(fontsize=9)
        axes[0].grid(True, alpha=0.3)
        axes[0].set_ylim([80, 100])

        put_cumulative = np.cumsum([r["contains"] for r in put_results]) / experiments * 100
        axes[1].plot(experiments, put_cumulative, linewidth=2, color="green", label="Empirical Coverage")
        axes[1].axhline(95, color="red", linestyle="--", linewidth=2, label="Expected 95%")
        axes[1].axhline(95 + tolerance, color="orange", linestyle=":", linewidth=1, alpha=0.5)
        axes[1].axhline(95 - tolerance, color="orange", linestyle=":", linewidth=1, alpha=0.5)
        axes[1].set_xlabel("Number of Experiments", fontsize=11)
        axes[1].set_ylabel("Coverage Percentage (%)", fontsize=11)
        axes[1].set_title(
            f"Put Option CI Coverage\nFinal: {put_coverage_pct:.2f}%", fontsize=13, fontweight="bold"
        )
        axes[1].legend(fontsize=9)
        axes[1].grid(True, alpha=0.3)
        axes[1].set_ylim([80, 100])

        fig.suptitle(
            f"Empirical Confidence Interval Coverage Test\n{n_experiments} experiments, {pairs_per_experiment:,} simulations each",
            fontsize=14,
            fontweight="bold",
            y=1.02,
        )
        fig.tight_layout()

        path = os.path.join(output_dir, "empirical_ci_coverage.png")
        fig.savefig(path, dpi=160, bbox_inches="tight")
        print(f"\n✓ Coverage plot saved: {path}")

        if can_show:
            plt.show()
        plt.close("all")

    except Exception as error:
        print(f"\n⚠ Chart generation skipped: {error}")

    return {
        "call_coverage": call_coverage_pct,
        "put_coverage": put_coverage_pct,
        "call_count": call_coverage_count,
        "put_count": put_coverage_count,
        "n_experiments": n_experiments,
        "tolerance": tolerance,
        "call_status": call_status,
        "put_status": put_status,
    }


def greeks_validation(S0=100, K=100, r=0.05, q=0.02, sigma=0.20, T=1.0, pairs=25000, seed=42):
    """
    Validate Monte Carlo Greeks against analytical Black-Scholes Greeks.

    Tests: Delta, Gamma, Vega (per 1.0 vol change), Theta (per year)

    Both mc_greeks() and bs_greeks() use internal conventions:
      - Vega: per 0.01 change in volatility (per vol point)
      - Theta: per calendar day
    This function converts both to standard display conventions:
      - Vega: per 1.00 change in volatility (×100)
      - Theta: per year (×365)
    """
    print("\n" + "=" * 80)
    print("GREEKS VALIDATION: Monte Carlo vs Black-Scholes")
    print("=" * 80)
    print(f"\nParameters: S₀={S0}, K={K}, r={r}, q={q}, σ={sigma}, T={T}y, Pairs={pairs:,}")

    bs_greeks_call = bs_greeks(S0, K, r, q, sigma, T, "call")
    bs_vega_call_display = bs_greeks_call["vega"] * 100   # per vol point -> per 1.0 vol change
    bs_theta_call_display = bs_greeks_call["theta"] * 365  # per day -> per year

    bs_greeks_put = bs_greeks(S0, K, r, q, sigma, T, "put")
    bs_vega_put_display = bs_greeks_put["vega"] * 100
    bs_theta_put_display = bs_greeks_put["theta"] * 365

    paths = simulate_paths(S0, r, q, sigma, T, 1, pairs, seed)
    mc_greeks_call = mc_greeks(paths, S0, K, r, q, sigma, T, "call")
    mc_vega_call_display = mc_greeks_call["vega"] * 100
    mc_theta_call_display = mc_greeks_call["theta"] * 365

    mc_greeks_put = mc_greeks(paths, S0, K, r, q, sigma, T, "put")
    mc_vega_put_display = mc_greeks_put["vega"] * 100
    mc_theta_put_display = mc_greeks_put["theta"] * 365

    print("\n" + "-" * 100)
    print("CALL OPTION GREEKS")
    print("-" * 100)
    print(f"{'Greek':<14} {'Monte Carlo':>15} {'Black-Scholes':>15} {'Abs Error':>12} {'% Error':>10} {'Status':>8}")
    print("-" * 100)

    mc_delta = mc_greeks_call["delta"]
    bs_delta = bs_greeks_call["delta"]
    delta_err = abs(mc_delta - bs_delta)
    delta_pct = _percentage_error(mc_delta, bs_delta)
    delta_status = "PASS" if delta_pct < 5.0 else "WARNING"
    print(f"{'Delta':<14} {mc_delta:>15.6f} {bs_delta:>15.6f} {delta_err:>12.6f} {delta_pct:>9.3f}% {delta_status:>8}")

    mc_gamma = mc_greeks_call["gamma"]
    bs_gamma = bs_greeks_call["gamma"]
    gamma_err = abs(mc_gamma - bs_gamma)
    gamma_pct = _percentage_error(mc_gamma, bs_gamma)
    gamma_status = "PASS" if gamma_pct < 10.0 else "WARNING"
    print(f"{'Gamma':<14} {mc_gamma:>15.6f} {bs_gamma:>15.6f} {gamma_err:>12.6f} {gamma_pct:>9.3f}% {gamma_status:>8}")

    mc_vega = mc_vega_call_display
    bs_vega = bs_vega_call_display
    vega_err = abs(mc_vega - bs_vega)
    vega_pct = _percentage_error(mc_vega, bs_vega)
    vega_status = "PASS" if vega_pct < 10.0 else "WARNING"
    print(
        f"{'Vega (per 1.0)':<14} {mc_vega:>15.6f} {bs_vega:>15.6f} {vega_err:>12.6f} {vega_pct:>9.3f}% {vega_status:>8}"
    )

    mc_theta = mc_theta_call_display
    bs_theta = bs_theta_call_display
    theta_err = abs(mc_theta - bs_theta)
    theta_pct = _percentage_error(mc_theta, bs_theta)
    theta_status = "PASS" if theta_pct < 15.0 else "WARNING"
    print(
        f"{'Theta (per yr)':<14} {mc_theta:>15.6f} {bs_theta:>15.6f} {theta_err:>12.6f} {theta_pct:>9.3f}% {theta_status:>8}"
    )

    mc_theta_daily = mc_greeks_call["theta"]
    bs_theta_daily = bs_greeks_call["theta"]
    print(f"  (Theta per day:  MC={mc_theta_daily:.6f}, BS={bs_theta_daily:.6f})")

    print("\n" + "-" * 100)
    print("PUT OPTION GREEKS")
    print("-" * 100)
    print(f"{'Greek':<14} {'Monte Carlo':>15} {'Black-Scholes':>15} {'Abs Error':>12} {'% Error':>10} {'Status':>8}")
    print("-" * 100)

    mc_delta_put = mc_greeks_put["delta"]
    bs_delta_put = bs_greeks_put["delta"]
    delta_err_put = abs(mc_delta_put - bs_delta_put)
    delta_pct_put = _percentage_error(mc_delta_put, bs_delta_put)
    delta_status_put = "PASS" if delta_pct_put < 5.0 else "WARNING"
    print(
        f"{'Delta':<14} {mc_delta_put:>15.6f} {bs_delta_put:>15.6f} {delta_err_put:>12.6f} {delta_pct_put:>9.3f}% {delta_status_put:>8}"
    )

    mc_gamma_put = mc_greeks_put["gamma"]
    bs_gamma_put = bs_greeks_put["gamma"]
    gamma_err_put = abs(mc_gamma_put - bs_gamma_put)
    gamma_pct_put = _percentage_error(mc_gamma_put, bs_gamma_put)
    gamma_status_put = "PASS" if gamma_pct_put < 10.0 else "WARNING"
    print(
        f"{'Gamma':<14} {mc_gamma_put:>15.6f} {bs_gamma_put:>15.6f} {gamma_err_put:>12.6f} {gamma_pct_put:>9.3f}% {gamma_status_put:>8}"
    )

    mc_vega_put = mc_vega_put_display
    bs_vega_put = bs_vega_put_display
    vega_err_put = abs(mc_vega_put - bs_vega_put)
    vega_pct_put = _percentage_error(mc_vega_put, bs_vega_put)
    vega_status_put = "PASS" if vega_pct_put < 10.0 else "WARNING"
    print(
        f"{'Vega (per 1.0)':<14} {mc_vega_put:>15.6f} {bs_vega_put:>15.6f} {vega_err_put:>12.6f} {vega_pct_put:>9.3f}% {vega_status_put:>8}"
    )

    mc_theta_put = mc_theta_put_display
    bs_theta_put = bs_theta_put_display
    theta_err_put = abs(mc_theta_put - bs_theta_put)
    theta_pct_put = _percentage_error(mc_theta_put, bs_theta_put)
    theta_status_put = "PASS" if theta_pct_put < 15.0 else "WARNING"
    print(
        f"{'Theta (per yr)':<14} {mc_theta_put:>15.6f} {bs_theta_put:>15.6f} {theta_err_put:>12.6f} {theta_pct_put:>9.3f}% {theta_status_put:>8}"
    )

    mc_theta_put_daily = mc_greeks_put["theta"]
    bs_theta_put_daily = bs_greeks_put["theta"]
    print(f"  (Theta per day:  MC={mc_theta_put_daily:.6f}, BS={bs_theta_put_daily:.6f})")

    print("\n" + "-" * 100)
    print("NOTES ON CONVENTIONS")
    print("-" * 100)
    print("  • Vega is reported per 1.0 (100%) change in volatility")
    print("  • Theta is reported per year (annualized); daily theta also shown for reference")
    print("  • Theta sign convention: negative for long options (time decay reduces value)")
    print("  • Delta for calls: 0 to 1; Delta for puts: -1 to 0")
    print("  • Gamma is identical for calls and puts (put-call parity)")
    print("  • Vega is identical for calls and puts (put-call parity)")
    print("  • MC Greeks use finite-difference with common random numbers to reduce noise")

    all_statuses = [
        delta_status,
        gamma_status,
        vega_status,
        theta_status,
        delta_status_put,
        gamma_status_put,
        vega_status_put,
        theta_status_put,
    ]
    warn_count = sum(1 for s in all_statuses if s == "WARNING")
    if warn_count == 0:
        overall = "PASS: All Greeks within acceptable tolerance"
    elif warn_count <= 2:
        overall = "WARNING: Some Greeks show larger-than-expected errors (normal for MC)"
        overall += "\n    Monte Carlo Greeks use finite differences and are inherently noisier than prices"
    else:
        overall = "FAIL: Significant Greek calculation errors detected"

    print(f"\n  Overall: {overall}")

    return {
        "call": {
            "delta": (mc_delta, bs_delta),
            "gamma": (mc_gamma, bs_gamma),
            "vega": (mc_vega, bs_vega),
            "theta": (mc_theta, bs_theta),
        },
        "put": {
            "delta": (mc_delta_put, bs_delta_put),
            "gamma": (mc_gamma_put, bs_gamma_put),
            "vega": (mc_vega_put, bs_vega_put),
            "theta": (mc_theta_put, bs_theta_put),
        },
        "overall_status": overall,
    }


def final_validation_dashboard():
    """
    Execute all validation tests and display a consolidated dashboard with PASS/WARNING/FAIL status.
    """
    print("\n" + "=" * 80)
    print("COMPREHENSIVE VALIDATION DASHBOARD")
    print("=" * 80)

    S0, K, r, q, sigma, T = 100, 100, 0.05, 0.02, 0.20, 1.0
    pairs, seed = 25000, 42

    results = {}

    print("\n[1/8] Running Monte Carlo vs Black-Scholes price comparison...")
    try:
        test1 = validate_european_prices(S0, K, r, q, sigma, T, pairs, seed)
        results["MC vs BS Prices"] = (
            "PASS" if test1["pct_error_call"] < 2.0 and test1["pct_error_put"] < 2.0 else "WARNING"
        )
    except Exception as e:
        print(f"  ✗ Error: {e}")
        results["MC vs BS Prices"] = "FAIL"

    print("\n[2/8] Running convergence analysis...")
    try:
        test2 = convergence_analysis(S0, K, r, q, sigma, T, seed)
        call_errors = [r["pct_err_call"] for r in test2]
        put_errors = [r["pct_err_put"] for r in test2]
        if (
            call_errors[-1] < call_errors[0]
            and put_errors[-1] < put_errors[0]
            and max(call_errors[-1], put_errors[-1]) < 0.5
        ):
            results["Convergence"] = "PASS"
        else:
            results["Convergence"] = "WARNING"
    except Exception as e:
        print(f"  ✗ Error: {e}")
        results["Convergence"] = "FAIL"

    print("\n[3/8] Running confidence interval analysis...")
    try:
        test3 = confidence_interval_analysis(S0, K, r, q, sigma, T, pairs, seed)
        if test3["call"]["bs_in_ci"] and test3["put"]["bs_in_ci"]:
            results["Confidence Intervals"] = "PASS"
        else:
            results["Confidence Intervals"] = "WARNING"
    except Exception as e:
        print(f"  ✗ Error: {e}")
        results["Confidence Intervals"] = "FAIL"

    print("\n[4/8] Running put-call parity validation...")
    try:
        test4 = put_call_parity_validation(S0, K, r, q, sigma, T, pairs, seed)
        results["Put-Call Parity"] = test4["status"]
    except Exception as e:
        print(f"  ✗ Error: {e}")
        results["Put-Call Parity"] = "FAIL"

    print("\n[5/8] Running no-arbitrage bounds validation...")
    try:
        test5 = no_arbitrage_bounds_validation(S0, K, r, q, sigma, T, pairs, seed)
        results["No-Arbitrage Bounds"] = test5["overall_status"]
    except Exception as e:
        print(f"  ✗ Error: {e}")
        results["No-Arbitrage Bounds"] = "FAIL"

    print("\n[6/8] Running multiple scenario validation...")
    try:
        test6 = multiple_scenario_validation(seed, pairs)
        fail_count = sum(1 for r in test6 if "FAIL" in r["status"])
        warn_count = sum(1 for r in test6 if "WARN" in r["status"])
        if fail_count > 1:
            results["Multiple Scenarios"] = "FAIL"
        elif fail_count or warn_count:
            results["Multiple Scenarios"] = "WARNING"
        else:
            results["Multiple Scenarios"] = "PASS"
    except Exception as e:
        print(f"  ✗ Error: {e}")
        results["Multiple Scenarios"] = "FAIL"

    print("\n[7/8] Running empirical CI coverage test (500 experiments)...")
    try:
        test7 = empirical_ci_coverage(
            n_experiments=500,
            pairs_per_experiment=10000,
            S0=S0,
            K=K,
            r=r,
            q=q,
            sigma=sigma,
            T=T,
            base_seed=seed,
        )
        if test7["call_status"] == "PASS" and test7["put_status"] == "PASS":
            results["Empirical CI Coverage"] = "PASS"
        else:
            results["Empirical CI Coverage"] = "WARNING"
    except Exception as e:
        print(f"  ✗ Error: {e}")
        results["Empirical CI Coverage"] = "FAIL"

    print("\n[8/8] Running Greeks validation...")
    try:
        test8 = greeks_validation(S0, K, r, q, sigma, T, pairs, seed)
        if "PASS" in test8["overall_status"]:
            results["Greeks Validation"] = "PASS"
        elif "WARNING" in test8["overall_status"]:
            results["Greeks Validation"] = "WARNING"
        else:
            results["Greeks Validation"] = "FAIL"
    except Exception as e:
        print(f"  ✗ Error: {e}")
        results["Greeks Validation"] = "FAIL"

    print("\n" + "=" * 80)
    print("FINAL VALIDATION SUMMARY")
    print("=" * 80)
    print(f"\n{'Validation Test':<30} {'Expected Result':<35} {'Status':>10}")
    print("-" * 80)

    expected_results = {
        "MC vs BS Prices": "Statistically consistent",
        "Convergence": "Estimates stabilize",
        "Confidence Intervals": "Contain BS benchmark",
        "Put-Call Parity": "Satisfied within error",
        "No-Arbitrage Bounds": "Prices within bounds",
        "Multiple Scenarios": "Reasonable across markets",
        "Empirical CI Coverage": "Approximately 95%",
        "Greeks Validation": "Consistent with BS Greeks",
    }

    for test_name, status in results.items():
        expected = expected_results.get(test_name, "")
        status_symbol = "✓" if status == "PASS" else ("⚠" if status == "WARNING" else "✗")
        print(f"{test_name:<30} {expected:<35} {status_symbol} {status:>7}")

    print("-" * 80)

    pass_count = sum(1 for s in results.values() if s == "PASS")
    warn_count = sum(1 for s in results.values() if s == "WARNING")
    fail_count = sum(1 for s in results.values() if s == "FAIL")

    print(f"\nOverall: {pass_count} PASS, {warn_count} WARNING, {fail_count} FAIL")

    if fail_count == 0 and warn_count <= 2:
        print("\n✓ VALIDATION SUCCESSFUL")
        print("  The Monte Carlo implementation is statistically sound and ready for production use.")
    elif fail_count == 0:
        print("\n⚠ VALIDATION PASSED WITH WARNINGS")
        print("  The implementation is functional but some tests show marginal results.")
        print("  Consider increasing simulation pairs or reviewing specific tests.")
    else:
        print("\n✗ VALIDATION FAILED")
        print("  Critical issues detected. Review the failing tests before using in production.")

    return results


def run_full_validation():
    """
    Execute all validation steps with the specified parameters.
    This is the main entry point for validating the Monte Carlo implementation.
    """
    print("\n" + "=" * 80)
    print("MONTE CARLO OPTION PRICING - COMPREHENSIVE VALIDATION SUITE")
    print("=" * 80)

    final_validation_dashboard()

    print("\n" + "=" * 80)
    print("VALIDATION COMPLETE")
    print("=" * 80)


def main(argv=None) -> None:
    pricer_main(argv=argv, default_plot_dir="charts", validate_fn=run_full_validation)


if __name__ == "__main__":
    main()
