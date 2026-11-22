from datetime import date

import pytest

from memento.contract import ImportBatch
from memento.revenue import calculate_revenue
from memento.settings import Settings


def session(**changes):
    return {
        "id": "s1", "booth_id": "b", "employee_id": "e", "package_id": "pkg",
        "package_price_centavos": 10000, "recorded_at": "2026-11-20T01:00:00Z",
        "status": "completed", **changes,
    }


def pay(key, amount, hour=2, method="cash", **changes):
    return {
        "id": key, "amount_centavos": amount, "method": method, "session_id": "s1",
        "shift_id": "shift", "occurred_at": f"2026-11-20T{hour:02}:00:00Z", "status": "settled", **changes,
    }


def compute(payments=(), refunds=(), **session_changes):
    return calculate_revenue(ImportBatch.model_validate({
        "sessions": [session(**session_changes)], "payments": list(payments), "refunds": list(refunds),
    }), Settings())


def test_partial_then_split_and_full_later_refund_retains_paid_session():
    partial = compute([pay("p1", 2000)])
    assert partial.sessions[0].paid_at is None and partial.sessions[0].issue == "underpaid"
    full = compute(
        [pay("p1", 2000), pay("p2", 8000, 3, "gcash")],
        [pay("r1", 2000, status="completed", occurred_at="2026-11-20T16:10:00Z"),
         pay("r2", 8000, method="gcash", status="completed", occurred_at="2026-11-21T02:00:00Z")],
    )
    assert full.sessions[0].recorded == 0 and full.sessions[0].paid_at.hour == 3
    assert [entry.day for entry in full.entries] == [date(2026, 11, 20)] * 2 + [date(2026, 11, 21)] * 2
    assert [entry.net for entry in full.entries] == [2000, 8000, -2000, -8000]


@pytest.mark.parametrize("amount,issue", [(9899, "underpaid"), (9900, None), (10100, None), (10101, "overpaid")])
def test_add_on_quantity_and_inclusive_tolerance(amount, issue):
    result = compute([pay("p1", amount)], package_price_centavos=8000,
                     addons=[dict(addon_id="a", unit_price_centavos=1000, quantity=2)])
    assert result.sessions[0].expected == 10000
    assert result.sessions[0].issue == issue


def test_nonfinal_transactions_pending_and_void():
    assert compute([pay("pending", 10000, status="pending"), pay("failed", 10000, status="failed"),
                    pay("voided", 10000, status="void")]).sessions[0].issue == "missing_payment"
    assert compute(status="pending").sessions[0].issue is None
    assert compute(status="void").sessions[0].issue == "unapproved_void"
    assert compute(status="void", void_approved_by="supervisor").sessions[0].issue is None


def test_duplicate_reference_is_method_specific_and_preserves_source_rows():
    data = [
        pay("p1", 4000, 2, "gcash", reference="ref"),
        pay("p2", 4000, 3, "gcash", reference="ref"),
        pay("p3", 6000, 4, "maya", reference="ref"),
    ]
    result = compute(data)
    assert [entry.item.id for entry in result.entries] == ["p1", "p3"]
    assert [(duplicate.item.id, original.item.id) for duplicate, original in result.duplicates] == [("p2", "p1")]
    assert result.sessions[0].recorded == 10000


def test_refund_before_full_payment_delays_paid_timestamp():
    result = compute(
        [pay("first", 6000, 2), pay("second", 4000, 4), pay("final", 3000, 5)],
        [pay("refund", 3000, 3, status="completed")],
    )
    assert result.sessions[0].paid_at.hour == 5
    assert result.sessions[0].recorded == 10000
