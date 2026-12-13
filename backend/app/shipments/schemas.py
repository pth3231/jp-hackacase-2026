"""Shared shipment and order contracts."""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from app.domain.goods import GoodsCategory, Reservation, check_goods
from app.domain.shipment_state import ScanStep, ShipmentStatus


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


class LegKind(StrEnum):
    first_mile = "first_mile"
    truck = "truck"
    last_mile = "last_mile"


class Custody(StrEnum):
    planned = "planned"
    loaded = "loaded"
    unloaded = "unloaded"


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
    vehicle: str
    vehicle_kind: str
    available: bool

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


class Cargo(In):
    # Total cargo measurements, rounded up to grams and litres for allocation.
    weight_kg: float = Field(gt=0, le=100000, allow_inf_nan=False)
    volume_m3: float = Field(gt=0, le=1000, allow_inf_nan=False)
    size: SizeClass
    quantity: int = Field(ge=1, le=50)
    temp_zone: TempZone
    goods: GoodsCategory
    reservation: Reservation

    @model_validator(mode="after")
    def _goods_allowed(self) -> Self:
        check_goods(self.goods, self.reservation)
        return self


class PriceIn(Cargo):
    trip_id: uuid.UUID
    origin_hub: str = Field(min_length=1, max_length=20)
    destination_hub: str = Field(min_length=1, max_length=20)
    first_mile: Annotated[SelfDrop | Van, Field(discriminator="mode")]
    last_mile: Annotated[HubPickup | Van, Field(discriminator="mode")]


class SearchIn(Cargo):
    origin: str = Field(min_length=1, max_length=20)  # a base or a named stop, never an address
    destination: str = Field(min_length=1, max_length=20)
    ready_date: date  # Japan time


class BookingIn(PriceIn):
    payment_method: Literal["cash", "card", "bank_transfer"]
    description: str = Field(min_length=1, max_length=100, pattern=r"\S")
    business_name: str = Field(min_length=1, max_length=80, pattern=r"\S")
    address: str = Field(default="", max_length=120)
    confirm_duplicate: bool = False

    no_hazardous_goods: Literal[True]  # the shipper's declaration


class PriceOut(Out):
    price_yen: int
    benchmark_yen: int
    saving_yen: int


class ShipmentLegOut(Out):
    vehicle: str
    trip_id: uuid.UUID
    departs_at: datetime
    arrives_at: datetime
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
    order_id: uuid.UUID

    price_yen: int
    saving_yen: int


class TransitionOut(Out):
    status: ShipmentStatus
    at: datetime
    location: str | None


class RouteStopOut(Out):
    name: str
    lat: float
    lng: float


class ShipmentRouteOut(Out):
    stops: list[RouteStopOut]
    # All three are null when Google Routes is not configured or did not answer.
    encoded_polyline: str | None
    distance_meters: int | None
    duration: str | None


class ShipmentDetailOut(ShipmentOut):
    qr_token: str | None
    timeline: list[TransitionOut]


class DriverShipmentOut(ShipmentCore):  # no price: a driver does not need it
    next_step: ScanStep | None
    next_vehicle: str | None  # the vehicle the driver must name when scanning that step


class Location(In):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class ScanIn(In):
    token: str = Field(min_length=1, max_length=2000)
    step: ScanStep  # what the driver means to do, so a double scan is not read as the next step
    vehicle: str = Field(min_length=1, max_length=40)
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


class DocumentOut(Out):
    id: uuid.UUID
    kind: str
    number: str
    status: str


class AdminOrder(Out):
    id: uuid.UUID
    ref: str
    shipper: str
    address: str
    created_at: datetime
    description: str
    quantity: int
    weight_kg: float
    volume_m3: float
    payment_method: str
    payment_status: str
    status: str
    price_yen: int
    shipment: ShipmentDetailOut
    vehicles: list[str]
    documents: list[DocumentOut]


class Page(Out):
    items: list[AdminOrder]
    total: int


class Manifest(Out):
    code: str
    kind: str
    status: str
    legs: list[AdminLegOut]
    orders: list[AdminOrder]


class OptionLeg(Out):
    kind: LegKind
    from_name: str
    to_name: str
    departs_at: datetime
    arrives_at: datetime


class RouteOption(Out):
    """One bookable route: the first five fields go back to price and book unchanged."""

    trip_id: uuid.UUID
    origin_hub: str
    destination_hub: str
    first_mile: Annotated[SelfDrop | Van, Field(discriminator="mode")]
    last_mile: Annotated[HubPickup | Van, Field(discriminator="mode")]
    price: PriceOut
    legs: list[OptionLeg]


class DriverVehicleOut(Out):
    code: str
    kind: str
    zone: str


class TripIn(In):
    vehicle: str = Field(min_length=1, max_length=20)
    stops: list[str] = Field(min_length=2, max_length=10)  # hub codes, in driving order
    departs_at: AwareDatetime
    direction: Direction


class TripLegOut(Out):
    from_name: str
    to_name: str
    departs_at: datetime
    arrives_at: datetime


class DriverTripOut(Out):
    id: uuid.UUID
    vehicle: str
    direction: Direction
    legs: list[TripLegOut]
    km: float
    orders: list[str]
