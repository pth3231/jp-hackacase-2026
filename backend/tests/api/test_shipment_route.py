import httpx
import pytest
from pydantic import SecretStr

from app.core.config import settings
from app.domain.roles import Role
from tests.api.conftest import Env, bearer
from tests.api.test_scans import book

pytestmark = pytest.mark.docker


async def test_the_owner_sees_the_stops_and_the_road_route(
    env: Env, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner, sh = await book(env)
    monkeypatch.setattr(settings, "google_routes_api_key", SecretStr("test-key"))

    async def google(
        _c: httpx.AsyncClient, _url: str, *, json: dict[str, object], headers: object
    ) -> httpx.Response:
        assert json["travelMode"] == "DRIVE"
        route = {"distanceMeters": 100, "duration": "60s", "polyline": {"encodedPolyline": "ab"}}
        return httpx.Response(200, json={"routes": [route]})

    monkeypatch.setattr(httpx.AsyncClient, "post", google)
    res = await env.client.get(f"/api/shipments/{sh['id']}/route", headers=owner)

    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body["stops"]) >= 2 and set(body["stops"][0]) == {"name", "lat", "lng"}
    assert (body["encoded_polyline"], body["distance_meters"], body["duration"]) == (
        "ab",
        100,
        "60s",
    )


async def test_without_google_the_stops_still_come_back(
    env: Env, monkeypatch: pytest.MonkeyPatch
) -> None:
    owner, sh = await book(env)
    monkeypatch.setattr(settings, "google_routes_api_key", SecretStr(""))
    res = await env.client.get(f"/api/shipments/{sh['id']}/route", headers=owner)
    assert res.status_code == 200 and res.json()["encoded_polyline"] is None
    assert res.json()["stops"]


async def test_nobody_else_can_read_it(env: Env) -> None:
    _, sh = await book(env)
    url = f"/api/shipments/{sh['id']}/route"
    stranger = bearer((await env.make_user(Role.shipper))[1])
    assert (await env.client.get(url, headers=stranger)).status_code == 404
    driver = bearer((await env.make_user(Role.delivery))[1])
    assert (await env.client.get(url, headers=driver)).status_code == 403
    assert (await env.client.get(url)).status_code == 401
