"""One transaction per scan. Every attempt is stored; the caller commits before answering."""

from dataclasses import dataclass
from datetime import datetime, timedelta
from itertools import groupby

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.qr import QrCodec, QrError
from app.domain.shipment_state import (
    ScanStep,
    ShipmentStatus,
    can_move,
    scan_sequence,
    transitions_for,
)
from app.models import User
from app.models.dispatch import Allocation, ScanEvent, Shipment, ShipmentTransition
from app.shipments.schemas import Location, ScanIn, ScanOut

QR_MARGIN = timedelta(hours=24)  # before the first departure and after the last arrival


def token_for(qr: QrCodec, sh: Shipment) -> str:
    return qr.issue(
        sh.id,
        not_before=sh.allocations[0].leg.departs_at - QR_MARGIN,
        expires=sh.allocations[-1].leg.arrives_at + QR_MARGIN,
    )


def move(
    s: Session,
    sh: Shipment,
    to: ShipmentStatus,
    actor: User,
    now: datetime,
    location: Location | None = None,
) -> None:
    """The only way to change a shipment's state after it is created."""
    start = ShipmentStatus(sh.status)
    if not can_move(start, to):
        raise ValueError(f"shipment cannot move from {start} to {to}")
    sh.status = to
    log(s, sh, start, to, actor, now, location)


def log(
    s: Session,
    sh: Shipment,
    start: ShipmentStatus,
    to: ShipmentStatus,
    actor: User,
    now: datetime,
    location: Location | None = None,
) -> None:
    s.add(
        ShipmentTransition(
            shipment_id=sh.id,
            from_status=start,
            to_status=to,
            actor_id=actor.id,
            at=now,
            lat=location.lat if location else None,
            lng=location.lng if location else None,
        )
    )


@dataclass(frozen=True)
class Progress:
    """Where a journey stands: its per-vehicle segments, scans done, and the scan due next."""

    segments: list[list[Allocation]]
    done: list[str]
    due: tuple[ScanStep, int] | None


def progress(s: Session, sh: Shipment) -> Progress:
    segments = [list(g) for _, g in groupby(sh.allocations, lambda a: a.leg.trip_id)]
    done = list(
        s.scalars(select(ScanEvent.step).where(ScanEvent.shipment_id == sh.id, ScanEvent.accepted))
    )
    sequence = scan_sequence(len(segments))
    return Progress(segments, done, sequence[len(done)] if len(done) < len(sequence) else None)


def record(s: Session, qr: QrCodec, driver: User, body: ScanIn, now: datetime) -> ScanOut | str:
    """The accepted scan, or the reason it was rejected."""
    event = ScanEvent(
        driver_id=driver.id,
        step=body.step,
        vehicle=body.vehicle,
        accepted=False,
        at=now,
        lat=body.location.lat if body.location else None,
        lng=body.location.lng if body.location else None,
    )
    s.add(event)

    def reject(reason: str) -> str:
        event.reason = reason
        return reason

    try:
        shipment_id = qr.verify(body.token, now)
    except QrError as e:
        return reject(e.reason)
    # The row lock makes concurrent scans of one shipment take turns.
    sh = s.scalar(select(Shipment).where(Shipment.id == shipment_id).with_for_update())
    if sh is None:
        return reject("invalid_token")
    event.shipment_id = sh.id
    at = progress(s, sh)
    segments, expected = at.segments, at.due
    if all(seg[0].leg.trip.driver_id != driver.id for seg in segments):
        return reject("wrong_driver")
    if expected is None or expected[0] != body.step:
        return reject("replay" if body.step in at.done else "wrong_state")
    moves = transitions_for(body.step, ShipmentStatus(sh.status))
    if moves is None:
        return reject("wrong_state")
    segment = segments[expected[1]]
    trip = segment[0].leg.trip
    if trip.driver_id != driver.id:
        return reject("wrong_driver")
    if trip.vehicle.code != body.vehicle:
        return reject("wrong_vehicle")
    for status in moves:
        move(s, sh, status, driver, now, body.location)
    custody = "loaded" if body.step in (ScanStep.pickup, ScanStep.hub_out) else "unloaded"
    for allocation in segment:
        allocation.custody = custody
    event.accepted = True
    event.segment = expected[1]
    return ScanOut(
        shipment_id=sh.id,
        ref=sh.order.ref,
        status=ShipmentStatus(sh.status),
        step=body.step,
    )
