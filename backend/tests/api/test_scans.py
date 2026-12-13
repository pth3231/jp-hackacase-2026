import asyncio
import uuid
from datetime import datetime

import pytest
from sqlalchemy import select, text, update
from sqlalchemy.orm import Session

from app.domain.roles import Role
from app.models import User
from app.models.dispatch import ScanEvent, Shipment, Trip, Vehicle
from scripts.seed_dispatch import assign_driver
from tests.api.conftest import Env, bearer
from tests.api.test_orders import setup

pytestmark = pytest.mark.docker

HERE = {"lat": 35.645, "lng": 139.826}


async def book(env: Env, **change: object) -> tuple[dict[str, str], dict[str, str]]:
    """Returns the shipper's headers and the shipment (id, order_id, qr_token)."""
    headers, body = await setup(env)
    res = await env.client.post("/api/shipments", headers=headers, json={**body, **change})
    assert res.status_code == 201, res.text
    return headers, res.json()


async def driver(env: Env, *vehicles: str) -> dict[str, str]:
    email, token = await env.make_user(Role.delivery)
    with env.sessions.begin() as s:
        user_id = s.scalar(select(User.id).where(User.email == email))
        ids = select(Vehicle.id).where(Vehicle.code.in_(vehicles))
        s.execute(update(Trip).where(Trip.vehicle_id.in_(ids)).values(driver_id=user_id))
    return bearer(token)


async def scan(
    env: Env, who: dict[str, str], token: str, step: str, vehicle: str = "T-001"
) -> tuple[int, str]:
    res = await env.client.post(
        "/api/scans",
        headers=who,
        json={"token": token, "step": step, "vehicle": vehicle, "location": HERE},
    )
    body = res.json()
    return res.status_code, body.get("status") or body["detail"]


def rejections(s: Session) -> list[str | None]:
    return list(s.scalars(select(ScanEvent.reason).where(ScanEvent.accepted.is_(False))))


async def read(env: Env, headers: dict[str, str], shipment_id: str) -> dict[str, object]:
    res = await env.client.get("/api/shipments/" + shipment_id, headers=headers)
    assert res.status_code == 200, res.text
    return dict(res.json())


async def test_pickup_then_delivery(env: Env) -> None:
    shipper, sh = await book(env)
    who = await driver(env, "T-001")
    booked = await read(env, shipper, sh["id"])
    assert booked["qr_token"] == sh["qr_token"] != None  # noqa: E711

    assert await scan(env, who, sh["qr_token"], "pickup") == (200, "picked_up")
    env.clock.advance(minutes=5)
    assert await scan(env, who, sh["qr_token"], "delivery") == (200, "delivered")

    done = await read(env, shipper, sh["id"])
    timeline = done["timeline"]
    assert isinstance(timeline, list)
    assert [t["status"] for t in timeline] == [
        "reserved",
        "confirmed",
        "assigned",
        "awaiting_pickup",
        "picked_up",
        "in_transit",
        "delivered",
    ]
    assert timeline[-1]["location"] == "35.645000,139.826000"
    assert datetime.fromisoformat(timeline[-1]["at"]) == env.clock.now
    legs = done["legs"]
    assert isinstance(legs, list) and {leg["custody"] for leg in legs} == {"unloaded"}


async def test_van_transfer_needs_each_segments_driver(env: Env) -> None:
    _, sh = await book(
        env, destination_hub="H-OKU", last_mile={"mode": "van", "stop_code": "S-KORI"}
    )
    truck = await driver(env, "T-001")
    van = await driver(env, "V-001")
    token = sh["qr_token"]

    assert await scan(env, van, token, "pickup") == (403, "wrong_driver")
    assert await scan(env, truck, token, "pickup") == (200, "picked_up")
    assert await scan(env, truck, token, "hub_in") == (200, "in_transit")
    assert await scan(env, truck, token, "hub_out", "V-001") == (403, "wrong_driver")
    assert await scan(env, van, token, "hub_out", "V-001") == (200, "in_transit")
    assert await scan(env, truck, token, "hub_in") == (409, "replay")
    assert await scan(env, van, token, "delivery", "V-001") == (200, "delivered")


