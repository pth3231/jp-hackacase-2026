"""Which carrier operates each vehicle: its drivers may declare routes for it.

Revision ID: 0008
Revises: 0007
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: str | Sequence[str] | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("vehicles", sa.Column("carrier", sa.String, nullable=True))
    # docs/context/product-decisions.md C2: Asagiri runs the trucks, Hakusan the vans.
    op.execute(
        "update vehicles set carrier = case kind"
        " when 'truck' then 'Asagiri Transport' else 'Hakusan Delivery' end"
    )


def downgrade() -> None:
    op.drop_column("vehicles", "carrier")
