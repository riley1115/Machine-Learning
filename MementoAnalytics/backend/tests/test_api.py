import asyncio

import httpx

from memento.api import app
from memento.cli import csv_batch
from memento.db import SessionLocal
from memento.importer import read_current

from test_detection import SAMPLE


def request(method, path, **options):
    async def send():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.request(method, path, **options)
    return asyncio.run(send())


def test_dashboard_applies_dates_booth_and_event_and_reads_database():
    full = request("GET", "/api/analytics")
    assert full.status_code == 200
    dashboard = full.json()
    assert dashboard["source"] == "demo"
    assert dashboard["filters"]["end"] == "2026-11-22"
    assert sum(row["net_centavos"] for row in dashboard["daily"]) == dashboard["kpi"]["revenue_centavos"]
    assert sum(row["count"] for row in dashboard["windows"]) == dashboard["kpi"]["paid_sessions"]
    assert any(row["status"] == "awaiting_count" for row in dashboard["cash_recent"])
    assert any(row["method"] == "gcash" and row["status"] == "shortage" for row in dashboard["closings"])
    narrow = request("GET", "/api/analytics?start=2026-11-21&end=2026-11-22&booth=b1&event=weekend")
    assert narrow.status_code == 200
    scoped = narrow.json()
    assert [row["id"] for row in scoped["revenue_by_booth"]] == ["b1"]
    assert [row["id"] for row in scoped["revenue_by_event"]] == ["weekend"]
    assert all(row["booth"] in ("Booth 01", None) for row in scoped["closings"])
    assert all("b1" in row["booth_ids"] and "weekend" in row["event_ids"] for row in scoped["alerts"])


def test_empty_range_and_invalid_filters():
    data = request("GET", "/api/analytics?start=2001-01-01&end=2001-01-02").json()
    assert not data["has_data"] and not data["alerts"] and data["kpi"]["paid_sessions"] == 0
    assert request("GET", "/api/analytics?booth=unknown").status_code == 422
    assert request("GET", "/api/analytics?start=2026-11-22&end=2026-11-21").status_code == 422
    assert request("GET", "/api/analytics?end=0001-01-01").status_code == 422


def test_read_only_and_protected_review_endpoint(monkeypatch):
    monkeypatch.setenv("MEMENTO_REVIEW_TOKEN", "test-review-token")
    assert request("POST", "/api/analytics", json={}).status_code == 405
    payload = {"status": "resolved", "notes": "Test review"}
    url = "/api/internal/alerts/does-not-exist/review"
    assert request("POST", url, json=payload).status_code == 401
    headers = {"Authorization": "Bearer test-review-token"}
    assert request("POST", url, json=payload, headers=headers).status_code == 404
    assert request("POST", url, json={"status": "pending", "notes": ""}, headers=headers).status_code == 422


def test_sample_csv_normalizes_types():
    row, = csv_batch(SAMPLE.with_name("statement.csv"), "maya-2026-11-22").statement_rows
    assert row.amount_centavos == 25900 and row.period_id == "maya-2026-11-22"
    with SessionLocal() as db:
        assert any(period.id == row.period_id for period in read_current(db).channel_periods)


def test_protected_review_saves_reviewer_and_notes(monkeypatch):
    from contextlib import contextmanager
    from types import SimpleNamespace

    from memento.db import Alert

    with SessionLocal() as db, db.begin():
        @contextmanager
        def existing_transaction():
            yield db

        monkeypatch.setattr("memento.api.SessionLocal", SimpleNamespace(begin=existing_transaction))
        monkeypatch.setenv("MEMENTO_REVIEW_TOKEN", "test-review-token")
        monkeypatch.setenv("MEMENTO_REVIEWER", "QA reviewer")
        key = "cash_variance:shift-2026-11-20-3"
        url = f"/api/internal/alerts/{key}/review"
        response = request("POST", url, headers={"Authorization": "Bearer test-review-token"},
                           json={"status": "resolved", "notes": "Verified with POS report"})
        assert response.status_code == 200
        updated = db.get(Alert, key)
        assert (updated.status, updated.reviewer, updated.notes) == ("resolved", "QA reviewer", "Verified with POS report")
        assert updated.reviewed_at is not None
        db.rollback()