async def test_rejected_scans_change_nothing_and_are_stored(env: Env) -> None:
    shipper, sh = await book(env)
    who = await driver(env, "T-001")
    stranger = await driver(env)
    token = sh["qr_token"]

    assert await scan(env, who, token, "delivery") == (409, "wrong_state")
    assert await scan(env, stranger, token, "pickup") == (403, "wrong_driver")
    assert await scan(env, who, token, "pickup", "V-001") == (403, "wrong_vehicle")
    assert await scan(env, who, token[:-4] + "AAAA", "pickup") == (400, "invalid_token")
    assert (await read(env, shipper, sh["id"]))["status"] == "awaiting_pickup"

    assert await scan(env, who, token, "pickup") == (200, "picked_up")
    assert await scan(env, who, token, "pickup") == (409, "replay")
    assert (await read(env, shipper, sh["id"]))["status"] == "picked_up"
    with env.sessions() as s:
        assert sorted(str(r) for r in rejections(s)) == [
            "invalid_token",
            "replay",
            "wrong_driver",
            "wrong_state",
            "wrong_vehicle",
        ]


async def test_expired_token_is_rejected(env: Env) -> None:
    _, sh = await book(env)
    await driver(env, "T-001")
    env.clock.advance(days=3)
    who = await driver(env, "T-001")  # the sign-in token expired too

    assert await scan(env, who, sh["qr_token"], "pickup") == (400, "expired_token")


async def test_concurrent_pickups_succeed_once(env: Env) -> None:
    _, sh = await book(env)
    who = await driver(env, "T-001")

    results = await asyncio.gather(*(scan(env, who, sh["qr_token"], "pickup") for _ in range(4)))

    assert sorted(results) == [(200, "picked_up"), *[(409, "replay")] * 3]


async def test_cancelled_shipment_cannot_be_scanned(env: Env) -> None:
    shipper, sh = await book(env)
    who = await driver(env, "T-001")
    admin = bearer((await env.make_user(Role.ops_manager))[1])
    path = "/api/admin/orders/" + sh["order_id"]
    assert (await env.client.post(path + "/cancel", headers=admin)).status_code == 200

    assert await scan(env, who, sh["qr_token"], "pickup") == (409, "wrong_state")
    timeline = (await read(env, shipper, sh["id"]))["timeline"]
    assert isinstance(timeline, list) and timeline[-1]["status"] == "cancelled"
    assert (await env.client.get(path, headers=admin)).json()["shipment"]["qr_token"] is None


async def test_unknown_shipment_is_stored_without_a_reference(env: Env) -> None:
    _, sh = await book(env)
    who = await driver(env, "T-001")
    with env.sessions.begin() as s:
        s.execute(text("TRUNCATE orders CASCADE"))

    assert await scan(env, who, sh["qr_token"], "pickup") == (400, "invalid_token")
    with env.sessions() as s:
        row = s.scalars(select(ScanEvent)).one()
        assert row.shipment_id is None and isinstance(row.driver_id, uuid.UUID)


async def test_demo_seed_gives_unassigned_trips_a_driver(env: Env) -> None:
    await setup(env)
    with env.sessions.begin() as s:
        assert assign_driver(s) is None  # no driver account yet
    email, _ = await env.make_user(Role.delivery)
    with env.sessions.begin() as s:
        assert assign_driver(s) == email
        assert s.scalar(select(Trip.id).where(Trip.driver_id.is_(None))) is None


async def test_cancel_waits_for_a_scan_in_progress(env: Env) -> None:
    _, sh = await book(env)
    admin = bearer((await env.make_user(Role.ops_manager))[1])
    path = "/api/admin/orders/" + sh["order_id"] + "/cancel"
    with env.sessions() as scanning:
        row = scanning.get_one(Shipment, uuid.UUID(sh["id"]), with_for_update=True)
        row.status = "picked_up"
        scanning.flush()
        cancel = asyncio.create_task(env.client.post(path, headers=admin))
        await asyncio.sleep(1)  # the cancel is now waiting on the row
        scanning.commit()

    assert (await cancel).status_code == 409
    with env.sessions() as s:
        assert s.get_one(Shipment, uuid.UUID(sh["id"])).status == "picked_up"
