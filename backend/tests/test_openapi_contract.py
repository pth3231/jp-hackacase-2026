import json
from pathlib import Path

from app.main import app

SCHEMA = Path(__file__).resolve().parents[2] / "frontend" / "shared" / "openapi.json"


def test_committed_openapi_matches_app() -> None:
    """Fails when the API changes without `make contract` (regenerates schema + TS types)."""
    assert json.loads(SCHEMA.read_text()) == app.openapi()
