"""SQLAlchemy ORM models for simulation history."""

from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
    )
    symbol: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    option_type: Mapped[str] = mapped_column(String(16), nullable=False)
    exercise_style: Mapped[str] = mapped_column(String(16), nullable=False)
    strike: Mapped[float] = mapped_column(Float, nullable=False)
    maturity_days: Mapped[int] = mapped_column(Integer, nullable=False)
    expiry_label: Mapped[str] = mapped_column(String(32), nullable=False)
    pairs: Mapped[int] = mapped_column(Integer, nullable=False)
    total_paths: Mapped[int] = mapped_column(Integer, nullable=False)
    seed: Mapped[int | None] = mapped_column(Integer, nullable=True)

    spot: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(16), nullable=False)
    r: Mapped[float] = mapped_column(Float, nullable=False)
    q: Mapped[float] = mapped_column(Float, nullable=False)
    hist_vol: Mapped[float] = mapped_column(Float, nullable=False)
    vol_used: Mapped[float] = mapped_column(Float, nullable=False)

    mc_euro: Mapped[float] = mapped_column(Float, nullable=False)
    bs_euro: Mapped[float] = mapped_column(Float, nullable=False)
    mc_american: Mapped[float] = mapped_column(Float, nullable=False)
    mc_euro_se: Mapped[float] = mapped_column(Float, nullable=False)
    mc_euro_ci95: Mapped[float] = mapped_column(Float, nullable=False)

    execution_time_ms: Mapped[float] = mapped_column(Float, nullable=False)
    engine_version: Mapped[str] = mapped_column(String(32), nullable=False)
    spot_source: Mapped[str] = mapped_column(String(128), nullable=False)
    curve_source: Mapped[str] = mapped_column(String(256), nullable=False)
    q_source: Mapped[str] = mapped_column(String(256), nullable=False)

    request_json: Mapped[str] = mapped_column(Text, nullable=False)
    response_json: Mapped[str] = mapped_column(Text, nullable=False)

    rows: Mapped[list["SimulationStrikeRow"]] = relationship(
        back_populates="run",
        cascade="all, delete-orphan",
        order_by="SimulationStrikeRow.id",
    )


class SimulationStrikeRow(Base):
    __tablename__ = "simulation_strike_rows"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("simulation_runs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    expiry: Mapped[str] = mapped_column(String(32), nullable=False)
    days: Mapped[int] = mapped_column(Integer, nullable=False)
    option_type: Mapped[str] = mapped_column(String(8), nullable=False)
    strike: Mapped[float] = mapped_column(Float, nullable=False)
    iv: Mapped[float] = mapped_column(Float, nullable=False)
    mc_euro: Mapped[float] = mapped_column(Float, nullable=False)
    mc_euro_se: Mapped[float] = mapped_column(Float, nullable=False)
    mc_euro_ci95: Mapped[float] = mapped_column(Float, nullable=False)
    bs_euro: Mapped[float] = mapped_column(Float, nullable=False)
    mc_american: Mapped[float] = mapped_column(Float, nullable=False)
    early_ex_premium: Mapped[float] = mapped_column(Float, nullable=False)
    mc_delta: Mapped[float] = mapped_column(Float, nullable=False)
    mc_gamma: Mapped[float] = mapped_column(Float, nullable=False)
    mc_vega: Mapped[float] = mapped_column(Float, nullable=False)
    mc_theta: Mapped[float] = mapped_column(Float, nullable=False)
    bs_delta: Mapped[float] = mapped_column(Float, nullable=False)
    bs_gamma: Mapped[float] = mapped_column(Float, nullable=False)
    bs_vega: Mapped[float] = mapped_column(Float, nullable=False)
    bs_theta: Mapped[float] = mapped_column(Float, nullable=False)
    bs_rho: Mapped[float] = mapped_column(Float, nullable=False)

    run: Mapped[SimulationRun] = relationship(back_populates="rows")
