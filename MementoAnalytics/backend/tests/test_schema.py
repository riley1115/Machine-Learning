from sqlalchemy import inspect

from memento.db import engine


def test_migration():
    schema = inspect(engine)
    assert {"alembic_version", "pos_revision", "analytics_alert"} <= set(schema.get_table_names())
    assert any(
        rule["name"] == "uq_pos_revision_version"
        for rule in schema.get_unique_constraints("pos_revision")
    )
