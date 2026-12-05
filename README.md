# QuantLab — Monte Carlo Option Pricing Terminal

Full-stack quantitative-finance terminal built directly on the **`mc_pricer`** Python mathematical engine, pairing a FastAPI + SQLAlchemy backend with a dark-mode React + TypeScript + Recharts web interface.

All quantitative calculations execute exclusively inside the Python `mc_pricer` package (single source of truth).

---

## Architecture

```text
React + TypeScript + Vite + Tailwind + Recharts
       │
       │  HTTP / JSON  (/api/*)
       ▼
FastAPI Backend (Pydantic validation, asyncio.to_thread, SQLAlchemy)
       │
       ├──► mc_pricer/ (Single Mathematical Source of Truth)
       │      ├── engine.py              (BSM, IV bisection, GBM, CV, LSM, Greeks, Exotics)
       │      ├── market_data.py         (Yahoo Finance OHLC/chains, FRED yield curves)
       │      ├── bounded_path_cache.py  (96 MiB LRU CRN path matrix cache)
       │      ├── plotting.py            (Matplotlib Agg/GUI PNG charts)
       │      └── cli.py                 (CLI, reporting, CSV export)
       │
       └──► SQLite (default) / PostgreSQL (QUANTLAB_DATABASE_URL)
```

### Repository Layout

```text
.
├── mc_pricer/                      # Authoritative quantitative engine package
├── backend/
│   ├── app/
│   │   ├── api/                    # health, market, pricing, simulation, stock_sim, risk, compare, validation, history, reports
│   │   ├── core/                   # logging & sanitized JSON exception handlers
│   │   ├── database/               # SQLAlchemy 2.0 engine, ORM models, repository
│   │   ├── schemas/                # Pydantic v2 request/response contracts
│   │   ├── services/               # Thread-safe adapters, CRR benchmark, PDF/CSV/JSON exports
│   │   ├── config.py               # Environment configuration
│   │   └── main.py                 # FastAPI app & CORS
│   ├── tests/                      # FastAPI TestClient, CLI-parity & edge-case tests
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/             # layout/, common/, charts/
│   │   ├── hooks/                  # useApi, usePricing
│   │   ├── pages/                  # Dashboard, OptionPricer, SimulationLab, EquitySimulator, GreeksRisk, ModelComparison, ValidationSuite, ReportsHistory
│   │   ├── services/               # Typed REST clients
│   │   ├── types/                  # Strict TypeScript interfaces
│   │   └── utils/                  # Currency/percent formatting & input validation
│   ├── .env.example
│   ├── package.json
│   └── vite.config.ts
├── tests/                          # Offline engine, math invariant & simulator unit tests
├── monte_carlo_option_pricer.py    # CLI & public engine facade
├── option_pricing_validation.py    # 8-part statistical validation suite (--validate)
├── profile_option_pricer.py        # Synthetic expiry benchmark & cProfile runner
├── monte_carlo_stock_simulator.py  # Standalone equity GBM simulator (Parkinson + CAPM)
├── .env.example
├── pyproject.toml
└── requirements.txt
```

---

## Eight Application Modules

1. **Dashboard:** Live ticker market snapshot (`spot`, currency, EWMA historical vol, 1Y rate proxy, yield curve tenors, dividend yield, quote provenance & fallback notices), latest simulation summary cards, quick actions, and persistent recent activity.
2. **Option Pricer:** Single-strike, custom strike list, or auto strike grid across listed expiries or shorthand maturities (`30`, `2w`, `3m`, `1y`, `pick`, `ladder`), European MC ±95% CI, Black–Scholes benchmark, Longstaff–Schwartz American + Early Exercise Premium, strike-level Greeks, ATM exotics, interactive strike/smile charts, and CSV export.
3. **Simulation Lab:** Risk-neutral GBM path trajectories, terminal density histogram with theoretical lognormal PDF overlay, discounted payoff distribution, convergence curve with 95% confidence bands, and $O(1/\sqrt{N})$ standard-error decay.
4. **Equity Simulator:** Real-world CAPM drift (`r + beta * ERP`) and Parkinson range-volatility Monte Carlo trajectory simulator backed by `monte_carlo_stock_simulator.py`, with terminal percentile bounds (P5/P25/Median/P75/P95) and lognormal density overlay.
5. **Greeks & Risk Analytics:** Analytical BS vs. pathwise/CRN Monte Carlo Greeks (explicitly distinguishing unsupported MC Rho as Unavailable), bump conventions, 5 parameter sensitivity curves, 2 interactive 2D heatmaps (`Spot × Volatility`, `Strike × Maturity`), and 8 market stress-test scenarios.
6. **Model Comparison:** European MC vs. Black–Scholes and American Longstaff–Schwartz vs. vectorized Cox–Ross–Rubinstein (CRR) binomial tree across strikes, with error & wall-clock runtime charts.
7. **Validation Suite:** Web interface for the 8-part Monte Carlo statistical validation suite (MC vs. BS prices, $O(1/\sqrt{N})$ convergence, CI containment, put-call parity, no-arbitrage bounds, multi-scenario matrix, empirical 95% CI coverage, and Greeks validation).
8. **Reports & Simulation History:** SQLite/PostgreSQL persistence, run filtering & deletion, side-by-side historical run comparison, and **CSV / JSON / PDF** report downloads (PDF includes embedded Matplotlib pricing & IV charts).

---

## Installation & Local Development (macOS)

### Prerequisites
- Python `3.11+` (tested on Python `3.13.1`)
- Node.js `20+` and `npm` (tested on Node `v24.10.0`, npm `11.6.0`)

