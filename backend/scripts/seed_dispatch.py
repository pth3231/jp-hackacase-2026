"""Explicit demo-only schedule for a fresh network. No writes at application startup."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.domain.roles import Role
from app.models import User
from app.models.dispatch import Hub, Leg, Trip, Vehicle


def seed(s: Session, now: datetime) -> None:
    if s.scalar(select(Vehicle.id).limit(1)):
        return
    for code, name, lat, lng in [
        ("H-KOT", "新木場", 35.645, 139.826),
        ("H-TAC", "立川", 35.697, 139.414),
        ("H-OME", "青梅", 35.788, 139.276),
        ("H-OKU", "奥多摩", 35.809, 139.097),
    ]:
        s.add(Hub(code=code, name=name, kind="base", lat=lat, lng=lng))
    s.flush()
    s.add(
        Hub(code="S-KORI", name="古里", kind="van_stop", served_by="H-OKU", lat=35.81, lng=139.15)
    )
    s.flush()
    for code, route, zone, points, start in [
        ("T-001", "T1", "ambient", ["H-KOT", "H-TAC", "H-OME", "H-OKU"], 2),
        ("T-002", "T1", "chilled", ["H-KOT", "H-TAC", "H-OME", "H-OKU"], 3),
        ("V-001", "V-OKU", "ambient", ["H-OKU", "S-KORI"], 6),
        ("V-002", "V-OKU", "chilled", ["H-OKU", "S-KORI"], 7),
    ]:
        v = Vehicle(
            code=code,
            registration="DEMO-" + code,
            kind="van" if code.startswith("V") else "truck",
            status="active",
            zone=zone,
            max_grams=1000000,
            max_litres=5000,
            pallets=3,
        )
        for direction, hours, stops in [
            ("outbound", start, points),
            ("return", 17 - start, points[::-1]),
        ]:
            trip = Trip(route=route, vehicle=v, direction=direction)
            for i, (a, b) in enumerate(zip(stops, stops[1:], strict=False)):
                dep = now + timedelta(hours=hours + i)
                trip.legs.append(
                    Leg(
                        position=i,
                        from_hub=a,
                        to_hub=b,
                        departs_at=dep,
                        arrives_at=dep + timedelta(minutes=50),
                    )
                )
            s.add(trip)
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
