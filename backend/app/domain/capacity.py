from dataclasses import dataclass


class OverbookingError(Exception):
    pass


@dataclass(frozen=True)
class Capacity:
    pallets: int
    weight_kg: float
    volume_m3: float


def reserve(available: Capacity, requested: Capacity) -> Capacity:
    """Return remaining capacity, or raise if any dimension would go negative."""
    if (
        requested.pallets > available.pallets
        or requested.weight_kg > available.weight_kg
        or requested.volume_m3 > available.volume_m3
    ):
        raise OverbookingError("requested capacity exceeds what the leg has left")
    return Capacity(
        available.pallets - requested.pallets,
        available.weight_kg - requested.weight_kg,
        available.volume_m3 - requested.volume_m3,
    )
