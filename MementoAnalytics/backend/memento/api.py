import hmac
import os
from datetime import date, timedelta
from typing import Annotated

from fastapi import FastAPI, Header, HTTPException, Response
from sqlalchemy import select, text

from .dashboard import available_dates, dashboard
from .db import Alert, SessionLocal
from .importer import read_current
from .review import Review, record_review
from .settings import settings

app = FastAPI(title="Memento Analytics", docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/api/health")
def health():
    with SessionLocal() as db:
        db.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.get("/api/analytics")
def analytics(response: Response, start: date | None = None, end: date | None = None,
              booth: str | None = None, event: str | None = None):
    response.headers["Cache-Control"] = "no-store"
    with SessionLocal() as db:
        db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        batch = read_current(db)
        if booth and booth not in {item.id for item in batch.booths}:
            raise HTTPException(422, "Unknown booth")
        if event and event not in {item.id for item in batch.events}:
            raise HTTPException(422, "Unknown event")
        _, latest = available_dates(batch)
        end = end or latest
        if end.year < 1901:
            raise HTTPException(422, "Choose a date on or after 1901.")
        start = start or end - timedelta(days=6)
        if start > end or (end - start).days >= 366 or start.year < 1901:
            raise HTTPException(422, "Choose a valid date range of up to 366 days.")
        alerts = list(db.scalars(select(Alert).where(Alert.active.is_(True), Alert.report_date.between(start, end))))
        source = os.getenv("MEMENTO_SOURCE", "demo")
        return dashboard(batch, alerts, settings(), start, end, booth or None, event or None,
                         source if source in ("live", "demo") else "demo", bool(os.getenv("MEMENTO_REVIEW_TOKEN")))


@app.post("/api/internal/alerts/{key}/review")
def review_alert(key: str, review: Review, authorization: Annotated[str | None, Header()] = None):
    token = os.getenv("MEMENTO_REVIEW_TOKEN")
    if not token:
        raise HTTPException(503, "Alert reviews are disabled on this server.")
    supplied = (authorization or "").encode()
    if not hmac.compare_digest(supplied, f"Bearer {token}".encode()):
        raise HTTPException(401, "Invalid reviewer access token.")
    with SessionLocal.begin() as db:
        reviewer = os.getenv("MEMENTO_REVIEWER", "Local reviewer")
        alert = record_review(db, key, review, reviewer)
        if alert is None:
            raise HTTPException(404, "This alert is no longer active.")
        return {"key": alert.key, "status": alert.status, "reviewer": alert.reviewer,
                "reviewed_at": alert.reviewed_at, "notes": alert.notes}
