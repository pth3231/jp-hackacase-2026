import asyncio
import uuid
from io import BytesIO

import pytest
from pypdf import PdfReader
from sqlalchemy import text

from app.domain.roles import Role
from tests.api.conftest import Env, bearer

pytestmark = pytest.mark.docker


async def setup(env: Env) -> tuple[dict[str, str], dict[str, object]]:
    _, token = await env.make_user(Role.shipper)
    with env.sessions.begin() as s:
        from scripts.seed_dispatch import seed

        s.execute(text("TRUNCATE vehicles, hubs CASCADE"))
        seed(s, env.clock())
    response = await env.client.get("/api/legs", headers=bearer(token))
    assert response.status_code == 200
    legs = response.json()
    leg = next(x for x in legs if x["from_hub"] == "H-KOT" and x["truck_route"] == "T1")
    return {**bearer(token), "Idempotency-Key": str(uuid.uuid4())}, dict(
        trip_id=leg["trip_id"],
        origin_hub="H-KOT",
        destination_hub="H-OME",
        first_mile={"mode": "self_drop"},
        last_mile={"mode": "hub_pickup"},
        size="pallet",
        quantity=1,
        temp_zone="ambient",
        goods="food",
        reservation="standard",
        no_hazardous_goods=True,
        payment_method="cash",
        weight_kg=400,
        volume_m3=1,
        description="りんご",
        business_name="東京農園",
        address="東京都",
    )


async def test_schema(env: Env) -> None:
    with env.sessions() as s:
        assert s.scalar(text("SELECT to_regclass('orders')")) == "orders"


@pytest.mark.parametrize(
    ("method", "kind"),
    [("cash", "invoice"), ("card", "delivery_note"), ("bank_transfer", "delivery_note")],
)
async def test_dispatch(env: Env, method: str, kind: str) -> None:
    h, b = await setup(env)
    b["payment_method"] = method
    c = env.client
    res = await c.post("/api/shipments", headers=h, json=b)
    assert res.status_code == 201, res.text
    row = res.json()
    assert len(row["legs"]) == 2 and row["status"] == "awaiting_pickup" and row["price_yen"] > 0
    other = bearer((await env.make_user(Role.shipper))[1])
    assert (await c.get("/api/shipments/" + row["id"], headers=other)).status_code == 404
    admin = bearer((await env.make_user(Role.ops_manager))[1])
    path = "/api/admin/orders/" + row["order_id"]
    order = (await c.get(path, headers=admin)).json()
    assert order["shipper"] == "東京農園" and order["vehicles"] == ["T-001"]
    docs = {d["kind"]: d for d in order["documents"]}
    assert set(docs) == {kind, "receipt"}
    pdf = path + "/documents/" + docs[kind]["id"] + "/pdf"
    receipt = path + "/documents/" + docs["receipt"]["id"] + "/pdf"
    assert (await c.get(pdf, headers=h)).status_code == 403
    assert (await c.get(receipt, headers=admin)).status_code == 409
    data = await c.get(pdf, headers=admin)
    assert data.content.startswith(b"%PDF")
    content = PdfReader(BytesIO(data.content)).pages[0].extract_text()
    for word in [
        "東京農園",
        "東京都",
        "りんご",
        "請求書" if method == "cash" else "納品書",
        format(row["price_yen"], ","),
    ]:
        assert word in content
    assert (await c.get(path, headers=admin)).json()["payment_status"] == "unpaid"
    assert (await c.post(path + "/confirm-payment", headers=admin)).status_code == 200
    assert (await c.get(receipt, headers=admin)).status_code == 200
    assert (await c.post(path + "/cancel", headers=admin)).status_code == 409
    assert (await c.get("/api/admin/trucks", headers=admin)).json()[0]["orders"]


