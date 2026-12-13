"""Synthetic network for exercising search and filtering. Fictional data.

A re-run adds only the hubs and routes the database lacks, and leaves the rest alone.

    cd backend && uv run python -m scripts.seed_synthetic

Follows docs/data/seed-data.md. Separate from seed_dispatch, which the demo and E2E rely on.
Space is filled through the real booking function, so capacity and documents match the API's.
"""

import random
import secrets
import uuid
from collections import Counter
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import service
from app.core.config import settings
from app.domain.goods import GoodsCategory, Reservation
from app.domain.roles import Role
from app.domain.schedule import plan
from app.models import User
from app.models.dispatch import Hub, Leg, Trip, Vehicle
from app.shipments import network, orders
from app.shipments.schemas import BookingIn, HubPickup, SelfDrop, SizeClass, TempZone
from scripts.seed_dispatch import CARRIERS, VAN_LOOPS

DAYS = 5
JST = ZoneInfo("Asia/Tokyo")

BASES = [
    ("H-KOT", "新木場", 35.645, 139.826),
    ("H-OTA", "平和島", 35.583, 139.749),
    ("H-ITA", "板橋", 35.775, 139.680),
    ("H-TAC", "立川", 35.697, 139.414),
    ("H-HAC", "八王子", 35.666, 139.316),
    ("H-OME", "青梅", 35.788, 139.276),
    ("H-AKI", "五日市", 35.733, 139.217),
    ("H-OKU", "奥多摩", 35.809, 139.097),
    ("H-NII", "新潟", 37.916, 139.036),
    ("H-YOK", "横浜", 35.466, 139.622),
    ("H-ATS", "厚木", 35.443, 139.362),
    ("H-ODA", "小田原", 35.256, 139.160),
    ("H-KOF", "甲府", 35.667, 138.569),
    ("H-OMI", "大宮", 35.906, 139.624),
    ("H-KUM", "熊谷", 36.140, 139.389),
    ("H-TAK", "高崎", 36.322, 139.013),
    ("H-CHB", "秩父", 35.992, 139.085),
    ("H-UTS", "宇都宮", 36.559, 139.898),
    ("H-CHI", "千葉", 35.613, 140.113),
    ("H-NAR", "成田", 35.777, 140.318),
    ("H-TSU", "土浦", 36.079, 140.205),
    ("H-NUM", "沼津", 35.103, 138.859),
    ("H-SHZ", "静岡", 34.972, 138.389),
    ("H-HAM", "浜松", 34.704, 137.735),
    ("H-NGY", "名古屋", 35.171, 136.882),
    ("H-MAT", "松本", 36.231, 137.965),
    ("H-NGN", "長野", 36.643, 138.189),
    ("H-KOR", "郡山", 37.398, 140.388),
    ("H-FKS", "福島", 37.755, 140.459),
    ("H-SEN", "仙台", 38.260, 140.882),
    ("H-MIT", "水戸", 36.371, 140.476),
    ("H-IWK", "いわき", 37.058, 140.892),
]

LOOPS = VAN_LOOPS | {
    "H-OTA": [("S-KAMA", "蒲田", 35.562, 139.716), ("S-OMOR", "大森", 35.588, 139.728)],
    "H-ITA": [("S-AKAB", "赤羽", 35.778, 139.721), ("S-NARI", "成増", 35.777, 139.631)],
    "H-TAC": [("S-KUNI", "国立", 35.699, 139.446), ("S-AKIS", "昭島", 35.705, 139.353)],
    "H-YOK": [("S-KANN", "関内", 35.444, 139.637), ("S-TSUR", "鶴見", 35.508, 139.676)],
    "H-ODA": [("S-HAKO", "箱根湯本", 35.233, 139.104), ("S-KOZU", "国府津", 35.281, 139.213)],
    "H-KOF": [("S-ISAW", "石和温泉", 35.660, 138.636), ("S-RYUO", "竜王", 35.667, 138.515)],
    "H-OMI": [("S-URAW", "浦和", 35.859, 139.657), ("S-KWGE", "川越", 35.907, 139.483)],
    "H-TAK": [("S-MAEB", "前橋", 36.383, 139.073), ("S-SHIB", "渋川", 36.497, 139.000)],
    "H-CHB": [("S-NAGA", "長瀞", 36.114, 139.109), ("S-OGAN", "小鹿野", 36.017, 139.008)],
    "H-UTS": [("S-KANU", "鹿沼", 36.567, 139.745), ("S-MOKA", "真岡", 36.440, 140.013)],
    "H-CHI": [("S-FUNA", "船橋", 35.695, 139.985), ("S-KISA", "木更津", 35.376, 139.917)],
    "H-NAR": [("S-SAKU", "佐倉", 35.724, 140.224), ("S-CHOS", "銚子", 35.735, 140.827)],
    "H-NGY": [("S-SAKA", "栄", 35.170, 136.908), ("S-KANA", "金山", 35.143, 136.901)],
    "H-SEN": [("S-NAGM", "長町", 38.226, 140.886), ("S-IZUM", "泉中央", 38.322, 140.881)],
}

