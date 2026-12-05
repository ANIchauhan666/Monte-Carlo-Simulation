"""Pipeline orchestration, terminal reporting, CSV export, and CLI entry points."""

import argparse
import csv
import math
import os
from datetime import datetime

import yfinance as yf

from .engine import _finite_value, ewma_vol, price_expiry
from .market_data import (
    get_dividend_yield,
    get_history,
    get_option_chain,
    get_rate_curve,
    is_explicit_days,
    list_expiries,
    parse_days,
)
from .plotting import plot_results


# ========== Pipeline & interactive prompts ==========
def print_expiries(symbol: str, expiries: list) -> None:
    if not expiries:
        print(
            f"\nNo listed option expiries found for {symbol}; a time you type is priced "
            "on a model-only strike grid."
        )
        return
    print(f"\nListed expiries for {symbol} (date: days away):")
    for i in range(0, len(expiries), 4):
        print("  " + "   ".join(f"{e}: {d:>3}d" for e, d in expiries[i : i + 4]))


def ask_days(symbol: str):
    """Show the listed expiries, then let the user choose. Returns (days_list, raw_text)."""
    print_expiries(symbol, list_expiries(symbol))
    while True:
        raw = input(
            "Choose time to expiry: days (30), 2w / 3m / 1y, a date (2026-12-18), "
            "a list (7,30,90), 'pick' or 'ladder' [pick]: "
        )
        try:
            return parse_days(raw, default="pick"), raw
        except ValueError as error:
            print(" ", error)


def analyse_symbol(symbol, days_list, opt, announce=False):
    """Fetch market data once per symbol and price every requested expiry."""
    hist = get_history(symbol)
    S0, cur = hist["spot"], hist["currency"]
    ticker = yf.Ticker(symbol)
    q = (
        _finite_value("Dividend-yield override", opt.q)
        if opt.q is not None
        else get_dividend_yield(symbol, S0, ticker=ticker)
    )
    q_source = (
        "user override"
        if opt.q is not None
        else "Yahoo trailing-12-month dividends / spot (continuous-yield proxy)"
    )
    risk_free = _finite_value("Risk-free-rate override", opt.r) if opt.r is not None else None
    curve = (
        {"points": [(1.0, risk_free)], "source": "user override"}
        if risk_free is not None
        else get_rate_curve(cur)
    )
    ctx = {
        "symbol": hist["symbol"],
        "currency": cur,
        "spot": S0,
        "q": q,
        "spot_source": hist["spot_source"],
        "close_source": hist["close_source"],
        "q_source": q_source,
        "hist_vol": ewma_vol(hist["close"]),
        "curve_source": curve["source"],
    }

    try:
        available_expiries = ticker.options or ()
    except Exception:
        available_expiries = None

    results, seen = [], set()
    for target in days_list:
        chain = get_option_chain(
            symbol, target, cur, ticker=ticker, available_expiries=available_expiries
        )
        if announce and chain and chain["days"] != target:
            print(
                f"[{symbol}] you asked for {target}d; the nearest listed expiry is "
                f"{chain['expiry']} ({chain['days']}d), so that is what is priced."
            )
        elif announce and not chain:
            print(f"[{symbol}] no option chain; pricing exactly {target}d on a model-only strike grid.")
        key = chain["expiry"] if chain else ("grid", target)
        if key in seen:
            continue
        seen.add(key)
        days = chain["days"] if chain else target
        T = chain["T"] if chain else target / 365
        try:
            results.append(price_expiry(ctx, chain, days, T, curve, opt))
        except Exception as error:
            print(f"[{symbol}] {days}d skipped: {error}")
    if not results:
        raise ValueError(f"No expiries could be priced for '{symbol}'.")
    return ctx, results


# ========== Output ==========
def fmt(x, nd=2):
    return "-" if x is None else f"{x:,.{nd}f}"


