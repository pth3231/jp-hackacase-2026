import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, inspect

pytestmark = pytest.mark.docker


def test_migrations_upgrade_then_downgrade(migration_target: tuple[Config, Connection]) -> None:
    cfg, connection = migration_target
    engine = connection.engine
    command.upgrade(cfg, "head")
    assert "alembic_version" in inspect(engine).get_table_names()
    assert {"users", "user_identities"} <= set(inspect(engine).get_table_names())
    command.check(cfg)
    command.downgrade(cfg, "0001")
    assert set(inspect(engine).get_table_names()) == {"alembic_version"}
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")  # re-applies cleanly after a full downgrade
    assert {"users", "user_identities"} <= set(inspect(engine).get_table_names())


def test_downgrade_respects_caller_rollback(migration_target: tuple[Config, Connection]) -> None:
    cfg, connection = migration_target
    command.upgrade(cfg, "head")
    with connection.begin() as transaction:
        command.downgrade(cfg, "0001")
        assert not inspect(connection).has_table("users")
        transaction.rollback()
    assert inspect(connection.engine).has_table("users")
