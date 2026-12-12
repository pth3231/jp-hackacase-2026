from unittest.mock import patch

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.db import session as db


@pytest.fixture
def engine(monkeypatch):
    engine = create_engine("sqlite:///:memory:")
    monkeypatch.setattr(db, "SessionLocal", sessionmaker(bind=engine))
    try:
        with engine.begin() as connection:
            connection.execute(text("CREATE TABLE probe (id INTEGER PRIMARY KEY)"))
        yield engine
    finally:
        engine.dispose()


@pytest.mark.parametrize("fails", [False, True], ids=["normal", "exception"])
def test_session_closes_and_rolls_back(engine, fails):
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
