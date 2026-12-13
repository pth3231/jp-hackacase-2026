import httpx
import pytest
from pydantic import SecretStr

from app.core.config import settings
from app.domain.roles import Role
from app.maps import router as maps
from tests.api.conftest import Env, bearer


async def test_route_geometry_requires_authentication(env: Env) -> None:
    response = await env.client.get("/api/maps/routes/okutama-demo")

    assert response.status_code == 401


async def test_route_geometry_requires_google_configuration(
    env: Env, monkeypatch: pytest.MonkeyPatch
) -> None:
    # A developer's .env may hold a real key; this test must not depend on it.
    monkeypatch.setattr(settings, "google_routes_api_key", SecretStr(""))
    _, token = await env.make_user(role=Role.delivery)

    response = await env.client.get("/api/maps/routes/okutama-demo", headers=bearer(token))

    assert response.status_code == 503
    assert response.json() == {"detail": "Google Routes is not configured"}


async def test_route_geometry_uses_google_road_geometry(
    env: Env, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "google_routes_api_key", SecretStr("test-key"))
    _, token = await env.make_user(role=Role.delivery)

    async def google_response(
        _client: httpx.AsyncClient,
        url: str,
        *,
        json: object,
        headers: dict[str, str],
    ) -> httpx.Response:
        assert url == maps.GOOGLE_ROUTES_URL
        assert headers["X-Goog-Api-Key"] == "test-key"
        assert headers["X-Goog-FieldMask"] == maps.GOOGLE_ROUTES_FIELD_MASK
        assert isinstance(json, dict)
        assert json["travelMode"] == "DRIVE"
        intermediates = json.get("intermediates")
        assert isinstance(intermediates, list)
        assert len(intermediates) == 2
        return httpx.Response(
            200,
            json={
                "routes": [
                    {
                        "distanceMeters": 21_300,
                        "duration": "1200s",
                        "polyline": {"encodedPolyline": "_p~iF~ps|U_ulLnnqC_mqNvxq`@"},
                    }
                ]
            },
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", google_response)
    response = await env.client.get("/api/maps/routes/okutama-demo", headers=bearer(token))

    assert response.status_code == 200
    assert response.json() == {
        "encoded_polyline": "_p~iF~ps|U_ulLnnqC_mqNvxq`@",
        "distance_meters": 21_300,
        "duration": "1200s",
    }


async def test_route_geometry_does_not_fall_back_when_google_fails(
    env: Env, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "google_routes_api_key", SecretStr("test-key"))
    _, token = await env.make_user(role=Role.shipper)

    async def google_failure(
        _client: httpx.AsyncClient,
        _url: str,
        **_kwargs: object,
    ) -> httpx.Response:
        return httpx.Response(429, json={"error": "quota exceeded"})

    monkeypatch.setattr(httpx.AsyncClient, "post", google_failure)
    response = await env.client.get("/api/maps/routes/okutama-demo", headers=bearer(token))

    assert response.status_code == 502
    assert response.json() == {"detail": "Google Routes could not calculate this route."}


@pytest.mark.parametrize("role", [None, *Role])
async def test_route_geometry_needs_any_signed_in_role(
    env: Env, monkeypatch: pytest.MonkeyPatch, role: Role | None
) -> None:
    # No key, so an allowed caller stops at 503 and nothing is sent to Google.
    monkeypatch.setattr(settings, "google_routes_api_key", SecretStr(""))
    headers = {} if role is None else bearer((await env.make_user(role))[1])

    response = await env.client.get("/api/maps/routes/okutama-demo", headers=headers)

    assert response.status_code == (401 if role is None else 503)
