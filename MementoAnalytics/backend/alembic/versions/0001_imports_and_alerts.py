"""Add immutable POS revisions and analytics alerts."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "pos_revision",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("external_id", sa.String(100), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("payload", JSONB(), nullable=False),
        sa.Column("imported_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("kind", "external_id", "version", name="uq_pos_revision_version"),
        sa.CheckConstraint("version > 0", name="ck_pos_revision_version"),
    )
    op.create_index("ix_pos_revision_current", "pos_revision", ["kind", "external_id", "version"])
    op.create_table(
        "analytics_alert",
        sa.Column("key", sa.Text(), primary_key=True),
        sa.Column("report_date", sa.Date(), nullable=False),
        sa.Column("kind", sa.String(48), nullable=False),
        sa.Column("severity", sa.String(12), nullable=False),
        sa.Column("detail", JSONB(), nullable=False),
        sa.Column("detector_version", sa.String(20), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("reviewer", sa.String(100)),
        sa.Column("reviewed_at", sa.DateTime(timezone=True)),
        sa.Column("notes", sa.Text()),
        sa.CheckConstraint("status IN ('pending', 'resolved', 'confirmed_issue')", name="ck_alert_status"),
    )
    op.create_index("ix_analytics_alert_active_date", "analytics_alert", ["active", "report_date"])


def downgrade():
    op.drop_table("analytics_alert")
    op.drop_table("pos_revision")
