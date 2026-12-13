"""The kaeribin API, over HTTP only, signed in as the phone-desk shipper."""

from datetime import datetime

import httpx
from pydantic import BaseModel, TypeAdapter


class Hub(BaseModel):
    code: str
    name: str
    kind: str


class Zone(BaseModel):
    temp_zone: str


class Leg(BaseModel):
    trip_id: str
    vehicle_kind: str
    available: bool
    from_hub: str
    to_hub: str
    departs_at: datetime
    capacity: list[Zone]


class Price(BaseModel):
    price_yen: int
    saving_yen: int


class Shipment(BaseModel):
    id: str
    ref: str
    status: str


class SignedIn(BaseModel):
    access_token: str


class ApiError(Exception):
    """`status` is 0 when the server could not be reached."""

    def __init__(self, status: int, detail: str = "") -> None:
        super().__init__(f"{status} {detail}")
        self.status = status
        self.detail = detail


class Backend:
    def __init__(self, client: httpx.Client, email: str, password: str) -> None:
        self._client = client
        self._credentials = {"email": email, "password": password}
        self._token = ""

    def _send(
        self,
        method: str,
        path: str,
        body: dict[str, object] | None = None,
        headers: dict[str, str] | None = None,
    ) -> bytes:
        try:
            for _ in range(2):  # a second go when the token has expired
                if not self._token:
                    signed_in = self._client.post("/api/auth/signin", json=self._credentials)
                    self._check(signed_in)
                    self._token = SignedIn.model_validate_json(signed_in.content).access_token
                response = self._client.request(
                    method,
                    path,
                    json=body,
                    headers={**(headers or {}), "Authorization": f"Bearer {self._token}"},
                )
                if response.status_code != 401:
                    break
                self._token = ""
        except httpx.HTTPError as error:
            raise ApiError(0) from error
        self._check(response)
        return response.content

    @staticmethod
    def _check(response: httpx.Response) -> None:
        if response.is_success:
            return
        try:
            detail = str(response.json().get("detail", ""))
        except (ValueError, AttributeError):
            detail = ""
        raise ApiError(response.status_code, detail)

    def hubs(self) -> list[Hub]:
        return TypeAdapter(list[Hub]).validate_json(self._send("GET", "/api/hubs"))

    def legs(self) -> list[Leg]:
        return TypeAdapter(list[Leg]).validate_json(self._send("GET", "/api/legs"))

    def price(self, order: dict[str, object]) -> Price:
        return Price.model_validate_json(self._send("POST", "/api/shipments/price", order))

    def book(self, order: dict[str, object], key: str, price_yen: int) -> Shipment:
        headers = {"Idempotency-Key": key, "If-Price-Yen": str(price_yen)}
        return Shipment.model_validate_json(self._send("POST", "/api/shipments", order, headers))

    def shipment(self, shipment_id: str) -> Shipment:
        return Shipment.model_validate_json(self._send("GET", f"/api/shipments/{shipment_id}"))

    def shipments(self) -> list[Shipment]:
        return TypeAdapter(list[Shipment]).validate_json(self._send("GET", "/api/shipments"))
