"""CSV, JSON, and PDF report download endpoints."""

import asyncio

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy.orm import Session

from backend.app.core.exceptions import SymbolNotFoundError
from backend.app.database.connection import get_db
from backend.app.database.repository import get_pricing_run
from backend.app.services.report_service import (
    generate_csv_report,
    generate_json_report,
    generate_pdf_report,
)

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/{run_id}/csv")
def export_csv_report(run_id: int, db: Session = Depends(get_db)) -> Response:
    run = get_pricing_run(db, run_id)
    if run is None:
        raise SymbolNotFoundError(f"Simulation run #{run_id} not found.")
    csv_text = generate_csv_report(run)
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="quantlab_run_{run_id}_{run.symbol}.csv"'},
    )


@router.get("/{run_id}/json")
def export_json_report(run_id: int, db: Session = Depends(get_db)) -> Response:
    run = get_pricing_run(db, run_id)
    if run is None:
        raise SymbolNotFoundError(f"Simulation run #{run_id} not found.")
    json_text = generate_json_report(run)
    return Response(
        content=json_text,
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="quantlab_run_{run_id}_{run.symbol}.json"'},
    )


@router.get("/{run_id}/pdf")
async def export_pdf_report(run_id: int, db: Session = Depends(get_db)) -> Response:
    run = get_pricing_run(db, run_id)
    if run is None:
        raise SymbolNotFoundError(f"Simulation run #{run_id} not found.")
    pdf_bytes = await asyncio.to_thread(generate_pdf_report, run)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="quantlab_run_{run_id}_{run.symbol}.pdf"'},
    )