def print_symbol(ctx, results):
    print("\n" + "=" * 146)
    print(
        f"{ctx['symbol']} | spot {ctx['spot']:,.2f} {ctx['currency']} "
        f"({ctx['spot_source']}) | dividend yield proxy {ctx['q']:.2%} "
        f"({ctx['q_source']}) | EWMA hist vol {ctx['hist_vol']:.1%} "
        f"({ctx['close_source']})"
    )
    print(f"Risk-free curve: {ctx['curve_source']}")
    for res in results:
        m = res["meta"]
        print("\n" + "-" * 146)
        print(
            f"Expiry {m['expiry']} ({m['days']}d, T={m['T']:.4f}y) | r={m['r']:.2%} | "
            f"vol: {m['vol_source']}"
            + ("" if m["model_only"] else f" ({m['n_quotes']} quotes)")
            + f" | {m['paths']:,} paths x {m['steps']} steps"
        )
        if m["model_only"]:
            print("No usable option chain: model-only prices on a strike grid, no market comparison.")
        header = (
            f"{'Type':<5}{'Strike':>9}{'Mkt':>9}{'IV':>8}{'MC Euro':>10}{'±95%':>8}"
            f"{'BS Euro':>9}{'MC Amer':>10}{'EEP':>8}{'MC Δ':>8}{'BS Δ':>8}"
            f"{'MC Γ':>8}{'BS Γ':>8}{'MC Vega':>9}{'BS Vega':>9}"
            f"{'MC θ/day':>10}{'BS θ/day':>10}"
        )
        print(header)
        for r in res["rows"]:
            print(
                f"{r['type']:<5}{r['strike']:>9,.2f}{fmt(r['mkt_price']):>9}{r['iv']:>8.1%}"
                f"{r['mc_euro']:>10,.3f}{r['mc_euro_ci95']:>8.3f}{r['bs_euro']:>9,.3f}"
                f"{r['mc_american']:>10,.3f}{r['early_ex_premium']:>8.3f}"
                f"{r['mc_delta']:>8.3f}{r['bs_delta']:>8.3f}"
                f"{r['mc_gamma']:>8.4f}{r['bs_gamma']:>8.4f}"
                f"{r['mc_vega']:>9.3f}{r['bs_vega']:>9.3f}"
                f"{r['mc_theta']:>10.4f}{r['bs_theta']:>10.4f}"
            )
        print(
            f"Exotics at ATM vol {m['sigma_atm']:.1%}: "
            + "; ".join(f"{name} {p:,.3f} ±{1.96 * se:.3f}" for name, (p, se) in res["exotics"].items())
        )
    print(
        "\nNotes: IV uses a quoted bid/ask mid when available; Monte Carlo and Black-Scholes "
        "prices should agree within simulation error, not by construction. Greeks show MC / "
        "Black-Scholes values; vega is per vol point and theta per calendar day. USD FRED "
        "constant-maturity yields are quoted-yield proxies, not zero-coupon Treasury rates; the "
        "INR input is a 3-month interbank proxy, not an Indian government-bond curve. Asian "
        "averages include each simulated time step but not S0; the barrier is monitored at each "
        "step (approximately each trading day for maturities up to one year), with no rebate. "
        "American-style market contracts use European Black-Scholes IV inference, which can "
        "bias the fitted volatility. Yahoo data may be delayed."
    )


