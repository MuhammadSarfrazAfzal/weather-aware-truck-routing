"""Mapbox geocoding and directions.

Mapbox's ``alternatives=true`` returns at most 3 routes and often fewer (2 on
many long-haul trips). When that happens we ask for routes forced through a
"via" point offset to either side of the main route's midpoint, and keep
candidates that are genuinely different (little overlap with routes we
already have) and not absurdly long.
"""

from __future__ import annotations

import hashlib
import logging
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import requests
from django.conf import settings
from django.core.cache import cache

from ..domain.geo import (
    METERS_PER_MILE,
    LonLat,
    bearing_deg,
    distance_to_polyline_mi,
    downsample_by_distance,
    haversine_mi,
    offset_point,
)
from .errors import ServiceError
from .http import describe, session

log = logging.getLogger(__name__)

GEOCODE_URL = "https://api.mapbox.com/search/geocode/v6/forward"
DIRECTIONS_URL = "https://api.mapbox.com/directions/v5/mapbox/driving/{coords}"
TIMEOUT_S = 15

TARGET_ROUTES = 3
MAX_DETOUR_RATIO = 1.75  # reject a forced alternative >75% slower than the fastest route
MAX_OVERLAP = 0.8  # reject a forced alternative sharing >80% of its length with another


@dataclass
class Place:
    label: str
    position: LonLat


@dataclass
class RawRoute:
    coords: list[LonLat]
    segment_durations_s: list[float] | None
    distance_mi: float
    duration_s: float
    via: str  # main roads, e.g. "I-35, I-70"
    forced: bool = False  # True when generated through a via point


def _token() -> str:
    if not settings.MAPBOX_TOKEN:
        raise ServiceError("Server is missing MAPBOX_TOKEN.", status=500)
    return settings.MAPBOX_TOKEN


def _get(url: str, params: dict) -> dict:
    try:
        resp = session.get(url, params={**params, "access_token": _token()}, timeout=TIMEOUT_S)
    except requests.RequestException as exc:
        log.warning("Mapbox request failed: %s", describe(exc))
        raise ServiceError("Could not reach the routing service. Please try again.", 502) from exc
    if resp.status_code in (401, 403):
        raise ServiceError("Routing service rejected our access token.", 502)
    if resp.status_code == 429:
        raise ServiceError("Routing service rate limit reached; try again in a minute.", 503)
    try:
        data = resp.json()  # geocoding replies as application/vnd.geo+json
    except ValueError:
        data = {}
    if resp.status_code >= 400 and resp.status_code != 422:
        raise ServiceError(data.get("message") or "Routing service error.", 502)
    return data


def geocode(query: str) -> Place:
    query = query.strip()
    cache_key = "geo:" + hashlib.sha1(query.lower().encode()).hexdigest()
    if cached := cache.get(cache_key):
        return cached
    data = _get(GEOCODE_URL, {"q": query, "limit": 1, "language": "en", "types": "place,locality,postcode,address,region,country"})
    features = data.get("features") or []
    if not features:
        raise ServiceError(f'Could not find a location for "{query}".')
    feat = features[0]
    lon, lat = feat["geometry"]["coordinates"]
    props = feat.get("properties", {})
    place = Place(label=props.get("full_address") or props.get("name") or query, position=(lon, lat))
    cache.set(cache_key, place, 24 * 3600)
    return place


def _via_label(route: dict) -> str:
    summaries = [leg.get("summary", "") for leg in route.get("legs", [])]
    roads: list[str] = []
    for s in summaries:
        for road in s.split(","):
            road = road.strip()
            if road and road not in roads:
                roads.append(road)
    return ", ".join(roads[:3])


def _parse_route(route: dict, forced: bool = False) -> RawRoute:
    coords = [tuple(c) for c in route["geometry"]["coordinates"]]
    durations: list[float] = []
    for leg in route.get("legs", []):
        durations.extend(leg.get("annotation", {}).get("duration", []))
    return RawRoute(
        coords=coords,
        segment_durations_s=durations if len(durations) == len(coords) - 1 else None,
        distance_mi=route["distance"] / METERS_PER_MILE,
        duration_s=route["duration"],
        via=_via_label(route),
        forced=forced,
    )


