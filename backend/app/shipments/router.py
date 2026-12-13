"""Booking, scanning, manifests and document access. Some stubs remain."""

import uuid
from contextlib import suppress
from typing import Annotated

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    Header,
    HTTPException,
    Query,
    Response,
    status,
)
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, or_, select

from app.auth import service
from app.auth.deps import AdminUser, Ctx, CurrentUser, Session, require_roles
from app.core.config import settings
from app.domain.roles import Role
from app.domain.shipment_state import ScanStep
from app.maps.router import request_route
from app.models import User
from app.models.dispatch import Hub, Notification, Order, ScanEvent, Shipment, Vehicle
from app.notifications import Pusher, notify
from app.shipments import network, orders, pdf, scans, search, trips
from app.shipments.schemas import (
    AdminLegOut,
    AdminOrder,
    BookingIn,
    DocumentOut,
    DriverShipmentOut,
    DriverTripOut,
    DriverVehicleOut,
    HubOut,
    LegOut,
    Manifest,
    NotificationOut,
    Page,
    PriceIn,
    PriceOut,
    RejectedScanOut,
    RouteOption,
    RouteStopOut,
    ScanIn,
    ScanOut,
    SearchIn,
    ShipmentDetailOut,
    ShipmentOut,
    ShipmentRouteOut,
    TripIn,
)

router = APIRouter(prefix="/api", tags=["shipments"])

SCAN_STATUS = {
    "invalid_token": 400,
    "expired_token": 400,
    "not_yet_valid": 400,
    "wrong_driver": 403,
    "wrong_vehicle": 403,
    "wrong_state": 409,
    "replay": 409,
}

Shipper = Annotated[User, Depends(require_roles(Role.shipper))]
Driver = Annotated[User, Depends(require_roles(Role.delivery))]


def _not_built() -> HTTPException:
    return HTTPException(status.HTTP_501_NOT_IMPLEMENTED, "Not built yet")


def _audit(session: Session, ctx: Ctx, admin: User) -> None:
    service.audit_read(session, ctx, admin)
    session.commit()


@router.get("/hubs")
def list_hubs(_: CurrentUser, session: Session) -> list[HubOut]:
    return [HubOut.model_validate(h) for h in session.scalars(select(Hub))]


@router.get("/legs")
def list_legs(_: CurrentUser, session: Session, ctx: Ctx) -> list[LegOut]:
    return list(network.listing(session, ctx.clock()))


@router.get("/notifications")
def list_notifications(user: CurrentUser, session: Session) -> list[NotificationOut]:
    rows = session.scalars(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
    )
    return [NotificationOut.model_validate(n) for n in rows]


@router.post("/shipments/price")
def price_shipment(_: Shipper, body: PriceIn, ctx: Ctx, session: Session) -> PriceOut:
    return network.evaluate(session, body, ctx.clock(), lock=False)[1]


@router.post("/shipments/search")
def search_routes(_: Shipper, body: SearchIn, ctx: Ctx, session: Session) -> list[RouteOption]:
    return search.search(session, body, ctx.clock())


@router.post("/shipments", status_code=status.HTTP_201_CREATED)
def book_shipment(
    user: Shipper,
    body: BookingIn,
    ctx: Ctx,
    session: Session,
    background: BackgroundTasks,
    push: Pusher,
    idempotency_key: Annotated[
        str, Header(min_length=1, max_length=120, pattern=r"^[a-zA-Z0-9_-]+$")
    ],
    if_price_yen: Annotated[int | None, Header(ge=0)] = None,
) -> ShipmentDetailOut:
    order = orders.book(session, user, body, idempotency_key, ctx.clock(), if_price_yen)
    result = orders.detail(session, order, ctx.qr)
    message = f"{order.ref}: booked"
    notify(session, background, push, user.id, result.id, message, ctx.clock())
    session.commit()
    return result


@router.get("/shipments")
def list_shipments(user: Shipper, session: Session) -> list[ShipmentOut]:
    return [
        orders.detail(session, o)
        for o in session.scalars(
            select(Order).where(Order.shipper_id == user.id).order_by(Order.created_at.desc())
        )
    ]


@router.get("/shipments/{shipment_id}")
def get_shipment(
    user: Shipper, shipment_id: uuid.UUID, ctx: Ctx, session: Session
) -> ShipmentDetailOut:
    o = session.scalar(
        select(Order).join(Shipment).where(Order.shipper_id == user.id, Shipment.id == shipment_id)
    )
    if o is None:
        raise HTTPException(404, "Shipment not found")
    return orders.detail(session, o, ctx.qr)


