import pytest

from app.domain.roles import Role
from tests.api.conftest import Env, bearer
from tests.api.test_scans import book

pytestmark = pytest.mark.docker


async def legs(env: Env, admin: dict[str, str]) -> dict[str, dict[str, float]]:
    res = await env.client.get("/api/admin/legs", headers=admin)
    assert res.status_code == 200, res.text
    return {f"{x['vehicle']} {x['from_hub']}>{x['to_hub']}": x for x in res.json()}


async def test_booking_raises_fill_rate_and_ends_the_empty_run(env: Env) -> None:
    _, sh = await book(env)
    admin = bearer((await env.make_user(Role.ops_viewer))[1])

    after = await legs(env, admin)

    booked = after["T-001 H-KOT>H-TAC"]
    assert booked["fill_rate"] > 0 and booked["empty_km"] == 0
    # Booked only as far as Ome, so the truck runs on to Okutama empty: 22.3 km by road.
    empty = after["T-001 H-OME>H-OKU"]
    assert empty["fill_rate"] == 0 and empty["empty_km"] == 22.3
