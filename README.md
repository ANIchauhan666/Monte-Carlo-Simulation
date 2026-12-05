# Monte Carlo Option Pricer & Validation Suite

Risk-neutral Monte Carlo option pricer built on live market data (Yahoo Finance & FRED), supporting European, American (Longstaff-Schwartz), and path-dependent exotic options, alongside an 8-part statistical validation suite.

## Project Layout

```
.
├── mc_pricer/                     # Core package
│   ├── engine.py                  # BSM, IV bisection, GBM, CV, LSM, Greeks, exotics
│   ├── market_data.py             # Yahoo Finance & FRED data, yield curves, expiries
│   ├── plotting.py                # Matplotlib PNG chart generation
│   ├── cli.py                     # CLI, interactive prompt, reporting, CSV export
│   └── bounded_path_cache.py      # Byte-bounded LRU cache for CRN path matrices
├── tests/
│   └── test_option_pricer.py      # Offline unit & CRR binomial tree tests
├── monte_carlo_option_pricer.py   # Primary CLI & public API entrypoint
├── option_pricing_validation.py   # Statistical validation suite (--validate)
├── profile_option_pricer.py       # Synthetic benchmark & cProfile runner
├── monte_carlo_stock_simulator.py # Standalone equity path simulator
├── charts/                        # Sample validation & option-chain charts
└── results/                       # Saved sensitivity study outputs
```

## Quick Start

```zsh
pip install -r requirements.txt

# Run offline unit tests
pytest -v

# Run statistical validation suite (MC vs Black-Scholes, CI coverage, Greeks)
python3 option_pricing_validation.py --validate

# Price options on live market data (saves charts to ./plots by default)
python3 monte_carlo_option_pricer.py AAPL --days 45 --no-show

# Run synthetic benchmark
python3 profile_option_pricer.py --pairs 5000 --repeats 3
```