# route, stops outbound, departure out / back (JST), one temperature zone per truck
TRUNKS = [
    ("T1", ["H-KOT", "H-TAC", "H-OME", "H-OKU"], time(6, 0), time(13, 30),
     ["ambient", "controlled", "chilled", "frozen"]),
    ("T2", ["H-OTA", "H-HAC", "H-AKI"], time(6, 30), time(13, 0),
     ["ambient", "chilled", "controlled"]),
    ("T3", ["H-ITA", "H-TAC"], time(7, 0), time(15, 0), ["ambient", "chilled"]),
    ("T5", ["H-OTA", "H-YOK", "H-ATS", "H-ODA"], time(6, 0), time(14, 0), ["ambient", "chilled"]),
    ("T6", ["H-ITA", "H-OMI", "H-KUM", "H-TAK"], time(6, 30), time(13, 30), ["ambient", "frozen"]),
    ("T7", ["H-KOT", "H-CHI", "H-NAR", "H-TSU"], time(7, 0), time(14, 30),
     ["ambient", "controlled"]),
    ("T8", ["H-OMI", "H-UTS"], time(7, 30), time(14, 0), ["ambient"]),
    ("T9", ["H-HAC", "H-KOF"], time(6, 0), time(13, 0), ["ambient", "chilled"]),
    ("T10", ["H-KUM", "H-CHB"], time(10, 0), time(15, 0), ["ambient"]),
    ("T11", ["H-OTA", "H-NUM", "H-SHZ", "H-HAM", "H-NGY"], time(4, 0), time(15, 0), ["ambient"]),
    ("T12", ["H-TAC", "H-KOF", "H-MAT", "H-NGN"], time(4, 30), time(15, 0), ["chilled"]),
    ("T13", ["H-OMI", "H-KOR", "H-FKS", "H-SEN"], time(4, 0), time(15, 0), ["ambient"]),
    ("T14", ["H-CHI", "H-TSU", "H-MIT", "H-IWK"], time(5, 0), time(14, 0), ["frozen"]),
]  # fmt: skip

VANS = [
    ("H-OKU", "ambient"), ("H-OKU", "chilled"), ("H-OME", "ambient"), ("H-OME", "controlled"),
    ("H-AKI", "ambient"), ("H-AKI", "chilled"), ("H-HAC", "ambient"), ("H-HAC", "frozen"),
    ("H-KOT", "ambient"), ("H-KOT", "chilled"), ("H-TAC", "ambient"), ("H-OTA", "ambient"),
    ("H-ITA", "ambient"),
    ("H-YOK", "ambient"), ("H-YOK", "chilled"), ("H-ODA", "ambient"), ("H-KOF", "ambient"),
    ("H-OMI", "ambient"), ("H-TAK", "ambient"), ("H-CHB", "ambient"), ("H-UTS", "ambient"),
    ("H-CHI", "ambient"), ("H-NAR", "ambient"), ("H-NGY", "ambient"), ("H-SEN", "ambient"),
]  # fmt: skip

SHIPPERS = ["奥多摩さくら薬局", "檜原生活協同組合", "青梅かべ農園", "あきる野ベーカリー"]

CARGO = {
    "ambient": (GoodsCategory.general, "日用雑貨"),
    "controlled": (GoodsCategory.food, "米と味噌"),
    "chilled": (GoodsCategory.medicine, "冷蔵医薬品"),
    "frozen": (GoodsCategory.food, "冷凍食品"),
}


