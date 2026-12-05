"""
Automated Monte Carlo option pricer built on real-world data and market-standard equations.

Give it a symbol; everything else is fetched or calculated, and charts are drawn automatically:

  Spot            live quote (Yahoo chart API), with an explicitly reported latest-close fallback
  Dividends       trailing-12-month dividends / spot (a continuous-yield proxy)
  Risk-free rate  FRED quoted-yield proxies, interpolated and converted approximately to continuous
                  rates; USD CMT quotes are not zero-coupon rates and INR is an interbank proxy
  Expiry time     calendar time to the exchange close on expiry day, ACT/365
  Volatility      implied vol solved by bisection from each contract's bid/ask mid (OTM options),
                  giving one vol per strike (the smile); EWMA (RiskMetrics, 0.94) if no chain
  Pricing         risk-neutral GBM with dividend yield, antithetic variates, cross-fitted control
                  variates; European (checked against Black-Scholes) and American (Longstaff-
                  Schwartz trained/evaluated on separate paths); Monte Carlo Greeks; ATM exotics
  Charts          saved as PNG in ./plots and shown on screen when a display is available:
                    <SYMBOL>_simulation.png        volatility smile, sample paths, terminal-price
                                                   histogram with the theoretical lognormal curve
                    <SYMBOL>_<expiry>_results.png  prices vs strike, MC vs Black-Scholes Greeks,
                                                   Asian/barrier prices (one file per expiry)

Usage:
  python monte_carlo_option_pricer.py AAPL                       # ladder of expiries, prices + charts
  python monte_carlo_option_pricer.py AAPL --days 45             # YOU choose the time: 45 days
  python monte_carlo_option_pricer.py AAPL --days 2026-12-18     # ...or an exact expiry date
  python monte_carlo_option_pricer.py AAPL --days 2w,3m,1y       # ...or shorthand / a list
  python monte_carlo_option_pricer.py AAPL --list-expiries       # see which expiry dates exist
  python monte_carlo_option_pricer.py AAPL TSLA --days pick --csv results.csv
  python monte_carlo_option_pricer.py AAPL --days 45 --strikes 200,210,220 --pairs 20000
  python monte_carlo_option_pricer.py AAPL --no-show             # save the PNG charts, open no windows
  python monte_carlo_option_pricer.py AAPL --no-plot             # numbers only
  python monte_carlo_option_pricer.py                            # prompts: symbol, then YOUR expiry choice
Overrides (all optional): --r --q --sigma --strikes --days --pairs --seed --plot-dir

Scheduling (weekdays 16:30):  30 16 * * 1-5  cd /path && python3 monte_carlo_option_pricer.py AAPL TSLA --csv results.csv --no-show
(On a machine with no display, such as cron or a server, charts are saved only; no window is opened.)
"""

from mc_pricer.bounded_path_cache import BoundedPathCache
from mc_pricer.cli import (
    analyse_symbol,
    ask_days,
    build_arg_parser,
    fmt,
    main,
    print_expiries,
    print_symbol,
    run,
    save_csv,
    validate_cli_args,
)
from mc_pricer.engine import (
    _finite_value,
    _fit_continuation,
    _num,
    _predict_continuation,
    _validate_market_inputs,
    _validate_option_inputs,
    american_cv,
    bs_greeks,
    bs_price,
    build_smile,
    cv_estimate,
    european_mc,
    ewma_vol,
    implied_vol,
    lsm_values,
    mc_greeks,
    monitoring_steps,
    norm_cdf,
    norm_pdf,
    pair_mean_se,
    payoff_fn,
    price_exotics,
    price_expiry as _engine_price_expiry,
    quote_price,
    rate_at,
    simulate_paths,
    smile_iv,
)
from mc_pricer.market_data import (
    AUTO_DAYS,
    BASE_URLS,
    CURVES,
    FRED_MAX_AGE_DAYS,
    FRED_URL,
    HEADERS,
    MARKET_CLOSE,
    PICK_DAYS,
    _get_market_tz,
    _market_today,
    _parse_day_token,
    default_rate,
    fetch_fred,
    get_dividend_yield,
    get_history,
    get_option_chain,
    get_rate_curve,
    is_explicit_days,
    list_expiries,
    parse_days,
    years_to_expiry,
)
from mc_pricer.plotting import _prepare_matplotlib, _safe_name, plot_results


def price_expiry(ctx, chain, days, T, curve, opt, cache_factory=None) -> dict:
    """Delegate to engine.price_expiry while honoring BoundedPathCache overrides on this module."""
    factory = BoundedPathCache if cache_factory is None else cache_factory
    return _engine_price_expiry(ctx, chain, days, T, curve, opt, cache_factory=factory)


__all__ = [
    "AUTO_DAYS",
    "BASE_URLS",
    "BoundedPathCache",
    "CURVES",
    "FRED_MAX_AGE_DAYS",
    "FRED_URL",
    "HEADERS",
    "MARKET_CLOSE",
    "PICK_DAYS",
    "american_cv",
    "analyse_symbol",
    "ask_days",
    "bs_greeks",
    "bs_price",
    "build_arg_parser",
    "build_smile",
    "cv_estimate",
    "default_rate",
    "european_mc",
    "ewma_vol",
    "fetch_fred",
    "fmt",
    "get_dividend_yield",
    "get_history",
    "get_option_chain",
    "get_rate_curve",
    "implied_vol",
    "is_explicit_days",
    "list_expiries",
    "lsm_values",
    "main",
    "mc_greeks",
    "monitoring_steps",
    "norm_cdf",
    "norm_pdf",
    "pair_mean_se",
    "parse_days",
    "payoff_fn",
    "plot_results",
    "price_exotics",
    "price_expiry",
    "print_expiries",
    "print_symbol",
    "quote_price",
    "rate_at",
    "run",
    "save_csv",
    "simulate_paths",
    "smile_iv",
    "validate_cli_args",
    "years_to_expiry",
]


if __name__ == "__main__":
    main()
