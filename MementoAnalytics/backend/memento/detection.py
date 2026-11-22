from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from statistics import fmean, pstdev

from sklearn.ensemble import IsolationForest
from sqlalchemy import select

from .closing import Closing, cash_closings
from .contract import ImportBatch, Shift
from .db import Alert
from .revenue import Revenue, calculate_revenue, report_day
from .settings import Settings
from .wallet import StatementException, wallet_closings

DETECTOR = "1.0"
SEVERITIES = ("info", "warning", "critical")
REASONS = {
    "missing_payment": "Completed session has no accepted settled payment",
    "underpaid": "Recorded revenue falls below the session price snapshot",
    "overpaid": "Recorded revenue exceeds the session price snapshot",
    "unapproved_void": "The POS did not supply a void approver",
    "duplicate_reference": "Another finalized transaction already claims this method and reference",
    "cash_variance": "Counted cash differs from the expected drawer balance",
    "wallet_variance": "Confirmed account balance differs from the expected balance",
    "missing_cash_count": "The closed shift has no confirmed cash count",
    "missing_channel_balance": "The closed period has no confirmed closing balance",
    "missing_statement_row": "No statement credit matches the recorded payment reference",
    "unmatched_statement_credit": "The statement credit has no recorded payment",
    "statement_amount_mismatch": "The statement amount differs from the recorded payment",
    "daily_revenue_anomaly": "Daily net revenue differs unusually from the previous 14 days",
}


@dataclass
class Candidate:
    key: str
    kind: str
    at: datetime
    expected: int | None = None
    actual: int | None = None
    booth_ids: frozenset[str] = frozenset()
    event_ids: frozenset[str] = frozenset()
    employee_id: str | None = None
    method: str | None = None
    source_id: str | None = None
    period_id: str | None = None
    severity: str = "warning"
    repeated: bool = False
    ml_score: float | None = None
    z_score: float | None = None
    extra: dict = field(default_factory=dict)

    @property
    def day(self) -> date:
        return report_day(self.at)

    @property
    def variance(self) -> int | None:
        if self.actual is None or self.expected is None:
            return None
        return self.actual - self.expected

    def detail(self):
        variance = self.variance
        return {
            "occurred_at": self.at.isoformat(),
            "expected_centavos": self.expected,
            "actual_centavos": self.actual,
            "variance_centavos": variance,
            "variance_percent": round(100 * variance / abs(self.expected), 2) if self.expected and variance is not None else None,
            "booth_ids": sorted(self.booth_ids),
            "event_ids": sorted(self.event_ids),
            "employee_id": self.employee_id,
            "method": self.method,
            "source_id": self.source_id,
            "period_id": self.period_id,
            "reason": REASONS[self.kind],
            "repeated": self.repeated,
            "ml_score": self.ml_score,
            "z_score": self.z_score,
            **self.extra,
        }


@dataclass(frozen=True)
class DailySignal:
    score: float | None
    state: str
    mean: int | None


def daily_signals(revenue: Revenue) -> dict[tuple[str, date], DailySignal]:
    net = defaultdict(int)
    for entry in revenue.entries:
        net[(entry.session.booth_id, entry.day)] += entry.net
    signals = {}
    for (booth, day), amount in net.items():
        previous = [(booth, day - timedelta(days=offset)) for offset in range(1, 15)]
        if any(key not in net for key in previous):
            signals[(booth, day)] = DailySignal(None, "insufficient_history", None)
            continue
        baseline = [net[key] for key in previous]
        average = fmean(baseline)
        deviation = pstdev(baseline)
        signals[(booth, day)] = DailySignal(
            (amount - average) / deviation if deviation else None,
            "scored" if deviation else "constant_baseline", round(average),
        )
    return signals


def money_severity(variance: int, config: Settings) -> str:
    if abs(variance) >= config.critical:
        return "critical"
    return "warning" if abs(variance) >= config.warning else "info"


def session_candidates(revenue: Revenue, config: Settings) -> list[Candidate]:
    alerts = []
    for row in revenue.sessions:
        if row.issue is None:
            continue
        session = row.session
        alerts.append(Candidate(
            f"{row.issue}:{session.id}", row.issue, session.recorded_at,
            row.expected, row.recorded, frozenset({session.booth_id}),
            frozenset({session.event_id}) if session.event_id else frozenset(),
            session.employee_id, source_id=session.id,
            severity=money_severity(row.variance, config) if row.issue != "unapproved_void" else "warning",
        ))
    for entry, original in revenue.duplicates:
        session, item = entry.session, entry.item
        if session.status == "pending":
            continue
        alerts.append(Candidate(
            f"duplicate_reference:{type(item).__name__}:{item.id}", "duplicate_reference", item.occurred_at,
            0, item.amount_centavos, frozenset({session.booth_id}),
            frozenset({session.event_id}) if session.event_id else frozenset(), session.employee_id, item.method,
            item.id, severity="warning", extra={"reference": item.reference, "accepted_source_id": original.item.id},
        ))
    return alerts


def closing_candidate(row: Closing, config: Settings) -> Candidate | None:
    if row.status in ("balanced", "pending"):
        return None
    is_cash = isinstance(row.period, Shift)
    if row.actual is None:
        kind = "missing_cash_count" if is_cash else "missing_channel_balance"
    else:
        kind = "cash_variance" if is_cash else "wallet_variance"
    return Candidate(
        f"{kind}:{row.period.id}", kind, row.occurred_at, row.expected, row.actual,
        row.booth_ids, row.event_ids, row.period.employee_id if is_cash else None, row.method,
        row.period.id, row.period.id,
        money_severity(row.variance, config) if row.variance is not None else "warning",
        extra={"starts_at": row.period.starts_at.isoformat(), "ends_at": row.period.ends_at.isoformat(),
               "breakdown": row.breakdown, "scope_pairs": sorted(row.scope_pairs, key=lambda pair: (pair[0], pair[1] or ""))},
    )


