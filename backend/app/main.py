"""FastAPI application entrypoint for QuantLab."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.api.compare import router as compare_router
from backend.app.api.health import router as health_router
from backend.app.api.history import router as history_router
from backend.app.api.market import router as market_router
from backend.app.api.pricing import router as pricing_router
from backend.app.api.reports import router as reports_router
from backend.app.api.risk import router as risk_router
from backend.app.api.simulation import router as simulation_router
from backend.app.api.stock_sim import router as stock_sim_router
from backend.app.api.validation import router as validation_router
from backend.app.config import settings
from backend.app.core.exceptions import register_exception_handlers
from backend.app.core.logging import configure_logging
from backend.app.database.connection import init_db

configure_logging(settings.log_level)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.engine_version,
    description="Quantitative Monte Carlo derivatives pricing terminal API backed by mc_pricer.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)

register_exception_handlers(app)

app.include_router(health_router, prefix="/api")
app.include_router(market_router, prefix="/api")
app.include_router(pricing_router, prefix="/api")
app.include_router(simulation_router, prefix="/api")
app.include_router(risk_router, prefix="/api")
app.include_router(compare_router, prefix="/api")
app.include_router(history_router, prefix="/api")
app.include_router(reports_router, prefix="/api")
app.include_router(stock_sim_router, prefix="/api")
app.include_router(validation_router, prefix="/api")
