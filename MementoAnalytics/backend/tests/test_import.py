from copy import deepcopy

import pytest
from pydantic import ValidationError
from sqlalchemy import func, select

from memento.contract import ImportBatch
from memento.db import Revision, SessionLocal
from memento.importer import import_batch, read_current


def test_versioned_import_replay_and_conflict():
    first = ImportBatch.model_validate({"booths": [{"id": "test-booth", "name": "Original"}]})
    second = ImportBatch.model_validate({"booths": [{"id": "test-booth", "version": 2, "name": "Corrected"}]})
    with SessionLocal() as db, db.begin():
        assert import_batch(db, first)[0] == 1
        assert import_batch(db, first)[0] == 0
        assert import_batch(db, second)[0] == 1
        assert import_batch(db, first)[0] == 0
        assert next(b for b in read_current(db).booths if b.id == "test-booth").name == "Corrected"
        assert db.scalar(select(func.count()).select_from(Revision).where(Revision.external_id == "test-booth")) == 2
        altered = deepcopy(second.model_dump())
        altered["booths"][0]["name"] = "Different"
        with pytest.raises(ValueError, match="already has different data"):
            import_batch(db, ImportBatch.model_validate(altered))
        db.rollback()


@pytest.mark.parametrize("patch", [
    {"amount_centavos": -1}, {"amount_centavos": 1.2}, {"amount_centavos": "100"},
    {"method": "card"}, {"occurred_at": "2026-11-22T10:00:00"},
])
def test_invalid_transaction(patch):
    item = dict(id="p", session_id="s", shift_id="sh", amount_centavos=100,
                method="cash", occurred_at="2026-11-22T10:00:00Z", status="settled")
    with pytest.raises(ValidationError):
        ImportBatch.model_validate({"payments": [item | patch]})


def test_missing_parent_rejected_atomically():
    record = dict(id="bad-test-payment", session_id="unknown-test-session", shift_id="sh", amount_centavos=100,
                  method="cash", occurred_at="2026-11-22T10:00:00Z", status="settled")
    with pytest.raises(ValueError, match="unknown ID"), SessionLocal.begin() as db:
        import_batch(db, ImportBatch.model_validate({"payments": [record]}))
    with SessionLocal() as db:
        assert db.scalar(select(Revision).where(Revision.external_id == record["id"])) is None
