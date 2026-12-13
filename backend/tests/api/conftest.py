import uuid
from collections.abc import AsyncIterator, Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker
from testcontainers.community.postgres import PostgresContainer

from app.auth import service
from app.auth.deps import get_ctx
from app.core.config import Settings
from app.db.session import get_db
from app.domain.roles import Role
from app.main import app
from app.notifications import line_pusher

ROOT = Path(__file__).resolve().parents[2]
PEPPER = "test-pepper-" + "x" * 30
JWT_SECRET = "test-jwt-secret-" + "y" * 30  # noqa: S105
QR_SECRET = "test-qr-secret-" + "q" * 30  # noqa: S105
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
    sessions: sessionmaker[Session]
    settings: Settings

    async def make_user(self, role: Role, email: str | None = None) -> tuple[str, str]:
        """Create a user directly in the DB; returns (email, bearer token)."""
        email = email or f"{role.value}-{uuid.uuid4().hex[:6]}@example.com"
        with self.sessions() as s:
            user = service.create_user(
                s,
                self.ctx,
                email=email,
                password=PASSWORD,
                display_name=role.value,
                role=role,
                carrier="Test Carrier" if role is Role.delivery else None,
            )
            s.commit()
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
        qr_secret=QR_SECRET,
        auth_argon_time_cost=1,
        auth_argon_memory_cost=8,
        auth_argon_parallelism=1,
        auth_cookie_secure=False,  # the test client speaks http
    )
    engine = create_engine(pg_url)
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE auth_events, users RESTART IDENTITY CASCADE"))
    clock = FakeClock()
    sessions = sessionmaker(engine, expire_on_commit=False)
    ctx = service.context_for(settings, clock)

    def override_db() -> Iterator[Session]:
        with sessions() as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_ctx] = lambda: ctx
    app.dependency_overrides[line_pusher] = lambda: None  # never message a real phone from tests
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        yield Env(client, clock, sessions, settings)
    app.dependency_overrides.clear()
    engine.dispose()
