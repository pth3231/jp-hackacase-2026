import pytest

from app.domain.capacity import Capacity, OverbookingError, reserve


def test_reserve_within_capacity_returns_remaining() -> None:
    remaining = reserve(Capacity(pallets=10, weight_kg=1000, volume_m3=20), Capacity(4, 400, 8))
    assert remaining == Capacity(pallets=6, weight_kg=600, volume_m3=12)


@pytest.mark.parametrize("request_", [Capacity(11, 0, 0), Capacity(0, 1001, 0), Capacity(0, 0, 21)])
def test_reserve_rejects_overbooking_on_any_dimension(request_: Capacity) -> None:
    with pytest.raises(OverbookingError):
        reserve(Capacity(pallets=10, weight_kg=1000, volume_m3=20), request_)
