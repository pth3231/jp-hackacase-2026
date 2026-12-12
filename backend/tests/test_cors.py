from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.cors import add_cors


def _preflight(app: FastAPI, origin: str) -> dict[str, str]:
    r = TestClient(app).options(
        "/x",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,authorization",
        },
    )
    return dict(r.headers)


def test_a_listed_origin_is_allowed_and_others_are_not() -> None:
    app = FastAPI()
    add_cors(app, "http://localhost:8081, http://127.0.0.1:8081")
    assert _preflight(app, "http://localhost:8081")["access-control-allow-origin"] == (
        "http://localhost:8081"
    )
    assert "access-control-allow-origin" not in _preflight(app, "https://evil.example")


def test_nothing_is_allowed_when_no_origins_are_configured() -> None:
    app = FastAPI()
    add_cors(app, "")
    assert "access-control-allow-origin" not in _preflight(app, "http://localhost:8081")
