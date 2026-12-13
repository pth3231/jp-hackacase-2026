from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import JSON, DateTime, ForeignKey, Index, UniqueConstraint, text
from sqlalchemy import CheckConstraint as Check
from sqlalchemy.orm import Mapped, relationship
from sqlalchemy.orm import mapped_column as col

from app.db.base import Base


class Identified:
    id: Mapped[UUID] = col(primary_key=True, default=uuid4)


class Hub(Base):
    __tablename__ = "hubs"
    code: Mapped[str] = col(primary_key=True)
    name: Mapped[str]
    kind: Mapped[str]
    served_by: Mapped[str | None] = col(ForeignKey("hubs.code"))
    lat: Mapped[float]
    lng: Mapped[float]


class Vehicle(Identified, Base):
    __tablename__ = "vehicles"
    code: Mapped[str] = col(unique=True)
    registration: Mapped[str] = col(unique=True)
    kind: Mapped[str]
    status: Mapped[str]
    zone: Mapped[str]
    max_grams: Mapped[int]
    max_litres: Mapped[int]
    pallets: Mapped[int]
    carrier: Mapped[str | None]
    __table_args__ = (
        Check("kind in ('truck','van')", name="vehicle_kind"),
        Check("status in ('active','maintenance','out_of_service')", name="vehicle_status"),
        Check("zone in ('ambient','controlled','chilled','frozen')", name="vehicle_zone"),
        Check("max_grams>0 and max_litres>0 and pallets>=0", name="vehicle_capacity"),
    )


class Trip(Identified, Base):
    __tablename__ = "trips"
    vehicle_id: Mapped[UUID] = col(ForeignKey("vehicles.id"), index=True)
    vehicle: Mapped[Vehicle] = relationship()
    route: Mapped[str]
    direction: Mapped[str]
    driver_id: Mapped[UUID | None] = col(ForeignKey("users.id"))
    legs: Mapped[list["Leg"]] = relationship(back_populates="trip", order_by="Leg.position")
    __table_args__ = (Check("direction in ('outbound','return')", name="trip_direction"),)


class Leg(Identified, Base):
    __tablename__ = "trip_legs"
    trip_id: Mapped[UUID] = col(ForeignKey("trips.id"))
    trip: Mapped[Trip] = relationship(back_populates="legs")
    position: Mapped[int]
    from_hub: Mapped[str] = col(ForeignKey("hubs.code"))
    to_hub: Mapped[str] = col(ForeignKey("hubs.code"))
    departs_at: Mapped[datetime] = col(DateTime(timezone=True), index=True)
    arrives_at: Mapped[datetime] = col(DateTime(timezone=True))
    disrupted: Mapped[bool] = col(default=False)
    __table_args__ = (
        UniqueConstraint("trip_id", "position"),
        Check("arrives_at>departs_at and from_hub<>to_hub", name="leg_schedule"),
    )


class Order(Identified, Base):
    __tablename__ = "orders"
    ref: Mapped[str] = col(unique=True)
    shipper_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    shipper: Mapped[str]
    address: Mapped[str]
    submission_key: Mapped[str]
    digest: Mapped[str]
    fingerprint: Mapped[str] = col(index=True)
    status: Mapped[str]
    payment_method: Mapped[str]
    payment_status: Mapped[str]
    price_yen: Mapped[int]
    saving_yen: Mapped[int]
    created_at: Mapped[datetime] = col(DateTime(timezone=True), index=True)
    items: Mapped[list["Item"]] = relationship()
    shipment: Mapped["Shipment"] = relationship(back_populates="order")
    documents: Mapped[list["Document"]] = relationship()
    __table_args__ = (
        UniqueConstraint("shipper_id", "submission_key"),
        Check("status in ('accepted','cancelled','completed')", name="order_state"),
        Check("payment_method in ('cash','card','bank_transfer')", name="order_method"),
        Check("payment_status in ('unpaid','paid')", name="payment_state"),
        Check("price_yen>=0 and saving_yen>=0", name="order_amount"),
    )


