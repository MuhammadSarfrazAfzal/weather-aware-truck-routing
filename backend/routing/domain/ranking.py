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

_SUPERLATIVE = {
    "no_travel_mi": "fewest",
    "severe_mi": "fewest",
    "high_mi": "fewest",
    "avg_risk": "lowest",
    "duration_s": "shortest",
}


def _deciding_criterion(a: RouteSummary, b: RouteSummary) -> int | None:
    """Index of the first criterion where a and b differ (None if tied)."""
    for i, (x, y) in enumerate(zip(a.sort_key(), b.sort_key())):
        if x != y:
            return i
    return None


def _fmt(attr: str, value: float) -> str:
    if attr == "duration_s":
        minutes = round(value / 60)
        return f"{minutes // 60}h {minutes % 60:02d}m"
    if attr == "avg_risk":
        return f"{value:.2f}"
    return f"{value:.0f} mi" if value >= 10 else f"{value:.1f} mi"


def rank_routes(summaries: list[RouteSummary], names: dict[str, str] | None = None) -> Ranking:
    if not summaries:
        raise ValueError("no routes to rank")
    names = names or {s.route_id: s.route_id for s in summaries}
    order = sorted(summaries, key=RouteSummary.sort_key)
    best = order[0]
    reasons: dict[str, str] = {}

    if len(order) == 1:
        reasons[best.route_id] = "Only route available."
    else:
        runner_up = order[1]
        i = _deciding_criterion(best, runner_up)
        if i is None:
            reasons[best.route_id] = "Tied with the alternatives on every criterion."
        else:
            attr, label = _CRITERIA[i]
            ties = [tied_label for _, tied_label in _CRITERIA[:i]]
            prefix = f"Tied on {', '.join(ties)}; " if ties else ""
            text = (
                f"{prefix}{_SUPERLATIVE[attr]} {label}: {_fmt(attr, getattr(best, attr))} "
                f"vs {_fmt(attr, getattr(runner_up, attr))} on {names[runner_up.route_id]}."
            )
            reasons[best.route_id] = text[0].upper() + text[1:]

    for other in order[1:]:
        i = _deciding_criterion(best, other)
        if i is None:
            reasons[other.route_id] = f"Tied with {names[best.route_id]}."
            continue
        attr, label = _CRITERIA[i]
        reasons[other.route_id] = (
            f"{label[0].upper()}{label[1:]}: {_fmt(attr, getattr(other, attr))} "
            f"vs {_fmt(attr, getattr(best, attr))} on {names[best.route_id]}."
        )

    return Ranking(order=order, reasons=reasons)
