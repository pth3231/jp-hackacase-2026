from datetime import timedelta
from itertools import groupby
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import select, text

from app.domain.roles import Role
from app.models.dispatch import Hub, Leg, Trip, Vehicle
from app.shipments import network
from scripts import seed_synthetic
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
        assert runs == {(f"T{n}", d) for n in range(1, 15) for d in ("outbound", "return")}
        assert all(t.driver_id for t in trips)
        # Spread over the Kanto region and beyond, and every place is actually served.
        hubs = list(s.scalars(select(Hub)))
        bases = [h for h in hubs if h.kind == "base"]
        assert len(bases) >= 30
        near = [(h.lat, h.lng) for h in bases if h.code != "H-NII"]
        assert max(a for a, _ in near) - min(a for a, _ in near) > 1.2
        assert max(b for _, b in near) - min(b for _, b in near) > 1.6
        # Sendai to the north-east, Nagoya to the west.
        assert max(a for a, _ in near) > 38 and min(b for _, b in near) < 137
        by_truck = {x.to_hub for x in legs if x.vehicle_kind == "truck"}
        by_van = {x.to_hub for x in legs if x.vehicle_kind == "van"}
        assert {h.code for h in bases} <= by_truck
        assert {h.code for h in hubs if h.kind == "van_stop"} <= by_van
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


NEW_TRUNKS = {"T11", "T12", "T13", "T14"}


async def test_a_seeded_database_gains_new_routes_and_keeps_the_old(
    env: Env, monkeypatch: pytest.MonkeyPatch
) -> None:
    for _ in range(40):
        await env.make_user(Role.delivery)
    kept = [t for t in seed_synthetic.TRUNKS if t[0] not in NEW_TRUNKS]
    new = {hub for t in seed_synthetic.TRUNKS if t[0] in NEW_TRUNKS for hub in t[1]}
    new -= {hub for t in kept for hub in t[1]}

    def snapshot() -> tuple[set[tuple[str, object]], set[tuple[object, ...]]]:
        with env.sessions() as s:
            vehicles: set[tuple[str, object]] = {(v.code, v.id) for v in s.scalars(select(Vehicle))}
            legs: set[tuple[object, ...]] = {
                (x.id, x.trip.driver_id, x.departs_at, x.disrupted) for x in s.scalars(select(Leg))
            }
            return vehicles, legs

    with monkeypatch.context() as m:
        m.setattr(seed_synthetic, "TRUNKS", kept)
        m.setattr(seed_synthetic, "BASES", [b for b in seed_synthetic.BASES if b[0] not in new])
        m.setattr(seed_synthetic, "VANS", [v for v in seed_synthetic.VANS if v[0] not in new])
        m.setattr(
            seed_synthetic,
            "LOOPS",
            {k: v for k, v in seed_synthetic.LOOPS.items() if k not in new},
        )
        with env.sessions.begin() as s:
            s.execute(text("TRUNCATE vehicles, hubs CASCADE"))
            seed(s, env.ctx, env.clock())
    vehicles, legs = snapshot()

    with env.sessions.begin() as s:
        seed(s, env.ctx, env.clock())
    more_vehicles, more_legs = snapshot()
    with env.sessions.begin() as s:
        seed(s, env.ctx, env.clock())

    assert vehicles < more_vehicles and legs < more_legs
    assert snapshot() == (more_vehicles, more_legs)
    with env.sessions() as s:
        assert NEW_TRUNKS <= {t.route for t in s.scalars(select(Trip))}
        # With drivers to spare, nobody is handed a second vehicle.
        held: dict[object, set[object]] = {}
        for t in s.scalars(select(Trip)):
            if t.vehicle.code not in {code for code, _ in vehicles}:
                held.setdefault(t.driver_id, set()).add(t.vehicle_id)
        old = {
            t.driver_id
            for t in s.scalars(select(Trip))
            if t.vehicle.code in {code for code, _ in vehicles}
        }
        unused = 40 - len(old)
        assert sum(1 for driver in held if driver not in old) == min(unused, len(held))


async def test_top_up_keeps_five_days_of_timetable_ahead(env: Env) -> None:
    await env.make_user(Role.delivery)
    jst = ZoneInfo("Asia/Tokyo")
    later = env.clock() + timedelta(days=3)
    with env.sessions.begin() as s:
        s.execute(text("TRUNCATE vehicles, hubs CASCADE"))
        seed(s, env.ctx, env.clock())
        before = len(list(s.scalars(select(Trip))))
    with env.sessions.begin() as s:
        added = seed_synthetic.top_up(s, later)
    with env.sessions.begin() as s:
        assert seed_synthetic.top_up(s, later) == 0

    with env.sessions() as s:
        trips = list(s.scalars(select(Trip)))
        assert added > 0 and len(trips) == before + added
        last = later.astimezone(jst).date() + timedelta(days=seed_synthetic.DAYS)
        by_route: dict[str, set[object]] = {}
        for t in trips:
            if t.vehicle.status == "active":
                by_route.setdefault(t.route, set()).add(t.legs[0].departs_at.astimezone(jst).date())
        assert all(max(days) == last for days in by_route.values())  # type: ignore[type-var]
        # Nothing is double-booked, the alternating night truck included.
        legs = network.listing(s, later)
        broken = {
            x.id for x in s.scalars(select(Leg)) if x.disrupted or x.trip.vehicle.status != "active"
        }
        assert {x.id for x in legs if not x.available and x.departs_at > later} <= broken
