"""Routes a driver declares for their carrier's vehicles."""

from datetime import datetime, timedelta
from itertools import pairwise

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.domain.schedule import plan
from app.models import User
from app.models.dispatch import Hub, Leg, Trip, Vehicle
from app.shipments import network
from app.shipments.schemas import Direction, DriverTripOut, DriverVehicleOut, TripIn, TripLegOut

HORIZON = timedelta(days=60)


def vehicles(s: Session, driver: User) -> list[DriverVehicleOut]:
    if not driver.carrier:
        return []
    rows = s.scalars(
        select(Vehicle)
        .where(Vehicle.carrier == driver.carrier, Vehicle.status == "active")
        .order_by(Vehicle.code)
    )
    return [DriverVehicleOut.model_validate(v) for v in rows]


def _out(t: Trip, names: dict[str, str]) -> DriverTripOut:
    return DriverTripOut(
        id=t.id,
        vehicle=t.vehicle.code,
        direction=Direction(t.direction),
        legs=[
            TripLegOut(
                from_name=names[x.from_hub],
                to_name=names[x.to_hub],
                departs_at=x.departs_at,
                arrives_at=x.arrives_at,
            )
            for x in t.legs
        ],
    )


def upcoming(s: Session, driver: User, now: datetime) -> list[DriverTripOut]:
    rows = s.scalars(
        select(Trip)
        .join(Leg)
        .where(Trip.driver_id == driver.id)
        .group_by(Trip.id)
        .having(func.max(Leg.arrives_at) >= now)
        .order_by(func.min(Leg.departs_at))
        .limit(50)
    )
    names = {h.code: h.name for h in s.scalars(select(Hub))}
    return [_out(t, names) for t in rows]


def declare(s: Session, driver: User, body: TripIn, now: datetime) -> DriverTripOut:
    # The row lock makes "is the vehicle free?" and the insert one step for every writer.
    vehicle = driver.carrier and s.scalar(
        select(Vehicle)
        .where(Vehicle.code == body.vehicle, Vehicle.carrier == driver.carrier)
        .with_for_update()
    )
    if not vehicle:
        raise HTTPException(404, "Vehicle not found")
    if vehicle.status != "active":
        raise HTTPException(409, "Vehicle is not in service")
    if not now < body.departs_at <= now + HORIZON:
        raise HTTPException(422, f"Departure must be within the next {HORIZON.days} days")
    hubs = {h.code: h for h in s.scalars(select(Hub).where(Hub.code.in_(body.stops)))}
    if set(body.stops) - hubs.keys():
        raise HTTPException(422, "Unknown stop")
    if any(a == b for a, b in pairwise(body.stops)):
        raise HTTPException(422, "The same stop twice in a row")
    if vehicle.kind == "truck" and any(h.kind != "base" for h in hubs.values()):
        raise HTTPException(422, "A truck calls at bases only")
    times = plan([(c, (hubs[c].lat, hubs[c].lng)) for c in body.stops], body.departs_at)
    if network.double_booked(s, vehicle.id, times[0][0], times[-1][1]):
        raise HTTPException(409, "The vehicle already has a route at that time")
    trip = Trip(
        route=f"{body.stops[0]}>{body.stops[-1]}",
        vehicle=vehicle,
        direction=body.direction,
        driver_id=driver.id,
        legs=[
            Leg(position=i, from_hub=a, to_hub=b, departs_at=departs, arrives_at=arrives)
            for i, ((a, b), (departs, arrives)) in enumerate(
                zip(pairwise(body.stops), times, strict=True)
            )
        ],
    )
    s.add(trip)
    s.flush()
    return _out(trip, {code: h.name for code, h in hubs.items()})
