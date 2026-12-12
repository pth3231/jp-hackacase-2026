from app.auth import service
from tests.api.conftest import PASSWORD, Env


async def test_ensure_super_admin_creates_one_then_is_a_no_op(env: Env) -> None:
    async with env.sessions() as s:
        assert await service.ensure_super_admin(s, env.ctx, "root@example.com", PASSWORD)
        await s.commit()
    async with env.sessions() as s:
        assert not await service.ensure_super_admin(s, env.ctx, "second@example.com", PASSWORD)
    r = await env.client.post(
        "/api/auth/signin", json={"email": "root@example.com", "password": PASSWORD}
    )
    assert r.json()["user"]["role"] == "super_admin"