async def test_retry(env: Env) -> None:
    h, b = await setup(env)
    c = env.client
    url = "/api/shipments"
    a, d = await asyncio.gather(*(c.post(url, headers=h, json=b) for _ in range(2)))
    assert a.status_code == d.status_code == 201
    assert a.json()["id"] == d.json()["id"]
    assert (await c.post(url, headers=h, json={**b, "quantity": 2})).status_code == 409
    h["Idempotency-Key"] = str(uuid.uuid4())
    assert (await c.post(url, headers=h, json=b)).status_code == 409
    assert (await c.post(url, headers=h, json={**b, "confirm_duplicate": True})).status_code == 201


async def test_last_slot(env: Env) -> None:
    h, b = await setup(env)
    other = {**bearer((await env.make_user(Role.shipper))[1]), "Idempotency-Key": str(uuid.uuid4())}
    b.update(quantity=2, weight_kg=800)
    c = env.client
    results = await asyncio.gather(
        *(c.post("/api/shipments", headers=headers, json=b) for headers in (h, other))
    )
    assert sorted(r.status_code for r in results) == [201, 409]
    oid = next(r.json()["order_id"] for r in results if r.status_code == 201)
    admin = bearer((await env.make_user(Role.ops_manager))[1])
    assert (await c.post("/api/admin/orders/" + oid + "/cancel", headers=admin)).status_code == 200
    assert (await c.post("/api/shipments", headers=h, json=b)).status_code == 201


@pytest.mark.parametrize(
    "change",
    [{"weight_kg": 0}, {"volume_m3": 0}, {"payment_method": "free"}, {"goods": "chemicals"}],
)
async def test_validation(env: Env, change: dict[str, object]) -> None:
    h, b = await setup(env)
    assert (
        await env.client.post("/api/shipments", headers=h, json={**b, **change})
    ).status_code == 422


@pytest.mark.parametrize(
    "change", [{"weight_kg": 1001}, {"volume_m3": 6}, {"quantity": 4}, {"temp_zone": "frozen"}]
)
async def test_capacity(env: Env, change: dict[str, object]) -> None:
    h, b = await setup(env)
    assert (
        await env.client.post("/api/shipments", headers=h, json={**b, **change})
    ).status_code == 409


async def test_vehicle(env: Env) -> None:
    h, b = await setup(env)
    with env.sessions.begin() as s:
        s.execute(text("update vehicles set status='maintenance'"))
    assert (await env.client.post("/api/shipments", headers=h, json=b)).status_code == 409
    with env.sessions.begin() as s:
        s.execute(text("update vehicles set status='active'"))
        s.execute(
            text(
                "update trip_legs set departs_at=departs_at-interval '12 hours',"
                "arrives_at=arrives_at-interval '12 hours' "
                "where trip_id in (select id from trips where direction='return')"
            )
        )
    assert (await env.client.post("/api/shipments", headers=h, json=b)).status_code == 409


@pytest.mark.parametrize("role", [None, *Role])
async def test_admin_access(env: Env, role: Role | None) -> None:
    h, b = await setup(env)
    c = env.client
    booked = (await c.post("/api/shipments", headers=h, json=b)).json()
    auth = {} if role is None else bearer((await env.make_user(role))[1])
    manager = role in (Role.ops_manager, Role.super_admin)
    access = manager or role == Role.ops_viewer
    deny = 401 if role is None else 403
    path = "/api/admin/orders/" + booked["order_id"]
    for url in [path, path + "/documents", "/api/admin/orders?q=東京", "/api/admin/trucks"]:
        r = await c.get(url, headers=auth)
        assert r.status_code == (200 if access else deny)
        if access and "?q=" in url:
            assert r.json()["total"] == 1
    unknown = path + "/documents/" + str(uuid.uuid4()) + "/pdf"
    assert (await c.get(unknown, headers=auth)).status_code == (404 if manager else deny)
    assert (await c.post(path + "/confirm-payment", headers=auth)).status_code == (
        200 if manager else deny
    )
    assert (await c.post(path + "/cancel", headers=auth)).status_code == (409 if manager else deny)


