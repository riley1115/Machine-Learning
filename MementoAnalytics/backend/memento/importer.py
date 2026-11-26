from collections import defaultdict

from sqlalchemy import select, text

from .contract import ImportBatch, in_period
from .db import Revision


def lock_writes(db):
    db.execute(text("SELECT pg_advisory_xact_lock(807514228)"))


def read_current(db) -> ImportBatch:
    rows = db.scalars(
        select(Revision).distinct(Revision.kind, Revision.external_id)
        .order_by(Revision.kind, Revision.external_id, Revision.version.desc())
    )
    current = defaultdict(list)
    for row in rows:
        current[row.kind].append(row.payload)
    return ImportBatch.model_validate(current)


def require(mapping, key, path):
    if key not in mapping:
        raise ValueError(f"{path} references unknown ID {key}")
    return mapping[key]


def require_time(instant, period, path):
    if not in_period(instant, period):
        raise ValueError(f"{path} timestamp is outside period {period.id}")


def check_periods(records, group):
    grouped = defaultdict(list)
    for record in records:
        grouped[group(record)].append(record)
    for periods in grouped.values():
        ordered = sorted(periods, key=lambda item: item.starts_at)
        for previous, current in zip(ordered, ordered[1:]):
            if previous.ends_at is None or previous.ends_at > current.starts_at:
                raise ValueError(f"Overlapping periods: {previous.id} and {current.id}")


def validate_graph(batch: ImportBatch):
    index = {}
    for kind in ImportBatch.model_fields:
        records = getattr(batch, kind)
        index[kind] = {item.id: item for item in records}
        if len(index[kind]) != len(records):
            raise ValueError(f"{kind} has duplicate IDs")
    check_periods(batch.shifts, lambda shift: shift.booth_id)
    check_periods(batch.channel_periods, lambda period: period.method)
    for session in batch.sessions:
        path = f"session {session.id}"
        for kind, key in (
            ("booths", session.booth_id), ("events", session.event_id), ("employees", session.employee_id),
            ("packages", session.package_id), ("employees", session.void_approved_by),
        ):
            if key is not None:
                require(index[kind], key, path)
        for addon in session.addons:
            require(index["addons"], addon.addon_id, path)
    for shift in batch.shifts:
        require(index["booths"], shift.booth_id, f"shift {shift.id}")
        require(index["employees"], shift.employee_id, f"shift {shift.id}")
    for item in [*batch.payments, *batch.refunds]:
        path = f"transaction {item.id}"
        session = require(index["sessions"], item.session_id, path)
        if item.shift_id is not None:
            shift = require(index["shifts"], item.shift_id, path)
            require_time(item.occurred_at, shift, path)
        if item.occurred_at < session.recorded_at:
            raise ValueError(f"{path} predates session {session.id}")
    for refund in batch.refunds:
        if refund.payment_id:
            payment = require(index["payments"], refund.payment_id, f"refund {refund.id}")
            if (refund.session_id, refund.method) != (payment.session_id, payment.method):
                raise ValueError(f"refund {refund.id} does not match the linked payment's session and method")
            if refund.occurred_at < payment.occurred_at:
                raise ValueError(f"refund {refund.id} predates the linked payment")
    for adjustment in batch.cash_adjustments:
        shift = require(index["shifts"], adjustment.shift_id, f"cash adjustment {adjustment.id}")
        require_time(adjustment.occurred_at, shift, f"cash adjustment {adjustment.id}")
    for entry in [*batch.wallet_adjustments, *batch.statement_rows]:
        period = require(index["channel_periods"], entry.period_id, f"channel entry {entry.id}")
        require_time(entry.occurred_at, period, f"channel entry {entry.id}")


def import_batch(db, batch: ImportBatch) -> tuple[int, ImportBatch]:
    lock_writes(db)
    existing = {
        (row.kind, row.external_id, row.version): row.payload
        for row in db.scalars(select(Revision).order_by(Revision.version))
    }
    latest = {(kind, external_id): version for kind, external_id, version in existing}
    inserted = 0
    for kind in ImportBatch.model_fields:
        for item in sorted(getattr(batch, kind), key=lambda record: record.version):
            key = (kind, item.id, item.version)
            payload = item.model_dump(mode="json")
            if key in existing:
                if existing[key] != payload:
                    raise ValueError(f"{kind}/{item.id} version {item.version} already has different data")
                continue
            identity = (kind, item.id)
            if item.version <= latest.get(identity, 0):
                raise ValueError(f"{kind}/{item.id} version {item.version} is stale")
            db.add(Revision(kind=kind, external_id=item.id, version=item.version, payload=payload))
            existing[key] = payload
            latest[identity] = item.version
            inserted += 1
    db.flush()
    current = read_current(db)
    validate_graph(current)
    return inserted, current
