"""Which shipment states exist, which moves between them are allowed, and what each scan does."""

from enum import StrEnum
from itertools import pairwise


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


class ScanStep(StrEnum):
    pickup = "pickup"
    hub_in = "hub_in"
    hub_out = "hub_out"
    delivery = "delivery"


_S = ShipmentStatus
BOOKING_PATH = [_S.draft, _S.reserved, _S.confirmed, _S.assigned, _S.awaiting_pickup]

# No recovery moves out of bumped, failed_* or exception yet: nothing produces those states.
ALLOWED: frozenset[tuple[ShipmentStatus, ShipmentStatus]] = frozenset(
    [
        *pairwise(BOOKING_PATH),
        *pairwise([_S.awaiting_pickup, _S.picked_up, _S.in_transit, _S.delivered]),
        *((s, _S.cancelled) for s in BOOKING_PATH),
        *((s, _S.bumped) for s in (_S.reserved, _S.confirmed, _S.assigned, _S.awaiting_pickup)),
        (_S.awaiting_pickup, _S.failed_pickup),
        (_S.in_transit, _S.failed_delivery),
        *((s, _S.exception) for s in (_S.awaiting_pickup, _S.picked_up, _S.in_transit)),
    ]
)


def can_move(start: ShipmentStatus, end: ShipmentStatus) -> bool:
    return (start, end) in ALLOWED


def scan_sequence(segments: int) -> list[tuple[ScanStep, int]]:
    """(step, segment) in order. A segment is the part of a journey done by one vehicle."""
    transfers = [
        step
        for i in range(1, segments)
        for step in ((ScanStep.hub_in, i - 1), (ScanStep.hub_out, i))
    ]
    return [(ScanStep.pickup, 0), *transfers, (ScanStep.delivery, segments - 1)]


def transitions_for(step: ScanStep, status: ShipmentStatus) -> list[ShipmentStatus] | None:
    """The states a scan passes through, or None if it is not possible from this state."""
    if step is ScanStep.pickup:
        return [_S.picked_up] if status is _S.awaiting_pickup else None
    if status not in (_S.picked_up, _S.in_transit):
        return None
    onward = [_S.in_transit] if status is _S.picked_up else []
    if step is ScanStep.hub_in:
        return onward
    if step is ScanStep.hub_out:
        return [] if status is _S.in_transit else None
    return [*onward, _S.delivered]
