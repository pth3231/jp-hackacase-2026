import pytest

from app.domain.roles import Role
from tests.api.conftest import Env, bearer
from tests.api.test_scans import book, driver, scan

pytestmark = pytest.mark.docker


async def mine(env: Env, who: dict[str, str]) -> list[dict[str, object]]:
    res = await env.client.get("/api/driver/shipments", headers=who)
    assert res.status_code == 200, res.text
    return list(res.json())


async def next_scans(env: Env, who: dict[str, str]) -> list[tuple[object, object]]:
    return [(x["next_step"], x["next_vehicle"]) for x in await mine(env, who)]


async def test_a_driver_sees_only_their_own_part_of_the_journey(env: Env) -> None:
    _, sh = await book(
        env, destination_hub="H-OKU", last_mile={"mode": "van", "stop_code": "S-KORI"}
    )
    truck = await driver(env, "T-001")
    van = await driver(env, "V-001")
    stranger = await driver(env)

    assert await mine(env, stranger) == []
    (row,) = await mine(env, truck)
    assert row["ref"] and "price_yen" not in row and "qr_token" not in row
    legs = row["legs"]
    assert isinstance(legs, list)
    assert {leg["vehicle"] for leg in legs} == {"T-001"}
    assert legs[0]["from_name"] == "新木場"

    token = sh["qr_token"]
    assert await next_scans(env, truck) == [("pickup", "T-001")]
    assert await next_scans(env, van) == [(None, None)]
    await scan(env, truck, token, "pickup")
    assert await next_scans(env, truck) == [("hub_in", "T-001")]
    await scan(env, truck, token, "hub_in")
    assert await next_scans(env, truck) == [(None, None)]
    assert await next_scans(env, van) == [("hub_out", "V-001")]
    await scan(env, van, token, "hub_out", "V-001")
    await scan(env, van, token, "delivery", "V-001")
    assert await next_scans(env, van) == [(None, None)]
    assert [x["status"] for x in await mine(env, van)] == ["delivered"]


async def test_cancelled_shipments_are_not_listed(env: Env) -> None:
    _, sh = await book(env)
    who = await driver(env, "T-001")
    admin = bearer((await env.make_user(Role.ops_manager))[1])
    res = await env.client.post(f"/api/admin/orders/{sh['order_id']}/cancel", headers=admin)
    assert res.status_code == 200, res.text

    assert await mine(env, who) == []
