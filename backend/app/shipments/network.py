from datetime import datetime, timedelta
from math import ceil
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.capacity import Capacity, OverbookingError, reserve
from app.domain.dispatch import quote
from app.domain.geo import leg_km
from app.models.dispatch import Allocation, Hub, Item, Leg, Shipment, Trip, Vehicle
from app.shipments.schemas import (
    AdminLegOut,
    Direction,
    PriceIn,
    PriceOut,
    TempZone,
    Van,
    ZoneCapacity,
)

TRANSFER = timedelta(minutes=30)  # a van must reach the hub this long before the truck leaves


def load(body: PriceIn) -> Capacity:
    # Count integer grams and litres internally to avoid cumulative rounding.
    return Capacity(
        body.quantity if body.size == "pallet" else 0,
        ceil(body.weight_kg * 1000) / 1000,
        ceil(body.volume_m3 * 1000) / 1000,
    )


def free(s: Session, leg: Leg) -> Capacity:
    v = leg.trip.vehicle
    items = s.scalars(
        select(Item)
        .join(Shipment, Shipment.order_id == Item.order_id)
        .join(Allocation)
        .where(Allocation.leg_id == leg.id, ~Allocation.released)
    ).all()
    return Capacity(
        v.pallets - sum(i.pallets for i in items),
        (v.max_grams - sum(i.grams for i in items)) / 1000,
        (v.max_litres - sum(i.litres for i in items)) / 1000,
    )


def fill(leg: Leg, c: Capacity) -> float:
    v = leg.trip.vehicle
    return max(
        1 - c.weight_kg * 1000 / v.max_grams,
        1 - c.volume_m3 * 1000 / v.max_litres,
        1 - c.pallets / v.pallets if v.pallets else 0,
    )


def operational(s: Session, leg: Leg, now: datetime) -> bool:
    t = leg.trip
    if t.vehicle.status != "active" or leg.disrupted or leg.departs_at <= now:
        return False
    if any(
        a.arrives_at > b.departs_at or a.to_hub != b.from_hub
        for a, b in zip(t.legs, t.legs[1:], strict=False)
    ):
        return False
    return not double_booked(
        s, t.vehicle_id, t.legs[0].departs_at, t.legs[-1].arrives_at, ignore=t.id
    )


def double_booked(
    s: Session, vehicle_id: UUID, start: datetime, end: datetime, *, ignore: UUID | None = None
) -> bool:
    """Whether the vehicle has another trip overlapping this window."""
    others = s.scalars(select(Trip).where(Trip.vehicle_id == vehicle_id, Trip.id != ignore))
    return any(
        x.legs and x.legs[0].departs_at < end and x.legs[-1].arrives_at > start for x in others
    )


def empty_km(s: Session, leg: Leg, rate: float) -> float:
    """The distance driven with nothing on board: the whole leg when nothing is booked on it."""
    if rate > 0:
        return 0
    a, b = s.get_one(Hub, leg.from_hub), s.get_one(Hub, leg.to_hub)
    return round(leg_km(a.code, b.code, (a.lat, a.lng), (b.lat, b.lng)), 1)


def listing(s: Session, now: datetime) -> list[AdminLegOut]:
    result = []
    for leg in s.scalars(select(Leg).order_by(Leg.departs_at, Leg.id)):
        v = leg.trip.vehicle
        c = free(s, leg)
        result.append(
            AdminLegOut(
                id=leg.id,
                trip_id=leg.trip_id,
                truck_route=leg.trip.route,
                direction=Direction(leg.trip.direction),
                from_hub=leg.from_hub,
                to_hub=leg.to_hub,
                departs_at=leg.departs_at,
                arrives_at=leg.arrives_at,
                vehicle=v.code,
                vehicle_kind=v.kind,
                available=operational(s, leg, now) and c.weight_kg > 0 and c.volume_m3 > 0,
                disrupted=leg.disrupted,
                capacity=[
                    ZoneCapacity(
                        temp_zone=TempZone(v.zone),
                        pallets_free=c.pallets,
                        kg_free=c.weight_kg,
                        m3_free=c.volume_m3,
                    )
                ],
                fill_rate=fill(leg, c),
                empty_km=empty_km(s, leg, fill(leg, c)),
            )
        )
    return result


