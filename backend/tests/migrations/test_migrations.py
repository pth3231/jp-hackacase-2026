from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect
from testcontainers.community.postgres import PostgresContainer

from app.db import session

ROOT = Path(__file__).resolve().parents[2]

pytestmark = pytest.mark.docker


@pytest.fixture(scope="module")
def pg_url() -> Iterator[str]:
    with PostgresContainer("postgres:16-alpine", driver="psycopg") as pg:
        yield pg.get_connection_url()


def _config(url: str) -> Config:
    cfg = Config(str(ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "migrations"))
    cfg.set_main_option("sqlalchemy.url", url)
    return cfg


def test_migrations_upgrade_then_downgrade(pg_url: str, monkeypatch: pytest.MonkeyPatch) -> None:
    def reject_application_connection() -> None:
        pytest.fail("Migration tests must only use disposable PostgreSQL")

    monkeypatch.setattr(session.engine, "connect", reject_application_connection)
    cfg = _config(pg_url)
    command.upgrade(cfg, "head")
    assert "alembic_version" in inspect(create_engine(pg_url)).get_table_names()
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")  # re-applies cleanly after a full downgrade


def test_users_carrier_column_exists_after_upgrade_and_is_gone_after_downgrade(pg_url: str) -> None:
    cfg = _config(pg_url)
    command.upgrade(cfg, "head")
    assert "carrier" in {c["name"] for c in inspect(create_engine(pg_url)).get_columns("users")}
    command.downgrade(cfg, "0003")
    assert "carrier" not in {c["name"] for c in inspect(create_engine(pg_url)).get_columns("users")}
    command.upgrade(cfg, "head")
