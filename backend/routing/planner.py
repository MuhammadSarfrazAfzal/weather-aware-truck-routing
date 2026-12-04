"""Turn a trip request into ranked, weather-scored route options and a corridor heatmap."""

from __future__ import annotations

import math
from bisect import bisect_left
from dataclasses import dataclass
from datetime import datetime, timedelta
from itertools import accumulate

from .domain.checkpoints import Checkpoint, place_checkpoints
from .domain.geo import LonLat, distance_to_polyline_mi, downsample_by_distance, haversine_mi, lerp_point
from .domain.ranking import rank_routes, summarize_route
from .domain.risk import Risk, assess
from .services import mapbox, weather

ROUTE_NAMES = ("Route A", "Route B", "Route C")
DISPLAY_STEP_MI = 0.25  # geometry resolution sent to the browser
CORRIDOR_STEP_MI = 10  # resolution of the corridor lines used for the heatmap
HEATMAP_HOURS = 49  # 0..48 inclusive
HEATMAP_TARGET_POINTS = 350
HEATMAP_MAX_POINTS = 450


@dataclass
class TripRequest:
    origin: mapbox.Place
    destination: mapbox.Place
    departure: datetime
    load_lb: float
    interval_mi: float


def _r(x: float, nd: int = 5) -> float:
    return round(x, nd)


def _line(coords: list[LonLat]) -> list[list[float]]:
    return [[_r(lon), _r(lat)] for lon, lat in coords]


def _split_at_miles(coords: list[LonLat], miles: list[float]) -> list[list[LonLat]]:
    """Cut a polyline into pieces between consecutive mile marks."""
    seg = [haversine_mi(a, b) for a, b in zip(coords, coords[1:])]
    cum = [0.0, *accumulate(seg)]
    scale = (miles[-1] / cum[-1]) if cum[-1] else 1.0  # align with checkpoint miles

    def point_at(m: float) -> tuple[LonLat, int]:
        target = m / scale
        j = bisect_left(cum, target)
        if j <= 0:
            return coords[0], 0
        if j >= len(cum):
            return coords[-1], len(coords) - 1
        span = cum[j] - cum[j - 1]
        t = 0.0 if span == 0 else (target - cum[j - 1]) / span
        return lerp_point(coords[j - 1], coords[j], t), j

    pieces = []
    for m0, m1 in zip(miles, miles[1:]):
        p0, j0 = point_at(m0)
        p1, j1 = point_at(m1)
        pieces.append([p0, *coords[j0:j1], p1])
    return pieces


def _checkpoint_payload(cp: Checkpoint, departure: datetime, sample: weather.WeatherSample, load_lb: float):
    a = assess(sample.wind_mph, sample.rain_in_hr, sample.snow_in_hr, load_lb)
    payload = {
        "index": cp.index,
        "mile": round(cp.mile, 1),
        "lon": _r(cp.position[0]),
        "lat": _r(cp.position[1]),
        "eta": (departure + timedelta(seconds=cp.offset_s)).isoformat(),
        "hours_from_departure": round(cp.offset_s / 3600, 2),
        "weather": {
            "wind_mph": round(sample.wind_mph, 1),
            "gust_mph": round(sample.gust_mph, 1),
            "rain_in_hr": round(sample.rain_in_hr, 3),
            "snow_in_hr": round(sample.snow_in_hr, 3),
            "temp_f": round(sample.temp_f, 1),
        },
        "risk": int(a.risk),
        "risk_label": a.risk.label,
        "factors": {"wind": int(a.wind), "rain": int(a.rain), "snow": int(a.snow)},
        "drivers": a.drivers,
        "load_adjusted": a.load_adjusted,
    }
    return payload, a.risk


