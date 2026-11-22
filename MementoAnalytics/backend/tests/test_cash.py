from datetime import date

import pytest

from memento.closing import cash_closings
from memento.contract import ImportBatch
from memento.revenue import calculate_revenue
from memento.settings import Settings

from test_revenue import session, pay


def test_overnight_cash_uses_shift_and_excludes_wallet_tenders():
    data = ImportBatch.model_validate({
        "sessions": [session(event_id="event")],
        "shifts": [dict(id="shift", booth_id="b", employee_id="e",
                        starts_at="2026-11-20T12:00:00Z", ends_at="2026-11-20T18:00:00Z",
                        status="closed", opening_centavos=1000, actual_centavos=1300)],
        "payments": [pay("cash1", 500, 17), pay("wallet1", 9000, 17, "gcash")],
        "refunds": [pay("refund", 100, 17, status="completed")],
        "cash_adjustments": [
            dict(id="a", shift_id="shift", occurred_at="2026-11-20T17:45:00Z",
                 amount_centavos=200, direction="added", reason="Float"),
            dict(id="b", shift_id="shift", occurred_at="2026-11-20T17:50:00Z",
                 amount_centavos=250, direction="removed", reason="Drop"),
        ],
    })
    row, = cash_closings(data, calculate_revenue(data, Settings()))
    assert row.day == date(2026, 11, 21)
    assert row.expected == 1350 and row.variance == -50 and row.status == "shortage"
    assert row.breakdown == dict(opening=1000, sales=500, refunds=-100, cash_added=200, cash_removed=-250)
    assert row.event_ids == {"event"}


@pytest.mark.parametrize("count,state,expected_status,variance", [
    (None, "closed", "awaiting_count", None), (0, "closed", "shortage", -500),
    (500, "closed", "balanced", 0), (700, "closed", "overage", 200),
    (None, "open", "pending", None),
])
def test_cash_closing_states(count, state, expected_status, variance):
    data = ImportBatch.model_validate({
        "shifts": [dict(id="shift", booth_id="b", employee_id="e",
                        starts_at="2026-11-20T02:00:00Z", ends_at="2026-11-20T12:00:00Z",
                        status=state, opening_centavos=500, actual_centavos=count)],
    })
    row, = cash_closings(data, calculate_revenue(data, Settings()))
    assert (row.status, row.variance) == (expected_status, variance)
    assert row.actual == count
