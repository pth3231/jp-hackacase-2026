from itertools import groupby
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import select, text

from app.domain.roles import Role
from app.models.dispatch import Leg, Trip, Vehicle
from app.shipments import network
from scripts.seed_synthetic import seed
from tests.api.conftest import Env

pytestmark = pytest.mark.docker


async def test_synthetic_network_has_choice_and_deliberate_failures(env: Env) -> None:
    await env.make_user(Role.delivery)
    await env.make_user(Role.delivery)
    with env.sessions.begin() as s:
        s.execute(text("TRUNCATE vehicles, hubs CASCADE"))
        seed(s, env.ctx, env.clock())
        seed(s, env.ctx, env.clock())  # a second run changes nothing

    with env.sessions() as s:
        vehicles = list(s.scalars(select(Vehicle)))
        trips = list(s.scalars(select(Trip)))
        legs = network.listing(s, env.clock())
        broken = {
            x.id for x in s.scalars(select(Leg)) if x.disrupted or x.trip.vehicle.status != "active"
        }

        trucks = [v for v in vehicles if v.kind == "truck"]
        assert len(trucks) >= 12 and len(vehicles) - len(trucks) >= 10
        assert {v.zone for v in trucks} == {"ambient", "controlled", "chilled", "frozen"}
        runs = {(t.route, t.direction) for t in trips if t.vehicle.kind == "truck"}
        assert runs == {(r, d) for r in ("T1", "T2", "T3", "T4") for d in ("outbound", "return")}
        assert all(t.driver_id for t in trips)
        jst = ZoneInfo("Asia/Tokyo")
        assert len({x.departs_at.astimezone(jst).date() for x in legs}) >= 5

        # Only what was broken on purpose is unavailable: no vehicle is double-booked.
        assert broken and {x.id for x in legs if not x.available} == broken
        assert sum(x.disrupted for x in legs) == 1
        assert max(x.fill_rate for x in legs) >= 0.9

        def average(direction: str) -> float:
            fills = [
                x.fill_rate
                for x in legs
                if x.truck_route in ("T1", "T2") and x.direction == direction and x.available
            ]
            return sum(fills) / len(fills)

        assert 0.55 <= average("outbound") <= 0.75
        assert 0.1 <= average("return") <= 0.3

        # One origin and day offers several trucks to choose from.
        key = sorted(
            (x.from_hub, x.departs_at.astimezone(jst).date())
            for x in legs
            if x.vehicle_kind == "truck" and x.available
        )
        assert max(len(list(g)) for _, g in groupby(key)) >= 4
