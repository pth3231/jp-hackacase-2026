from collections.abc import Iterator
from unittest.mock import patch

import pytest
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import sessionmaker
from testcontainers.community.postgres import PostgresContainer

from app.db import session as db

pytestmark = pytest.mark.docker


@pytest.fixture(scope="module")
def database() -> Iterator[Engine]:
    with PostgresContainer("postgres:16-alpine", driver="psycopg") as pg:
        engine = create_engine(pg.get_connection_url())
        try:
            yield engine
        finally:
            engine.dispose()


@pytest.fixture
def engine(database: Engine, monkeypatch: pytest.MonkeyPatch) -> Iterator[Engine]:
    engine = database
    monkeypatch.setattr(db, "SessionLocal", sessionmaker(bind=engine))
    try:
        with engine.begin() as connection:
            connection.execute(text("CREATE TEMP TABLE probe (id INTEGER PRIMARY KEY)"))
        yield engine
    finally:
        engine.dispose()


@pytest.mark.parametrize("fails", [False, True], ids=["normal", "exception"])
def test_session_closes_and_rolls_back(engine: Engine, fails: bool) -> None:
    dependency = db.get_db()
    session = next(dependency)
    with patch.object(session, "close", wraps=session.close) as close:
        session.execute(text("INSERT INTO probe (id) VALUES (1)"))
        assert session.scalar(text("SELECT count(*) FROM probe")) == 1

        if fails:
            with pytest.raises(RuntimeError, match="request failed"):
                dependency.throw(RuntimeError("request failed"))
        else:
            with pytest.raises(StopIteration):
                next(dependency)

        close.assert_called_once_with()
        assert not session.in_transaction()

    with engine.connect() as connection:
        assert connection.scalar(text("SELECT count(*) FROM probe")) == 0
