"""What may be shipped. Contents are declared by the shipper; nothing here inspects them."""

from enum import StrEnum


class GoodsCategory(StrEnum):
    food = "food"
    medicine = "medicine"
    essentials = "essentials"
    general = "general"
    hazardous = "hazardous"
    chemicals = "chemicals"


class Reservation(StrEnum):
    hard = "hard"
    standard = "standard"


_REFUSED = frozenset({GoodsCategory.hazardous, GoodsCategory.chemicals})
_HARD_ALLOWED = frozenset({GoodsCategory.food, GoodsCategory.medicine, GoodsCategory.essentials})


class GoodsNotAllowed(ValueError):
    pass


def check_goods(goods: GoodsCategory, reservation: Reservation) -> None:
    if goods in _REFUSED:
        raise GoodsNotAllowed("Hazardous goods and chemicals are not accepted")
    if reservation is Reservation.hard and goods not in _HARD_ALLOWED:
        raise GoodsNotAllowed("Guaranteed space is only for medicine, food and essentials")
