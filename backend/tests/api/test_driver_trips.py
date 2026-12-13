import asyncio
from datetime import datetime, timedelta
from typing import TypedDict
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import select, text, update

from app.domain.roles import Role
from app.models import User
from app.models.dispatch import Leg as LegRow
from app.models.dispatch import Vehicle
from scripts.seed_dispatch import seed
from tests.api.conftest import Env, bearer

pytestmark = pytest.mark.docker

JST = ZoneInfo("Asia/Tokyo")


class Leg(TypedDict):
    from_name: str
    to_name: str
    departs_at: str
    arrives_at: str


class Trip(TypedDict):
    id: str
    vehicle: str
    legs: list[Leg]


async def driver(env: Env, carrier: str = "Asagiri Transport") -> dict[str, str]:
    email, token = await env.make_user(Role.delivery)
    with env.sessions.begin() as s:
        s.execute(update(User).where(User.email == email).values(carrier=carrier))
    return bearer(token)


@pytest.fixture(autouse=True)
def network(env: Env) -> None:
    with env.sessions.begin() as s:
        s.execute(text("TRUNCATE vehicles, hubs CASCADE"))
        seed(s, env.clock())


def body(env: Env, **change: object) -> dict[str, object]:
    return {
        "vehicle": "T-001",
        "stops": ["H-OKU", "H-TAC", "H-OTA"],
        "departs_at": (env.clock() + timedelta(days=2)).isoformat(),
        "direction": "return",
    } | change


async def declare(env: Env, auth: dict[str, str], **change: object) -> int:
    res = await env.client.post("/api/driver/trips", headers=auth, json=body(env, **change))
    return res.status_code


async def test_a_driver_sees_only_their_carriers_vehicles(env: Env) -> None:
    res = await env.client.get("/api/driver/vehicles", headers=await driver(env))
    assert {v["code"] for v in res.json()} == {"T-001", "T-002", "T-003", "T-004"}
    vans = await env.client.get(
        "/api/driver/vehicles", headers=await driver(env, "Hakusan Delivery")
    )
    assert vans.json() and all(v["kind"] == "van" for v in vans.json())


async def test_a_declared_route_is_saved_listed_and_found_by_search(env: Env) -> None:
    auth = await driver(env)
    res = await env.client.post("/api/driver/trips", headers=auth, json=body(env))
    assert res.status_code == 201, res.text
    made: Trip = res.json()
    assert [x["from_name"] for x in made["legs"]] == ["奥多摩", "立川"]
    first, second = made["legs"]
    start = datetime.fromisoformat(first["departs_at"])
    assert start == env.clock() + timedelta(days=2)
    assert start < datetime.fromisoformat(first["arrives_at"])
    assert datetime.fromisoformat(first["arrives_at"]) < datetime.fromisoformat(
        second["departs_at"]
    )

    mine = (await env.client.get("/api/driver/trips", headers=auth)).json()
    assert [t["id"] for t in mine] == [made["id"]]
    shipper = bearer((await env.make_user(Role.shipper))[1])
    found = await env.client.post(
        "/api/shipments/search",
        headers=shipper,
        json={
            "origin": "H-OKU",
            "destination": "H-OTA",
            "ready_date": start.astimezone(JST).date().isoformat(),
            "temp_zone": "ambient",
            "size": "S",
            "quantity": 1,
            "weight_kg": 1,
            "volume_m3": 0.01,
            "goods": "general",
            "reservation": "standard",
        },
    )
    assert [o["trip_id"] for o in found.json()] == [made["id"]]


@pytest.mark.parametrize(
    "change",
    [
        {"stops": ["H-OKU"]},
        {"stops": ["H-OKU", "H-NOPE"]},
        {"stops": ["H-OKU", "H-OKU"]},
        {"stops": ["H-OKU", "S-KORI"]},  # a truck does not call at a van stop
        {"departs_at": "2020-01-01T00:00:00Z"},
        {"departs_at": "2030-01-01T00:00:00"},  # no time zone
        {"departs_at": "2031-01-01T00:00:00Z"},  # too far ahead
    ],
)
async def test_an_impossible_route_is_refused(env: Env, change: dict[str, object]) -> None:
    assert await declare(env, await driver(env), **change) == 422


async def test_vehicle_must_be_the_carriers_and_in_service(env: Env) -> None:
    auth = await driver(env)
    assert await declare(env, auth, vehicle="V-001", stops=["H-OKU", "S-KORI"]) == 404
    with env.sessions.begin() as s:
        s.execute(update(Vehicle).where(Vehicle.code == "T-001").values(status="maintenance"))
    assert await declare(env, auth) == 409


async def test_a_vehicle_cannot_be_on_two_routes_at_once(env: Env) -> None:
    auth, other = await driver(env), await driver(env)

    codes = await asyncio.gather(declare(env, auth), declare(env, other))

    assert sorted(codes) == [201, 409]
    later = (env.clock() + timedelta(days=3)).isoformat()
    assert await declare(env, auth, departs_at=later) == 201
    with env.sessions() as s:
        assert s.scalar(text("select count(*) from trips where direction='return'")) is not None
        assert s.scalar(select(Vehicle.carrier).where(Vehicle.code == "T-001"))


async def test_history_keeps_finished_routes_with_distance_and_orders(env: Env) -> None:
    auth = await driver(env)
    made: Trip = (await env.client.post("/api/driver/trips", headers=auth, json=body(env))).json()
    booked = await env.client.post(
        "/api/shipments",
        headers=bearer((await env.make_user(Role.shipper))[1]) | {"Idempotency-Key": "h-1"},
        json={
            "trip_id": made["id"],
            "origin_hub": "H-OKU",
            "destination_hub": "H-OTA",
            "first_mile": {"mode": "self_drop"},
            "last_mile": {"mode": "hub_pickup"},
            "size": "S",
            "quantity": 1,
            "weight_kg": 1,
            "volume_m3": 0.01,
            "temp_zone": "ambient",
            "goods": "general",
            "reservation": "standard",
            "payment_method": "cash",
            "description": "りんご",
            "business_name": "東京農園",
            "no_hazardous_goods": True,
        },
    )
    assert booked.status_code == 201, booked.text

    async def listed(query: str = "") -> list[dict[str, object]]:
        res = await env.client.get("/api/driver/trips" + query, headers=auth)
        assert res.status_code == 200, res.text
        rows: list[dict[str, object]] = res.json()
        return rows

    [mine] = await listed()
    km = mine["km"]
    assert isinstance(km, float) and km > 30  # Okutama to Heiwajima
    assert mine["orders"] == [booked.json()["ref"]]

    with env.sessions.begin() as s:
        for leg in s.scalars(select(LegRow).where(LegRow.trip_id == made["id"])):
            leg.departs_at -= timedelta(days=10)
            leg.arrives_at -= timedelta(days=10)
    assert await listed() == []
    assert await listed("?days_back=5") == []
    assert [t["id"] for t in await listed("?days_back=30")] == [made["id"]]
    assert (
        await env.client.get("/api/driver/trips?days_back=400", headers=auth)
    ).status_code == 422
