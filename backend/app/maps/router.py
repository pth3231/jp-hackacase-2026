import json
from collections.abc import Mapping
from enum import StrEnum
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.auth.deps import CurrentUser
from app.core.config import settings

router = APIRouter(prefix="/api/maps", tags=["maps"])
GOOGLE_ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
GOOGLE_ROUTES_FIELD_MASK = "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline"


class DemoStop(StrEnum):
    SHINKIBA_CROSSDOCK = "shinkiba_crossdock"
    TACHIKAWA_HUB = "tachikawa_hub"
    OME_BASE = "ome_base"
    OKUTAMA_DEPOT = "okutama_depot"


_DEMO_STOPS: Mapping[DemoStop, tuple[float, float]] = {
    DemoStop.SHINKIBA_CROSSDOCK: (35.645, 139.826),
    DemoStop.TACHIKAWA_HUB: (35.697, 139.414),
    DemoStop.OME_BASE: (35.788, 139.276),
    DemoStop.OKUTAMA_DEPOT: (35.809, 139.097),
}


class GooglePolyline(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    encoded_polyline: str = Field(alias="encodedPolyline", min_length=2)


class GoogleRoute(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    distance_meters: int = Field(alias="distanceMeters", ge=0)
    duration: str = Field(min_length=1)
    polyline: GooglePolyline


class GoogleRoutesResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    routes: list[GoogleRoute]


class RouteGeometryOut(BaseModel):
    encoded_polyline: str
    distance_meters: int
    duration: str


def google_routes_api_key() -> str:
    key = settings.google_routes_api_key.get_secret_value()
    if not key:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Google Routes is not configured",
        )
    return key


GoogleRoutesApiKey = Annotated[str, Depends(google_routes_api_key)]


def _waypoint(stop: DemoStop) -> dict[str, object]:
    latitude, longitude = _DEMO_STOPS[stop]
    return {
        "location": {
            "latLng": {
                "latitude": latitude,
                "longitude": longitude,
            }
        }
    }


async def _request_route(api_key: str) -> RouteGeometryOut:
    stops = [
        DemoStop.SHINKIBA_CROSSDOCK,
        DemoStop.TACHIKAWA_HUB,
        DemoStop.OME_BASE,
        DemoStop.OKUTAMA_DEPOT,
    ]
    request: dict[str, object] = {
        "origin": _waypoint(stops[0]),
        "destination": _waypoint(stops[-1]),
        "intermediates": [_waypoint(stop) for stop in stops[1:-1]],
        "travelMode": "DRIVE",
        "polylineQuality": "OVERVIEW",
        "languageCode": "en",
        "units": "METRIC",
    }

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                GOOGLE_ROUTES_URL,
                json=request,
                headers={
                    "Content-Type": "application/json",
                    "X-Goog-Api-Key": api_key,
                    "X-Goog-FieldMask": GOOGLE_ROUTES_FIELD_MASK,
                },
            )
    except httpx.TimeoutException as error:
        raise HTTPException(
            status.HTTP_504_GATEWAY_TIMEOUT,
            "Google Routes timed out. Try again.",
        ) from error
    except httpx.RequestError as error:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            "Google Routes could not be reached. Check the connection and try again.",
        ) from error

    if response.is_error:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            "Google Routes could not calculate this route.",
        )

    try:
        result = GoogleRoutesResponse.model_validate(response.json())
    except (json.JSONDecodeError, ValidationError) as error:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            "Google Routes returned invalid route data.",
        ) from error

    if not result.routes:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            "Google Routes returned no route.",
        )

    route = result.routes[0]
    return RouteGeometryOut(
        encoded_polyline=route.polyline.encoded_polyline,
        distance_meters=route.distance_meters,
        duration=route.duration,
    )


@router.get("/routes/okutama-demo", response_model=RouteGeometryOut)
async def okutama_demo_route(_: CurrentUser, api_key: GoogleRoutesApiKey) -> RouteGeometryOut:
    return await _request_route(api_key)
