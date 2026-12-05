"""Tests for simulation history CRUD and CSV/JSON/PDF report generation."""

from fastapi.testclient import TestClient
import numpy as np

from backend.app.main import app
import backend.app.services.pricing_service as pricing_service

client = TestClient(app)


def _mock_market(monkeypatch):
    closes = np.linspace(185.0, 200.0, 60)
    monkeypatch.setattr(
        pricing_service,
        "get_history",
        lambda sym: {
            "symbol": sym,
            "currency": "USD",
            "close": closes,
            "spot": 200.0,
            "spot_source": "Yahoo regular-market quote",
            "close_source": "Yahoo adjusted close",
        },
    )
    monkeypatch.setattr(pricing_service, "get_dividend_yield", lambda _s, _spot, ticker=None: 0.01)
    monkeypatch.setattr(
        pricing_service,
        "get_rate_curve",
        lambda _cur: {"points": [(1.0, 0.045)], "source": "FRED test"},
    )


def test_pricing_persists_history_and_generates_csv_json_pdf_reports(monkeypatch):
    _mock_market(monkeypatch)

    resp = client.post(
        "/api/price",
        json={
            "symbol": "AAPL",
            "days": "30",
            "nstrikes": 5,
            "pairs": 500,
            "seed": 42,
            "sigma": 0.22,
            "use_market_chain": False,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    run_id = body["run_id"]
    assert isinstance(run_id, int)

    # List history
    hist_resp = client.get("/api/history?symbol=AAPL")
    assert hist_resp.status_code == 200
    items = hist_resp.json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == run_id
    assert items[0]["symbol"] == "AAPL"

    # Detail retrieval
    detail_resp = client.get(f"/api/history/{run_id}")
    assert detail_resp.status_code == 200
    assert detail_resp.json()["pricing"]["context"]["symbol"] == "AAPL"

    # CSV export
    csv_resp = client.get(f"/api/reports/{run_id}/csv")
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    assert "mc_euro" in csv_resp.text
    assert "AAPL" in csv_resp.text

    # JSON export
    json_resp = client.get(f"/api/reports/{run_id}/json")
    assert json_resp.status_code == 200
    assert json_resp.json()["run_id"] == run_id

    # PDF export
    pdf_resp = client.get(f"/api/reports/{run_id}/pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-")

    # Delete run
    del_resp = client.delete(f"/api/history/{run_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True

    missing_resp = client.get(f"/api/history/{run_id}")
    assert missing_resp.status_code == 404
