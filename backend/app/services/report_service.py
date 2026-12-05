"""Report generation service for CSV, JSON, and PDF exports."""

import csv
import io
import json
import os

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from backend.app.database.models import SimulationRun
from backend.app.schemas.pricing import PricingResponse


def parse_run_response(run: SimulationRun) -> PricingResponse:
    parsed = PricingResponse.model_validate_json(run.response_json)
    parsed.run_id = run.id
    return parsed


def generate_csv_report(run: SimulationRun) -> str:
    pricing = parse_run_response(run)
    buf = io.StringIO()
    rows: list[dict] = []
    for expiry_res in pricing.results:
        for r in expiry_res.rows:
            rows.append(
                {
                    "run_id": run.id,
                    "created_at": run.created_at.isoformat(),
                    **r.model_dump(),
                }
            )
    if not rows:
        return ""
    writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    writer.writerows(rows)
    return buf.getvalue()


def generate_json_report(run: SimulationRun) -> str:
    pricing = parse_run_response(run)
    payload = {
        "run_id": run.id,
        "created_at": run.created_at.isoformat(),
        "request": json.loads(run.request_json),
        "pricing": pricing.model_dump(),
    }
    return json.dumps(payload, indent=2)


def _render_chart_png(pricing: PricingResponse) -> bytes | None:
    if not pricing.results or not pricing.results[0].rows:
        return None
    if not os.environ.get("MPLCONFIGDIR"):
        os.environ["MPLCONFIGDIR"] = "/tmp/mplcache"
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    first = pricing.results[0]
    rows = first.rows
    strikes = [r.strike for r in rows]

    fig, axes = plt.subplots(1, 2, figsize=(8.0, 3.0), dpi=150)
    try:
        axes[0].plot(strikes, [r.mc_euro for r in rows], marker="o", label="MC Euro")
        axes[0].plot(strikes, [r.bs_euro for r in rows], marker="s", linestyle="--", label="BS Euro")
        axes[0].plot(strikes, [r.mc_american for r in rows], marker="^", label="MC Amer (LSM)")
        axes[0].set(
            title=f"{pricing.context.symbol} Prices ({first.meta.days}d)",
            xlabel="Strike",
            ylabel=f"Price ({pricing.context.currency})",
        )
        axes[0].legend(fontsize=7)
        axes[0].grid(True, alpha=0.3)

        axes[1].plot(strikes, [r.iv * 100 for r in rows], marker="o", color="#6d28d9")
        axes[1].set(
            title="Volatility Used by Strike",
            xlabel="Strike",
            ylabel="Volatility (%)",
        )
        axes[1].grid(True, alpha=0.3)
        fig.tight_layout()

        img_buf = io.BytesIO()
        fig.savefig(img_buf, format="png", dpi=150, bbox_inches="tight")
        return img_buf.getvalue()
    finally:
        plt.close(fig)


def generate_pdf_report(run: SimulationRun) -> bytes:
    pricing = parse_run_response(run)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=0.6 * inch,
        rightMargin=0.6 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
    )
    styles = getSampleStyleSheet()
    story = []

    story.append(Paragraph("QuantLab — Monte Carlo Option Pricing Report", styles["Title"]))
    story.append(
        Paragraph(
            f"Run #{run.id} | Ticker: <b>{run.symbol}</b> | "
            f"Generated: {run.created_at.strftime('%Y-%m-%d %H:%M:%S UTC')} | "
            f"Engine v{run.engine_version}",
            styles["Normal"],
        )
    )
    story.append(Spacer(1, 10))

    # Parameters & Provenance summary
    meta_rows = [
        ["Parameter", "Value", "Provenance / Details"],
        ["Spot Price", f"{run.spot:,.4f} {run.currency}", run.spot_source],
        ["Risk-Free Rate (r)", f"{run.r:.4%}", run.curve_source],
        ["Dividend Yield (q)", f"{run.q:.4%}", run.q_source],
        ["Historical Vol (EWMA)", f"{run.hist_vol:.2%}", pricing.context.close_source],
        ["Simulation Config", f"{run.total_paths:,} paths (pairs={run.pairs:,}), seed={run.seed}", f"Exec: {run.execution_time_ms:.1f} ms"],
    ]
    meta_table = Table(meta_rows, colWidths=[1.6 * inch, 2.0 * inch, 3.6 * inch])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#101A2A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.whitesmoke),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 12))

    # Chart embedding
    png_bytes = _render_chart_png(pricing)
    if png_bytes is not None:
        story.append(Image(io.BytesIO(png_bytes), width=7.1 * inch, height=2.65 * inch))
        story.append(Spacer(1, 10))

    # Strike-level pricing & Greeks table (first expiry)
    first = pricing.results[0]
    story.append(
        Paragraph(
            f"Strike-Level Pricing, Confidence Intervals & Greeks — "
            f"Expiry {first.meta.expiry} ({first.meta.days}d, {first.meta.steps} steps)",
            styles["Heading3"],
        )
    )
    table_data = [
        ["Type", "Strike", "Vol", "MC Euro", "95% CI", "BS Euro", "MC Amer", "MC Δ", "MC Γ", "MC ν", "MC θ/d"]
    ]
    for r in first.rows[:25]:
        table_data.append(
            [
                r.type.upper(),
                f"{r.strike:,.2f}",
                f"{r.iv:.2%}",
                f"{r.mc_euro:,.3f}",
                f"±{r.mc_euro_ci95:.3f}",
                f"{r.bs_euro:,.3f}",
                f"{r.mc_american:,.3f}",
                f"{r.mc_delta:.3f}",
                f"{r.mc_gamma:.4f}",
                f"{r.mc_vega:.3f}",
                f"{r.mc_theta:.4f}",
            ]
        )
    price_table = Table(table_data, repeatRows=1)
    price_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.whitesmoke),
                ("FONTSIZE", (0, 0), (-1, -1), 7),
                ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("PADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    story.append(price_table)
    story.append(Spacer(1, 10))

    if first.exotics:
        ex_text = " | ".join(f"{e.name}: {e.price:.4f} (±{e.ci95:.4f})" for e in first.exotics)
        story.append(Paragraph(f"<b>ATM Exotics:</b> {ex_text}", styles["Normal"]))
        story.append(Spacer(1, 8))

    story.append(Paragraph("<b>Assumptions & Limitations</b>", styles["Heading4"]))
    story.append(Paragraph(pricing.notes, styles["Normal"]))

    doc.build(story)
    return buf.getvalue()
