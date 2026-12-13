"""One transaction per booking. Callers commit only after building the response."""

import hashlib
import json
from datetime import datetime
from itertools import pairwise
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.domain.dispatch import required_documents
from app.domain.goods import GoodsCategory, Reservation
from app.domain.qr import QrCodec
from app.domain.shipment_state import BOOKING_PATH, ShipmentStatus, transitions_for
from app.models import User
from app.models.dispatch import (
    Allocation,
    Document,
    Hub,
    Item,
    Leg,
    Order,
    OrderEvent,
    Shipment,
    ShipmentTransition,
    Trip,
)
from app.shipments import scans
from app.shipments.network import evaluate, load, lock_schedule
from app.shipments.pdf import validate_text
from app.shipments.schemas import (
    AdminOrder,
    BookingIn,
    Custody,
    DocumentOut,
    DriverShipmentOut,
    LegKind,
    ShipmentDetailOut,
    ShipmentLegOut,
    SizeClass,
    TempZone,
    TransitionOut,
)


def event(s: Session, o: Order, user: User, action: str, now: datetime) -> None:
    s.add(OrderEvent(order_id=o.id, actor_id=user.id, action=action, at=now))


def digest(data: object) -> str:
    return hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()


def book(
    s: Session, user: User, b: BookingIn, key: str, now: datetime, expected_price: int | None
) -> Order:
    # Serialize this shipper's distinct submission keys as well as identical retries.
    s.execute(select(User.id).where(User.id == user.id).with_for_update())
    payload = digest(b.model_dump(mode="json"))
    previous = s.scalar(
        select(Order).where(Order.shipper_id == user.id, Order.submission_key == key)
    )
    if previous:
        if previous.digest != payload:
            raise HTTPException(409, "Submission key reused with different data")
        return previous
    validate_text(b.business_name, b.address, b.description, settings.pdf_issuer)
    parts, price = evaluate(s, b, now, lock=True)
    if expected_price is not None and price.price_yen != expected_price:
        raise HTTPException(409, "PRICE_CHANGED")
    fingerprint = digest(
        [
            b.origin_hub,
            b.destination_hub,
            b.first_mile.model_dump(),
            b.last_mile.model_dump(),
            b.goods,
            b.quantity,
            b.size,
            b.description.strip().casefold(),
            parts[0][1].departs_at.astimezone(ZoneInfo("Asia/Tokyo")).date(),
        ]
    )
    similar = s.scalar(
        select(Order.id).where(
            Order.shipper_id == user.id,
            Order.status == "accepted",
            Order.fingerprint == fingerprint,
        )
    )
    if similar and not b.confirm_duplicate:
        raise HTTPException(409, "POSSIBLE_DUPLICATE_ORDER")
    c = load(b)
    item = Item(
        description=b.description.strip(),
        goods=b.goods,
        size=b.size,
        quantity=b.quantity,
        grams=round(c.weight_kg * 1000),
        litres=round(c.volume_m3 * 1000),
        pallets=c.pallets,
        zone=b.temp_zone,
    )
    shipment = Shipment(
        status="awaiting_pickup",
        reservation=b.reservation,
        allocations=[Allocation(kind=k, leg=x, position=i) for i, (k, x) in enumerate(parts)],
    )
    o = Order(
        shipper_id=user.id,
        shipper=b.business_name.strip(),
        address=b.address,
        ref="KB-" + uuid4().hex[:16].upper(),
        submission_key=key,
        digest=payload,
        fingerprint=fingerprint,
        status="accepted",
        payment_method=b.payment_method,
        payment_status="unpaid",
        created_at=now,
        price_yen=price.price_yen,
        saving_yen=price.saving_yen,
        items=[item],
        shipment=shipment,
    )
    snapshot = {
        "ref": o.ref,
        "issuer": settings.pdf_issuer,
        "shipper": o.shipper,
        "address": o.address,
        "item": item.description,
        "quantity": str(item.quantity),
        "amount": str(o.price_yen),
        "method": o.payment_method,
        "origin": parts[0][1].from_hub,
        "destination": parts[-1][1].to_hub,
        "pickup": parts[0][1].departs_at.isoformat(),
        "eta": parts[-1][1].arrives_at.isoformat(),
        "date": now.isoformat(),
    }
    for kind in required_documents(o.payment_method):
        receipt = kind == "receipt"
        o.documents.append(
            Document(
                kind=kind,
                number=kind.upper() + "-" + o.ref,
                snapshot=snapshot,
                status="prepared" if receipt else "issued",
                issued_at=None if receipt else now,
            )
        )
    s.add(o)
    s.flush()
    # Booking is instant, so the shipment passes through these states at once.
    for start, end in pairwise(BOOKING_PATH):
        scans.log(s, shipment, start, end, user, now)
    event(s, o, user, "accepted", now)
    if similar:
        event(s, o, user, "duplicate_confirmed", now)
    return o


