"""Simulation history CRUD endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.app.core.exceptions import SymbolNotFoundError
from backend.app.database.connection import get_db
from backend.app.database.models import SimulationRun
from backend.app.database.repository import (
    delete_pricing_run,
    get_pricing_run,
    list_pricing_runs,
)
from backend.app.schemas.reports import (
    DeleteRunResponse,
    HistoryListResponse,
    SimulationRunDetail,
    SimulationRunSummary,
)
from backend.app.services.report_service import parse_run_response

router = APIRouter(prefix="/history", tags=["history"])


def _to_summary(run: SimulationRun) -> SimulationRunSummary:
    return SimulationRunSummary(
        id=run.id,
        created_at=run.created_at,
        symbol=run.symbol,
        option_type=run.option_type,
        exercise_style=run.exercise_style,
        strike=run.strike,
        maturity_days=run.maturity_days,
        expiry_label=run.expiry_label,
        pairs=run.pairs,
        total_paths=run.total_paths,
        seed=run.seed,
        spot=run.spot,
        currency=run.currency,
        r=run.r,
        q=run.q,
        hist_vol=run.hist_vol,
        vol_used=run.vol_used,
        mc_euro=run.mc_euro,
        bs_euro=run.bs_euro,
        mc_american=run.mc_american,
        mc_euro_se=run.mc_euro_se,
        mc_euro_ci95=run.mc_euro_ci95,
        execution_time_ms=run.execution_time_ms,
        engine_version=run.engine_version,
        spot_source=run.spot_source,
        curve_source=run.curve_source,
        q_source=run.q_source,
    )


@router.get("", response_model=HistoryListResponse)
def list_history(
    limit: int = Query(default=50, ge=1, le=200),
    symbol: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> HistoryListResponse:
    runs = list_pricing_runs(db, limit=limit, symbol=symbol)
    items = [_to_summary(run) for run in runs]
    return HistoryListResponse(items=items, count=len(items))


@router.get("/{run_id}", response_model=SimulationRunDetail)
def get_history_item(run_id: int, db: Session = Depends(get_db)) -> SimulationRunDetail:
    run = get_pricing_run(db, run_id)
    if run is None:
        raise SymbolNotFoundError(f"Simulation run #{run_id} not found.")
    return SimulationRunDetail(summary=_to_summary(run), pricing=parse_run_response(run))


@router.delete("/{run_id}", response_model=DeleteRunResponse)
def delete_history_item(run_id: int, db: Session = Depends(get_db)) -> DeleteRunResponse:
    deleted = delete_pricing_run(db, run_id)
    if not deleted:
        raise SymbolNotFoundError(f"Simulation run #{run_id} not found.")
    return DeleteRunResponse(deleted=True, id=run_id)
