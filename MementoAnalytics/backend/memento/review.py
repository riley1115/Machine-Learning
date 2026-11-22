from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import StringConstraints

from .contract import StrictModel
from .db import Alert
from .importer import lock_writes


class Review(StrictModel):
    status: Literal["resolved", "confirmed_issue"]
    notes: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


def record_review(db, key: str, review: Review, reviewer: str) -> Alert | None:
    lock_writes(db)
    alert = db.get(Alert, key)
    if alert is None or not alert.active:
        return None
    alert.status = review.status
    alert.reviewer = reviewer
    alert.reviewed_at = datetime.now(UTC)
    alert.notes = review.notes
    db.flush()
    return alert
