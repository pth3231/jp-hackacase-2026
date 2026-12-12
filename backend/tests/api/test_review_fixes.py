"""Regression tests for the code-review findings (#21)."""

from unittest.mock import patch

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi import HTTPException
from sqlalchemy import create_engine, text

from app.auth import deps
from app.db.base import Base
from app.domain.password import PasswordHasher
from app.domain.roles import Role
from tests.api.conftest import PASSWORD, Env, bearer

READS = "SELECT count(*) FROM auth_events WHERE event = 'admin_read' AND actor_id IS NOT NULL"


def _raise_unauthenticated() -> HTTPException:
    with pytest.raises(HTTPException) as e:
        deps.current_user(None, None, None, None)  # type: ignore[arg-type]  # reason: no creds short-circuits
    return e.value


def test_each_401_is_a_fresh_exception() -> None:
    # A shared instance keeps growing its traceback on every re-raise (memory leak).
    first, second = _raise_unauthenticated(), _raise_unauthenticated()
    assert first is not second


@pytest.mark.parametrize("name", ["   ", "\t\n"])
async def test_whitespace_display_name_is_rejected(env: Env, name: str) -> None:
    body = {"email": "ws@example.com", "password": PASSWORD, "display_name": name}
    assert (await env.client.post("/api/auth/signup", json=body)).status_code == 422
    admin = bearer((await env.make_user(Role.super_admin))[1])
    r = await env.client.post("/api/admin/users", json={**body, "role": "delivery"}, headers=admin)
    assert r.status_code == 422


async def test_locked_account_costs_the_same_hashing_work(env: Env) -> None:
    email, _ = await env.make_user(Role.shipper, "lock@example.com")
    bad = {"email": email, "password": "wrong wrong wrong"}
    for _ in range(5):
        await env.client.post("/api/auth/signin", json=bad)
    with patch.object(
        PasswordHasher, "verify", autospec=True, wraps=PasswordHasher.verify
    ) as verify:
        r = await env.client.post("/api/auth/signin", json=bad)
    assert r.status_code == 401
    assert verify.call_count == 1  # was 0: the locked path returned before hashing


async def test_admin_reads_are_audited(env: Env) -> None:
    viewer, token = await env.make_user(Role.ops_viewer)
    await env.client.get("/api/admin/users", headers=bearer(token))
    await env.client.get("/api/admin/metrics/auth", headers=bearer(token))
    with env.sessions() as s:
        n = s.execute(text(READS)).scalar_one()
    assert n == 2, viewer


async def test_denied_admin_reads_are_not_audited_as_reads(env: Env) -> None:
    _, token = await env.make_user(Role.shipper)
    assert (await env.client.get("/api/admin/users", headers=bearer(token))).status_code == 403
    with env.sessions() as s:
        n = s.execute(
            text("SELECT count(*) FROM auth_events WHERE event = 'admin_read'")
        ).scalar_one()
    assert n == 0


def test_models_match_the_migrated_schema(pg_url: str) -> None:
    # Catches drift such as an index in a migration but not on the model.
    engine = create_engine(pg_url)
    with engine.connect() as conn:
        diff = compare_metadata(MigrationContext.configure(conn), Base.metadata)
    engine.dispose()
    assert diff == []