def change(s: Session, o: Order, user: User, now: datetime, *, payment: bool) -> None:
    if o.status != "accepted":
        raise HTTPException(409, "Order is closed")
    if payment:
        if o.payment_status == "paid":
            return
        o.payment_status = "paid"
        receipt = next(d for d in o.documents if d.kind == "receipt")
        receipt.issued_at = now
        receipt.status = "issued"
        event(s, o, user, "payment_confirmed", now)
    else:
        sh = o.shipment
        s.refresh(sh, with_for_update=True)  # a scan in progress finishes first
        for a in sh.allocations:
            s.refresh(a)
        if (
            o.payment_status != "unpaid"
            or sh.status != "awaiting_pickup"
            or any(a.custody != "planned" for a in sh.allocations)
        ):
            raise HTTPException(409, "Cancellation requires unpaid, uncollected cargo")
        lock_schedule(s, [a.leg for a in sh.allocations])
        for a in sh.allocations:
            a.released = True
        for d in o.documents:
            d.status = "void"
        scans.move(s, sh, ShipmentStatus.cancelled, user, now)
        o.status = "cancelled"
        event(s, o, user, "cancelled", now)
    s.flush()


def leg_out(s: Session, a: Allocation) -> ShipmentLegOut:
    return ShipmentLegOut(
        kind=LegKind(a.kind),
        vehicle=a.leg.trip.vehicle.code,
        trip_id=a.leg.trip_id,
        departs_at=a.leg.departs_at,
        arrives_at=a.leg.arrives_at,
        from_name=s.get_one(Hub, a.leg.from_hub).name,
        to_name=s.get_one(Hub, a.leg.to_hub).name,
        custody=Custody(a.custody),
    )


def for_driver(s: Session, driver: User) -> list[DriverShipmentOut]:
    """The shipments this driver carries, each cut down to the driver's own legs."""
    carried = select(Allocation.shipment_id).join(Leg).join(Trip).where(Trip.driver_id == driver.id)
    result = []
    for sh in s.scalars(
        select(Shipment).where(Shipment.id.in_(carried), Shipment.status != "cancelled")
    ):
        item = sh.order.items[0]
        mine = [a for a in sh.allocations if a.leg.trip.driver_id == driver.id]
        at = scans.progress(s, sh)
        step, vehicle = None, None
        if at.due is not None and transitions_for(at.due[0], ShipmentStatus(sh.status)) is not None:
            trip = at.segments[at.due[1]][0].leg.trip
            if trip.driver_id == driver.id:
                step, vehicle = at.due[0], trip.vehicle.code
        result.append(
            DriverShipmentOut(
                id=sh.id,
                ref=sh.order.ref,
                status=ShipmentStatus(sh.status),
                temp_zone=TempZone(item.zone),
                size=SizeClass(item.size),
                quantity=item.quantity,
                goods=GoodsCategory(item.goods),
                reservation=Reservation(sh.reservation),
                pickup_at=mine[0].leg.departs_at,
                eta=mine[-1].leg.arrives_at,
                legs=[leg_out(s, a) for a in mine],
                next_step=step,
                next_vehicle=vehicle,
            )
        )
    return sorted(result, key=lambda x: x.pickup_at)


def detail(s: Session, o: Order, qr: QrCodec | None = None) -> ShipmentDetailOut:
    """Pass `qr` only for the shipper who owns the order."""
    sh = o.shipment
    item = o.items[0]
    legs = [leg_out(s, a) for a in sh.allocations]
    timeline = [
        TransitionOut(
            status=ShipmentStatus(t.to_status),
            at=t.at,
            location=None if t.lat is None else f"{t.lat:.6f},{t.lng:.6f}",
        )
        for t in s.scalars(
            select(ShipmentTransition)
            .where(ShipmentTransition.shipment_id == sh.id)
            .order_by(ShipmentTransition.id)
        )
    ]
    return ShipmentDetailOut(
        id=sh.id,
        order_id=o.id,
        ref=o.ref,
        status=ShipmentStatus(sh.status),
        temp_zone=TempZone(item.zone),
        size=SizeClass(item.size),
        quantity=item.quantity,
        goods=GoodsCategory(item.goods),
        reservation=Reservation(sh.reservation),
        pickup_at=sh.allocations[0].leg.departs_at,
        eta=sh.allocations[-1].leg.arrives_at,
        legs=legs,
        price_yen=o.price_yen,
        saving_yen=o.saving_yen,
        qr_token=scans.token_for(qr, sh) if qr and sh.status != "cancelled" else None,
        timeline=timeline,
    )


def view(s: Session, o: Order) -> AdminOrder:
    i = o.items[0]
    return AdminOrder(
        id=o.id,
        ref=o.ref,
        shipper=o.shipper,
        address=o.address,
        created_at=o.created_at,
        description=i.description,
        quantity=i.quantity,
        weight_kg=i.grams / 1000,
        volume_m3=i.litres / 1000,
        payment_method=o.payment_method,
        payment_status=o.payment_status,
        status=o.status,
        price_yen=o.price_yen,
        shipment=detail(s, o),
        vehicles=list(dict.fromkeys(a.leg.trip.vehicle.code for a in o.shipment.allocations)),
        documents=[DocumentOut.model_validate(d) for d in o.documents],
    )
