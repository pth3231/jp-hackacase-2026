"""Shipment transition log and scan events.

Revision ID: 0006
Revises: 0005
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | Sequence[str] | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "shipment_transitions",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("shipment_id", sa.Uuid, sa.ForeignKey("shipments.id"), nullable=False),
        sa.Column("from_status", sa.String, nullable=False),
        sa.Column("to_status", sa.String, nullable=False),
        sa.Column("actor_id", sa.Uuid, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("lat", sa.Float),
        sa.Column("lng", sa.Float),
    )
    op.create_index("ix_shipment_transitions_shipment", "shipment_transitions", ["shipment_id"])
    op.create_table(
        "scan_events",
        sa.Column("id", sa.Uuid, primary_key=True),
        sa.Column("shipment_id", sa.Uuid, sa.ForeignKey("shipments.id")),
        sa.Column("driver_id", sa.Uuid, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("step", sa.String, nullable=False),
        sa.Column("vehicle", sa.String, nullable=False),
        sa.Column("segment", sa.Integer),
        sa.Column("accepted", sa.Boolean, nullable=False),
        sa.Column("reason", sa.String),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("lat", sa.Float),
        sa.Column("lng", sa.Float),
    )
    # One accepted scan per step and segment: a replay cannot be stored even by a race.
    op.create_index(
        "uq_scan_events_accepted",
        "scan_events",
        ["shipment_id", "step", "segment"],
        unique=True,
        postgresql_where=sa.text("accepted"),
    )


def downgrade() -> None:
    op.drop_table("scan_events")
    op.drop_table("shipment_transitions")