def path(trip: Trip, start: str, end: str) -> list[Leg]:
    result: list[Leg] = []
    for leg in trip.legs:
        if leg.from_hub == start or result:
            result.append(leg)
            if leg.to_hub == end:
                return result
    return []


def route(s: Session, b: PriceIn) -> list[tuple[str, Leg]]:
    t = s.get(Trip, b.trip_id)
    if not t or t.vehicle.kind != "truck":
        raise HTTPException(404, "Trip not found")
    trunk = path(t, b.origin_hub, b.destination_hub)
    if not trunk:
        raise HTTPException(409, "Select consecutive stops on the same trip")
    result = [("truck", leg) for leg in trunk]
    for first, mode in [(True, b.first_mile), (False, b.last_mile)]:
        if not isinstance(mode, Van):
            continue
        start, end = (
            (mode.stop_code, b.origin_hub) if first else (b.destination_hub, mode.stop_code)
        )
        options = []
        for van in s.scalars(
            select(Trip)
            .join(Vehicle)
            .where(Vehicle.kind == "van", Vehicle.zone == b.temp_zone, Vehicle.status == "active")
            .order_by(Trip.id)
        ):
            legs = path(van, start, end)
            if legs and (
                legs[-1].arrives_at <= trunk[0].departs_at - TRANSFER
                if first
                else legs[0].departs_at >= trunk[-1].arrives_at
            ):
                options.append(legs)
        if not options:
            raise HTTPException(409, "No connecting van")
        nearest = min(
            options,
            key=lambda ls: (
                trunk[0].departs_at - ls[-1].arrives_at
                if first
                else ls[0].departs_at - trunk[-1].arrives_at
            ),
        )
        if first:
            result = [("first_mile", leg) for leg in nearest] + result
        else:
            result.extend(("last_mile", leg) for leg in nearest)
    return result


def lock_schedule(s: Session, legs: list[Leg]) -> None:
    # All writers lock the same vehicles, trips and legs in stable primary-key order.
    vehicles = {x.trip.vehicle_id for x in legs}
    list(
        s.scalars(
            select(Vehicle)
            .where(Vehicle.id.in_(vehicles))
            .order_by(Vehicle.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    )
    list(
        s.scalars(
            select(Trip)
            .where(Trip.vehicle_id.in_(vehicles))
            .order_by(Trip.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    )
    list(
        s.scalars(
            select(Leg)
            .where(Leg.id.in_([x.id for x in legs]))
            .order_by(Leg.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    )


def evaluate(
    s: Session, b: PriceIn, now: datetime, *, lock: bool
) -> tuple[list[tuple[str, Leg]], PriceOut]:
    parts = route(s, b)
    if lock:
        original = [(kind, x.id, x.trip.vehicle_id) for kind, x in parts]
        lock_schedule(s, [x for _, x in parts])
        parts = route(s, b)
        if original != [(kind, x.id, x.trip.vehicle_id) for kind, x in parts]:
            raise HTTPException(409, "Schedule changed")
    fills = []
    for kind, x in parts:
        if not operational(s, x, now) or x.trip.vehicle.zone != b.temp_zone:
            raise HTTPException(409, "Vehicle, schedule or temperature unavailable")
        c = free(s, x)
        try:
            reserve(c, load(b))
        except OverbookingError as exc:
            raise HTTPException(409, "Insufficient capacity") from exc
        if kind == "truck":
            fills.append(fill(x, c))
    return parts, quote(
        b, any(x.trip.direction == "return" for k, x in parts if k == "truck"), max(fills) < 0.4
    )
