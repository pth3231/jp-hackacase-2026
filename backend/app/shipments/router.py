"""Stubs for the demo API: access rules and input checks are real, the rest answers 501."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import service
from app.auth.deps import AdminUser, Ctx, CurrentUser, Session, require_roles
from app.domain.roles import Role
from app.models import User
from app.shipments.schemas import (
    AdminLegOut,
    BookingIn,
    DriverShipmentOut,
    HubOut,
    LegOut,
    NotificationOut,
    PriceIn,
    PriceOut,
    RejectedScanOut,
    ScanIn,
    ScanOut,
    ShipmentDetailOut,
    ShipmentOut,
)

router = APIRouter(prefix="/api", tags=["shipments"])

Shipper = Annotated[User, Depends(require_roles(Role.shipper))]
Driver = Annotated[User, Depends(require_roles(Role.delivery))]


def _not_built() -> HTTPException:
    return HTTPException(status.HTTP_501_NOT_IMPLEMENTED, "Not built yet")


def _audit(session: Session, ctx: Ctx, admin: User) -> None:
    service.audit_read(session, ctx, admin)
    session.commit()


@router.get("/hubs")
def list_hubs(_: CurrentUser) -> list[HubOut]:
    raise _not_built()


@router.get("/legs")
def list_legs(_: CurrentUser) -> list[LegOut]:
    raise _not_built()


@router.get("/notifications")
def list_notifications(_: CurrentUser) -> list[NotificationOut]:
    raise _not_built()


@router.post("/shipments/price")
def price_shipment(_: Shipper, body: PriceIn) -> PriceOut:
    raise _not_built()


@router.post("/shipments", status_code=status.HTTP_201_CREATED)
def book_shipment(_: Shipper, body: BookingIn) -> ShipmentDetailOut:
    raise _not_built()


@router.get("/shipments")
def list_shipments(_: Shipper) -> list[ShipmentOut]:
    raise _not_built()


@router.get("/shipments/{shipment_id}")
def get_shipment(_: Shipper, shipment_id: uuid.UUID) -> ShipmentDetailOut:
    raise _not_built()


@router.get("/driver/shipments")
def list_driver_shipments(_: Driver) -> list[DriverShipmentOut]:
    raise _not_built()


@router.post("/scans")
def scan(_: Driver, body: ScanIn) -> ScanOut:
    raise _not_built()


@router.get("/admin/legs")
def admin_legs(admin: AdminUser, ctx: Ctx, session: Session) -> list[AdminLegOut]:
    _audit(session, ctx, admin)
    raise _not_built()


@router.get("/admin/shipments")
def admin_shipments(admin: AdminUser, ctx: Ctx, session: Session) -> list[ShipmentDetailOut]:
    _audit(session, ctx, admin)
    raise _not_built()


@router.get("/admin/scans/rejected")
def admin_rejected_scans(admin: AdminUser, ctx: Ctx, session: Session) -> list[RejectedScanOut]:
    _audit(session, ctx, admin)
    raise _not_built()
