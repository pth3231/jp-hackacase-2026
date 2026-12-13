"""order dispatch

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-13 11:48:02.046239

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0005"
down_revision: str | Sequence[str] | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "hubs",
        sa.Column("code", sa.String(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("served_by", sa.String(), nullable=True),
        sa.Column("lat", sa.Double(), nullable=False),
        sa.Column("lng", sa.Double(), nullable=False),
        sa.ForeignKeyConstraint(
            ["served_by"],
            ["hubs.code"],
        ),
        sa.PrimaryKeyConstraint("code"),
    )
    op.create_table(
        "vehicles",
        sa.Column("code", sa.String(), nullable=False),
        sa.Column("registration", sa.String(), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("zone", sa.String(), nullable=False),
        sa.Column("max_grams", sa.Integer(), nullable=False),
        sa.Column("max_litres", sa.Integer(), nullable=False),
        sa.Column("pallets", sa.Integer(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint("kind in ('truck','van')", name="vehicle_kind"),
        sa.CheckConstraint(
            "status in ('active','maintenance','out_of_service')", name="vehicle_status"
        ),
        sa.CheckConstraint(
            "zone in ('ambient','controlled','chilled','frozen')", name="vehicle_zone"
        ),
        sa.CheckConstraint("max_grams>0 and max_litres>0 and pallets>=0", name="vehicle_capacity"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
        sa.UniqueConstraint("registration"),
    )
    op.create_table(
        "orders",
        sa.Column("ref", sa.String(), nullable=False),
        sa.Column("shipper_id", sa.UUID(), nullable=False),
        sa.Column("shipper", sa.String(), nullable=False),
        sa.Column("address", sa.String(), nullable=False),
        sa.Column("submission_key", sa.String(), nullable=False),
        sa.Column("digest", sa.String(), nullable=False),
        sa.Column("fingerprint", sa.String(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("payment_method", sa.String(), nullable=False),
        sa.Column("payment_status", sa.String(), nullable=False),
        sa.Column("price_yen", sa.Integer(), nullable=False),
        sa.Column("saving_yen", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "payment_method in ('cash','card','bank_transfer')", name="order_method"
        ),
        sa.CheckConstraint("payment_status in ('unpaid','paid')", name="payment_state"),
        sa.CheckConstraint("status in ('accepted','cancelled','completed')", name="order_state"),
        sa.CheckConstraint("price_yen>=0 and saving_yen>=0", name="order_amount"),
        sa.ForeignKeyConstraint(
            ["shipper_id"],
            ["users.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("ref"),
        sa.UniqueConstraint("shipper_id", "submission_key"),
    )
    op.create_index(op.f("ix_orders_created_at"), "orders", ["created_at"], unique=False)
    op.create_index(op.f("ix_orders_fingerprint"), "orders", ["fingerprint"], unique=False)
    op.create_index(op.f("ix_orders_shipper_id"), "orders", ["shipper_id"], unique=False)
    op.create_table(
        "trips",
        sa.Column("vehicle_id", sa.Uuid(), nullable=False),
        sa.Column("route", sa.String(), nullable=False),
        sa.Column("direction", sa.String(), nullable=False),
        sa.Column("driver_id", sa.UUID(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint("direction in ('outbound','return')", name="trip_direction"),
        sa.ForeignKeyConstraint(
            ["driver_id"],
            ["users.id"],
        ),
        sa.ForeignKeyConstraint(
            ["vehicle_id"],
            ["vehicles.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_trips_vehicle_id"), "trips", ["vehicle_id"], unique=False)
    op.create_table(
        "billing_documents",
        sa.Column("order_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("number", sa.String(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("snapshot", sa.JSON(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint("kind in ('receipt','invoice','delivery_note')", name="document_kind"),
        sa.CheckConstraint(
            "status='void' or (status='issued' and issued_at is not null) or (st"
            "atus='prepared' and issued_at is null)",
            name="document_state",
        ),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("number"),
        sa.UniqueConstraint("order_id", "kind"),
    )
    op.create_table(
        "order_events",
        sa.Column("order_id", sa.Uuid(), nullable=False),
        sa.Column("actor_id", sa.UUID(), nullable=False),
        sa.Column("action", sa.String(), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(
            ["actor_id"],
            ["users.id"],
        ),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_order_events_order_id"), "order_events", ["order_id"], unique=False)
    op.create_table(
        "order_items",
        sa.Column("order_id", sa.Uuid(), nullable=False),
        sa.Column("description", sa.String(), nullable=False),
        sa.Column("goods", sa.String(), nullable=False),
        sa.Column("size", sa.String(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("grams", sa.Integer(), nullable=False),
        sa.Column("litres", sa.Integer(), nullable=False),
        sa.Column("pallets", sa.Integer(), nullable=False),
        sa.Column("zone", sa.String(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "quantity>0 and grams>0 and litres>0 and pallets>=0", name="item_dimensions"
        ),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_order_items_order_id"), "order_items", ["order_id"], unique=False)
    op.create_table(
        "shipments",
        sa.Column("order_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("reservation", sa.String(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint("reservation in ('hard','standard')", name="reservation_mode"),
        sa.CheckConstraint(
            "status in ('draft','reserved','confirmed','assigned','awaiting_pick"
            "up','picked_up','in_transit','delivered','cancelled','bumped','fail"
            "ed_pickup','failed_delivery','exception')",
            name="shipment_state",
        ),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("order_id"),
    )
    op.create_table(
        "trip_legs",
        sa.Column("trip_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("from_hub", sa.String(), nullable=False),
        sa.Column("to_hub", sa.String(), nullable=False),
        sa.Column("departs_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("arrives_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("disrupted", sa.Boolean(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint("arrives_at>departs_at and from_hub<>to_hub", name="leg_schedule"),
        sa.ForeignKeyConstraint(
            ["from_hub"],
            ["hubs.code"],
        ),
        sa.ForeignKeyConstraint(
            ["to_hub"],
            ["hubs.code"],
        ),
        sa.ForeignKeyConstraint(
            ["trip_id"],
            ["trips.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("trip_id", "position"),
    )
    op.create_index(op.f("ix_trip_legs_departs_at"), "trip_legs", ["departs_at"], unique=False)
    op.create_table(
        "shipment_legs",
        sa.Column("shipment_id", sa.Uuid(), nullable=False),
        sa.Column("leg_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("custody", sa.String(), nullable=False),
        sa.Column("released", sa.Boolean(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint("custody in ('planned','loaded','unloaded')", name="leg_custody"),
        sa.CheckConstraint("kind in ('truck','first_mile','last_mile')", name="leg_kind"),
        sa.ForeignKeyConstraint(
            ["leg_id"],
            ["trip_legs.id"],
        ),
        sa.ForeignKeyConstraint(
            ["shipment_id"],
            ["shipments.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("shipment_id", "leg_id"),
        sa.UniqueConstraint("shipment_id", "position"),
    )
    op.create_index(op.f("ix_shipment_legs_leg_id"), "shipment_legs", ["leg_id"], unique=False)
    # A snapshot must survive bulk SQL writes as well as ORM operations.
    op.execute("""
        CREATE FUNCTION guard_dispatch_document() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF (NEW.id, NEW.number, NEW.kind, NEW.order_id, NEW.snapshot::jsonb)
               IS DISTINCT FROM
               (OLD.id, OLD.number, OLD.kind, OLD.order_id, OLD.snapshot::jsonb)
               OR (OLD.issued_at IS NOT NULL AND NEW.issued_at IS DISTINCT FROM OLD.issued_at)
               OR (OLD.status = 'void' AND NEW.status <> 'void') THEN
                RAISE EXCEPTION 'immutable document fields' USING ERRCODE = '23514';
            END IF;
            RETURN NEW;
        END;
        $$
    """)
    op.execute("""
        CREATE TRIGGER dispatch_document_immutable BEFORE UPDATE ON billing_documents
        FOR EACH ROW EXECUTE FUNCTION guard_dispatch_document()
    """)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f("ix_shipment_legs_leg_id"), table_name="shipment_legs")
    op.drop_table("shipment_legs")
    op.drop_index(op.f("ix_trip_legs_departs_at"), table_name="trip_legs")
    op.drop_table("trip_legs")
    op.drop_table("shipments")
    op.drop_index(op.f("ix_order_items_order_id"), table_name="order_items")
    op.drop_table("order_items")
    op.drop_index(op.f("ix_order_events_order_id"), table_name="order_events")
    op.drop_table("order_events")
    op.drop_table("billing_documents")
    op.execute("DROP FUNCTION guard_dispatch_document()")
    op.drop_index(op.f("ix_trips_vehicle_id"), table_name="trips")
    op.drop_table("trips")
    op.drop_index(op.f("ix_orders_shipper_id"), table_name="orders")
    op.drop_index(op.f("ix_orders_fingerprint"), table_name="orders")
    op.drop_index(op.f("ix_orders_created_at"), table_name="orders")
    op.drop_table("orders")
    op.drop_table("vehicles")
    op.drop_table("hubs")
