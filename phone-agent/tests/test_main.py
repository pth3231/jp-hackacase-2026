from fastapi.testclient import TestClient

from agent.backend import Backend
from agent.main import create_app


def test_a_call_is_answered_over_http(backend: Backend) -> None:
    client = TestClient(create_app(backend), base_url="http://127.0.0.1:8200")
    assert "通話" in client.get("/").text

    started = client.post("/calls", json={}).json()
    said = client.post(f"/calls/{started['id']}", json={"text": "予約したいです"})

    assert "どこから" in said.json()["reply"]
    assert client.post("/calls/unknown", json={"text": "はい"}).status_code == 404
    assert client.post(f"/calls/{started['id']}", json={"text": "a" * 501}).status_code == 422


def test_a_site_that_points_its_name_at_this_machine_is_refused(backend: Backend) -> None:
    """DNS rebinding: the request reaches us, but still carries the attacker's host name."""
    client = TestClient(create_app(backend), base_url="http://evil.example:8200")

    assert client.get("/").status_code == 400
    assert client.post("/calls", json={}).status_code == 400
