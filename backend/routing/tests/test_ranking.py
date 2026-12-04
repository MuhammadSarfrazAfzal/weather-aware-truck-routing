from routing.domain.ranking import rank_routes, summarize_route
from routing.domain.risk import Risk

L, M, H, S, N = Risk.LOW, Risk.MODERATE, Risk.HIGH, Risk.SEVERE, Risk.NO_TRAVEL


def route(rid, risks, duration_h=10.0, step=10.0):
    miles = [i * step for i in range(len(risks))]
    return summarize_route(rid, miles, risks, duration_h * 3600)


def test_stretch_takes_worse_endpoint():
    s = route("a", [L, S, L])  # two 10-mi stretches, both touch the Severe checkpoint
    assert s.severe_mi == 20
    assert s.miles_by_risk[L] == 0
    assert s.avg_risk == 3.0


def test_average_is_distance_weighted():
    s = summarize_route("a", [0, 10, 40], [L, L, M], 3600)
    # stretch 0-10 Low (0), stretch 10-40 Moderate (1): (0*10 + 1*30) / 40
    assert s.avg_risk == 0.75


def test_fewest_severe_miles_beats_faster_route():
    slow_safe = route("a", [L, H, H, L], duration_h=12)
    fast_severe = route("b", [L, S, L, L], duration_h=8)
    r = rank_routes([fast_severe, slow_safe])
    assert r.recommended.route_id == "a"
    assert "Severe" in r.reasons["a"]


def test_high_miles_break_severe_tie():
    a = route("a", [L, H, L, L])  # 20 high
    b = route("b", [L, H, H, L])  # 30 high
    assert rank_routes([b, a]).recommended.route_id == "a"


def test_average_risk_breaks_high_tie():
    a = route("a", [L, M, L, L])
    b = route("b", [L, M, M, L])
    assert rank_routes([b, a]).recommended.route_id == "a"


def test_travel_time_is_last_tiebreak():
    a = route("a", [L, L, L], duration_h=9)
    b = route("b", [L, L, L], duration_h=8)
    r = rank_routes([a, b])
    assert r.recommended.route_id == "b"
    assert "faster route wins" in r.reasons["b"]
    assert "slower" in r.reasons["a"]
    assert r.tradeoff is None  # the pick is also the fastest


def test_no_travel_ranks_below_severe():
    blocked = route("a", [L, N, L], duration_h=5)
    severe = route("b", [S, S, S, S], duration_h=9)
    assert rank_routes([blocked, severe]).recommended.route_id == "b"


def test_float_noise_does_not_decide():
    a = summarize_route("a", [0, 10.00001, 20], [L, H, L], 9 * 3600)
    b = summarize_route("b", [0, 10, 20], [L, H, L], 8 * 3600)
    # High miles 20.00001 vs 20 are a tie at 0.1 mi; the faster route wins.
    assert rank_routes([a, b]).recommended.route_id == "b"


def test_reasons_cover_every_route():
    rs = [route("a", [L, L]), route("b", [L, M]), route("c", [M, H])]
    r = rank_routes(rs, {"a": "Route A", "b": "Route B", "c": "Route C"})
    assert set(r.reasons) == {"a", "b", "c"}
    assert "Route A" in r.reasons["c"]


def test_tradeoff_explains_extra_time_for_safety():
    slow_safe = route("a", [L, L, L, L], duration_h=10.5)
    fast_severe = route("b", [L, S, L, L], duration_h=10)
    r = rank_routes([fast_severe, slow_safe], {"a": "Route A", "b": "Route B"})
    assert r.recommended.route_id == "a"
    assert r.tradeoff == "30m slower than Route B, for 20 mi fewer Severe miles."
    assert r.reasons["b"] == "More Severe miles: 20 mi vs 0 mi on Route A."
