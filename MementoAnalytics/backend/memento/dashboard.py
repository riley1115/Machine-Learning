from collections import Counter, defaultdict
from datetime import date, datetime, timedelta

from .closing import Closing, cash_closings
from .contract import ImportBatch, Shift
from .db import Alert
from .detection import SEVERITIES, daily_signals
from .revenue import MANILA, calculate_revenue, report_day
from .settings import Settings
from .wallet import wallet_closings

SESSION_ISSUES = {"underpaid", "overpaid", "missing_payment", "unapproved_void", "duplicate_reference"}
CLOSING_VARIANCES = {"cash_variance", "wallet_variance"}


def days_between(first, last):
    return [first + timedelta(days=offset) for offset in range((last - first).days + 1)]


def available_dates(batch: ImportBatch) -> tuple[date, date]:
    instants = [item.occurred_at for item in [*batch.payments, *batch.refunds]]
    instants.extend(s.recorded_at for s in batch.sessions)
    instants.extend(period.ends_at or period.starts_at for period in [*batch.shifts, *batch.channel_periods])
    days = [report_day(instant) for instant in instants]
    today = datetime.now(MANILA).date()
    return (min(days), max(days)) if days else (today, today)


def resolve_filters(batch: ImportBatch, start: date | None, end: date | None,
                    booth: str | None, event: str | None) -> tuple[date, date]:
    if booth and booth not in {item.id for item in batch.booths}:
        raise ValueError("Unknown booth")
    if event and event not in {item.id for item in batch.events}:
        raise ValueError("Unknown event")
    end = end or available_dates(batch)[1]
    if end.year < 1901:
        raise ValueError("Choose a date on or after 1901.")
    start = start or end - timedelta(days=6)
    if start > end or (end - start).days >= 366 or start.year < 1901:
        raise ValueError("Choose a valid date range of up to 366 days.")
    return start, end


def describe_alert(row: Alert, booths, employees):
    data = dict(row.detail)
    data["booths"] = [booths.get(key, key) for key in data["booth_ids"]]
    data["employee"] = employees.get(data["employee_id"])
    return data | {
        "key": row.key, "kind": row.kind, "severity": row.severity,
        "status": row.status, "reviewer": row.reviewer, "reviewed_at": row.reviewed_at, "notes": row.notes,
        "detector_version": row.detector_version,
    }


def describe_closing(row: Closing, booths, alerts, exceptions):
    period = row.period
    is_cash = isinstance(period, Shift)
    kind = ("missing_cash_count" if is_cash else "missing_channel_balance") if row.actual is None else (
        "cash_variance" if is_cash else "wallet_variance")
    alert = alerts.get(f"{kind}:{period.id}")
    return {
        "id": period.id, "method": row.method, "booth": booths.get(period.booth_id) if is_cash else None,
        "occurred_at": row.occurred_at, "starts_at": period.starts_at, "ends_at": period.ends_at,
        "expected_centavos": row.expected, "actual_centavos": row.actual, "variance_centavos": row.variance,
        "variance_percent": round(100 * row.variance / abs(row.expected), 2) if row.expected and row.variance is not None else None,
        "status": row.status, "severity": alert.severity if alert else None, "ml_score": alert.detail["ml_score"] if alert else None,
        "breakdown": row.breakdown, "balance_source": None if is_cash else period.balance_source,
        "statement_checked": not is_cash and period.id in exceptions,
        "exceptions": [
            {"kind": item.kind, "reference": item.reference, "source_id": item.source_id,
             "expected_centavos": item.expected, "actual_centavos": item.actual, "variance_centavos": item.variance}
            for item in exceptions.get(period.id, ())
        ] if not is_cash else [],
    }


def ranked(values, names, total=None):
    return [
        {"id": key, "name": names.get(key, key) if key else "No event", "value": value,
         "share": round(value / total, 4) if total else None}
        for key, value in sorted(values.items(), key=lambda item: (-item[1], str(item[0])))
    ]


def variance_groups(sessions, names, group):
    totals = defaultdict(lambda: [0, 0])
    for row in sessions:
        values = totals[group(row.session)]
        values[0] += row.expected
        values[1] += row.recorded
    return [
        {"name": names.get(key, key), "expected_centavos": values[0], "actual_centavos": values[1],
         "variance_centavos": values[1] - values[0]}
        for key, values in sorted(totals.items(), key=lambda item: names.get(item[0], item[0]))
    ]