class Notification(Identified, Base):
    __tablename__ = "notifications"
    user_id: Mapped[UUID] = col(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    shipment_id: Mapped[UUID] = col(ForeignKey("shipments.id"), index=True)
    message: Mapped[str]
    created_at: Mapped[datetime] = col(DateTime(timezone=True))


class Item(Identified, Base):
    __tablename__ = "order_items"
    order_id: Mapped[UUID] = col(ForeignKey("orders.id"), index=True)
    description: Mapped[str]
    goods: Mapped[str]
    size: Mapped[str]
    quantity: Mapped[int]
    grams: Mapped[int]
    litres: Mapped[int]
    pallets: Mapped[int]
    zone: Mapped[str]
    __table_args__ = (
        Check("quantity>0 and grams>0 and litres>0 and pallets>=0", name="item_dimensions"),
    )


class Shipment(Identified, Base):
    __tablename__ = "shipments"
    order_id: Mapped[UUID] = col(ForeignKey("orders.id"), unique=True)
    order: Mapped[Order] = relationship(back_populates="shipment")
    status: Mapped[str]
    reservation: Mapped[str]
    allocations: Mapped[list["Allocation"]] = relationship(order_by="Allocation.position")
    __table_args__ = (
        Check("reservation in ('hard','standard')", name="reservation_mode"),
        Check(
            "status in ('draft','reserved','confirmed','assigned','awaiting_pick"
            "up','picked_up','in_transit','delivered','cancelled','bumped','fail"
            "ed_pickup','failed_delivery','exception')",
            name="shipment_state",
        ),
    )


class Allocation(Identified, Base):
    """A shipment leg is its reservation until explicitly released."""

    __tablename__ = "shipment_legs"
    shipment_id: Mapped[UUID] = col(ForeignKey("shipments.id"))
    leg_id: Mapped[UUID] = col(ForeignKey("trip_legs.id"), index=True)
    leg: Mapped[Leg] = relationship()
    position: Mapped[int]
    kind: Mapped[str]
    custody: Mapped[str] = col(default="planned")
    released: Mapped[bool] = col(default=False)
    __table_args__ = (
        UniqueConstraint("shipment_id", "position"),
        UniqueConstraint("shipment_id", "leg_id"),
        Check("custody in ('planned','loaded','unloaded')", name="leg_custody"),
        Check("kind in ('truck','first_mile','last_mile')", name="leg_kind"),
    )


class Document(Identified, Base):
    __tablename__ = "billing_documents"
    order_id: Mapped[UUID] = col(ForeignKey("orders.id"))
    kind: Mapped[str]
    number: Mapped[str] = col(unique=True)
    status: Mapped[str]
    issued_at: Mapped[datetime | None] = col(DateTime(timezone=True))
    snapshot: Mapped[dict[str, str]] = col(JSON)
    __table_args__ = (
        UniqueConstraint("order_id", "kind"),
        Check("kind in ('receipt','invoice','delivery_note')", name="document_kind"),
        Check(
            "status='void' or (status='issued' and issued_at is not null) or (st"
            "atus='prepared' and issued_at is null)",
            name="document_state",
        ),
    )


class OrderEvent(Identified, Base):
    __tablename__ = "order_events"
    order_id: Mapped[UUID] = col(ForeignKey("orders.id"), index=True)
    actor_id: Mapped[UUID] = col(ForeignKey("users.id"))
    action: Mapped[str]
    at: Mapped[datetime] = col(DateTime(timezone=True))


class ShipmentTransition(Base):
    __tablename__ = "shipment_transitions"
    id: Mapped[int] = col(primary_key=True)  # also the order of events at the same instant
    shipment_id: Mapped[UUID] = col(ForeignKey("shipments.id"))
    from_status: Mapped[str]
    to_status: Mapped[str]
    actor_id: Mapped[UUID] = col(ForeignKey("users.id"))
    at: Mapped[datetime] = col(DateTime(timezone=True))
    lat: Mapped[float | None]
    lng: Mapped[float | None]
    __table_args__ = (Index("ix_shipment_transitions_shipment", "shipment_id"),)


class ScanEvent(Identified, Base):
    __tablename__ = "scan_events"
    shipment_id: Mapped[UUID | None] = col(ForeignKey("shipments.id"))
    driver_id: Mapped[UUID] = col(ForeignKey("users.id"))
    step: Mapped[str]
    vehicle: Mapped[str]
    segment: Mapped[int | None]
    accepted: Mapped[bool]
    reason: Mapped[str | None]
    at: Mapped[datetime] = col(DateTime(timezone=True))
    lat: Mapped[float | None]
    lng: Mapped[float | None]
    __table_args__ = (
        Index(
            "uq_scan_events_accepted",
            "shipment_id",
            "step",
            "segment",
            unique=True,
            postgresql_where=text("accepted"),
        ),
    )
