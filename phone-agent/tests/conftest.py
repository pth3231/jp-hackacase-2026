import json

import httpx
import pytest

from agent.backend import Backend
from agent.dialogue import Call

HUBS = [
    {"code": "H-OKU", "name": "奥多摩", "kind": "base"},
    {"code": "H-OME", "name": "青梅", "kind": "base"},
    {"code": "H-KOT", "name": "新木場", "kind": "base"},
    {"code": "S-KORI", "name": "古里", "kind": "van_stop"},
]


def leg(trip: str, a: str, b: str, hour: int, zone: str = "ambient") -> dict[str, object]:
    return {
        "trip_id": trip,
        "vehicle_kind": "truck",
        "available": True,
        "from_hub": a,
        "to_hub": b,
        "departs_at": f"2030-01-01T{hour:02d}:00:00Z",
        "arrives_at": f"2030-01-01T{hour:02d}:50:00Z",
        "capacity": [{"temp_zone": zone}],
    }


LEGS = [leg("back", "H-OKU", "H-OME", 4), leg("back", "H-OME", "H-KOT", 5)]
SHIPMENT = {"id": "s1", "ref": "KB-ABCD1234", "status": "awaiting_pickup"}


class Server:
    """The kaeribin API at the HTTP boundary: canned answers, and a record of what was asked."""

    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.failures: dict[str, list[tuple[int, str] | None]] = {}
        self.listed = [SHIPMENT]

    def fail(self, path: str, *outcomes: tuple[int, str] | None) -> None:
        """Queue failures for POSTs to `path`; None means the server cannot be reached."""
        self.failures[path] = list(outcomes)

    def booked(self) -> list[httpx.Request]:
        return [r for r in self.requests if r.url.path == "/api/shipments" and r.method == "POST"]

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        path = request.url.path
        if path == "/api/auth/signin":
            return httpx.Response(200, json={"access_token": "tok"})
        if request.method == "POST" and self.failures.get(path):
            outcome = self.failures[path].pop(0)
            if outcome is None:
                raise httpx.ConnectError("down")
            return httpx.Response(outcome[0], json={"detail": outcome[1]})
        if path == "/api/hubs":
            return httpx.Response(200, json=HUBS)
        if path == "/api/legs":
            return httpx.Response(200, json=LEGS)
        if path == "/api/shipments/price":
            return httpx.Response(200, json={"price_yen": 610, "saving_yen": 290})
        if path == "/api/shipments":
            if request.method == "GET":
                return httpx.Response(200, json=self.listed)
            return httpx.Response(201, json=SHIPMENT)
        if path == "/api/shipments/s1":
            return httpx.Response(200, json=SHIPMENT)
        return httpx.Response(404, json={"detail": "Not found"})


def body(request: httpx.Request) -> dict[str, object]:
    return dict(json.loads(request.content))


@pytest.fixture
def server() -> Server:
    return Server()


@pytest.fixture
def backend(server: Server) -> Backend:
    client = httpx.Client(transport=httpx.MockTransport(server), base_url="http://api.test")
    return Backend(client, "desk@example.com", "phone desk password")


@pytest.fixture
def call(backend: Backend) -> Call:
    return Call(backend)
