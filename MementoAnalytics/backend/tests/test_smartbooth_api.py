import asyncio

import httpx
import pytest
from pydantic import ValidationError

from memento.contract import ImportBatch
from memento.smartbooth_api import app

URL = "/api/internal/smartbooth/dashboard"


def request(batch, params=None):
    async def send():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.post(URL, json=batch, params=params)

    return asyncio.run(send())


def session_snapshot():
    return {
        "booths": [{"id": "booth-01", "name": "Booth 01"}],
        "employees": [{"id": "employee-1", "name": "Attendant"}],
        "packages": [{"id": "package-1", "name": "Classic", "price_centavos": 40000}],
        "addons": [{"id": "addon-1", "name": "Photo Strip", "price_centavos": 3000}],
        "sessions": [{
            "id": "session-1",
            "booth_id": "booth-01",
            "employee_id": "employee-1",
            "package_id": "package-1",
            "package_price_centavos": 30000,
            "addons": [{"addon_id": "addon-1", "unit_price_centavos": 2500, "quantity": 2}],
            "recorded_at": "2026-11-25T16:00:00Z",
            "status": "completed",
        }],
        "payments": [{
            "id": "payment-1",
            "session_id": "session-1",
            "method": "cash",
            "amount_centavos": 35000,
            "occurred_at": "2026-11-25T16:01:00Z",
            "status": "settled",
        }],
    }


def test_live_session_uses_original_sale_prices_without_a_cash_closing():
    batch = session_snapshot()
    filters = {"start": "2026-11-26", "end": "2026-11-26", "booth": "booth-01"}
    response = request(batch, filters)
    assert response.status_code == 200
    result = response.json()
    assert result["source"] == "live"
    assert result["review_enabled"] is False
    assert result["kpi"]["paid_sessions"] == 1
    assert result["kpi"]["revenue_centavos"] == 35000
    assert result["session_variance"]["expected_centavos"] == 35000
    assert result["cash_recent"] == result["closings"] == result["alerts"] == []
    assert request(batch, filters).json() == result


def test_live_snapshot_flags_duplicate_cashless_references_without_counting_twice():
    batch = session_snapshot()
    session, = batch["sessions"]
    payment, = batch["payments"]
    payment.update(method="maya", reference="txn-1", shift_id=None)
    batch["sessions"].append(session | {"id": "session-2", "recorded_at": "2026-11-25T16:02:00Z"})
    batch["payments"].append(payment | {
        "id": "payment-2", "session_id": "session-2", "occurred_at": "2026-11-25T16:03:00Z",
    })

    response = request(batch)
    assert response.status_code == 200
    result = response.json()
    assert result["kpi"]["revenue_centavos"] == 35000
    assert result["kpi"]["paid_sessions"] == 1
    assert {alert["kind"] for alert in result["alerts"]} == {"duplicate_reference", "missing_payment"}
    assert result["anomaly_stats"]["by_status"] == {"pending": 2}


def test_live_snapshot_rejects_unknown_shift_when_explicitly_supplied():
    batch = session_snapshot()
    batch["payments"][0]["shift_id"] = "unknown"
    response = request(batch)
    assert response.status_code == 422
    assert response.json()["detail"] == "transaction payment-1 references unknown ID unknown"


def test_live_snapshot_accepts_add_on_quantities_supported_by_smartbooth():
    batch = session_snapshot()
    session, = batch["sessions"]
    session["addons"][0]["quantity"] = 1001
    total = 30000 + 2500 * 1001
    batch["payments"][0]["amount_centavos"] = total
    response = request(batch)
    assert response.status_code == 200
    assert response.json()["kpi"]["revenue_centavos"] == total


def test_standalone_import_still_requires_payment_shift():
    with pytest.raises(ValidationError, match="shift_id"):
        ImportBatch.model_validate(session_snapshot())
