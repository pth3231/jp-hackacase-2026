import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.engine import Engine

from app.main import app


@pytest.mark.anyio
@pytest.mark.parametrize("anyio_backend", ["asyncio"])
async def test_health_without_database(anyio_backend: str, monkeypatch) -> None:
    def reject_connection(self):
        pytest.fail("Health checks must not open a database connection")

    monkeypatch.setattr(Engine, "connect", reject_connection)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
