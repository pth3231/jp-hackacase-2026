import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.engine import Engine

from app.main import app


async def test_health_without_database(monkeypatch: pytest.MonkeyPatch) -> None:
    def reject_connection(self: Engine) -> None:
        pytest.fail("Health checks must not open a database connection")

    monkeypatch.setattr(Engine, "connect", reject_connection)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
