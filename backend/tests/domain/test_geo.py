from app.domain.geo import leg_km

OME = (35.788, 139.276)
OKUTAMA = (35.809, 139.097)


def test_a_seed_leg_is_measured_by_road() -> None:
    assert leg_km("H-OME", "H-OKU", OME, OKUTAMA) == 22.3


def test_a_leg_without_a_road_figure_falls_back_to_the_straight_line() -> None:
    assert 16 < leg_km("H-OME", "X-NEW", OME, OKUTAMA) < 17
