from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import select

from memento.closing import cash_closings
from memento.contract import ImportBatch
from memento.db import Alert, SessionLocal
from memento.detection import daily_signals, find_alerts, persist_alerts, score_closings
from memento.importer import import_batch
from memento.revenue import calculate_revenue
from memento.review import Review, record_review
from memento.settings import Settings

SAMPLE = Path(__file__).resolve().parents[2] / "samples" / "demo-pos.json"


def demo():
    return ImportBatch.model_validate_json(SAMPLE.read_bytes())


def test_repeated_employee_and_missing_count_are_separate():
    alerts = {item.key: item for item in find_alerts(demo(), Settings())}
    repeat = alerts["underpaid:session-2026-11-20-1-1"]
    assert repeat.repeated and repeat.severity == "critical"
    assert alerts["cash_variance:shift-2026-11-20-3"].detail()["variance_centavos"] == -23500
    assert alerts["missing_cash_count:shift-2026-11-21-2"].variance is None
    assert any(alert.kind == "duplicate_reference" for alert in alerts.values())
    assert any(alert.kind == "unmatched_statement_credit" for alert in alerts.values())


def test_isolation_forest_uses_strictly_older_comparable_closings():
    batch, config = demo(), Settings()
    closings = cash_closings(batch, calculate_revenue(batch, config))
    scores = score_closings(closings, config)
    assert "shift-2026-11-05-3" not in scores
    target = next(row for row in closings if row.period.id == "shift-2026-11-20-3")
    past = [row for row in closings if row.occurred_at <= target.occurred_at]
    assert scores[target.period.id] == score_closings(past, config)[target.period.id]


def test_rolling_z_score_requires_14_prior_days_and_excludes_future():
    config, batch = Settings(), demo()
    revenue = calculate_revenue(batch, config)
    signals = daily_signals(revenue)
    first = date(2026, 10, 30)
    assert all(signals[("b1", first + timedelta(days=offset))].score is None for offset in range(14))
    day = first + timedelta(days=14)
    assert signals[("b1", day)].score is not None
    earlier = type(revenue)([entry for entry in revenue.entries if entry.day <= day], [], [])
    assert daily_signals(earlier)[("b1", day)] == signals[("b1", day)]


def test_rerun_and_corrected_closing_preserve_review_and_deactivate_stale_alert():
    batch, config = demo(), Settings()
    with SessionLocal() as db, db.begin():
        _, current = import_batch(db, batch)
        alerts = find_alerts(current, config)
        persist_alerts(db, alerts)
        key = "cash_variance:shift-2026-11-20-3"
        alert = record_review(db, key, Review(status="confirmed_issue", notes="Count verified"), "Test reviewer")
        before = alert.reviewed_at
        persist_alerts(db, alerts)
        db.flush()
        updated = db.get(Alert, key)
        assert (updated.status, updated.notes, updated.reviewer, updated.reviewed_at) == (
            "confirmed_issue", "Count verified", "Test reviewer", before)
        shift = next(row for row in batch.shifts if row.id == "shift-2026-11-20-3")
        correction = shift.model_copy(update={"version": 2, "actual_centavos": updated.detail["expected_centavos"]})
        inserted, current = import_batch(db, ImportBatch(shifts=[correction]))
        assert inserted == 1
        persist_alerts(db, find_alerts(current, config))
        assert db.get(Alert, key).active is False
        assert db.get(Alert, key).notes == "Count verified"
        assert len(list(db.scalars(select(Alert).where(Alert.key == key)))) == 1
        db.rollback()
