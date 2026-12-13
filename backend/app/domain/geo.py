from math import asin, cos, radians, sin, sqrt

# Road km between consecutive stops of the seed network, fetched once on 2026-12-13 from the
# OSRM demo server. Data © OpenStreetMap contributors (ODbL).
# shortcut: seed stops only; a new or moved hub needs a new figure, else the straight line is used.
ROAD_KM = {
    ("H-AKI", "H-HAC"): 14.5,
    ("H-AKI", "P-HIN"): 8.0,
    ("H-HAC", "H-AKI"): 14.5,
    ("H-HAC", "H-OTA"): 54.2,
    ("H-HAC", "S-TAKA"): 4.8,
    ("H-KOT", "H-TAC"): 45.7,
    ("H-KOT", "S-TOYO"): 4.5,
    ("H-OKU", "H-OME"): 21.8,
    ("H-OKU", "S-KORI"): 6.9,
    ("H-OME", "H-OKU"): 22.3,
    ("H-OME", "H-TAC"): 20.5,
    ("H-OME", "S-SAWA"): 10.8,
    ("H-OTA", "H-HAC"): 53.4,
    ("H-TAC", "H-KOT"): 45.8,
    ("H-TAC", "H-OME"): 20.3,
    ("P-HIN", "S-KAZU"): 13.1,
    ("S-KABE", "H-OME"): 1.0,
    ("S-KAMI", "H-AKI"): 10.6,
    ("S-KAZU", "S-KAMI"): 14.7,
    ("S-KIBA", "H-KOT"): 4.4,
    ("S-KORI", "S-OGOU"): 11.5,
    ("S-MINA", "H-HAC"): 11.9,
    ("S-MITA", "S-KABE"): 12.1,
    ("S-MONZ", "S-KIBA"): 1.1,
    ("S-NIPP", "H-OKU"): 6.8,
    ("S-OGOU", "S-NIPP"): 12.5,
    ("S-SAWA", "S-MITA"): 1.4,
    ("S-TAKA", "S-MINA"): 13.0,
    ("S-TOYO", "S-MONZ"): 3.1,
}


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance."""
    a = (
        sin(radians(lat2 - lat1) / 2) ** 2
        + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ** 2
    )
    return 2 * 6371 * asin(sqrt(a))


def leg_km(start: str, end: str, a: tuple[float, float], b: tuple[float, float]) -> float:
    """Road distance where the pair of hub codes is known, straight-line otherwise."""
    road = ROAD_KM.get((start, end))
    return distance_km(*a, *b) if road is None else road