def _directions(points: list[LonLat], alternatives: bool) -> list[RawRoute]:
    coord_str = ";".join(f"{lon:.6f},{lat:.6f}" for lon, lat in points)
    params = {
        "alternatives": "true" if alternatives else "false",
        "geometries": "geojson",
        "overview": "full",
        "annotations": "duration",
        "steps": "false",
    }
    if len(points) > 2:
        # Treat intermediate points as pass-through so the route stays one leg.
        params["waypoints"] = f"0;{len(points) - 1}"
    data = _get(DIRECTIONS_URL.format(coords=coord_str), params)
    if data.get("code") != "Ok":
        if data.get("code") == "NoRoute":
            raise ServiceError("No drivable route found between these locations.")
        raise ServiceError(data.get("message") or "Routing failed.", 502)
    return [_parse_route(r, forced=len(points) > 2) for r in data.get("routes", [])]


def _overlap_fraction(candidate: RawRoute, existing: RawRoute) -> float:
    """Share of the candidate's length that lies within ~1 mile of an existing route."""
    sample = downsample_by_distance(candidate.coords, 5)
    ref = downsample_by_distance(existing.coords, 1)
    near = sum(1 for p in sample if distance_to_polyline_mi(p, ref) < 1.0)
    return near / len(sample)


def _forced_alternatives(primary: RawRoute, origin: LonLat, dest: LonLat) -> list[RawRoute]:
    """Routes forced through via points beside the main route.

    Tries both sides, at 1/3, 1/2 and 2/3 of the way, at a near and a far
    offset: a single point often snaps back onto the main road (e.g. on short
    trips with a parallel highway), so a small spread of points finds real
    alternatives far more reliably.
    """
    straight = haversine_mi(origin, dest)
    heading = bearing_deg(origin, dest)
    n = len(primary.coords)
    vias = [
        offset_point(primary.coords[int(n * frac)], heading + side, min(150.0, max(8.0, straight * ratio)))
        for frac in (0.5, 1 / 3, 2 / 3)
        for ratio in (0.12, 0.25)
        for side in (90, -90)
    ]
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(lambda v: _safe_directions([origin, v, dest]), vias))
    return [r[0] for r in results if r]


def _safe_directions(points: list[LonLat]) -> list[RawRoute]:
    try:
        return _directions(points, alternatives=False)
    except ServiceError as exc:
        log.info("Forced alternative failed: %s", exc.message)
        return []


def get_routes(origin: LonLat, dest: LonLat) -> tuple[list[RawRoute], list[str]]:
    """Up to three distinct routes, fastest Mapbox route first, plus notes for the user."""
    cache_key = f"routes:{origin[0]:.4f},{origin[1]:.4f}:{dest[0]:.4f},{dest[1]:.4f}"
    if cached := cache.get(cache_key):
        return cached

    routes = _directions([origin, dest], alternatives=True)[:TARGET_ROUTES]
    notes: list[str] = []
    if not routes:
        raise ServiceError("No drivable route found between these locations.")

    if len(routes) < TARGET_ROUTES:
        fastest = min(r.duration_s for r in routes)
        candidates = sorted(_forced_alternatives(routes[0], origin, dest), key=lambda r: r.duration_s)
        for cand in candidates:
            if len(routes) >= TARGET_ROUTES:
                break
            if cand.duration_s > fastest * MAX_DETOUR_RATIO:
                continue
            if any(_overlap_fraction(cand, r) > MAX_OVERLAP for r in routes):
                continue
            routes.append(cand)
        added = sum(r.forced for r in routes)
        if added:
            notes.append(
                f"The routing API returned {len(routes) - added} route(s); "
                f"{added} more generated by routing through a point to the side of the main route."
            )
        if len(routes) < TARGET_ROUTES:
            notes.append(
                f"Only {len(routes)} distinct reasonable route(s) exist for this trip."
            )

    cache.set(cache_key, (routes, notes), 30 * 60)
    return routes, notes
