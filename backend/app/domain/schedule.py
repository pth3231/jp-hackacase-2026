"""Turns a list of stops and a start time into timed legs."""

from datetime import datetime, timedelta
from itertools import pairwise

from app.domain.geo import leg_km

DWELL = timedelta(minutes=10)
# shortcut: two average speeds, not traffic data; a leg over 100 km is taken to be expressway.
ROAD_KMH, TRUNK_KMH, TRUNK_KM = 30, 60, 100

Stop = tuple[str, tuple[float, float]]  # hub code, (lat, lng)


def plan(stops: list[Stop], start: datetime) -> list[tuple[datetime, datetime]]:
    """(departs, arrives) for each leg between consecutive stops."""
    times: list[tuple[datetime, datetime]] = []
    at = start
    for (a, a_at), (b, b_at) in pairwise(stops):
        km = leg_km(a, b, a_at, b_at)
        speed = TRUNK_KMH if km > TRUNK_KM else ROAD_KMH
        arrives = at + timedelta(minutes=max(1, round(km / speed * 60)))
        times.append((at, arrives))
        at = arrives + DWELL
    return times