def seed(s: Session, ctx: service.Context, now: datetime) -> None:
    codes = list(s.scalars(select(Vehicle.code)))
    routes = set(s.scalars(select(Trip.route)))
    known = set(s.scalars(select(Hub.code)))
    rng = random.Random(2026)  # noqa: S311 - reproducible sample data, not a secret
    points: dict[str, tuple[float, float]] = {}
    for code, name, lat, lng in BASES:
        points[code] = (lat, lng)
        if code not in known:
            s.add(Hub(code=code, name=name, kind="base", lat=lat, lng=lng))
    s.flush()
    for base, loop in LOOPS.items():
        for code, name, lat, lng in loop:
            points[code] = (lat, lng)
            if code not in known:
                s.add(Hub(code=code, name=name, kind="van_stop", served_by=base, lat=lat, lng=lng))
    s.flush()

    drivers = list(s.scalars(select(User).where(User.role == Role.delivery).order_by(User.email)))
    # Numbering carries on from the vehicles already there.
    count = {
        kind: max((int(c[2:]) for c in codes if c.startswith(kind[0].upper() + "-")), default=0)
        for kind in ("truck", "van")
    }
    load = Counter(
        driver_id for driver_id, _ in s.execute(select(Trip.driver_id, Trip.vehicle_id).distinct())
    )

    def vehicle(kind: str, zone: str) -> tuple[Vehicle, User | None]:
        count[kind] += 1
        code = f"{kind[0].upper()}-{count[kind]:03}"
        v = Vehicle(
            code=code,
            registration="SYN-" + code,
            kind=kind,
            status="active",
            zone=zone,
            max_grams=1_000_000 if kind == "truck" else 350_000,
            max_litres=5000 if kind == "truck" else 1800,
            pallets=3 if kind == "truck" else 1,
        )
        v.carrier = CARRIERS[kind]
        own = [d for d in drivers if d.carrier == v.carrier] or drivers
        if not own:
            return v, None
        driver = min(own, key=lambda d: load[d.id])
        load[driver.id] += 1
        return v, driver

    def trip(
        owner: tuple[Vehicle, User | None],
        route: str,
        direction: str,
        stops: list[str],
        at: datetime,
    ) -> Trip:
        v, driver = owner
        t = Trip(route=route, vehicle=v, direction=direction)
        t.driver_id = driver.id if driver else None
        times = plan([(c, points[c]) for c in stops], at)
        for i, (departs, arrives) in enumerate(times):
            a, b = stops[i], stops[i + 1]
            t.legs.append(
                Leg(position=i, from_hub=a, to_hub=b, departs_at=departs, arrives_at=arrives)
            )
        s.add(t)
        return t

    first = now.astimezone(JST).date() + timedelta(days=1)
    days = [first + timedelta(days=d) for d in range(DAYS)]

    def when(day: int, clock: time) -> datetime:
        return datetime.combine(days[day], clock, JST).astimezone(UTC)

    trunk: list[Trip] = []
    for route, stops, out, back, zones in TRUNKS:
        if route in routes:
            continue
        for n, zone in enumerate(zones):
            owner = vehicle("truck", zone)
            stagger = timedelta(minutes=15 * n)
            for day in range(DAYS):
                if route == "T3" and n:  # the second T3 truck runs the mirror timetable
                    trunk.append(trip(owner, route, "return", stops[::-1], when(day, out)))
                    trunk.append(trip(owner, route, "outbound", stops, when(day, back)))
                    continue
                trunk.append(trip(owner, route, "outbound", stops, when(day, out) + stagger))
                trunk.append(trip(owner, route, "return", stops[::-1], when(day, back) + stagger))

    # The Niigata night trunk: a truck goes one night and comes back the next.
    for n, zone in enumerate([] if "T4" in routes else ["ambient", "frozen"]):
        owner = vehicle("truck", zone)
        for day in range(DAYS):
            outbound = (day + n) % 2 == 0
            stops = ["H-KOT", "H-NII"] if outbound else ["H-NII", "H-KOT"]
            trip(owner, "T4", "outbound" if outbound else "return", stops, when(day, time(21, 0)))

    if "T1" not in routes:
        spare = vehicle("truck", "ambient")
        spare[0].status = "maintenance"
        trip(spare, "T1", "outbound", TRUNKS[0][1], when(1, time(10, 0)))

    for base, zone in VANS:
        route = "V-" + base.removeprefix("H-")
        if route in routes:
            continue
        owner = vehicle("van", zone)
        stops = [base, *(stop[0] for stop in LOOPS[base]), base]
        for day in range(DAYS):
            trip(owner, route, "outbound", stops, when(day, time(9, 0)))
            trip(owner, route, "return", stops, when(day, time(15, 0)))
    s.flush()

    shippers = [
        s.scalar(select(User).where(User.email == f"shipper{i + 1}@synthetic.example"))
        or service.create_user(
            s,
            ctx,
            email=f"shipper{i + 1}@synthetic.example",
            password=secrets.token_urlsafe(32),  # nobody signs in as these
            display_name=name,
            role=Role.shipper,
        )
        for i, name in enumerate(SHIPPERS)
    ]

    def book(t: Trip, start: str, end: str, share: float) -> None:
        goods, description = CARGO[t.vehicle.zone]
        i = rng.randrange(len(shippers))
        order = BookingIn(
            trip_id=t.id,
            origin_hub=start,
            destination_hub=end,
            first_mile=SelfDrop(mode="self_drop"),
            last_mile=HubPickup(mode="hub_pickup"),
            size=SizeClass.L,
            quantity=1,
            weight_kg=round(t.vehicle.max_grams * share / 1000),
            volume_m3=round(t.vehicle.max_litres * share * 0.9 / 1000, 2),
            temp_zone=TempZone(t.vehicle.zone),
            goods=goods,
            reservation=Reservation.standard,
            payment_method=rng.choice(["cash", "card", "bank_transfer"]),
            description=f"{description} {uuid.uuid4().hex[:6]}",
            business_name=SHIPPERS[i],
            no_hazardous_goods=True,
        )
        orders.book(s, shippers[i], order, str(uuid.uuid4()), now, None)

    # Only on the run that lays T2: one nearly full truck for the search to refuse.
    nearly_full = next((t for t in trunk if t.route == "T2" and t.direction == "outbound"), None)
    if nearly_full:
        book(nearly_full, "H-HAC", "H-AKI", 0.95)
    for t in trunk:
        if t is nearly_full or t.route == "T3":
            continue
        share = rng.uniform(0.55, 0.75) if t.direction == "outbound" else rng.uniform(0.1, 0.3)
        book(t, t.legs[0].from_hub, t.legs[-1].to_hub, share)

    # Last, so that the bookings above are made against a healthy network.
    # A middle leg: the journey's first and last legs stay open around it.
    for blocked in [t for t in trunk if t.route == "T1" and t.direction == "outbound"][-1:]:
        blocked.legs[1].disrupted = True
    s.flush()


