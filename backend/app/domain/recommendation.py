"""Which routes to show first. The hard filter is the booking check itself; this only orders.

docs/architecture/recommendation-engine.md. shortcut: no proximity score (places, not
coordinates) and no truck type or truck info score (the model holds neither).
"""

from dataclasses import dataclass
from datetime import datetime

TOP = 3
TARGET_FILL = 0.8


@dataclass(frozen=True)
class Score:
    arrives_at: datetime
    fill: float  # the fullest truck leg
    price_yen: int
    departs_at: datetime


def best[T](scored: list[tuple[Score, T]]) -> list[T]:
    """Soonest arrival, then legs still under the fill target, then price, then departure."""
    ranked = sorted(
        scored,
        key=lambda x: (
            x[0].arrives_at,
            x[0].fill >= TARGET_FILL,
            x[0].price_yen,
            x[0].departs_at,
        ),
    )
    return [item for _, item in ranked[:TOP]]
