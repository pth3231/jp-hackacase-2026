"""users and auth_events"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

ROLES = "'shipper', 'delivery', 'ops_viewer', 'ops_manager', 'super_admin'"
EVENTS = (
    "'signup', 'signin_ok', 'signin_fail', 'signin_locked', 'user_provisioned', "
    "'role_changed', 'user_activated', 'user_deactivated'"
)


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.String(254), nullable=False, unique=True),
        sa.Column("password_hash", sa.Text, nullable=False),
        sa.Column("role", sa.String(20), nullable=False),
        sa.Column("display_name", sa.String(100), nullable=False),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("failed_attempts", sa.Integer, nullable=False, server_default="0"),
        sa.Column("locked_until", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True)),
        sa.Column("created_by", UUID(as_uuid=True), sa.ForeignKey("users.id")),
        sa.CheckConstraint(f"role IN ({ROLES})", name="users_role_valid"),
    )
    op.create_table(
        "auth_events",
        sa.Column("id", sa.BigInteger, sa.Identity(), primary_key=True),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("event", sa.String(20), nullable=False),
        sa.Column("user_id", UUID(as_uuid=True)),
        sa.Column("actor_id", UUID(as_uuid=True)),
        sa.Column("role", sa.String(20)),
        sa.CheckConstraint(f"event IN ({EVENTS})", name="auth_events_valid"),
    )
    op.create_index("ix_auth_events_at", "auth_events", ["at"])
    op.create_index("ix_auth_events_event_at", "auth_events", ["event", "at"])


def downgrade() -> None:
    op.drop_table("auth_events")
    op.drop_table("users")
