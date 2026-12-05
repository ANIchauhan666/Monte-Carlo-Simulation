"""Repository operations for persisted simulation runs."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.database.models import SimulationRun, SimulationStrikeRow
from backend.app.schemas.pricing import PricingRequest, PricingResponse


def save_pricing_run(db: Session, req: PricingRequest, resp: PricingResponse) -> SimulationRun:
    first_expiry = resp.results[0]
    spot = resp.context.spot
    atm_row = min(first_expiry.rows, key=lambda r: abs(r.strike - spot))

    run = SimulationRun(
        symbol=resp.context.symbol,
        option_type=atm_row.type if req.option_type == "auto" else req.option_type,
        exercise_style=req.exercise_style,
        strike=float(atm_row.strike),
        maturity_days=int(first_expiry.meta.days),
        expiry_label=str(first_expiry.meta.expiry),
        pairs=int(req.pairs),
        total_paths=int(first_expiry.meta.paths),
        seed=req.seed,
        spot=float(resp.context.spot),
        currency=resp.context.currency,
        r=float(atm_row.r),
        q=float(resp.context.q),
        hist_vol=float(resp.context.hist_vol),
        vol_used=float(atm_row.iv),
        mc_euro=float(atm_row.mc_euro),
        bs_euro=float(atm_row.bs_euro),
        mc_american=float(atm_row.mc_american),
        mc_euro_se=float(atm_row.mc_euro_se),
        mc_euro_ci95=float(atm_row.mc_euro_ci95),
        execution_time_ms=float(resp.execution_time_ms),
        engine_version=resp.engine_version,
        spot_source=resp.context.spot_source,
        curve_source=resp.context.curve_source,
        q_source=resp.context.q_source,
        request_json=req.model_dump_json(),
        response_json=resp.model_dump_json(),
    )

    for expiry_res in resp.results:
        for row in expiry_res.rows:
            run.rows.append(
                SimulationStrikeRow(
                    expiry=row.expiry,
                    days=row.days,
                    option_type=row.type,
                    strike=row.strike,
                    iv=row.iv,
                    mc_euro=row.mc_euro,
                    mc_euro_se=row.mc_euro_se,
                    mc_euro_ci95=row.mc_euro_ci95,
                    bs_euro=row.bs_euro,
                    mc_american=row.mc_american,
                    early_ex_premium=row.early_ex_premium,
                    mc_delta=row.mc_delta,
                    mc_gamma=row.mc_gamma,
                    mc_vega=row.mc_vega,
                    mc_theta=row.mc_theta,
                    bs_delta=row.bs_delta,
                    bs_gamma=row.bs_gamma,
                    bs_vega=row.bs_vega,
                    bs_theta=row.bs_theta,
                    bs_rho=row.bs_rho,
                )
            )

    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def list_pricing_runs(
    db: Session, limit: int = 50, symbol: str | None = None
) -> list[SimulationRun]:
    stmt = select(SimulationRun).order_by(SimulationRun.created_at.desc(), SimulationRun.id.desc())
    if symbol:
        stmt = stmt.where(SimulationRun.symbol == symbol.strip().upper())
    stmt = stmt.limit(limit)
    return list(db.scalars(stmt).all())


def get_pricing_run(db: Session, run_id: int) -> SimulationRun | None:
    return db.get(SimulationRun, run_id)


def delete_pricing_run(db: Session, run_id: int) -> bool:
    run = db.get(SimulationRun, run_id)
    if run is None:
        return False
    db.delete(run)
    db.commit()
    return True
