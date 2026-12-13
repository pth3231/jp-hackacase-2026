from itertools import pairwise

import pytest

from app.domain.shipment_state import ScanStep, can_move, scan_sequence, transitions_for
from app.domain.shipment_state import ShipmentStatus as S


@pytest.mark.parametrize(
    ("start", "end"),
    [
        *pairwise([S.draft, S.reserved, S.confirmed, S.assigned, S.awaiting_pickup]),
        *pairwise([S.awaiting_pickup, S.picked_up, S.in_transit, S.delivered]),
        (S.awaiting_pickup, S.cancelled),
        (S.reserved, S.bumped),
        (S.awaiting_pickup, S.failed_pickup),
        (S.in_transit, S.failed_delivery),
        (S.picked_up, S.exception),
    ],
)
def test_listed_transitions_are_allowed(start: S, end: S) -> None:
    assert can_move(start, end)


@pytest.mark.parametrize(
    ("start", "end"),
    [
        (S.awaiting_pickup, S.delivered),
        (S.picked_up, S.delivered),
        (S.picked_up, S.cancelled),
        (S.picked_up, S.awaiting_pickup),
        (S.delivered, S.in_transit),
        (S.cancelled, S.reserved),
    ],
)
def test_other_transitions_are_forbidden(start: S, end: S) -> None:
    assert not can_move(start, end)


def test_hubs_are_scanned_only_where_the_vehicle_changes() -> None:
    assert scan_sequence(1) == [(ScanStep.pickup, 0), (ScanStep.delivery, 0)]
    assert scan_sequence(2) == [
        (ScanStep.pickup, 0),
        (ScanStep.hub_in, 0),
        (ScanStep.hub_out, 1),
        (ScanStep.delivery, 1),
    ]


@pytest.mark.parametrize(
    ("step", "status", "moves"),
    [
        (ScanStep.pickup, S.awaiting_pickup, [S.picked_up]),
        (ScanStep.hub_in, S.picked_up, [S.in_transit]),
        (ScanStep.hub_out, S.in_transit, []),
        (ScanStep.delivery, S.picked_up, [S.in_transit, S.delivered]),
        (ScanStep.delivery, S.in_transit, [S.delivered]),
        (ScanStep.pickup, S.cancelled, None),
        (ScanStep.delivery, S.awaiting_pickup, None),
        (ScanStep.hub_out, S.picked_up, None),
    ],
)
def test_a_scan_moves_the_shipment_along_listed_transitions_only(
    step: ScanStep, status: S, moves: list[S] | None
) -> None:
    assert transitions_for(step, status) == moves