def save_csv(rows, path):
    if not rows:
        return
    parent = os.path.dirname(os.path.abspath(path))
    if parent:
        os.makedirs(parent, exist_ok=True)
    fields = ["run_at"] + list(rows[0].keys())
    if os.path.exists(path) and os.path.getsize(path) > 0:
        with open(path, newline="", encoding="utf-8") as f:
            existing_fields = next(csv.reader(f), [])
        if existing_fields != fields:
            root, ext = os.path.splitext(path)
            version = 2
            while True:
                candidate = f"{root}_v{version}{ext}"
                if not os.path.exists(candidate):
                    path = candidate
                    break
                with open(candidate, newline="", encoding="utf-8") as f:
                    candidate_fields = next(csv.reader(f), [])
                if candidate_fields == fields:
                    path = candidate
                    break
                version += 1
            print(f"Existing CSV has different columns; writing to {path} instead.")
    new = not os.path.exists(path) or os.path.getsize(path) == 0
    stamp = datetime.now().isoformat(timespec="seconds")
    with open(path, "a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        if new:
            writer.writeheader()
        for row in rows:
            writer.writerow({"run_at": stamp, **row})
    print(f"Saved {len(rows)} rows to {path}")


# ========== Command line ==========
def run(symbols, days_list, opt, csv_path=None, plot=True, plot_dir="plots", show=True, announce=False):
    all_rows = []
    for sym in symbols:
        try:
            ctx, results = analyse_symbol(sym, days_list, opt, announce)
        except Exception as error:
            print(f"\n[{sym}] skipped: {error}")
            continue
        print_symbol(ctx, results)
        for res in results:
            all_rows.extend(res["rows"])
        if plot:
            try:                                  # a chart problem must never lose the numbers
                plot_results(
                    ctx, results, pairs=opt.pairs, seed=opt.seed, output_dir=plot_dir, show=show
                )
            except Exception as error:
                print(f"[{sym}] charts skipped: {error}")
    if csv_path:
        save_csv(all_rows, csv_path)
    return all_rows


def validate_cli_args(args) -> None:
    if args.pairs < 4:
        raise ValueError("--pairs must be at least 4.")
    if args.nstrikes < 1:
        raise ValueError("--nstrikes must be at least 1.")
    if args.seed < 0:
        raise ValueError("--seed must be non-negative.")
    for name, value in (("--r", args.r), ("--q", args.q)):
        if value is not None:
            _finite_value(name, value)
    if args.sigma is not None and (
        not math.isfinite(float(args.sigma)) or args.sigma <= 0
    ):
        raise ValueError("--sigma must be finite and greater than zero.")
    if args.strikes is not None:
        if not args.strikes or any(not math.isfinite(float(k)) or float(k) <= 0 for k in args.strikes):
            raise ValueError("--strikes must contain only finite, positive values.")
        if len(set(args.strikes)) != len(args.strikes):
            raise ValueError("--strikes cannot contain duplicates.")


def build_arg_parser(default_plot_dir="plots", include_validate=False):
    ap = argparse.ArgumentParser(description="Automated Monte Carlo option pricer (real-world data).")
    ap.add_argument("symbols", nargs="*", help="e.g. AAPL TSLA RELIANCE.NS")
    ap.add_argument("--symbols", dest="symbols_csv", help="comma-separated alternative to positional")
    ap.add_argument(
        "--days",
        default=None,
        help="YOUR time to expiry: days (30), 2w/3m/1y, a date (2026-12-18), a list "
        "(7,30,90), 'pick' (~1 month) or 'ladder' (1w/1m/3m/6m). If omitted: the "
        "prompt mode asks you; command-line runs use 'ladder'",
    )
    ap.add_argument(
        "--list-expiries",
        action="store_true",
        help="print the listed expiry dates for the symbol(s) and exit",
    )
    ap.add_argument(
        "--pairs",
        type=int,
        default=10_000,
        help="antithetic path pairs, minimum 4 (default 10000)",
    )
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--nstrikes", type=int, default=9, help="strikes per expiry (default 9)")
    ap.add_argument("--strikes", help="override strikes, e.g. 200,210,220")
    ap.add_argument("--r", type=float, default=None, help="override risk-free rate (continuous, decimal)")
    ap.add_argument("--q", type=float, default=None, help="override dividend yield (decimal)")
    ap.add_argument("--sigma", type=float, default=None, help="override with one flat volatility")
    ap.add_argument("--csv", default=None, help="append results to this CSV")
    ap.add_argument("--no-plot", action="store_true", help="skip the charts (numbers only)")
    ap.add_argument(
        "--no-show",
        action="store_true",
        help="save the PNG charts but do not open windows (also automatic with no display)",
    )
    ap.add_argument("--plot", action="store_true", help=argparse.SUPPRESS)   # kept: charts are now the default
    ap.add_argument(
        "--plot-dir",
        default=default_plot_dir,
        help=f"folder for the PNG charts (default: {default_plot_dir})",
    )
    if include_validate:
        ap.add_argument(
            "--validate",
            action="store_true",
            help="run the full validation suite (MC vs Black-Scholes, convergence, confidence intervals)",
        )
    return ap


def main(argv=None, default_plot_dir="plots", validate_fn=None) -> None:
    ap = build_arg_parser(default_plot_dir=default_plot_dir, include_validate=validate_fn is not None)
    args = ap.parse_args(argv)

    try:
        days_list = parse_days(args.days) if args.days else None
        if args.strikes:
            strike_tokens = [x.strip() for x in args.strikes.split(",")]
            if any(not x for x in strike_tokens):
                raise ValueError("Strike list cannot contain empty entries.")
            args.strikes = [float(x) for x in strike_tokens]
        else:
            args.strikes = None
        validate_cli_args(args)
    except ValueError as error:
        ap.error(str(error))

    if validate_fn is not None and getattr(args, "validate", False):
        validate_fn()
        return

    plot, show = not args.no_plot, not args.no_show
    symbols = [s.upper() for s in args.symbols]
    if args.symbols_csv:
        symbols += [s.strip().upper() for s in args.symbols_csv.split(",") if s.strip()]

    if args.list_expiries:
        for sym in symbols:
            print_expiries(sym, list_expiries(sym))
        return

    if symbols:
        explicit = is_explicit_days(args.days) if args.days else False
        if not run(
            symbols,
            days_list or parse_days("ladder"),
            args,
            args.csv,
            plot,
            args.plot_dir,
            show,
            explicit,
        ):
            raise SystemExit(1)
        return

    print("Automated Monte Carlo Option Pricer. Examples: AAPL, TSLA, RELIANCE.NS")
    while True:
        raw = input("\nEnter symbol(s), comma-separated (or 'q' to quit): ").strip().upper()
        if raw == "Q":
            print("Goodbye!")
            return
        if raw:
            chosen = [s.strip() for s in raw.split(",") if s.strip()]
            if days_list:                                   # --days was given on the command line
                dl, explicit = days_list, is_explicit_days(args.days)
            else:                                           # otherwise YOU pick the time here
                dl, text = ask_days(chosen[0])
                explicit = is_explicit_days(text)
            run(chosen, dl, args, args.csv, plot, args.plot_dir, show, explicit)
