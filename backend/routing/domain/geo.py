"""Small geometry helpers. Coordinates are (lon, lat) tuples, as in GeoJSON."""

from __future__ import annotations

import math

EARTH_RADIUS_MI = 3958.7613
METERS_PER_MILE = 1609.344

LonLat = tuple[float, float]


def haversine_mi(a: LonLat, b: LonLat) -> float:
    lon1, lat1 = map(math.radians, a)
    lon2, lat2 = map(math.radians, b)
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * EARTH_RADIUS_MI * math.asin(math.sqrt(min(1.0, h)))


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_point(a: LonLat, b: LonLat, t: float) -> LonLat:
    return (lerp(a[0], b[0], t), lerp(a[1], b[1], t))


def offset_point(origin: LonLat, bearing_deg: float, distance_mi: float) -> LonLat:
    """Point reached by travelling distance_mi from origin along a bearing."""
    lon1, lat1 = map(math.radians, origin)
    brg = math.radians(bearing_deg)
    d = distance_mi / EARTH_RADIUS_MI
    lat2 = math.asin(math.sin(lat1) * math.cos(d) + math.cos(lat1) * math.sin(d) * math.cos(brg))
    lon2 = lon1 + math.atan2(
        math.sin(brg) * math.sin(d) * math.cos(lat1),
        math.cos(d) - math.sin(lat1) * math.sin(lat2),
    )
    return (math.degrees(lon2), math.degrees(lat2))


def bearing_deg(a: LonLat, b: LonLat) -> float:
    lon1, lat1 = map(math.radians, a)
    lon2, lat2 = map(math.radians, b)
    dlon = lon2 - lon1
    x = math.sin(dlon) * math.cos(lat2)
    y = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dlon)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def _project(p: LonLat, ref_lat_cos: float) -> tuple[float, float]:
    """Equirectangular projection to miles; accurate enough for corridor tests."""
    return (
        math.radians(p[0]) * EARTH_RADIUS_MI * ref_lat_cos,
        math.radians(p[1]) * EARTH_RADIUS_MI,
    )


def distance_to_polyline_mi(point: LonLat, line: list[LonLat]) -> float:
    """Approximate shortest distance (miles) from a point to a polyline."""
    if not line:
        return math.inf
    cos_lat = math.cos(math.radians(point[1]))
    px, py = _project(point, cos_lat)
    best = math.inf
    prev = _project(line[0], cos_lat)
    if len(line) == 1:
        return math.hypot(px - prev[0], py - prev[1])
    for raw in line[1:]:
        cur = _project(raw, cos_lat)
        ax, ay = prev
        bx, by = cur
        dx, dy = bx - ax, by - ay
        seg2 = dx * dx + dy * dy
        t = 0.0 if seg2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / seg2))
        d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
        if d < best:
            best = d
        prev = cur
    return best


def downsample_by_distance(line: list[LonLat], step_mi: float) -> list[LonLat]:
    """Keep roughly one vertex per step_mi (always keeps both ends)."""
    if len(line) <= 2:
        return list(line)
    out = [line[0]]
    acc = 0.0
    for a, b in zip(line, line[1:]):
        acc += haversine_mi(a, b)
        if acc >= step_mi:
            out.append(b)
            acc = 0.0
    if out[-1] != line[-1]:
        out.append(line[-1])
    return out
