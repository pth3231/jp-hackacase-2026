"""Routes from one place to another that could be booked right now."""

from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.recommendation import Score, best
from app.models.dispatch import Hub, Leg, Trip, Vehicle
from app.shipments import network
from app.shipments.schemas import (
    HubPickup,
    LegKind,
    OptionLeg,
    PriceIn,
    RouteOption,
    SearchIn,
    SelfDrop,
    Van,
)

JST = ZoneInfo("Asia/Tokyo")
WINDOW = timedelta(days=3)


def search(s: Session, q: SearchIn, now: datetime) -> list[RouteOption]:
    start, end = s.get(Hub, q.origin), s.get(Hub, q.destination)
    if not start or not end:
        raise HTTPException(404, "Unknown place")
    # A named stop is reached by the van loop of the base that serves it.
    origin, destination = start.served_by or start.code, end.served_by or end.code
    if origin == destination:
        return []
    first_mile = (
        Van(mode="van", stop_code=start.code) if start.served_by else SelfDrop(mode="self_drop")
    )
    last_mile = (
        Van(mode="van", stop_code=end.code) if end.served_by else HubPickup(mode="hub_pickup")
    )
    ready = datetime.combine(q.ready_date, time(), JST)
    trips = s.scalars(
        select(Trip.id)
        .join(Leg)
        .join(Vehicle)
        .where(
            Vehicle.kind == "truck",
            Vehicle.zone == q.temp_zone,
            Leg.from_hub == origin,
            Leg.departs_at >= max(now, ready),
            Leg.departs_at < ready + WINDOW,
        )
    )
    names = {h.code: h.name for h in s.scalars(select(Hub))}
    found: list[tuple[Score, RouteOption]] = []
    for trip_id in trips:
        chosen = PriceIn(
            **q.model_dump(exclude={"origin", "destination", "ready_date"}),
            trip_id=trip_id,
            origin_hub=origin,
            destination_hub=destination,
            first_mile=first_mile,
            last_mile=last_mile,
        )
        try:
            parts, price = network.evaluate(s, chosen, now, lock=False)
        except HTTPException:
            continue  # it could not be booked, so it is not offered
        legs = [leg for _, leg in parts]
        if legs[0].departs_at.astimezone(JST).date() < q.ready_date:
            continue  # the only connecting van leaves before the goods are ready
        fill = max(
            network.fill(x, network.free(s, x)) for kind, x in parts if kind == LegKind.truck
        )
        option = RouteOption(
            trip_id=trip_id,
            origin_hub=origin,
            destination_hub=destination,
            first_mile=first_mile,
            last_mile=last_mile,
            price=price,
            legs=[
                OptionLeg(
                    kind=LegKind(kind),
                    from_name=names[x.from_hub],
                    to_name=names[x.to_hub],
                    departs_at=x.departs_at,
                    arrives_at=x.arrives_at,
                )
                for kind, x in parts
            ],
        )
        score = Score(legs[-1].arrives_at, fill, price.price_yen, legs[0].departs_at)
        found.append((score, option))
    return best(found)