def closing_features(row: Closing) -> list[float]:
    return [
        row.variance, abs(row.variance), row.breakdown["sales"],
        row.variance / abs(row.expected) if row.expected else 0,
        int(row.expected != 0),
    ]


def score_closings(rows: list[Closing], config: Settings) -> dict[str, float]:
    groups = defaultdict(list)
    scores = {}
    for row in sorted(rows, key=lambda item: (item.occurred_at, item.period.id)):
        if not row.qualified:
            continue
        group = ("cash", row.period.booth_id) if isinstance(row.period, Shift) else ("wallet", row.method)
        prior = [item for item in groups[group] if item.occurred_at < row.occurred_at][-90:]
        if row.variance and len(prior) >= config.ml_min_history:
            model = IsolationForest(n_estimators=64, random_state=42, n_jobs=1)
            model.fit([closing_features(item) for item in prior])
            scores[row.period.id] = round(float(-model.decision_function([closing_features(row)])[0]), 6)
        groups[group].append(row)
    return scores


def repeat_keys(candidate: Candidate):
    if candidate.kind == "wallet_variance":
        return [("wallet", candidate.method)]
    if candidate.kind not in ("cash_variance", "underpaid", "overpaid", "missing_payment"):
        return []
    group = "cash" if candidate.kind == "cash_variance" else "session"
    keys = [(group, "booth", booth) for booth in candidate.booth_ids]
    if candidate.employee_id:
        keys.append((group, "employee", candidate.employee_id))
    return keys


def escalate(candidates: list[Candidate], config: Settings):
    last_seen = {}
    for item in sorted(candidates, key=lambda candidate: (candidate.at, candidate.key)):
        keys = repeat_keys(item)
        if any(key in last_seen and timedelta(0) <= item.at - last_seen[key] <= timedelta(days=config.repeat_days) for key in keys):
            item.repeated = True
            item.severity = SEVERITIES[min(SEVERITIES.index(item.severity) + 1, len(SEVERITIES) - 1)]
        for key in keys:
            last_seen[key] = item.at


def statement_candidate(row: Closing, match: StatementException, config: Settings) -> Candidate:
    entry = match.entry
    event = entry.session.event_id if entry else None
    return Candidate(
        f"{match.kind}:{row.period.id}:{match.source_id}", match.kind, row.occurred_at, match.expected, match.actual,
        frozenset({entry.session.booth_id}) if entry else row.booth_ids,
        frozenset({event}) if event else row.event_ids if entry is None else frozenset(),
        entry.session.employee_id if entry else None, row.method, match.source_id, row.period.id,
        money_severity(match.variance, config) if match.variance else "warning",
        extra={"reference": match.reference, "scope_pairs": (
            [(entry.session.booth_id, event)] if entry
            else sorted(row.scope_pairs, key=lambda pair: (pair[0], pair[1] or "")))},
    )


def find_alerts(batch: ImportBatch, config: Settings) -> list[Candidate]:
    revenue = calculate_revenue(batch, config)
    cash = cash_closings(batch, revenue)
    wallets, exceptions = wallet_closings(batch, revenue)
    alerts = session_candidates(revenue, config)
    for rows in (cash, wallets):
        scores = score_closings(rows, config)
        for row in rows:
            if candidate := closing_candidate(row, config):
                candidate.ml_score = scores.get(row.period.id)
                alerts.append(candidate)
            if row.method != "cash":
                alerts.extend(statement_candidate(row, item, config) for item in exceptions.get(row.period.id, ()))
    daily_entries = defaultdict(list)
    for entry in revenue.entries:
        daily_entries[(entry.session.booth_id, entry.day)].append(entry)
    for (booth, day), signal in daily_signals(revenue).items():
        if signal.score is None or abs(signal.score) < config.z_threshold:
            continue
        entries = daily_entries[(booth, day)]
        alerts.append(Candidate(
            f"daily_revenue_anomaly:{booth}:{day}", "daily_revenue_anomaly", entries[-1].item.occurred_at,
            signal.mean, sum(entry.net for entry in entries), frozenset({booth}),
            frozenset(entry.session.event_id for entry in entries if entry.session.event_id),
            severity="warning", z_score=round(signal.score, 4),
        ))
    escalate(alerts, config)
    return alerts


def persist_alerts(db, candidates: list[Candidate], start: date | None = None, end: date | None = None) -> int:
    selected = {item.key: item for item in candidates if (start is None or start <= item.day <= end)}
    query = select(Alert)
    if start is not None:
        query = query.where(Alert.report_date.between(start, end) | Alert.key.in_(selected))
    existing = {row.key: row for row in db.scalars(query)}
    for key, row in existing.items():
        if key not in selected:
            row.active = False
    for key, candidate in selected.items():
        alert = existing.get(key)
        if alert is None:
            alert = Alert(key=key, status="pending")
            db.add(alert)
        alert.report_date = candidate.day
        alert.kind = candidate.kind
        alert.severity = candidate.severity
        alert.detail = candidate.detail()
        alert.detector_version = DETECTOR
        alert.active = True
    return len(selected)