async def test_connecting_van_and_return(env: Env) -> None:
    h, b = await setup(env)
    c = env.client
    van = {"mode": "van", "stop_code": "S-KORI"}
    b.update(last_mile=van, destination_hub="H-OKU", reservation="hard")
    first = await c.post("/api/shipments", headers=h, json=b)
    assert first.status_code == 201
    assert first.json()["legs"][-1]["kind"] == "last_mile"
    assert first.json()["price_yen"] == 7190
    legs = (await c.get("/api/legs", headers=h)).json()
    trip = next(
        leg["trip_id"] for leg in legs if leg["from_hub"] == "H-OKU" and leg["vehicle"] == "T-001"
    )
    b.update(
        trip_id=trip,
        first_mile=van,
        last_mile={"mode": "hub_pickup"},
        origin_hub="H-OKU",
        destination_hub="H-KOT",
    )
    h["Idempotency-Key"] = str(uuid.uuid4())
    second = await c.post("/api/shipments", headers=h, json=b)
    assert second.status_code == 201
    assert second.json()["legs"][0]["kind"] == "first_mile"
    assert second.json()["price_yen"] == 4390
    assert len((await c.get("/api/shipments", headers=h)).json()) == 2
    admin = bearer((await env.make_user(Role.ops_manager))[1])
    page = (await c.get("/api/admin/orders", headers=admin)).json()
    assert len({d["number"] for o in page["items"] for d in o["documents"]}) == 4
    o = page["items"][0]
    doc = next(d for d in o["documents"] if d["kind"] == "invoice")
    url = "/api/admin/orders/" + o["id"] + "/documents/" + doc["id"] + "/pdf?download=true"
    assert "attachment" in (await c.get(url, headers=admin)).headers["content-disposition"]
    assert (
        await c.get(url.replace(o["id"], page["items"][1]["id"]), headers=admin)
    ).status_code == 404


async def test_duplicate_across_same_day_trips_and_date_repeat(env: Env) -> None:
    h, b = await setup(env)
    c = env.client
    first = await c.post("/api/shipments", headers=h, json=b)
    assert first.status_code == 201
    legs = (await c.get("/api/legs", headers=h)).json()
    second = next(x for x in legs if x["vehicle"] == "T-002" and x["from_hub"] == "H-KOT")
    b.update(trip_id=second["trip_id"], temp_zone="chilled")
    h["Idempotency-Key"] = str(uuid.uuid4())
    repeat = await c.post("/api/shipments", headers=h, json=b)
    assert repeat.status_code == 409 and repeat.json()["detail"] == "POSSIBLE_DUPLICATE_ORDER"
    with env.sessions.begin() as s:
        s.execute(
            text(
                "update trip_legs set departs_at=departs_at+interval '2 days', "
                "arrives_at=arrives_at+interval '2 days' where trip_id=:trip"
            ),
            {"trip": b["trip_id"]},
        )
    assert (await c.post("/api/shipments", headers=h, json=b)).status_code == 201


async def test_leg_trace_and_price(env: Env) -> None:
    h, b = await setup(env)
    c = env.client
    leg = (await c.post("/api/shipments", headers=h, json=b)).json()["legs"][0]
    assert leg["vehicle"] == "T-001" and leg["trip_id"] == b["trip_id"]
    assert leg["departs_at"] and leg["arrives_at"]