def plan_trip(req: TripRequest) -> dict:
    raw_routes, notes = mapbox.get_routes(req.origin.position, req.destination.position)

    all_cps = [
        place_checkpoints(r.coords, req.interval_mi, r.duration_s, r.segment_durations_s)
        for r in raw_routes
    ]
    # One weather request for every checkpoint on every route.
    flat_points = [cp.position for cps in all_cps for cp in cps]
    longest_s = max(r.duration_s for r in raw_routes)
    hours = math.ceil((req.departure - weather.floor_hour(req.departure)).total_seconds() / 3600 + longest_s / 3600) + 2
    series = weather.fetch_hourly(flat_points, req.departure, hours)

    routes_out = []
    summaries = []
    names: dict[str, str] = {}
    k = 0
    for idx, (raw, cps) in enumerate(zip(raw_routes, all_cps)):
        route_id = "abc"[idx]
        names[route_id] = ROUTE_NAMES[idx]
        cp_payloads, risks = [], []
        for cp in cps:
            eta = req.departure + timedelta(seconds=cp.offset_s)
            payload, risk = _checkpoint_payload(cp, req.departure, weather.sample_at(series[k], eta), req.load_lb)
            k += 1
            cp_payloads.append(payload)
            risks.append(risk)

        miles = [cp.mile for cp in cps]
        summary = summarize_route(route_id, miles, risks, raw.duration_s)
        summaries.append(summary)

        display = downsample_by_distance(raw.coords, DISPLAY_STEP_MI)
        segments = [
            {"risk": int(max(r0, r1)), "coordinates": _line(piece)}
            for piece, r0, r1 in zip(_split_at_miles(display, miles), risks, risks[1:])
        ]
        routes_out.append(
            {
                "id": route_id,
                "name": ROUTE_NAMES[idx],
                "via": raw.via,
                "generated": raw.forced,
                "distance_mi": round(raw.distance_mi, 1),
                "duration_s": round(raw.duration_s),
                "arrival": (req.departure + timedelta(seconds=raw.duration_s)).isoformat(),
                "geometry": _line(display),
                "segments": segments,
                "checkpoints": cp_payloads,
                "summary": {
                    "miles_by_risk": {lvl.key: round(summary.miles_by_risk[lvl], 1) for lvl in Risk},
                    "avg_risk": round(summary.avg_risk, 2),
                    "max_risk": int(summary.max_risk),
                    "max_risk_label": summary.max_risk.label,
                },
            }
        )

    ranking = rank_routes(summaries, names)
    rank_of = {s.route_id: i + 1 for i, s in enumerate(ranking.order)}
    for r in routes_out:
        r["rank"] = rank_of[r["id"]]
        r["recommended"] = r["rank"] == 1
        r["reason"] = ranking.reasons[r["id"]]

    best = ranking.recommended
    if best.no_travel_mi > 0:
        notes.append(
            "Every route crosses No Travel conditions at the planned time. "
            "Consider delaying departure; use the forecast slider to find a weather window."
        )

    return {
        "origin": {"label": req.origin.label, "lon": req.origin.position[0], "lat": req.origin.position[1]},
        "destination": {
            "label": req.destination.label,
            "lon": req.destination.position[0],
            "lat": req.destination.position[1],
        },
        "departure": req.departure.isoformat(),
        "load_lb": req.load_lb,
        "interval_mi": req.interval_mi,
        "recommended_route_id": best.route_id,
        "tradeoff": ranking.tradeoff,
        "routes": sorted(routes_out, key=lambda r: r["rank"]),
        "corridor": [_line(downsample_by_distance(r.coords, CORRIDOR_STEP_MI)) for r in raw_routes],
        "notes": notes,
    }


@dataclass
class HeatGrid:
    """A regular lat/lon lattice, kept only where it lies inside the corridor."""

    lat0: float
    lon0: float
    dlat: float
    dlon: float
    rows: int
    cols: int
    spacing_mi: float
    cells: list[tuple[int, int, LonLat]]  # (row, col, position)


def _enclosed_holes(inside: set[tuple[int, int]], rows: int, cols: int) -> set[tuple[int, int]]:
    """Cells outside the corridor but fully surrounded by it (the gaps between
    diverging routes). Flood-fill the outside from the lattice edge; whatever the
    fill cannot reach is a hole."""
    outside: set[tuple[int, int]] = set()
    stack = [(i, j) for i in range(rows) for j in (0, cols - 1)] + [(i, j) for j in range(cols) for i in (0, rows - 1)]
    while stack:
        c = stack.pop()
        if c in outside or c in inside or not (0 <= c[0] < rows and 0 <= c[1] < cols):
            continue
        outside.add(c)
        i, j = c
        stack += [(i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)]
    return {(i, j) for i in range(rows) for j in range(cols)} - inside - outside


