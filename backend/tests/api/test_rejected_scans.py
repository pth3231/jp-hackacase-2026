import pytest

from app.domain.roles import Role
from tests.api.conftest import Env, bearer
from tests.api.test_scans import book, driver, scan

pytestmark = pytest.mark.docker


async def test_admin_sees_rejected_scans_newest_first(env: Env) -> None:
    _, sh = await book(env)
    who = await driver(env, "T-001")
    await scan(env, who, sh["qr_token"], "pickup")
    env.clock.advance(minutes=1)
    await scan(env, who, sh["qr_token"], "pickup")
    env.clock.advance(minutes=1)
    await scan(env, who, "not-a-token", "pickup")
    viewer = bearer((await env.make_user(Role.ops_viewer))[1])

    res = await env.client.get("/api/admin/scans/rejected", headers=viewer)

    assert res.status_code == 200, res.text
    rows = res.json()
    assert [(r["reason"], r["shipment_ref"] is None) for r in rows] == [
        ("invalid_token", True),
        ("replay", False),
    ]
