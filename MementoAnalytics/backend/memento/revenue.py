from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

from .contract import ImportBatch, Payment, PosSession, Refund
from .settings import Settings

MANILA = ZoneInfo("Asia/Manila")


def report_day(instant: datetime) -> date:
    return instant.astimezone(MANILA).date()


@dataclass(frozen=True)
class Entry:
    item: Payment | Refund
    session: PosSession

    @property
    def net(self) -> int:
        return self.item.amount_centavos if isinstance(self.item, Payment) else -self.item.amount_centavos

    @property
    def day(self) -> date:
        return report_day(self.item.occurred_at)


@dataclass(frozen=True)
class SessionTotal:
    session: PosSession
    expected: int
    recorded: int
    paid_at: datetime | None
    issue: str | None

    @property
    def variance(self) -> int:
        return self.recorded - self.expected


@dataclass(frozen=True)
class Revenue:
    entries: list[Entry]
    duplicates: list[tuple[Entry, Entry]]
    sessions: list[SessionTotal]


def expected_price(session: PosSession) -> int:
    return session.package_price_centavos + sum(item.unit_price_centavos * item.quantity for item in session.addons)


def paid_time(expected: int, entries: list[Entry], session: PosSession) -> datetime | None:
    if session.status == "void":
        return None
    total = 0
    for entry in entries:
        total += entry.net
        if isinstance(entry.item, Payment) and total >= expected:
            return entry.item.occurred_at
    if expected == 0 and session.status == "completed":
        return session.recorded_at
    return None


def session_issue(session: PosSession, expected: int, entries: list[Entry], tolerance: int) -> str | None:
    if session.status == "pending":
        return None
    if session.status == "void":
        return "unapproved_void" if session.void_approved_by is None else None
    if not any(isinstance(entry.item, Payment) and entry.net > 0 for entry in entries) and expected > 0:
        return "missing_payment"
    variance = sum(entry.net for entry in entries) - expected
    if variance < -tolerance:
        return "underpaid"
    if variance > tolerance:
        return "overpaid"
    return None


def calculate_revenue(batch: ImportBatch, config: Settings) -> Revenue:
    sessions = {session.id: session for session in batch.sessions}
    finalized = [payment for payment in batch.payments if payment.status == "settled"]
    finalized.extend(refund for refund in batch.refunds if refund.status == "completed")
    finalized.sort(key=lambda item: (item.occurred_at, item.id, isinstance(item, Refund)))
    references, accepted, duplicates = {}, [], []
    per_session = defaultdict(list)
    for item in finalized:
        entry = Entry(item, sessions[item.session_id])
        if item.reference is not None:
            key = (item.method, item.reference)
            if key in references:
                duplicates.append((entry, references[key]))
                continue
            references[key] = entry
        accepted.append(entry)
        per_session[item.session_id].append(entry)
    totals = []
    for session in batch.sessions:
        entries = per_session[session.id]
        expected = expected_price(session)
        totals.append(SessionTotal(
            session, expected, sum(entry.net for entry in entries),
            paid_time(expected, entries, session),
            session_issue(session, expected, entries, config.tolerance),
        ))
    return Revenue(accepted, duplicates, totals)