@router.get("/shipments/{shipment_id}/route")
async def get_shipment_route(
    user: Shipper, shipment_id: uuid.UUID, session: Session
) -> ShipmentRouteOut:
    o = session.scalar(
        select(Order).join(Shipment).where(Order.shipper_id == user.id, Shipment.id == shipment_id)
    )
    if o is None:
        raise HTTPException(404, "Shipment not found")
    legs = [a.leg for a in o.shipment.allocations]
    codes = [legs[0].from_hub, *(x.to_hub for x in legs)]
    hubs = {h.code: h for h in session.scalars(select(Hub).where(Hub.code.in_(codes)))}
    stops = [RouteStopOut(name=hubs[c].name, lat=hubs[c].lat, lng=hubs[c].lng) for c in codes]
    road = None
    if key := settings.google_routes_api_key.get_secret_value():
        with suppress(HTTPException):  # the map still shows the stops
            road = await request_route(key, [(s.lat, s.lng) for s in stops])
    return ShipmentRouteOut(
        stops=stops,
        encoded_polyline=road.encoded_polyline if road else None,
        distance_meters=road.distance_meters if road else None,
        duration=road.duration if road else None,
    )


@router.get("/driver/shipments")
def list_driver_shipments(user: Driver, session: Session) -> list[DriverShipmentOut]:
    return orders.for_driver(session, user)


@router.get("/driver/vehicles")
def list_driver_vehicles(user: Driver, session: Session) -> list[DriverVehicleOut]:
    return trips.vehicles(session, user)


@router.get("/driver/trips")
def list_driver_trips(
    user: Driver,
    ctx: Ctx,
    session: Session,
    days_back: Annotated[int, Query(ge=0, le=90)] = 0,
) -> list[DriverTripOut]:
    return trips.listing(session, user, ctx.clock(), days_back)


@router.post("/driver/trips", status_code=status.HTTP_201_CREATED)
def declare_trip(user: Driver, body: TripIn, ctx: Ctx, session: Session) -> DriverTripOut:
    made = trips.declare(session, user, body, ctx.clock())
    session.commit()
    return made


@router.post("/scans")
def scan(
    driver: Driver,
    body: ScanIn,
    ctx: Ctx,
    session: Session,
    background: BackgroundTasks,
    push: Pusher,
) -> ScanOut:
    if ctx.qr is None:
        raise HTTPException(503, "Scanning is not configured")
    result = scans.record(session, ctx.qr, driver, body, ctx.clock())
    if not isinstance(result, str) and body.step in (ScanStep.pickup, ScanStep.delivery):
        owner = session.scalar(
            select(Order.shipper_id).join(Shipment).where(Shipment.id == result.shipment_id)
        )
        message = f"{result.ref}: {result.status.replace('_', ' ')}"
        if owner is not None:
            notify(session, background, push, owner, result.shipment_id, message, ctx.clock())
    session.commit()  # rejected scans are kept too
    if isinstance(result, str):
        raise HTTPException(SCAN_STATUS[result], result)
    return result


@router.get("/admin/legs")
def admin_legs(admin: AdminUser, ctx: Ctx, session: Session) -> list[AdminLegOut]:
    _audit(session, ctx, admin)
    return network.listing(session, ctx.clock())


@router.get("/admin/shipments")
def admin_shipments(admin: AdminUser, ctx: Ctx, session: Session) -> list[ShipmentDetailOut]:
    _audit(session, ctx, admin)
    return [orders.detail(session, o) for o in session.scalars(select(Order))]


@router.get("/admin/scans/rejected")
def admin_rejected_scans(admin: AdminUser, ctx: Ctx, session: Session) -> list[RejectedScanOut]:
    _audit(session, ctx, admin)
    rows = session.execute(
        select(ScanEvent, Order.ref)
        .outerjoin(Shipment, Shipment.id == ScanEvent.shipment_id)
        .outerjoin(Order, Order.id == Shipment.order_id)
        .where(ScanEvent.accepted.is_(False))
        .order_by(ScanEvent.at.desc())
        .limit(200)
    )
    return [
        RejectedScanOut(
            id=e.id,
            shipment_ref=ref,
            driver_id=e.driver_id,
            reason=e.reason or "",
            scanned_at=e.at,
        )
        for e, ref in rows
    ]


