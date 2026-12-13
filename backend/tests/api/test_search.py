from datetime import date, datetime, timedelta
from typing import TypedDict
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import text

from app.domain.roles import Role
from scripts.seed_synthetic import seed
from tests.api.conftest import Env, bearer

pytestmark = pytest.mark.docker

JST = ZoneInfo("Asia/Tokyo")


class Leg(TypedDict):
    kind: str
    from_name: str
    to_name: str
    departs_at: str
    arrives_at: str


class Option(TypedDict):
    trip_id: str
    route: str
    origin_hub: str
    destination_hub: str
    first_mile: dict[str, str]
    last_mile: dict[str, str]
    price: dict[str, int]
    legs: list[Leg]


def at(value: str) -> datetime:
    return datetime.fromisoformat(value)


@pytest.fixture
def day(env: Env) -> date:
    """The first day the seeded network runs."""
    with env.sessions.begin() as s:
        s.execute(text("TRUNCATE vehicles, hubs CASCADE"))
        seed(s, env.ctx, env.clock())
    return env.clock().astimezone(JST).date() + timedelta(days=1)


def cargo(**change: object) -> dict[str, object]:
    return {
        "size": "L",
        "quantity": 1,
        "weight_kg": 10,
        "volume_m3": 0.1,
        "temp_zone": "ambient",
        "goods": "general",
        "reservation": "standard",
    } | change


async def shipper(env: Env) -> dict[str, str]:
    return bearer((await env.make_user(Role.shipper))[1])


async def search(
    env: Env, auth: dict[str, str], origin: str, destination: str, ready: date, **change: object
) -> list[Option]:
    body = cargo(**change) | {
        "origin": origin,
        "destination": destination,
        "ready_date": ready.isoformat(),
    }
    res = await env.client.post("/api/shipments/search", headers=auth, json=body)
    assert res.status_code == 200, res.text
    options: list[Option] = res.json()
    return options


async def test_returns_at_most_three_routes_soonest_first(env: Env, day: date) -> None:
    found = await search(env, await shipper(env), "H-KOT", "H-OKU", day)

    assert len(found) == 3
    arrivals = [at(o["legs"][-1]["arrives_at"]) for o in found]
    assert arrivals == sorted(arrivals)
    assert len({o["trip_id"] for o in found}) == 3
    assert all(at(o["legs"][0]["departs_at"]).astimezone(JST).date() >= day for o in found)


async def test_the_zone_is_the_one_the_shipper_states(env: Env, day: date) -> None:
    auth = await shipper(env)
    frozen = await search(env, auth, "H-KOT", "H-OKU", day, temp_zone="frozen", goods="food")

    assert frozen
    with env.sessions() as s:
        zones = {
            s.execute(
                text(
                    "select v.zone from trips t join vehicles v on v.id=t.vehicle_id where t.id=:id"
                ),
                {"id": o["trip_id"]},
            ).scalar_one()
            for o in frozen
        }
    assert zones == {"frozen"}


async def test_a_disrupted_or_full_middle_leg_is_never_offered(env: Env, day: date) -> None:
    auth = await shipper(env)
    with env.sessions() as s:
        blocked = str(s.execute(text("select trip_id from trip_legs where disrupted")).scalar_one())
    # The disrupted leg is the middle one of the last day's frozen T1 run.
    last = day + timedelta(days=4)
    assert blocked not in [
        o["trip_id"]
        for o in await search(env, auth, "H-KOT", "H-OKU", last, temp_zone="frozen", goods="food")
    ]
    # One T2 run has 950 of 1000 kg taken on Hachioji to Itsukaichi.
    light = await search(env, auth, "H-OTA", "H-AKI", day)
    heavy = await search(env, auth, "H-OTA", "H-AKI", day, weight_kg=200)
    assert {o["trip_id"] for o in heavy} != {o["trip_id"] for o in light}


async def test_stops_get_vans_with_their_times(env: Env, day: date) -> None:
    ready = day + timedelta(days=1)
    found = await search(env, await shipper(env), "S-TOYO", "S-NIPP", ready)

    assert found
    for option in found:
        assert option["first_mile"] == {"mode": "van", "stop_code": "S-TOYO"}
        assert option["last_mile"] == {"mode": "van", "stop_code": "S-NIPP"}
        kinds = [leg["kind"] for leg in option["legs"]]
        assert kinds[0] == "first_mile" and kinds[-1] == "last_mile"
        truck = next(leg for leg in option["legs"] if leg["kind"] == "truck")
        van_in = [leg for leg in option["legs"] if leg["kind"] == "first_mile"]
        assert at(van_in[0]["departs_at"]).astimezone(JST).date() >= ready
        assert at(truck["departs_at"]) - at(van_in[-1]["arrives_at"]) >= timedelta(minutes=30)


async def test_a_result_prices_and_books_as_shown(env: Env, day: date) -> None:
    auth = await shipper(env)
    best = (await search(env, auth, "H-KOT", "S-NIPP", day))[0]
    chosen = cargo() | {
        "trip_id": best["trip_id"],
        "origin_hub": best["origin_hub"],
        "destination_hub": best["destination_hub"],
        "first_mile": best["first_mile"],
        "last_mile": best["last_mile"],
    }

    price = await env.client.post("/api/shipments/price", headers=auth, json=chosen)
    assert price.status_code == 200 and price.json() == best["price"]
    booked = await env.client.post(
        "/api/shipments",
        headers=auth | {"Idempotency-Key": "search-1"},
        json=chosen
        | {
            "payment_method": "cash",
            "description": "りんご",
            "business_name": "東京農園",
            "no_hazardous_goods": True,
        },
    )
    assert booked.status_code == 201, booked.text
    assert [x["departs_at"] for x in booked.json()["legs"]] == [
        x["departs_at"] for x in best["legs"]
    ]


async def test_unknown_places_and_one_base_to_itself(env: Env, day: date) -> None:
    auth = await shipper(env)
    body = cargo() | {"origin": "H-NOPE", "destination": "H-OKU", "ready_date": day.isoformat()}
    res = await env.client.post("/api/shipments/search", headers=auth, json=body)
    assert res.status_code == 404
    assert await search(env, auth, "S-TOYO", "H-KOT", day) == []