def top_up(s: Session, now: datetime) -> int:
    """Carry each seeded timetable forward to DAYS days ahead. Returns the trips added.

    Declared routes are left alone, and a copy that would double-book a vehicle is skipped.
    """
    until = now.astimezone(JST).date() + timedelta(days=DAYS)
    seeded = {t[0] for t in TRUNKS} | {"T4"} | {"V-" + base.removeprefix("H-") for base, _ in VANS}
    runs: dict[tuple[uuid.UUID, str], dict[date, list[Trip]]] = {}
    for t in s.scalars(select(Trip).where(Trip.route.in_(seeded))):
        if t.vehicle.status == "active":
            day = t.legs[0].departs_at.astimezone(JST).date()
            runs.setdefault((t.vehicle_id, t.route), {}).setdefault(day, []).append(t)

    added = 0
    for (vehicle_id, route), days in runs.items():
        # The Niigata night truck goes one day and comes back the next.
        period = timedelta(days=2 if route == "T4" else 1)
        day = max(days) + timedelta(days=1)
        while day <= until:
            # After a long gap there is no run to copy: take the latest one of the same kind.
            source = day - period
            while source not in days and source > min(days):
                source -= period
            shift = day - source
            for old in days.get(source, []):
                first, last = old.legs[0].departs_at + shift, old.legs[-1].arrives_at + shift
                if network.double_booked(s, vehicle_id, first, last):
                    continue
                new = Trip(route=route, vehicle=old.vehicle, direction=old.direction)
                new.driver_id = old.driver_id
                new.legs = [
                    Leg(
                        position=x.position,
                        from_hub=x.from_hub,
                        to_hub=x.to_hub,
                        departs_at=x.departs_at + shift,
                        arrives_at=x.arrives_at + shift,
                    )
                    for x in old.legs
                ]
                s.add(new)
                days.setdefault(day, []).append(new)
                added += 1
            day += timedelta(days=1)
    s.flush()
    return added


if __name__ == "__main__":
    from app.db.session import SessionLocal

    with SessionLocal.begin() as session:
        seed(session, service.context_for(settings), datetime.now(UTC))
        print(f"{top_up(session, datetime.now(UTC))} trips added to keep {DAYS} days ahead")
        print(
            f"{len(list(session.scalars(select(Vehicle))))} vehicles, "
            f"{len(list(session.scalars(select(Trip))))} trips"
        )