Manager = Annotated[User, Depends(require_roles(Role.ops_manager, Role.super_admin))]


def _order(s: Session, oid: uuid.UUID, *, lock: bool = False) -> Order:
    o = s.get(Order, oid, with_for_update=lock)
    if not o:
        raise HTTPException(404, "Order not found")
    return o


@router.get("/admin/orders")
def admin_orders(
    admin: AdminUser,
    ctx: Ctx,
    session: Session,
    q: Annotated[str, Query(max_length=100)] = "",
    state: Annotated[str, Query(pattern="^(accepted|cancelled|completed)?$")] = "",
    page: Annotated[int, Query(ge=1, le=100000)] = 1,
) -> Page:
    _audit(session, ctx, admin)
    stmt = select(Order)
    if q:
        stmt = stmt.where(
            or_(
                Order.shipper.icontains(q, autoescape=True), Order.ref.icontains(q, autoescape=True)
            )
        )
    if state:
        stmt = stmt.where(Order.status == state)
    total = session.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = session.scalars(
        stmt.order_by(Order.created_at.desc(), Order.id).offset((page - 1) * 20).limit(20)
    )
    return Page(total=total, items=[orders.view(session, o) for o in rows])


@router.get("/admin/orders/{oid}")
def admin_detail(oid: uuid.UUID, admin: AdminUser, ctx: Ctx, session: Session) -> AdminOrder:
    _audit(session, ctx, admin)
    return orders.view(session, _order(session, oid))


@router.get("/admin/orders/{oid}/documents")
def documents(oid: uuid.UUID, admin: AdminUser, ctx: Ctx, session: Session) -> list[DocumentOut]:
    return admin_detail(oid, admin, ctx, session).documents


def explicit_manager(
    admin: Manager,
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))
    ],
) -> User:
    """State changes require the Admin app's explicit bearer, never ambient cookies alone."""
    if credentials is None:
        raise HTTPException(403, "Admin bearer required")
    return admin


WriteManager = Annotated[User, Depends(explicit_manager)]


@router.post("/admin/orders/{oid}/confirm-payment")
def confirm(oid: uuid.UUID, admin: WriteManager, ctx: Ctx, session: Session) -> AdminOrder:
    o = _order(session, oid, lock=True)
    orders.change(session, o, admin, ctx.clock(), payment=True)
    result = orders.view(session, o)
    session.commit()
    return result


@router.post("/admin/orders/{oid}/cancel")
def cancel(oid: uuid.UUID, admin: WriteManager, ctx: Ctx, session: Session) -> AdminOrder:
    o = _order(session, oid, lock=True)
    orders.change(session, o, admin, ctx.clock(), payment=False)
    result = orders.view(session, o)
    session.commit()
    return result


@router.get(
    "/admin/orders/{oid}/documents/{doc_id}/pdf",
    responses={200: {"content": {"application/pdf": {}}}},
    response_class=Response,
)
def document_pdf(
    oid: uuid.UUID,
    doc_id: uuid.UUID,
    admin: Manager,
    ctx: Ctx,
    session: Session,
    download: bool = False,
) -> Response:
    o = _order(session, oid, lock=True)
    doc = next((d for d in o.documents if d.id == doc_id), None)
    if not doc:
        raise HTTPException(404, "Document not found")
    if doc.status != "issued" or (doc.kind == "receipt" and o.payment_status != "paid"):
        raise HTTPException(409, "Document not issued")
    data = pdf.render(doc)
    disposition = "attachment" if download else "inline"
    response = Response(
        data,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'{disposition}; filename="{doc.number}.pdf"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
    orders.event(session, o, admin, "pdf_" + doc.kind, ctx.clock())
    session.commit()
    return response


@router.get("/admin/trucks")
def trucks(admin: AdminUser, ctx: Ctx, session: Session) -> list[Manifest]:
    _audit(session, ctx, admin)
    legs = network.listing(session, ctx.clock())
    active = [
        orders.view(session, o)
        for o in session.scalars(select(Order).where(Order.status == "accepted"))
    ]
    return [
        Manifest(
            code=v.code,
            kind=v.kind,
            status=v.status,
            legs=[leg for leg in legs if leg.vehicle == v.code],
            orders=[o for o in active if v.code in o.vehicles],
        )
        for v in session.scalars(select(Vehicle).order_by(Vehicle.code))
    ]
