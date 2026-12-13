from fastapi.testclient import TestClient

from agent.backend import Backend
from agent.main import create_app


def test_a_call_is_answered_over_http(backend: Backend) -> None:
    client = TestClient(create_app(backend))
    assert "通話" in client.get("/").text

    started = client.post("/calls", json={}).json()
    said = client.post(f"/calls/{started['id']}", json={"text": "予約したいです"})

    assert "どこから" in said.json()["reply"]
    assert client.post("/calls/unknown", json={"text": "はい"}).status_code == 404
    assert client.post(f"/calls/{started['id']}", json={"text": "a" * 501}).status_code == 422
