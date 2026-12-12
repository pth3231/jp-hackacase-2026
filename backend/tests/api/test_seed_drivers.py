import pytest
from sqlalchemy import func, select

from app.auth import service
from app.domain.roles import Role
from app.models import User
from scripts.driver_names import ASAGIRI, CARRIERS, HAKUSAN
from scripts.seed_drivers import seed_drivers
from tests.api.conftest import PASSWORD, Env


def test_name_lists_have_25_distinct_drivers_per_carrier() -> None:
    for names in (ASAGIRI, HAKUSAN):
        assert len(names) == 25
        assert len({(n.family_romaji, n.given_romaji) for n in names}) == 25
    assert set(CARRIERS) == {"Asagiri Transport", "Hakusan Delivery"}


async def test_seed_creates_25_delivery_drivers_per_carrier_and_is_idempotent(env: Env) -> None:
    with env.sessions() as s:
        assert seed_drivers(s, env.ctx, PASSWORD) == 50
        s.commit()
        assert seed_drivers(s, env.ctx, PASSWORD) == 0  # second run adds nothing
        s.commit()
        rows = s.execute(
            select(User.carrier, func.count())
            .where(User.role == Role.delivery)
            .group_by(User.carrier)
        ).all()
    assert sorted(rows) == [("Asagiri Transport", 25), ("Hakusan Delivery", 25)]


async def test_seeded_driver_can_sign_in_and_has_no_personal_email(env: Env) -> None:
    with env.sessions() as s:
        seed_drivers(s, env.ctx, PASSWORD)
        s.commit()
        emails = list(s.execute(select(User.email).where(User.role == Role.delivery)).scalars())
    assert all(e.endswith((".example",)) for e in emails)
    r = await env.client.post("/api/auth/signin", json={"email": emails[0], "password": PASSWORD})
    assert r.status_code == 200 and r.json()["user"]["role"] == "delivery"


async def test_a_driver_must_belong_to_a_carrier(env: Env) -> None:
    with env.sessions() as s, pytest.raises(service.CarrierRequired):
        service.create_user(
            s, env.ctx, email="d@x.example", password=PASSWORD, display_name="D", role=Role.delivery
        )
