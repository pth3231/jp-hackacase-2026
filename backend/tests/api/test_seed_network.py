import pytest
from sqlalchemy import select, text

from app.models.dispatch import Hub, Trip
from app.shipments import network
from scripts.seed_dispatch import seed
from tests.api.conftest import Env

pytestmark = pytest.mark.docker


async def test_demo_network_has_both_truck_routes_and_their_van_loops(env: Env) -> None:
    with env.sessions.begin() as s:
        s.execute(text("TRUNCATE vehicles, hubs CASCADE"))
        seed(s, env.clock())
        trips = list(s.scalars(select(Trip)))
        legs = network.listing(s, env.clock())
        stops = {h.code for h in s.scalars(select(Hub).where(Hub.kind == "van_stop"))}

        truck_runs = {(t.route, t.direction) for t in trips if t.vehicle.kind == "truck"}
        assert truck_runs == {(r, d) for r in ("T1", "T2") for d in ("outbound", "return")}
        assert {t.route for t in trips if t.vehicle.kind == "van"} == {
            "V-KOT",
            "V-OME",
            "V-OKU",
            "V-HAC",
            "V-AKI",
        }
        assert {"S-KORI", "S-OGOU", "S-NIPP", "S-SAWA", "P-HIN", "S-TAKA", "S-TOYO"} <= stops
        assert stops <= {x.to_hub for x in legs if x.vehicle_kind == "van"}
        # A vehicle booked on two overlapping trips would be listed as unavailable.
        assert all(x.available for x in legs)
