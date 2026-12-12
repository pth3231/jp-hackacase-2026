from sqlalchemy import text

from app.domain.roles import Role
from tests.api.conftest import PASSWORD, Env, bearer

SIGNUP = "/api/auth/signup"
SIGNIN = "/api/auth/signin"
ME = "/api/auth/me"


def body(email: str = "Haru@Example.com", password: str = PASSWORD) -> dict[str, str]:
    return {"email": email, "password": password, "display_name": "Haru"}


async def test_signup_creates_a_shipper_and_returns_a_usable_token(env: Env) -> None:
    r = await env.client.post(SIGNUP, json=body())
    assert r.status_code == 201
    data = r.json()
    assert data["user"]["role"] == "shipper"
    assert data["user"]["email"] == "haru@example.com"
    assert "password" not in str(data) and "hash" not in str(data)
    me = await env.client.get(ME, headers=bearer(data["access_token"]))
    assert me.status_code == 200 and me.json()["email"] == "haru@example.com"


async def test_signup_cannot_choose_a_privileged_role(env: Env) -> None:
    for role in ("super_admin", "ops_manager", "ops_viewer"):
        r = await env.client.post(SIGNUP, json={**body(), "role": role})
        assert r.status_code == 422


async def test_signup_as_a_driver_needs_no_approval_but_names_a_carrier(env: Env) -> None:
    # Demo decision: driver sign-up is open (CLAUDE.md says shippers only; revisit before launch).
    payload = {**body("d@example.com"), "role": "delivery", "carrier": "Hakusan Delivery"}
    r = await env.client.post(SIGNUP, json=payload)
    assert r.status_code == 201
    user = r.json()["user"]
    assert user["role"] == "delivery" and user["carrier"] == "Hakusan Delivery"


async def test_signup_as_a_driver_without_a_carrier_is_rejected(env: Env) -> None:
    r = await env.client.post(SIGNUP, json={**body("d2@example.com"), "role": "delivery"})
    assert r.status_code == 422


async def test_a_shipper_signup_ignores_no_carrier_and_stores_none(env: Env) -> None:
    r = await env.client.post(SIGNUP, json={**body("s@example.com"), "role": "shipper"})
    assert r.status_code == 201 and r.json()["user"]["carrier"] is None


async def test_signup_stores_an_argon2id_hash_never_the_password(env: Env) -> None:
    await env.client.post(SIGNUP, json=body())
    with env.sessions() as s:
        stored = s.execute(text("SELECT password_hash FROM users")).scalar_one()
    assert stored.startswith("$argon2id$") and PASSWORD not in stored


async def test_signup_duplicate_email_is_rejected_case_insensitively(env: Env) -> None:
    assert (await env.client.post(SIGNUP, json=body("a@example.com"))).status_code == 201
    assert (await env.client.post(SIGNUP, json=body("A@EXAMPLE.COM"))).status_code == 409


async def test_signup_rejects_a_weak_password_with_a_helpful_message(env: Env) -> None:
    r = await env.client.post(SIGNUP, json=body(password="short"))  # noqa: S106
    assert r.status_code == 422
    assert "characters" in r.text


async def test_signin_returns_a_token(env: Env) -> None:
    await env.client.post(SIGNUP, json=body())
    r = await env.client.post(SIGNIN, json={"email": "haru@example.com", "password": PASSWORD})
    assert r.status_code == 200
    assert (await env.client.get(ME, headers=bearer(r.json()["access_token"]))).status_code == 200


async def test_bad_password_and_unknown_email_are_indistinguishable(env: Env) -> None:
    await env.client.post(SIGNUP, json=body())
    wrong = await env.client.post(
        SIGNIN, json={"email": "haru@example.com", "password": "nope nope nope"}
    )
    unknown = await env.client.post(
        SIGNIN, json={"email": "who@example.com", "password": "nope nope nope"}
    )
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


async def test_five_failures_lock_the_account_until_the_lock_expires(env: Env) -> None:
    await env.client.post(SIGNUP, json=body())
    for _ in range(5):
        r = await env.client.post(
            SIGNIN, json={"email": "haru@example.com", "password": "wrong wrong wrong"}
        )
        assert r.status_code == 401
    good = {"email": "haru@example.com", "password": PASSWORD}
    assert (await env.client.post(SIGNIN, json=good)).status_code == 401  # locked, even if correct
    env.clock.advance(minutes=16)
    assert (await env.client.post(SIGNIN, json=good)).status_code == 200


async def test_a_good_signin_resets_the_failure_counter(env: Env) -> None:
    await env.client.post(SIGNUP, json=body())
    bad = {"email": "haru@example.com", "password": "wrong wrong wrong"}
    good = {"email": "haru@example.com", "password": PASSWORD}
    for _ in range(4):
        await env.client.post(SIGNIN, json=bad)
    assert (await env.client.post(SIGNIN, json=good)).status_code == 200
    for _ in range(4):
        await env.client.post(SIGNIN, json=bad)
    assert (await env.client.post(SIGNIN, json=good)).status_code == 200


async def test_me_rejects_missing_garbage_expired_and_tampered_tokens(env: Env) -> None:
    _, token = await env.make_user(Role.shipper)
    assert (await env.client.get(ME)).status_code == 401
    assert (await env.client.get(ME, headers=bearer("garbage"))).status_code == 401
    head, payload, sig = token.split(".")
    tampered = f"{head}.{payload}.{sig[:-2]}{'AA' if sig[-2:] != 'AA' else 'BB'}"
    assert (await env.client.get(ME, headers=bearer(tampered))).status_code == 401
    assert (await env.client.get(ME, headers=bearer(token))).status_code == 200
    env.clock.advance(minutes=31)
    assert (await env.client.get(ME, headers=bearer(token))).status_code == 401


async def test_a_deactivated_user_loses_access_immediately(env: Env) -> None:
    email, token = await env.make_user(Role.shipper)
    with env.sessions() as s:
        s.execute(text("UPDATE users SET is_active = false"))
        s.commit()
    assert (await env.client.get(ME, headers=bearer(token))).status_code == 401
    r = await env.client.post(SIGNIN, json={"email": email, "password": PASSWORD})
    assert r.status_code == 401


COOKIE = "kaeribin_session"
SIGNOUT = "/api/auth/signout"


async def test_signup_sets_an_httponly_session_cookie_that_authenticates(env: Env) -> None:
    r = await env.client.post(SIGNUP, json=body())
    header = r.headers["set-cookie"].lower()
    assert f"{COOKIE}=" in header and "httponly" in header and "samesite=lax" in header
    assert "max-age=1800" in header and "path=/" in header
    me = await env.client.get(ME)  # no Authorization header: the cookie alone
    assert me.status_code == 200 and me.json()["email"] == "haru@example.com"


async def test_signin_sets_the_session_cookie(env: Env) -> None:
    email, _ = await env.make_user(Role.shipper)
    r = await env.client.post(SIGNIN, json={"email": email, "password": PASSWORD})
    assert COOKIE in r.headers["set-cookie"]
    assert (await env.client.get(ME)).status_code == 200


async def test_signout_clears_the_cookie_and_the_session(env: Env) -> None:
    await env.client.post(SIGNUP, json=body())
    out = await env.client.post(SIGNOUT)
    assert out.status_code == 204
    assert (await env.client.get(ME)).status_code == 401


async def test_a_tampered_cookie_is_refused(env: Env) -> None:
    env.client.cookies.set(COOKIE, "not-a-token")
    assert (await env.client.get(ME)).status_code == 401