async def test_unavailable_font(env: Env, monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core.config import settings

    h, b = await setup(env)
    c = env.client
    o = (await c.post("/api/shipments", headers=h, json=b)).json()
    admin = bearer((await env.make_user(Role.super_admin))[1])
    path = "/api/admin/orders/" + o["order_id"] + "/documents"
    monkeypatch.setattr(settings, "pdf_font_path", "/nonexistent/font.ttf")
    assert (
        await c.post("/api/shipments", headers={**h, "Idempotency-Key": "bad-font"}, json=b)
    ).status_code == 503
    docs = (await c.get(path, headers=admin)).json()
    doc = next(d for d in docs if d["kind"] == "invoice")
    r = await c.get(path + "/" + doc["id"] + "/pdf", headers=admin)
    assert r.status_code == 503 and "nonexistent" not in r.text


@pytest.mark.parametrize("operation", ["cancel", "confirm-payment"])
async def test_admin_mutation_requires_explicit_bearer(env: Env, operation: str) -> None:
    from app.auth.deps import SESSION_COOKIE

    h, b = await setup(env)
    order = (await env.client.post("/api/shipments", headers=h, json=b)).json()
    env.client.cookies.set(SESSION_COOKIE, (await env.make_user(Role.ops_manager))[1])
    response = await env.client.post("/api/admin/orders/" + order["order_id"] + "/" + operation)
    assert response.status_code == 403


async def test_payment_receipt_and_approval(env: Env) -> None:
    h, b = await setup(env)
    c = env.client
    order = (await c.post("/api/shipments", headers=h, json=b)).json()
    admin = bearer((await env.make_user(Role.super_admin))[1])
    path = "/api/admin/orders/" + order["order_id"]
    paid = (await c.post(path + "/confirm-payment", headers=admin)).json()
    receipt = next(d for d in paid["documents"] if d["kind"] == "receipt")
    assert receipt["status"] == "issued"
    assert (await c.post(path + "/confirm-payment", headers=admin)).json() == paid
    pdf = await c.get(path + "/documents/" + receipt["id"] + "/pdf", headers=admin)
    content = PdfReader(BytesIO(pdf.content)).pages[0].extract_text()
    assert "領収書" in content and "現金" in content and "¥" in content


@pytest.mark.parametrize("field", ["snapshot", "number", "order_id"])
async def test_frozen_document(env: Env, field: str) -> None:
    from sqlalchemy.exc import IntegrityError

    h, b = await setup(env)
    c = env.client
    first = (await c.post("/api/shipments", headers=h, json=b)).json()
    h["Idempotency-Key"] = str(uuid.uuid4())
    second = (await c.post("/api/shipments", headers=h, json={**b, "description": "梨"})).json()
    stmts = {
        "snapshot": "UPDATE billing_documents SET snapshot='{}' WHERE order_id=:id",
        "number": "UPDATE billing_documents SET number=number||'X' WHERE order_id=:id",
        "order_id": "UPDATE billing_documents SET order_id=:other WHERE order_id=:id",
    }
    with env.sessions.begin() as s, pytest.raises(IntegrityError, match="immutable"):
        s.execute(text(stmts[field]), {"id": first["order_id"], "other": second["order_id"]})


@pytest.mark.parametrize("op", ["cancel", "confirm-payment"])
async def test_parallel_changes(env: Env, op: str) -> None:
    h, b = await setup(env)
    c = env.client
    oid = (await c.post("/api/shipments", headers=h, json=b)).json()["order_id"]
    url = "/api/admin/orders/" + oid + "/" + op
    admin = bearer((await env.make_user(Role.ops_manager))[1])
    responses = await asyncio.gather(*(c.post(url, headers=admin) for _ in range(2)))
    assert sorted(r.status_code for r in responses) == (
        [200, 409] if op == "cancel" else [200, 200]
    )
    with env.sessions() as s:
        assert (
            s.scalar(
                text("SELECT count(*) FROM order_events WHERE order_id=:oid AND action=:action"),
                {"oid": oid, "action": "cancelled" if op == "cancel" else "payment_confirmed"},
            )
            == 1
        )
        assert (
            s.scalar(
                text(
                    "SELECT count(*) FROM billing_documents WHERE order_id=:oid AND kind='receipt'"
                ),
                {"oid": oid},
            )
            == 1
        )


async def test_invalid_pdf_text_rejected_before_booking(env: Env) -> None:
    h, b = await setup(env)
    r = await env.client.post("/api/shipments", headers=h, json={**b, "business_name": "Farm🐄"})
    assert r.status_code == 422
    assert (await env.client.get("/api/shipments", headers=h)).json() == []


async def test_wrong_quote_rejected(env: Env) -> None:
    h, b = await setup(env)
    res = await env.client.post("/api/shipments", headers={**h, "If-Price-Yen": "1"}, json=b)
    assert res.status_code == 409
    assert (await env.client.get("/api/shipments", headers=h)).json() == []
