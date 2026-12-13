import uuid
from collections.abc import Mapping

import pytest
from sqlalchemy import func, select

from app.domain.roles import ADMIN_ROLES, Role
from app.models import AuthEvent
from tests.api.conftest import Env, bearer

PRICE = {
    "weight_kg": 1,
    "volume_m3": 0.1,
    "trip_id": str(uuid.UUID(int=1)),
    "origin_hub": "H-KOT",
    "destination_hub": "H-OKU",
    "first_mile": {"mode": "self_drop"},
    "last_mile": {"mode": "van", "stop_code": "S-KORI"},
    "size": "M",
    "quantity": 3,
    "temp_zone": "chilled",
    "goods": "medicine",
    "reservation": "hard",
}
SEARCH = {
    **{k: PRICE[k] for k in ("weight_kg", "volume_m3", "size", "quantity", "temp_zone")},
    "goods": "medicine",
    "reservation": "hard",
    "origin": "H-NOPE",  # unknown, so an allowed caller gets 404 like the other placeholders
    "destination": "H-OKU",
    "ready_date": "2026-12-13",
}
TRIP = {
    "vehicle": "X-000",  # unknown, so an allowed caller gets 404
    "stops": ["H-KOT", "H-OKU"],
    "departs_at": "2026-12-13T00:00:00Z",
    "direction": "outbound",
}
BOOKING = {
    **PRICE,
    "payment_method": "cash",
    "description": "produce",
    "business_name": "farm",
    "no_hazardous_goods": True,
}
SCAN = {
    "token": "opaque-token",
    "step": "pickup",
    "vehicle": "T-001",
    "location": {"lat": 35.645, "lng": 139.826},
}

ANY = frozenset(Role)
SHIPPER = frozenset({Role.shipper})
DRIVER = frozenset({Role.delivery})

ENDPOINTS: list[tuple[str, str, Mapping[str, object] | None, frozenset[Role]]] = [
    ("GET", "/api/hubs", None, ANY),
    ("GET", "/api/legs", None, ANY),
    ("GET", "/api/notifications", None, ANY),
    ("POST", "/api/shipments/price", PRICE, SHIPPER),
    ("POST", "/api/shipments/search", SEARCH, SHIPPER),
    ("POST", "/api/shipments", BOOKING, SHIPPER),
    ("GET", "/api/shipments", None, SHIPPER),
    ("GET", "/api/shipments/00000000-0000-0000-0000-000000000000/route", None, SHIPPER),
    ("GET", f"/api/shipments/{uuid.UUID(int=2)}", None, SHIPPER),
    ("GET", "/api/driver/shipments", None, DRIVER),
    ("POST", "/api/scans", SCAN, DRIVER),
    ("GET", "/api/driver/vehicles", None, DRIVER),
    ("GET", "/api/driver/trips", None, DRIVER),
    ("POST", "/api/driver/trips", TRIP, DRIVER),
    ("GET", "/api/admin/legs", None, ADMIN_ROLES),
    ("GET", "/api/admin/shipments", None, ADMIN_ROLES),
    ("GET", "/api/admin/scans/rejected", None, ADMIN_ROLES),
]


@pytest.mark.parametrize("role", [None, *Role])
@pytest.mark.parametrize(("method", "url", "body", "allowed"), ENDPOINTS)
async def test_every_endpoint_denies_by_default(
    env: Env,
    method: str,
    url: str,
    body: Mapping[str, object] | None,
    allowed: frozenset[Role],
    role: Role | None,
) -> None:
    headers = {} if role is None else bearer((await env.make_user(role))[1])

    headers["Idempotency-Key"] = "contract"
    response = await env.client.request(method, url, headers=headers, json=body)

    # 501: the caller is allowed in, the behaviour is not built yet.
    expected = 401 if role is None else (501 if role in allowed else 403)
    if role in allowed and url not in {
        "/api/scans",
    }:
        expected = 404 if method == "POST" or url.startswith("/api/shipments/") else 200
    if role in allowed and url == "/api/scans":
        expected = 400  # allowed in; the placeholder token is not a real QR
    assert response.status_code == expected


@pytest.mark.parametrize(
    "change",
    [
        {"goods": "hazardous", "reservation": "standard"},
        {"goods": "chemicals", "reservation": "standard"},
        {"goods": "general", "reservation": "hard"},
        {"no_hazardous_goods": False},
        {"first_mile": {"mode": "van"}},
        {"last_mile": {"mode": "hub_pickup", "stop_code": "S-KORI"}},
        {"quantity": 0},
        {"size": "oversize"},
    ],
)
async def test_booking_rejects_invalid_requests(env: Env, change: Mapping[str, object]) -> None:
    _, token = await env.make_user(Role.shipper)

    response = await env.client.post(
        "/api/shipments",
        headers={**bearer(token), "Idempotency-Key": "validation"},
        json={**BOOKING, **change},
    )

    assert response.status_code == 422


async def test_booking_without_the_goods_declaration_is_rejected(env: Env) -> None:
    _, token = await env.make_user(Role.shipper)

    response = await env.client.post(
        "/api/shipments",
        headers={**bearer(token), "Idempotency-Key": "validation"},
        json={k: v for k, v in BOOKING.items() if k != "no_hazardous_goods"},
    )

    assert response.status_code == 422


@pytest.mark.parametrize(
    "url", ["/api/admin/legs", "/api/admin/shipments", "/api/admin/scans/rejected"]
)
async def test_admin_reads_are_audited(env: Env, url: str) -> None:
    _, token = await env.make_user(Role.ops_viewer)

    def reads() -> int:
        with env.sessions() as s:
            query = select(func.count()).select_from(AuthEvent)
            return s.execute(query.where(AuthEvent.event == "admin_read")).scalar_one()

    before = reads()
    await env.client.get(url, headers=bearer(token))

    assert reads() == before + 1
