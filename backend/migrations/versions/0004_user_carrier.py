"""users.carrier: a driver (role delivery) belongs to a carrier"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("carrier", sa.String(100)))
    op.create_check_constraint(
        "users_driver_has_carrier", "users", "role <> 'delivery' OR carrier IS NOT NULL"
    )


def downgrade() -> None:
    op.drop_constraint("users_driver_has_carrier", "users", type_="check")
    op.drop_column("users", "carrier")
