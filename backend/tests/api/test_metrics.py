from app.domain.roles import Role
from tests.api.conftest import PASSWORD, Env, bearer

METRICS = "/api/admin/metrics/auth"


async def test_auth_metrics_count_users_signups_and_signins(env: Env) -> None:
    _, viewer = await env.make_user(Role.ops_viewer)
    await env.make_user(Role.delivery)
    for i in range(2):
        await env.client.post(
            "/api/auth/signup",
            json={"email": f"s{i}@example.com", "password": PASSWORD, "display_name": "S"},
        )
    await env.client.post(
        "/api/auth/signin", json={"email": "s0@example.com", "password": PASSWORD}
    )
    for _ in range(2):
        await env.client.post(
            "/api/auth/signin", json={"email": "s1@example.com", "password": "wrong wrong wrong"}
        )
    await env.client.post(
        "/api/auth/signin", json={"email": "ghost@example.com", "password": "wrong wrong wrong"}
    )

    m = (await env.client.get(METRICS, headers=bearer(viewer))).json()
    assert m["users"]["total"] == 4
    assert m["users"]["by_role"] == {
        "shipper": 2,
        "delivery": 1,
        "ops_viewer": 1,
        "ops_manager": 0,
        "super_admin": 0,
    }
    assert m["users"]["active"] == 4 and m["users"]["inactive"] == 0
    assert m["signups_by_day"][-1] == {"date": "2026-12-12", "count": 2}
    assert len(m["signups_by_day"]) == 14
    assert m["signins_24h"] == {"ok": 1, "failed": 3, "locked": 0}
    assert m["failure_rate_24h"] == 0.75
    assert m["active_users_7d"] == 1
    assert m["never_signed_in"] == 3  # the provisioned delivery + viewer rows and s1


async def test_metrics_show_locked_accounts_and_ignore_events_older_than_the_window(
    env: Env,
) -> None:
    _, viewer = await env.make_user(Role.ops_viewer)
    await env.client.post(
        "/api/auth/signup",
        json={"email": "l@example.com", "password": PASSWORD, "display_name": "L"},
    )
    for _ in range(5):
        await env.client.post(
            "/api/auth/signin", json={"email": "l@example.com", "password": "wrong wrong wrong"}
        )
    m = (await env.client.get(METRICS, headers=bearer(viewer))).json()
    assert m["locked_now"] == 1 and m["signins_24h"]["locked"] == 1
    env.clock.advance(days=2)
    _, viewer2 = await env.make_user(Role.ops_viewer)
    m = (await env.client.get(METRICS, headers=bearer(viewer2))).json()
    assert m["signins_24h"] == {"ok": 0, "failed": 0, "locked": 0}
    assert m["signins_7d"]["failed"] == 5
    assert m["failure_rate_24h"] is None
    assert m["locked_now"] == 0


async def test_role_changes_are_counted(env: Env) -> None:
    _, admin = await env.make_user(Role.super_admin)
    await env.make_user(Role.shipper, "x@example.com")
    users = (await env.client.get("/api/admin/users", headers=bearer(admin))).json()["items"]
    uid = next(u["id"] for u in users if u["email"] == "x@example.com")
    await env.client.patch(
        f"/api/admin/users/{uid}/role", json={"role": "ops_viewer"}, headers=bearer(admin)
    )
    m = (await env.client.get(METRICS, headers=bearer(admin))).json()
    assert m["role_changes_30d"] == 1
