"""Explicit demo-only schedule for a fresh network. No writes at application startup."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.domain.roles import Role
from app.models import User
from app.models.dispatch import Hub, Leg, Trip, Vehicle

# Van stops by the base whose loop serves them, in driving order (docs/data/seed-data.md).
VAN_LOOPS = {
    "H-OKU": [
        ("S-KORI", "古里", 35.81, 139.15),
        ("S-OGOU", "小河内", 35.79, 139.05),
        ("S-NIPP", "日原", 35.85, 139.06),
    ],
    "H-OME": [
        ("S-SAWA", "沢井", 35.805, 139.19),
        ("S-MITA", "御嶽", 35.80, 139.18),
        ("S-KABE", "河辺", 35.785, 139.285),
    ],
    "H-AKI": [
        ("P-HIN", "檜原村役場", 35.727, 139.15),
        ("S-KAZU", "数馬", 35.715, 139.08),
        ("S-KAMI", "上養沢", 35.75, 139.15),
    ],
    "H-HAC": [
        ("S-TAKA", "高尾", 35.64, 139.28),
        ("S-MINA", "南大沢", 35.61, 139.38),
    ],
    "H-KOT": [
        ("S-TOYO", "豊洲", 35.655, 139.796),
        ("S-MONZ", "門前仲町", 35.672, 139.796),
        ("S-KIBA", "木場", 35.669, 139.807),
    ],
}


# docs/context/product-decisions.md C2.
CARRIERS = {"truck": "Asagiri Transport", "van": "Hakusan Delivery"}


def seed(s: Session, now: datetime) -> None:
    if s.scalar(select(Vehicle.id).limit(1)):
        return
    for code, name, lat, lng in [
        ("H-KOT", "新木場", 35.645, 139.826),
        ("H-TAC", "立川", 35.697, 139.414),
        ("H-OME", "青梅", 35.788, 139.276),
        ("H-OKU", "奥多摩", 35.809, 139.097),
        ("H-OTA", "平和島", 35.583, 139.749),
        ("H-HAC", "八王子", 35.666, 139.316),
        ("H-AKI", "五日市", 35.733, 139.217),
    ]:
        s.add(Hub(code=code, name=name, kind="base", lat=lat, lng=lng))
    s.flush()
    for base, loop in VAN_LOOPS.items():
        for code, name, lat, lng in loop:
            s.add(Hub(code=code, name=name, kind="van_stop", served_by=base, lat=lat, lng=lng))
    s.flush()

    def vehicle(code: str, zone: str) -> Vehicle:
        return Vehicle(
            code=code,
            registration="DEMO-" + code,
            kind="van" if code.startswith("V") else "truck",
            status="active",
            zone=zone,
            max_grams=1000000,
            max_litres=5000,
            pallets=3,
            carrier=CARRIERS["van" if code.startswith("V") else "truck"],
        )

    def trip(v: Vehicle, route: str, direction: str, hours: int, stops: list[str]) -> None:
        t = Trip(route=route, vehicle=v, direction=direction)
        for i, (a, b) in enumerate(zip(stops, stops[1:], strict=False)):
            dep = now + timedelta(hours=hours + i)
            t.legs.append(
                Leg(
                    position=i,
                    from_hub=a,
                    to_hub=b,
                    departs_at=dep,
                    arrives_at=dep + timedelta(minutes=50),
                )
            )
        s.add(t)

    for code, route, zone, points, start in [
        ("T-001", "T1", "ambient", ["H-KOT", "H-TAC", "H-OME", "H-OKU"], 2),
        ("T-002", "T1", "chilled", ["H-KOT", "H-TAC", "H-OME", "H-OKU"], 3),
        ("T-003", "T2", "ambient", ["H-OTA", "H-HAC", "H-AKI"], 3),
        ("T-004", "T2", "chilled", ["H-OTA", "H-HAC", "H-AKI"], 4),
    ]:
        v = vehicle(code, zone)
        trip(v, route, "outbound", start, points)
        trip(v, route, "return", 17 - start, points[::-1])
    # A van drives its loop twice; both runs go the same way round.
    for code, base, zone, start in [
        ("V-001", "H-OKU", "ambient", 6),
        ("V-002", "H-OKU", "chilled", 7),
        ("V-003", "H-OME", "ambient", 6),
        ("V-004", "H-AKI", "ambient", 6),
        ("V-005", "H-HAC", "ambient", 6),
        ("V-006", "H-KOT", "ambient", 6),
    ]:
        v = vehicle(code, zone)
        stops = [base, *(stop[0] for stop in VAN_LOOPS[base]), base]
        for direction, hours in [("outbound", start), ("return", start + 6)]:
            trip(v, "V-" + base.removeprefix("H-"), direction, hours, stops)
    s.flush()


def assign_driver(s: Session) -> str | None:
    """Demo only: one driver (first by email) takes every trip that has none. Returns who."""
    driver = s.scalar(select(User).where(User.role == Role.delivery).order_by(User.email))
    if driver is None:
        return None
    s.execute(update(Trip).where(Trip.driver_id.is_(None)).values(driver_id=driver.id))
    return driver.email


if __name__ == "__main__":
    from app.db.session import SessionLocal

    with SessionLocal.begin() as session:
        seed(session, datetime.now(UTC))
        email = assign_driver(session)
    print(f"Trips driven by {email}" if email else "No driver yet: run seed_drivers, then re-run")
