import uuid
from collections.abc import AsyncIterator, Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from testcontainers.postgres import PostgresContainer  # noqa: I001

from app.auth import service
from app.config import Settings
from app.domain.roles import Role
from app.main import create_app

ROOT = Path(__file__).resolve().parents[2]
PEPPER = "test-pepper-" + "x" * 30
JWT_SECRET = "test-jwt-secret-" + "y" * 30  # noqa: S105
PASSWORD = "purple tractor window 42"  # noqa: S105

pytestmark = pytest.mark.docker


class FakeClock:
    def __init__(self) -> None:
        self.now = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **kw: float) -> None:
        self.now += timedelta(**kw)


@dataclass
class Env:
    client: httpx.AsyncClient
    clock: FakeClock
    sessions: async_sessionmaker[AsyncSession]
    settings: Settings

    async def make_user(self, role: Role, email: str | None = None) -> tuple[str, str]:
        """Create a user directly in the DB; returns (email, bearer token)."""
        email = email or f"{role.value}-{uuid.uuid4().hex[:6]}@example.com"
        async with self.sessions() as s:
            user = await service.create_user(
                s, self.ctx, email=email, password=PASSWORD, display_name=role.value, role=role
            )
            await s.commit()
            token = self.ctx.tokens.issue(user.id)
        return email, token

    @property
    def ctx(self) -> service.Context:
        return service.context_for(self.settings, self.clock)


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="session")
def pg_url() -> Iterator[str]:
    with PostgresContainer("postgres:16-alpine", driver="psycopg") as pg:
        url = pg.get_connection_url()
        cfg = Config(str(ROOT / "alembic.ini"))
        cfg.set_main_option("script_location", str(ROOT / "migrations"))
        cfg.set_main_option("sqlalchemy.url", url)
        command.upgrade(cfg, "head")
        yield url


@pytest.fixture
async def env(pg_url: str) -> AsyncIterator[Env]:
    settings = Settings(
        database_url=pg_url,
        auth_pepper=PEPPER,
        auth_jwt_secret=JWT_SECRET,
        auth_token_ttl_minutes=30,
        auth_argon_time_cost=1,
        auth_argon_memory_cost=8,
        auth_argon_parallelism=1,
    )
    engine = create_async_engine(pg_url)
    async with engine.begin() as conn:
        await conn.execute(text("TRUNCATE auth_events, users RESTART IDENTITY CASCADE"))
    clock = FakeClock()
    app = create_app(settings, clock=clock)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        yield Env(client, clock, async_sessionmaker(engine, expire_on_commit=False), settings)
    await engine.dispose()
