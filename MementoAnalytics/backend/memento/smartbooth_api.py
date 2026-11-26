from datetime import date
from typing import Annotated

from fastapi import FastAPI, HTTPException, Response
from pydantic import Field

from .contract import AddOnLine, Identifier, ImportBatch, Payment, PosSession
from .dashboard import dashboard, resolve_filters
from .db import Alert
from .detection import DETECTOR, find_alerts
from .importer import validate_graph
from .settings import settings


class SmartBoothAddOnLine(AddOnLine):
    quantity: Annotated[int, Field(strict=True, gt=0, le=2_147_483_647)]


class SmartBoothSession(PosSession):
    addons: list[SmartBoothAddOnLine] = Field(default_factory=list)


class SmartBoothPayment(Payment):
    shift_id: Identifier | None = None


class SmartBoothSnapshot(ImportBatch):
    sessions: list[SmartBoothSession] = Field(default_factory=list)
    payments: list[SmartBoothPayment] = Field(default_factory=list)


app = FastAPI(title="SmartBooth Analytics", docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/internal/smartbooth/dashboard")
def smartbooth_dashboard(
    batch: SmartBoothSnapshot,
    response: Response,
    start: date | None = None,
    end: date | None = None,
    booth: str | None = None,
    event: str | None = None,
):
    response.headers["Cache-Control"] = "no-store"
    try:
        validate_graph(batch)
        start, end = resolve_filters(batch, start, end, booth, event)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error

    config = settings()
    alerts = [
        Alert(
            key=candidate.key,
            report_date=candidate.day,
            kind=candidate.kind,
            severity=candidate.severity,
            detail=candidate.detail(),
            detector_version=DETECTOR,
            status="pending",
        )
        for candidate in find_alerts(batch, config)
    ]
    return dashboard(batch, alerts, config, start, end, booth or None, event or None, "live", False)
