from app.auth import service
from tests.api.conftest import PASSWORD, Env


async def test_ensure_super_admin_creates_one_then_is_a_no_op(env: Env) -> None:
    with env.sessions() as s:
        assert service.ensure_super_admin(s, env.ctx, "root@example.com", PASSWORD)
        s.commit()
    with env.sessions() as s:
        assert not service.ensure_super_admin(s, env.ctx, "second@example.com", PASSWORD)
    r = await env.client.post(
        "/api/auth/signin", json={"email": "root@example.com", "password": PASSWORD}
    )
    assert r.json()["user"]["role"] == "super_admin"
