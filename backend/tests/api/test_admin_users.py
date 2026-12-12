from collections.abc import Mapping

import pytest

from app.domain.roles import Role
from tests.api.conftest import PASSWORD, Env, bearer

USERS = "/api/admin/users"
NEW = {
    "email": "driver1@example.com",
    "password": PASSWORD,
    "display_name": "D1",
    "role": "delivery",
    "carrier": "Hakusan Delivery",
}
ADMINS = [Role.ops_viewer, Role.ops_manager, Role.super_admin]
NON_ADMINS = [Role.shipper, Role.delivery]


async def status_for(
    env: Env, role: Role | None, method: str, url: str, json: Mapping[str, object] | None = None
) -> int:
    headers = {} if role is None else bearer((await env.make_user(role))[1])
    r = await env.client.request(method, url, headers=headers, json=json)
    return r.status_code


@pytest.mark.parametrize("role", [None, *Role])
async def test_creating_users_is_super_admin_only(env: Env, role: Role | None) -> None:
    expected = 201 if role is Role.super_admin else (401 if role is None else 403)
    assert await status_for(env, role, "POST", USERS, json=NEW) == expected


@pytest.mark.parametrize("role", [None, *Role])
async def test_listing_users_and_auth_metrics_need_an_admin_role(
    env: Env, role: Role | None
) -> None:
    allowed = role in ADMINS
    expected = 200 if allowed else (401 if role is None else 403)
    assert await status_for(env, role, "GET", USERS) == expected
    assert await status_for(env, role, "GET", "/api/admin/metrics/auth") == expected


@pytest.mark.parametrize("role", [None, *Role])
async def test_changing_roles_and_activation_is_super_admin_only(
    env: Env, role: Role | None
) -> None:
    _, _ = await env.make_user(Role.shipper, "target@example.com")
    target = (
        await env.client.get(USERS, headers=bearer((await env.make_user(Role.super_admin))[1]))
    ).json()
    tid = next(u["id"] for u in target["items"] if u["email"] == "target@example.com")
    expected = 200 if role is Role.super_admin else (401 if role is None else 403)
    assert (
        await status_for(env, role, "PATCH", f"{USERS}/{tid}/role", json={"role": "ops_viewer"})
        == expected
    )
    assert (
        await status_for(env, role, "PATCH", f"{USERS}/{tid}/active", json={"is_active": True})
        == expected
    )


async def test_a_provisioned_delivery_account_can_sign_in_with_that_role(env: Env) -> None:
    _, admin = await env.make_user(Role.super_admin)
    r = await env.client.post(USERS, json=NEW, headers=bearer(admin))
    assert r.status_code == 201 and r.json()["role"] == "delivery"
    s = await env.client.post(
        "/api/auth/signin", json={"email": NEW["email"], "password": PASSWORD}
    )
    assert s.json()["user"]["role"] == "delivery"


async def test_provisioning_a_duplicate_email_is_a_conflict(env: Env) -> None:
    _, admin = await env.make_user(Role.super_admin)
    assert (await env.client.post(USERS, json=NEW, headers=bearer(admin))).status_code == 201
    assert (await env.client.post(USERS, json=NEW, headers=bearer(admin))).status_code == 409


async def test_a_role_change_applies_to_tokens_already_issued(env: Env) -> None:
    _, admin = await env.make_user(Role.super_admin)
    _, viewer = await env.make_user(Role.shipper, "up@example.com")
    assert (await env.client.get(USERS, headers=bearer(viewer))).status_code == 403
    users = (await env.client.get(USERS, headers=bearer(admin))).json()["items"]
    uid = next(u["id"] for u in users if u["email"] == "up@example.com")
    r = await env.client.patch(
        f"{USERS}/{uid}/role", json={"role": "ops_viewer"}, headers=bearer(admin)
    )
    assert r.status_code == 200
    assert (await env.client.get(USERS, headers=bearer(viewer))).status_code == 200


async def test_the_last_super_admin_cannot_be_demoted_or_deactivated(env: Env) -> None:
    _, admin = await env.make_user(Role.super_admin)
    me = (await env.client.get("/api/auth/me", headers=bearer(admin))).json()["id"]
    demote = await env.client.patch(
        f"{USERS}/{me}/role", json={"role": "shipper"}, headers=bearer(admin)
    )
    off = await env.client.patch(
        f"{USERS}/{me}/active", json={"is_active": False}, headers=bearer(admin)
    )
    assert demote.status_code == off.status_code == 409


async def test_with_a_second_super_admin_one_can_be_demoted(env: Env) -> None:
    _, a1 = await env.make_user(Role.super_admin)
    await env.make_user(Role.super_admin)
    me = (await env.client.get("/api/auth/me", headers=bearer(a1))).json()["id"]
    r = await env.client.patch(
        f"{USERS}/{me}/role", json={"role": "ops_manager"}, headers=bearer(a1)
    )
    assert r.status_code == 200


async def test_unknown_user_ids_are_404(env: Env) -> None:
    _, admin = await env.make_user(Role.super_admin)
    r = await env.client.patch(
        f"{USERS}/00000000-0000-0000-0000-000000000000/role",
        json={"role": "shipper"},
        headers=bearer(admin),
    )
    assert r.status_code == 404


async def test_user_list_filters_by_role_and_paginates(env: Env) -> None:
    _, admin = await env.make_user(Role.super_admin)
    for i in range(3):
        await env.make_user(Role.delivery, f"d{i}@example.com")
    r = await env.client.get(USERS, params={"role": "delivery", "limit": 2}, headers=bearer(admin))
    data = r.json()
    assert data["total"] == 3 and len(data["items"]) == 2
    assert all(u["role"] == "delivery" for u in data["items"])
    assert "password_hash" not in r.text


async def test_provisioning_a_driver_without_a_carrier_is_rejected(env: Env) -> None:
    _, token = await env.make_user(Role.super_admin)
    bad = {k: v for k, v in NEW.items() if k != "carrier"}
    r = await env.client.post(USERS, json=bad, headers=bearer(token))
    assert r.status_code == 422


async def test_changing_a_carrierless_user_to_driver_is_rejected(env: Env) -> None:
    _, token = await env.make_user(Role.super_admin)
    shipper_email, _ = await env.make_user(Role.shipper)
    users = (await env.client.get(USERS, headers=bearer(token))).json()["items"]
    uid = next(u["id"] for u in users if u["email"] == shipper_email)
    r = await env.client.patch(
        f"{USERS}/{uid}/role", json={"role": "delivery"}, headers=bearer(token)
    )
    assert r.status_code == 422
