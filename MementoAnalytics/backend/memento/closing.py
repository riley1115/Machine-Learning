from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime

from .contract import ChannelPeriod, ImportBatch, Shift, in_period
from .revenue import Entry, Revenue, report_day


@dataclass(frozen=True)
class Closing:
    period: Shift | ChannelPeriod
    method: str
    breakdown: dict[str, int]
    event_ids: frozenset[str]
    booth_ids: frozenset[str]
    scope_pairs: frozenset[tuple[str, str | None]] = frozenset()

    @property
    def occurred_at(self) -> datetime:
        return self.period.ends_at if self.period.status == "closed" else self.period.starts_at

    @property
    def day(self):
        return report_day(self.occurred_at)

    @property
    def expected(self) -> int:
        return sum(self.breakdown.values())

    @property
    def actual(self) -> int | None:
        return self.period.actual_centavos

    @property
    def variance(self) -> int | None:
        return None if self.actual is None else self.actual - self.expected

    @property
    def status(self) -> str:
        if self.period.status == "open":
            return "pending"
        if self.actual is None:
            return "awaiting_count" if self.method == "cash" else "awaiting_balance"
        if self.variance < 0:
            return "shortage"
        if self.variance > 0:
            return "overage"
        return "balanced"

    @property
    def qualified(self) -> bool:
        return self.period.status == "closed" and self.actual is not None


def sales_and_refunds(entries: list[Entry]) -> dict[str, int]:
    return {
        "sales": sum(max(row.net, 0) for row in entries),
        "refunds": sum(min(row.net, 0) for row in entries),
    }


def cash_closings(batch: ImportBatch, revenue: Revenue) -> list[Closing]:
    entries_by_shift = defaultdict(list)
    for entry in revenue.entries:
        if entry.item.shift_id is not None:
            entries_by_shift[entry.item.shift_id].append(entry)
    sessions_by_booth = defaultdict(list)
    for session in batch.sessions:
        sessions_by_booth[session.booth_id].append(session)
    adjustments = defaultdict(lambda: defaultdict(int))
    for item in batch.cash_adjustments:
        adjustments[item.shift_id][item.direction] += item.amount_centavos
    rows = []
    for shift in batch.shifts:
        shift_entries = entries_by_shift[shift.id]
        cash_entries = [entry for entry in shift_entries if entry.item.method == "cash"]
        events = {entry.session.event_id for entry in shift_entries}
        events.update(s.event_id for s in sessions_by_booth[shift.booth_id] if in_period(s.recorded_at, shift))
        rows.append(Closing(
            shift, "cash", {
                "opening": shift.opening_centavos,
                **sales_and_refunds(cash_entries),
                "cash_added": adjustments[shift.id]["added"],
                "cash_removed": -adjustments[shift.id]["removed"],
            },
            frozenset(events - {None}), frozenset({shift.booth_id}),
        ))
    return rows
