import pytest

from app.domain.goods import GoodsCategory, GoodsNotAllowed, Reservation, check_goods


@pytest.mark.parametrize("goods", [GoodsCategory.hazardous, GoodsCategory.chemicals])
@pytest.mark.parametrize("reservation", list(Reservation))
def test_hazardous_goods_and_chemicals_are_never_accepted(
    goods: GoodsCategory, reservation: Reservation
) -> None:
    with pytest.raises(GoodsNotAllowed, match="not accepted"):
        check_goods(goods, reservation)


@pytest.mark.parametrize(
    "goods", [GoodsCategory.medicine, GoodsCategory.food, GoodsCategory.essentials]
)
@pytest.mark.parametrize("reservation", list(Reservation))
def test_essential_goods_may_use_either_reservation(
    goods: GoodsCategory, reservation: Reservation
) -> None:
    check_goods(goods, reservation)


def test_general_goods_cannot_take_a_hard_reservation() -> None:
    check_goods(GoodsCategory.general, Reservation.standard)
    with pytest.raises(GoodsNotAllowed, match="Guaranteed"):
        check_goods(GoodsCategory.general, Reservation.hard)
