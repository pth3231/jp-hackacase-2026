from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text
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


def test_vehicle_carrier_is_backfilled_by_kind_and_removed_on_downgrade(pg_url: str) -> None:
    cfg = _config(pg_url)
    command.downgrade(cfg, "0007")
    engine = create_engine(pg_url)
    with engine.begin() as c:
        for code, kind in [("T-9", "truck"), ("V-9", "van")]:
            c.execute(
                text(
                    "insert into vehicles (id, code, registration, kind, status, zone, max_grams,"
                    " max_litres, pallets) values (gen_random_uuid(), :code, :code, :kind,"
                    " 'active', 'ambient', 1, 1, 0)"
                ),
                {"code": code, "kind": kind},
            )

    command.upgrade(cfg, "head")
    with engine.connect() as c:
        rows = c.execute(text("select code, carrier from vehicles"))
        owners = {str(code): str(carrier) for code, carrier in rows}
    assert owners == {"T-9": "Asagiri Transport", "V-9": "Hakusan Delivery"}
    command.downgrade(cfg, "0007")
    assert "carrier" not in {x["name"] for x in inspect(engine).get_columns("vehicles")}
    with engine.begin() as c:
        c.execute(text("delete from vehicles"))
    command.upgrade(cfg, "head")
