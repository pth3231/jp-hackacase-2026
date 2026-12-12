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


async def test_signup_cannot_choose_a_role(env: Env) -> None:
    r = await env.client.post(SIGNUP, json={**body(), "role": "super_admin"})
    assert r.status_code == 422


async def test_signup_stores_an_argon2id_hash_never_the_password(env: Env) -> None:
    await env.client.post(SIGNUP, json=body())
    async with env.sessions() as s:
        stored = (await s.execute(text("SELECT password_hash FROM users"))).scalar_one()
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
    async with env.sessions() as s:
        await s.execute(text("UPDATE users SET is_active = false"))
        await s.commit()
    assert (await env.client.get(ME, headers=bearer(token))).status_code == 401
    r = await env.client.post(SIGNIN, json={"email": email, "password": PASSWORD})
    assert r.status_code == 401
