"""allow the admin_read audit event"""

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

BASE = (
    "'signup', 'signin_ok', 'signin_fail', 'signin_locked', 'user_provisioned', "
    "'role_changed', 'user_activated', 'user_deactivated'"
)


def _constraint(events: str) -> None:
    op.drop_constraint("auth_events_valid", "auth_events", type_="check")
    op.create_check_constraint("auth_events_valid", "auth_events", f"event IN ({events})")


def upgrade() -> None:
    _constraint(f"{BASE}, 'admin_read'")


def downgrade() -> None:
    op.execute("DELETE FROM auth_events WHERE event = 'admin_read'")
    _constraint(BASE)
