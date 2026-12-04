"""Route summaries and the recommendation order from the brief.

Miles per risk level
--------------------
Each stretch between two consecutive checkpoints is assigned the **worse** of
its two end checkpoints' risk levels (conservative: if either end is Severe we
count the stretch as Severe). "Average risk" is the distance-weighted mean of
the level scores (Low=0 ... No Travel=4).

Recommendation order
--------------------
1. Fewest No Travel miles (added: the brief's list is silent on No Travel, but a
   route through No Travel conditions must never beat one without them)
2. Fewest Severe miles
3. Fewest High miles
4. Lowest average risk
5. Shortest travel time
Miles are compared to 0.1 mi and average risk to 0.01 so floating-point noise
cannot decide the outcome.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .risk import Risk

MILE_PRECISION = 1
AVG_RISK_PRECISION = 2


@dataclass
class RouteSummary:
    route_id: str
    distance_mi: float
    duration_s: float
    miles_by_risk: dict[Risk, float]
    avg_risk: float
    max_risk: Risk

    @property
    def no_travel_mi(self) -> float:
        return self.miles_by_risk[Risk.NO_TRAVEL]

    @property
    def severe_mi(self) -> float:
        return self.miles_by_risk[Risk.SEVERE]

    @property
    def high_mi(self) -> float:
        return self.miles_by_risk[Risk.HIGH]

    def sort_key(self) -> tuple[float, float, float, float, float]:
        return (
            round(self.no_travel_mi, MILE_PRECISION),
            round(self.severe_mi, MILE_PRECISION),
            round(self.high_mi, MILE_PRECISION),
            round(self.avg_risk, AVG_RISK_PRECISION),
            self.duration_s,
        )


def summarize_route(
    route_id: str,
    checkpoint_miles: list[float],
    checkpoint_risks: list[Risk],
    duration_s: float,
) -> RouteSummary:
    if len(checkpoint_miles) != len(checkpoint_risks) or len(checkpoint_miles) < 2:
        raise ValueError("need matching mile/risk lists with at least two checkpoints")

    miles_by_risk = {level: 0.0 for level in Risk}
    weighted = 0.0
    for (m0, r0), (m1, r1) in zip(
        zip(checkpoint_miles, checkpoint_risks),
        zip(checkpoint_miles[1:], checkpoint_risks[1:]),
    ):
        stretch = m1 - m0
        level = max(r0, r1)
        miles_by_risk[level] += stretch
        weighted += stretch * int(level)

    distance = checkpoint_miles[-1] - checkpoint_miles[0]
    return RouteSummary(
        route_id=route_id,
        distance_mi=distance,
        duration_s=duration_s,
        miles_by_risk=miles_by_risk,
        avg_risk=weighted / distance if distance else float(max(checkpoint_risks)),
        max_risk=max(checkpoint_risks),
    )


@dataclass
class Ranking:
    order: list[RouteSummary]  # best first
    reasons: dict[str, str] = field(default_factory=dict)  # route_id -> explanation
    # How the pick trades time for safety when it is not also the fastest route.
    tradeoff: str | None = None

    @property
    def recommended(self) -> RouteSummary:
        return self.order[0]


_CRITERIA = (
    ("no_travel_mi", "No Travel miles"),
    ("severe_mi", "Severe miles"),
    ("high_mi", "High-risk miles"),
    ("avg_risk", "average risk"),
    ("duration_s", "travel time"),
)


def _deciding_criterion(a: RouteSummary, b: RouteSummary) -> int | None:
    """Index of the first criterion where a and b differ (None if tied)."""
    for i, (x, y) in enumerate(zip(a.sort_key(), b.sort_key())):
        if x != y:
            return i
    return None


def _fmt(attr: str, value: float) -> str:
    if attr == "duration_s":
        minutes = round(value / 60)
        return f"{minutes // 60}h {minutes % 60:02d}m" if minutes >= 60 else f"{minutes}m"
    if attr == "avg_risk":
        return f"{value:.2f}"
    if round(value, MILE_PRECISION) == 0:
        return "0 mi"
    return f"{value:.0f} mi" if value >= 10 else f"{value:.1f} mi"


def _why_best(best: RouteSummary, other: RouteSummary, other_name: str) -> str:
    """Plain-language reason the best route beats ``other`` (its closest rival)."""
    i = _deciding_criterion(best, other)
    if i is None:
        return f"Tied with {other_name} on every criterion."
    attr = _CRITERIA[i][0]
    b, o = _fmt(attr, getattr(best, attr)), _fmt(attr, getattr(other, attr))
    if attr == "no_travel_mi":
        return f"Least distance in No Travel conditions: {b} vs {o} on {other_name}."
    if attr == "severe_mi":
        return f"Fewest Severe miles: {b} vs {o} on {other_name}."
    if attr == "high_mi":
        return f"Same Severe mileage as {other_name}, and fewer High-risk miles: {b} vs {o}."
    if attr == "avg_risk":
        return f"Same Severe and High mileage as {other_name}, and lower average risk: {b} vs {o}."
    return f"Weather risk is equal to {other_name}, so the faster route wins: {b} vs {o}."


def _why_not(other: RouteSummary, best: RouteSummary, best_name: str) -> str:
    """Plain-language reason ``other`` ranks below the recommended route."""
    i = _deciding_criterion(best, other)
    if i is None:
        return f"Tied with {best_name}."
    attr = _CRITERIA[i][0]
    o, b = _fmt(attr, getattr(other, attr)), _fmt(attr, getattr(best, attr))
    return {
        "no_travel_mi": f"Crosses {o} of No Travel conditions ({best_name}: {b}).",
        "severe_mi": f"More Severe miles: {o} vs {b} on {best_name}.",
        "high_mi": f"More High-risk miles: {o} vs {b} on {best_name}.",
        "avg_risk": f"Higher average risk: {o} vs {b} on {best_name}.",
        "duration_s": f"Same weather risk, but slower: {o} vs {b} on {best_name}.",
    }[attr]


def _tradeoff(best: RouteSummary, fastest: RouteSummary, names: dict[str, str]) -> str | None:
    """When safety wins over speed, say what the extra time buys."""
    extra_s = best.duration_s - fastest.duration_s
    if best is fastest or extra_s < 60:
        return None
    i = _deciding_criterion(best, fastest)
    if i is None or _CRITERIA[i][0] == "duration_s":
        return None
    attr, label = _CRITERIA[i]
    saved = getattr(fastest, attr) - getattr(best, attr)
    gain = f"{_fmt(attr, saved)} fewer {label}" if attr != "avg_risk" else f"{saved:.2f} lower average risk"
    return f"{_fmt('duration_s', extra_s)} slower than {names[fastest.route_id]}, for {gain}."


def rank_routes(summaries: list[RouteSummary], names: dict[str, str] | None = None) -> Ranking:
    if not summaries:
        raise ValueError("no routes to rank")
    names = names or {s.route_id: s.route_id for s in summaries}
    order = sorted(summaries, key=RouteSummary.sort_key)
    best = order[0]
    best_name = names[best.route_id]

    reasons = {
        best.route_id: _why_best(best, order[1], names[order[1].route_id]) if len(order) > 1 else "Only route available."
    }
    for other in order[1:]:
        reasons[other.route_id] = _why_not(other, best, best_name)

    fastest = min(summaries, key=lambda s: s.duration_s)
    return Ranking(order=order, reasons=reasons, tradeoff=_tradeoff(best, fastest, names))