def _heatmap_grid(lines: list[list[LonLat]]) -> HeatGrid:
    """Grid points within the corridor around the route lines."""
    pts = [p for line in lines for p in line]
    min_lon, max_lon = min(p[0] for p in pts), max(p[0] for p in pts)
    min_lat, max_lat = min(p[1] for p in pts), max(p[1] for p in pts)
    length_mi = max(sum(haversine_mi(a, b) for a, b in zip(l, l[1:])) for l in lines)
    half_width = max(25.0, min(60.0, length_mi * 0.08))

    # Pick a spacing so the corridor holds roughly HEATMAP_TARGET_POINTS points.
    area = len(lines) * length_mi * 2 * half_width * 0.7  # routes overlap a lot
    spacing = max(4.0, math.sqrt(area / HEATMAP_TARGET_POINTS))
    mid_lat = (min_lat + max_lat) / 2
    lon_scale = 69.0 * max(0.2, math.cos(math.radians(mid_lat)))
    pad_lat, pad_lon = half_width / 69.0, half_width / lon_scale

    while True:
        dlat, dlon = spacing / 69.0, spacing / lon_scale
        lat0, lon0 = min_lat - pad_lat, min_lon - pad_lon
        rows = int((max_lat + pad_lat - lat0) / dlat) + 1
        cols = int((max_lon + pad_lon - lon0) / dlon) + 1
        inside = {
            (i, j)
            for i in range(rows)
            for j in range(cols)
            if any(distance_to_polyline_mi((lon0 + j * dlon, lat0 + i * dlat), line) <= half_width for line in lines)
        }
        inside |= _enclosed_holes(inside, rows, cols)
        cells = [(i, j, (lon0 + j * dlon, lat0 + i * dlat)) for i, j in sorted(inside)]
        # Too many points for one forecast request budget: widen the lattice
        # rather than dropping points, so the field has no holes.
        if len(cells) <= HEATMAP_MAX_POINTS:
            return HeatGrid(lat0, lon0, dlat, dlon, rows, cols, spacing, cells)
        spacing *= math.sqrt(len(cells) / HEATMAP_MAX_POINTS) * 1.02


def corridor_heatmap(lines: list[list[LonLat]], departure: datetime, load_lb: float) -> dict:
    """Hourly weather + risk on a grid around the routes, hours 0..48 after departure."""
    start = weather.floor_hour(departure)
    grid = _heatmap_grid(lines)
    series = weather.fetch_hourly([p for _, _, p in grid.cells], start, HEATMAP_HOURS)

    points = []
    for (i, j, p), s in zip(grid.cells, series):
        n = min(HEATMAP_HOURS, len(s))
        risk = [int(assess(s.wind_mph[h], s.rain_in[h], s.snow_in[h], load_lb).risk) for h in range(n)]
        points.append(
            {
                "row": i,
                "col": j,
                "lon": _r(p[0], 4),
                "lat": _r(p[1], 4),
                "risk": risk,
                "wind": [round(v) for v in s.wind_mph[:n]],
                "rain": [round(v, 2) for v in s.rain_in[:n]],
                "snow": [round(v, 2) for v in s.snow_in[:n]],
            }
        )
    return {
        "start": start.isoformat(),
        "hours": HEATMAP_HOURS,
        "spacing_mi": round(grid.spacing_mi, 2),
        # Lattice geometry, so the client can draw the field as a smooth image.
        "grid": {
            "lat0": _r(grid.lat0, 6),
            "lon0": _r(grid.lon0, 6),
            "dlat": _r(grid.dlat, 6),
            "dlon": _r(grid.dlon, 6),
            "rows": grid.rows,
            "cols": grid.cols,
        },
        "points": points,
    }
