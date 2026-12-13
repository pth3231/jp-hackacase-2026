"""Request and response types agreed for the demo. Endpoints are stubs until each task lands."""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.domain.goods import GoodsCategory, Reservation, check_goods


class TempZone(StrEnum):
    ambient = "ambient"
    controlled = "controlled"
    chilled = "chilled"
    frozen = "frozen"


class SizeClass(StrEnum):
    S = "S"
    M = "M"
    L = "L"
    cage = "cage"
    pallet = "pallet"


class ShipmentStatus(StrEnum):
    draft = "draft"
    reserved = "reserved"
    confirmed = "confirmed"
    assigned = "assigned"
    awaiting_pickup = "awaiting_pickup"
    picked_up = "picked_up"
    in_transit = "in_transit"
    delivered = "delivered"
    cancelled = "cancelled"
    bumped = "bumped"
    failed_pickup = "failed_pickup"
    failed_delivery = "failed_delivery"
    exception = "exception"


class LegKind(StrEnum):
    first_mile = "first_mile"
    truck = "truck"
    last_mile = "last_mile"


class Custody(StrEnum):
    planned = "planned"
    loaded = "loaded"
    unloaded = "unloaded"


class ScanStep(StrEnum):
    pickup = "pickup"
    hub_in = "hub_in"
    hub_out = "hub_out"
    delivery = "delivery"


class HubKind(StrEnum):
    cross_dock = "cross_dock"
    base = "base"
    pickup_spot = "pickup_spot"
    van_stop = "van_stop"


class Direction(StrEnum):
    outbound = "outbound"
    return_ = "return"


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class In(BaseModel):
    model_config = ConfigDict(extra="forbid")


class HubOut(Out):
    code: str
    name: str
    kind: HubKind
    served_by: str | None  # the hub whose van loop covers a van stop
    lat: float
    lng: float


class ZoneCapacity(Out):
    temp_zone: TempZone
    pallets_free: int
    kg_free: float
    m3_free: float


class LegOut(Out):
    id: uuid.UUID
    trip_id: uuid.UUID
    truck_route: str
    direction: Direction
    from_hub: str
    to_hub: str
    departs_at: datetime
    arrives_at: datetime
    disrupted: bool
    capacity: list[ZoneCapacity]


class AdminLegOut(LegOut):
    fill_rate: float
    empty_km: float


class SelfDrop(In):
    mode: Literal["self_drop"]


class HubPickup(In):
    mode: Literal["hub_pickup"]


class Van(In):
    mode: Literal["van"]
    stop_code: str = Field(min_length=1, max_length=20)  # a named stop, never a home address


class PriceIn(In):
    trip_id: uuid.UUID
    origin_hub: str = Field(min_length=1, max_length=20)
    destination_hub: str = Field(min_length=1, max_length=20)
    first_mile: Annotated[SelfDrop | Van, Field(discriminator="mode")]
    last_mile: Annotated[HubPickup | Van, Field(discriminator="mode")]
    size: SizeClass
    quantity: int = Field(ge=1, le=50)
    temp_zone: TempZone
    goods: GoodsCategory
    reservation: Reservation

    @model_validator(mode="after")
    def _goods_allowed(self) -> Self:
        check_goods(self.goods, self.reservation)
        return self


class BookingIn(PriceIn):
    no_hazardous_goods: Literal[True]  # the shipper's declaration


class PriceOut(Out):
    price_yen: int
    benchmark_yen: int
    saving_yen: int


class ShipmentLegOut(Out):
    kind: LegKind
    from_name: str
    to_name: str
    custody: Custody


class ShipmentCore(Out):
    id: uuid.UUID
    ref: str
    status: ShipmentStatus
    temp_zone: TempZone
    size: SizeClass
    quantity: int
    goods: GoodsCategory
    reservation: Reservation
    pickup_at: datetime
    eta: datetime
    legs: list[ShipmentLegOut]


class ShipmentOut(ShipmentCore):
    price_yen: int
    saving_yen: int


class TransitionOut(Out):
    status: ShipmentStatus
    at: datetime
    location: str | None


class ShipmentDetailOut(ShipmentOut):
    qr_token: str | None
    timeline: list[TransitionOut]


class DriverShipmentOut(ShipmentCore):  # no price: a driver does not need it
    next_step: ScanStep | None


class Location(In):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class ScanIn(In):
    token: str = Field(min_length=1, max_length=2000)
    location: Location | None = None


class ScanOut(Out):
    shipment_id: uuid.UUID
    ref: str
    status: ShipmentStatus
    step: ScanStep


class RejectedScanOut(Out):
    id: uuid.UUID
    shipment_ref: str | None
    driver_id: uuid.UUID
    reason: str
    scanned_at: datetime


class NotificationOut(Out):
    id: uuid.UUID
    shipment_id: uuid.UUID | None
    message: str
    created_at: datetime
