"""Place checkpoints every N miles along a route and estimate when the truck gets there.

ETAs come from the routing engine's per-segment travel times (Mapbox
``annotations=duration``), so a checkpoint after a slow mountain section gets
a later ETA than straight-line distance would suggest. Without per-segment
times we fall back to a constant average speed.
"""

from __future__ import annotations

from bisect import bisect_left
from dataclasses import dataclass
from itertools import accumulate

from .geo import LonLat, haversine_mi, lerp, lerp_point


@dataclass(frozen=True)
class Checkpoint:
    index: int
    mile: float  # distance from origin along the route
    position: LonLat
    offset_s: float  # seconds after departure


def place_checkpoints(
    coords: list[LonLat],
    interval_mi: float,
    total_duration_s: float,
    segment_durations_s: list[float] | None = None,
) -> list[Checkpoint]:
    """Checkpoints at mile 0, interval, 2*interval, ... and at the destination."""
    if len(coords) < 2:
        raise ValueError("a route needs at least two coordinates")
    if interval_mi <= 0:
        raise ValueError("interval must be positive")

    seg_mi = [haversine_mi(a, b) for a, b in zip(coords, coords[1:])]
    total_mi = sum(seg_mi)
    cum_mi = [0.0, *accumulate(seg_mi)]

    if segment_durations_s and len(segment_durations_s) == len(seg_mi):
        # Scale so the parts add up exactly to the route's reported duration.
        raw_total = sum(segment_durations_s) or 1.0
        scale = total_duration_s / raw_total
        cum_s = [0.0, *accumulate(d * scale for d in segment_durations_s)]
    else:
        cum_s = [total_duration_s * (m / total_mi if total_mi else 0.0) for m in cum_mi]

    targets: list[float] = []
    m = 0.0
    while m < total_mi:
        targets.append(m)
        m += interval_mi
    # Always finish at the destination, but skip a stub closer than 15% of the interval.
    if targets and total_mi - targets[-1] < interval_mi * 0.15 and len(targets) > 1:
        targets.pop()
    targets.append(total_mi)

    checkpoints: list[Checkpoint] = []
    for i, target in enumerate(targets):
        j = bisect_left(cum_mi, target)
        if j == 0:
            pos, t = coords[0], 0.0
        elif j >= len(cum_mi):
            pos, t = coords[-1], cum_s[-1]
        else:
            span = cum_mi[j] - cum_mi[j - 1]
            frac = 0.0 if span == 0 else (target - cum_mi[j - 1]) / span
            pos = lerp_point(coords[j - 1], coords[j], frac)
            t = lerp(cum_s[j - 1], cum_s[j], frac)
        checkpoints.append(Checkpoint(index=i, mile=target, position=pos, offset_s=t))
    return checkpoints