### 1. Python Engine & FastAPI Backend

```zsh
cd "/Users/aniketchauhan/Desktop/Monte Carlo Simulation"
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt

# Optional: copy environment template
cp .env.example .env

# Start FastAPI server (http://127.0.0.1:8000)
uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive OpenAPI docs are available at `http://127.0.0.1:8000/docs`.

### 2. React Frontend

```zsh
cd "/Users/aniketchauhan/Desktop/Monte Carlo Simulation/frontend"
npm install
cp .env.example .env

# Start Vite dev server (http://localhost:5173, proxies /api -> 127.0.0.1:8000)
npm run dev
```

---

## Environment Variables & Deployment

### Backend (`.env.example`)
| Variable | Default | Description |
|---|---|---|
| `QUANTLAB_CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins |
| `QUANTLAB_DATABASE_URL` | `sqlite:///./quantlab.db` | SQLAlchemy URL (swap to `postgresql+psycopg://...` for PostgreSQL) |
| `QUANTLAB_MAX_PAIRS` | `50000` | Max antithetic pairs per request (up to `100,000` paths) |
| `QUANTLAB_MAX_NSTRIKES` | `25` | Max strikes per request |
| `QUANTLAB_MAX_EXPIRIES` | `6` | Max expiries per request |
| `QUANTLAB_REQUEST_TIMEOUT_S` | `30.0` | Timeout in seconds for worker-thread simulations |
| `QUANTLAB_LOG_LEVEL` | `INFO` | Python logging level |

### Frontend (`frontend/.env.example`)
| Variable | Default | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | FastAPI backend origin for production builds |

### Production Build & Independent Deployment
- **Frontend static bundle:**
  ```zsh
  cd frontend
  VITE_API_BASE_URL=https://api.your-domain.com npm run build
  # Outputs static bundle to frontend/dist/
  ```
- **Backend production ASGI:**
  ```zsh
  QUANTLAB_CORS_ORIGINS=https://your-frontend-domain.com \
  QUANTLAB_DATABASE_URL=postgresql+psycopg://user:pass@host:5432/quantlab \
  uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --workers 2
  ```
- **Docker Compose (PostgreSQL + FastAPI + Nginx SPA):**
  ```zsh
  docker compose up --build
  # Frontend at http://localhost:8080, Backend API at http://localhost:8000
  ```

---

## API Reference

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Backend health & engine version |
| `GET` | `/api/market/{symbol}` | Market snapshot, rates, dividend proxy, warnings |
| `GET` | `/api/expiries/{symbol}` | Available listed option expiries |
| `POST` | `/api/price` | Option pricing (persists run & returns `run_id`) |
| `POST` | `/api/simulation/paths` | Bounded GBM paths, terminal & payoff histograms |
| `POST` | `/api/simulation/convergence` | MC convergence & SE decay ladder |
| `GET` | `/api/stock-sim/prefill/{symbol}` | Parkinson vol, CAPM expected return & fundamentals prefill |
| `POST` | `/api/stock-sim` | Real-world CAPM GBM equity simulation |
| `POST` | `/api/risk/greeks` | Analytical vs. MC Greeks & strike profile |
| `POST` | `/api/risk/sensitivity` | 1D sweeps, 2D heatmaps & stress scenarios |
| `POST` | `/api/compare` | MC/BS European & LSM/CRR American benchmark |
| `POST` | `/api/validate` | 8-part quantitative Monte Carlo validation suite |
| `GET` | `/api/history` | List saved simulation runs |
| `GET` | `/api/history/{id}` | Retrieve one saved run |
| `DELETE` | `/api/history/{id}` | Delete a saved run |
| `GET` | `/api/reports/{id}/csv` | Download CSV report |
| `GET` | `/api/reports/{id}/json` | Download JSON report |
| `GET` | `/api/reports/{id}/pdf` | Download PDF report with embedded chart |

---

## CLI, Testing & Validation

```zsh
# Run complete Python + FastAPI test suite
python3 -m pytest tests backend/tests -v

# Run 8-part statistical validation suite
python3 option_pricing_validation.py --validate

# Run CLI option pricer directly
python3 monte_carlo_option_pricer.py AAPL --days 45 --no-show

# Run synthetic benchmark
python3 profile_option_pricer.py --pairs 5000 --repeats 3

# Typecheck, unit-test UI & build frontend
cd frontend && npm run typecheck && npm test && npm run build
```

---

## Market-Data Dependencies, Assumptions & Limitations

- **Market Data:** Equity quotes, daily OHLC closes, dividends, and option chains come from Yahoo Finance (`chart` v8 API & `yfinance`); risk-free yield proxies come from FRED (`DGS1MO`–`DGS2` for USD, `IR3TIB01INM156N` for INR). No API keys are required, and live availability depends on upstream endpoints; fallback quotes/rates are always disclosed via structured warnings.
- **Model Assumptions:** Constant GBM volatility per strike, continuous dividend yield proxy (`TTM dividends / spot`), and flat extrapolation outside quoted yield-curve tenors. Does not model stochastic volatility, jumps, or discrete ex-dividend drops.
- **American & Exotic Nuances:** Listed equity options are American-style, so Black–Scholes IV inversion can bias fitted smile vols; LSM evaluates Bermudan exercise at discrete daily monitoring steps ($\le 252$) rather than continuous time; the 90% down-and-out call uses discrete step monitoring with no Brownian-bridge continuity correction.
- **MC Greeks:** `mc_greeks` provides pathwise Delta and CRN finite-difference Gamma, Vega, and Theta; Rho is provided analytically by Black–Scholes only.