def dashboard(batch: ImportBatch, alerts: list[Alert], config: Settings, start, end, booth, event, source, review_enabled):
    booths = {item.id: item.name for item in batch.booths}
    events = {item.id: item.name for item in batch.events}
    employees = {item.id: item.name for item in batch.employees}
    packages = {item.id: item.name for item in batch.packages}
    available_first, available_last = available_dates(batch)
    revenue = calculate_revenue(batch, config)

    def direct(session):
        return (booth is None or session.booth_id == booth) and (event is None or session.event_id == event)

    def context(booth_ids, event_ids, scope_pairs=()):
        if booth is not None and event is not None and scope_pairs:
            return any(pair[0] == booth and pair[1] == event for pair in scope_pairs)
        return (booth is None or booth in booth_ids) and (event is None or event in event_ids)

    days = days_between(start, end)
    previous = start - timedelta(days=len(days))
    transactions = [item for item in revenue.entries if direct(item.session) and start <= item.day <= end]
    settled = [item for item in revenue.sessions if direct(item.session) and item.paid_at is not None]
    paid = [item for item in settled if start <= report_day(item.paid_at) <= end]
    prior_paid = sum(previous <= report_day(item.paid_at) < start for item in settled)
    prior_revenue = sum(item.net for item in revenue.entries if direct(item.session) and previous <= item.day < start)
    cohort = [item for item in revenue.sessions if direct(item.session) and start <= report_day(item.session.recorded_at) <= end]
    completed = [item for item in cohort if item.session.status == "completed"]

    daily = Counter()
    transaction_days = set()
    by_booth, by_event = Counter(), Counter()
    affected_booths = defaultdict(set)
    for item in transactions:
        daily[item.day] += item.net
        transaction_days.add(item.day)
        affected_booths[item.day].add(item.session.booth_id)
        by_booth[item.session.booth_id] += item.net
        by_event[item.session.event_id] += item.net

    counts = Counter()
    heatmap = [[0] * 24 for _ in range(7)]
    for item in paid:
        instant = item.paid_at.astimezone(MANILA)
        counts[instant.hour // 2 * 2] += 1
        heatmap[instant.weekday()][instant.hour] += 1
    windows = [{"hour": hour, "count": counts[hour], "share": round(counts[hour] / len(paid), 4) if paid else 0}
               for hour in range(0, 24, 2)]

    alert_by_key = {row.key: row for row in alerts}
    matching = [row for row in alerts if start <= row.report_date <= end and
                context(row.detail["booth_ids"], row.detail["event_ids"], row.detail.get("scope_pairs"))]
    matching.sort(key=lambda row: (
        SEVERITIES.index(row.severity), row.detail["ml_score"] is not None,
        row.detail["ml_score"] or 0, row.detail["occurred_at"], row.key,
    ), reverse=True)
    daily_alert_days = {row.report_date for row in matching if row.kind == "daily_revenue_anomaly"}
    cash = cash_closings(batch, revenue)
    wallet, exceptions = wallet_closings(batch, revenue)

    def closing_rows(rows):
        return [
            describe_closing(row, booths, alert_by_key, exceptions)
            for row in sorted(rows, key=lambda item: (item.occurred_at, item.period.id), reverse=True)
            if start <= row.day <= end and context(row.booth_ids, row.event_ids, row.scope_pairs)
        ]

    cash_rows = closing_rows(cash)
    wallet_rows = closing_rows(wallet)
    cash_alerts = [row for row in cash_rows if row["status"] in ("shortage", "overage")]
    cash_recent = [row for row in cash_rows if row["status"] in ("shortage", "overage", "awaiting_count")]
    signals = daily_signals(revenue)
    scored = sum(row.detail["ml_score"] is not None for row in matching)
    ml_eligible = sum(row.kind in CLOSING_VARIANCES for row in matching)
    return {
        "filters": {"start": start, "end": end, "booth": booth, "event": event},
        "available": {"start": available_first, "end": available_last},
        "options": {"booths": [{"id": k, "name": v} for k, v in sorted(booths.items(), key=lambda pair: pair[1])],
                    "events": [{"id": k, "name": v} for k, v in sorted(events.items(), key=lambda pair: pair[1])]},
        "source": source,
        "has_data": bool(transactions or paid or cohort or cash_rows or wallet_rows or matching),
        "review_enabled": review_enabled,
        "kpi": {
            "revenue_centavos": sum(daily.values()), "previous_revenue_centavos": prior_revenue,
            "paid_sessions": len(paid), "previous_paid_sessions": prior_paid,
            "peak": max(windows, key=lambda row: row["count"]) if paid else None,
            "cash_discrepancies": len(cash_alerts),
            "cash_severity": dict(Counter(row["severity"] for row in cash_alerts if row["severity"])),
        },
        "daily": [
            {"date": day, "net_centavos": daily[day], "activity": day in transaction_days,
             "flagged": day in daily_alert_days,
             "history": "scored" if any(signals[(key, day)].score is not None for key in affected_booths[day])
             else "constant_baseline" if any(signals[(key, day)].state == "constant_baseline" for key in affected_booths[day])
             else "insufficient_history"}
            for day in days
        ],
        "windows": windows, "heatmap": heatmap,
        "cash_recent": cash_recent,
        "closings": sorted([*cash_rows, *wallet_rows], key=lambda row: row["occurred_at"], reverse=True),
        "revenue_by_booth": ranked(by_booth, booths),
        "revenue_by_event": ranked(by_event, events),
        "sessions_by_booth": ranked(Counter(item.session.booth_id for item in paid), booths),
        "popular_packages": ranked(Counter(item.session.package_id for item in paid), packages, len(paid)),
        "session_variance": {
            "expected_centavos": sum(row.expected for row in completed),
            "actual_centavos": sum(row.recorded for row in completed),
            "by_booth": variance_groups(completed, booths, lambda session: session.booth_id),
            "by_employee": variance_groups(completed, employees, lambda session: session.employee_id),
            "flagged": [describe_alert(row, booths, employees) for row in matching if row.kind in SESSION_ISSUES],
        },
        "anomaly_stats": {
            "by_type": dict(Counter(row.kind for row in matching)),
            "by_severity": dict(Counter(row.severity for row in matching)),
            "by_status": dict(Counter(row.status for row in matching)),
            "scored": scored, "insufficient_history": ml_eligible - scored,
        },
        "alerts": [describe_alert(row, booths, employees) for row in matching],
    }
