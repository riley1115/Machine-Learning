from collections import defaultdict, deque
from dataclasses import dataclass

from .closing import Closing, sales_and_refunds
from .contract import ImportBatch, Payment, in_period
from .revenue import Entry, Revenue


@dataclass(frozen=True)
class StatementException:
    kind: str
    source_id: str
    reference: str | None
    expected: int
    actual: int
    entry: Entry | None = None

    @property
    def variance(self) -> int:
        return self.actual - self.expected


def match_statement(entries, rows) -> list[StatementException]:
    credits = defaultdict(deque)
    for line in sorted(rows, key=lambda row: (row.occurred_at, row.id)):
        if line.direction == "credit":
            credits[line.reference].append(line)
    exceptions = []
    for entry in entries:
        if not isinstance(entry.item, Payment):
            continue
        payment = entry.item
        matches = credits[payment.reference]
        if not matches:
            exceptions.append(StatementException("missing_statement_row", payment.id, payment.reference, entry.net, 0, entry))
        else:
            match = matches.popleft()
            if match.amount_centavos != entry.net:
                exceptions.append(StatementException("statement_amount_mismatch", payment.id, payment.reference,
                                                     entry.net, match.amount_centavos, entry))
    for remaining in credits.values():
        for line in remaining:
            exceptions.append(StatementException("unmatched_statement_credit", line.id, line.reference, 0, line.amount_centavos))
    return exceptions


def wallet_closings(batch: ImportBatch, revenue: Revenue) -> tuple[list[Closing], dict[str, list[StatementException]]]:
    entries_by_method = defaultdict(list)
    for entry in revenue.entries:
        if entry.item.method != "cash":
            entries_by_method[entry.item.method].append(entry)
    adjustments = defaultdict(lambda: defaultdict(int))
    for item in batch.wallet_adjustments:
        adjustments[item.period_id][item.direction] += item.amount_centavos
    statements = defaultdict(list)
    for entry in batch.statement_rows:
        statements[entry.period_id].append(entry)
    rows, exceptions = [], {}
    for period in batch.channel_periods:
        entries = [entry for entry in entries_by_method[period.method] if in_period(entry.item.occurred_at, period)]
        rows.append(Closing(period, period.method, {
            "opening": period.opening_centavos,
            **sales_and_refunds(entries),
            "transfers_in": adjustments[period.id]["transfer_in"],
            "transfers_out": -adjustments[period.id]["transfer_out"],
            "fees": -adjustments[period.id]["fee"],
        }, frozenset(entry.session.event_id for entry in entries if entry.session.event_id),
            frozenset(entry.session.booth_id for entry in entries),
            frozenset((entry.session.booth_id, entry.session.event_id) for entry in entries)))
        if period.statement_imported or statements[period.id]:
            exceptions[period.id] = match_statement(entries, statements[period.id])
    return rows, exceptions
