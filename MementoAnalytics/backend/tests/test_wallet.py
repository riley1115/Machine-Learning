from memento.contract import ImportBatch
from memento.revenue import calculate_revenue
from memento.settings import Settings
from memento.wallet import wallet_closings

from test_revenue import session, pay


def period(**changes):
    return dict(id="channel", method="gcash", starts_at="2026-11-20T01:00:00Z",
                ends_at="2026-11-20T09:00:00Z", status="closed", opening_centavos=5000,
                actual_centavos=9150, balance_source="statement") | changes


def statement(id, reference, amount, direction="credit"):
    return dict(id=id, reference=reference, amount_centavos=amount, direction=direction,
                period_id="channel", occurred_at="2026-11-20T03:00:00Z")


def test_wallet_only_uses_its_method_refunds_and_adjustments():
    data = ImportBatch.model_validate({
        "sessions": [session()],
        "payments": [pay("wallet", 3000, method="gcash"), pay("cash", 9000), pay("maya", 6000, method="maya")],
        "refunds": [pay("refund", 500, method="gcash", status="completed")],
        "channel_periods": [period()],
        "wallet_adjustments": [
            dict(id=direction, period_id="channel", occurred_at="2026-11-20T05:00:00Z",
                 direction=direction, amount_centavos=amount, reason="manual")
            for direction, amount in [("transfer_in", 3000), ("transfer_out", 1000), ("fee", 200)]
        ],
    })
    rows, exceptions = wallet_closings(data, calculate_revenue(data, Settings()))
    assert rows[0].expected == 9300
    assert rows[0].variance == -150
    assert rows[0].status == "shortage"
    assert exceptions == {}


def test_statement_exact_missing_orphan_mismatch_and_missing_closing():
    data = ImportBatch.model_validate({
        "sessions": [session()],
        "payments": [pay(key, 1000, method=method, reference=key if key != "other-method" else "orphan")
                     for key, method in [("match", "gcash"), ("missing", "gcash"), ("mismatch", "gcash"), ("other-method", "maya")]],
        "channel_periods": [period(actual_centavos=None, balance_source=None)],
        "statement_rows": [statement("a", "match", 1000), statement("b", "mismatch", 1050),
                           statement("c", "orphan", 2500), statement("d", "debit", 80, "debit")],
    })
    rows, exceptions = wallet_closings(data, calculate_revenue(data, Settings()))
    assert rows[0].status == "awaiting_balance" and rows[0].variance is None
    assert {item.kind: (item.reference, item.variance) for item in exceptions["channel"]} == {
        "missing_statement_row": ("missing", -1000),
        "statement_amount_mismatch": ("mismatch", 50),
        "unmatched_statement_credit": ("orphan", 2500),
    }


def test_empty_statement_is_distinct_from_no_import():
    data = ImportBatch.model_validate({
        "sessions": [session()], "payments": [pay("p", 200, method="gcash")],
        "channel_periods": [period(statement_imported=True)],
    })
    _, exceptions = wallet_closings(data, calculate_revenue(data, Settings()))
    assert [item.kind for item in exceptions["channel"]] == ["missing_statement_row"]
