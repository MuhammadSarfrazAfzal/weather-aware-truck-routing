import pytest

from routing.domain.risk import Risk, assess, classify_rain, classify_snow, classify_wind

L, M, H, S, N = Risk.LOW, Risk.MODERATE, Risk.HIGH, Risk.SEVERE, Risk.NO_TRAVEL


@pytest.mark.parametrize(
    "mph, expected",
    [(0, L), (24.9, L), (25, M), (34.9, M), (35, H), (44.9, H), (45, S), (54.9, S), (55, N), (80, N)],
)
def test_wind_bands(mph, expected):
    assert classify_wind(mph) == expected


@pytest.mark.parametrize(
    "rate, expected",
    [(0, L), (0.099, L), (0.10, M), (0.249, M), (0.25, H), (0.49, H), (0.50, S), (1.00, S), (1.01, N)],
)
def test_rain_bands_shared_edges_go_up_except_top(rate, expected):
    assert classify_rain(rate) == expected


@pytest.mark.parametrize(
    "rate, expected",
    [(0, L), (0.49, L), (0.5, M), (0.99, M), (1.0, H), (1.99, H), (2.0, S), (3.0, S), (3.01, N)],
)
def test_snow_bands(rate, expected):
    assert classify_snow(rate) == expected


class TestLoadRules:
    def test_55_mph_is_no_travel_for_any_load(self):
        assert assess(55, 0, 0, load_lb=0).risk == N

    def test_45_54_mph_over_30k_is_no_travel(self):
        a = assess(50, 0, 0, load_lb=30_001)
        assert a.risk == N and a.load_adjusted

    def test_45_54_mph_at_exactly_30k_stays_severe(self):
        assert assess(50, 0, 0, load_lb=30_000).risk == S

    def test_35_44_mph_over_40k_is_severe(self):
        a = assess(40, 0, 0, load_lb=40_001)
        assert a.risk == S and a.load_adjusted

    def test_35_44_mph_at_exactly_40k_stays_high(self):
        assert assess(40, 0, 0, load_lb=40_000).risk == H

    def test_35_44_mph_between_30k_and_40k_stays_high(self):
        assert assess(40, 0, 0, load_lb=35_000).risk == H

    def test_load_does_not_affect_low_wind(self):
        assert assess(20, 0, 0, load_lb=80_000).risk == L


def test_overall_is_worst_factor_and_reports_drivers():
    a = assess(wind_mph=30, rain_in_hr=0.6, snow_in_hr=0.0, load_lb=10_000)
    assert a.risk == S
    assert a.drivers == ["rain"]


def test_multiple_drivers():
    a = assess(wind_mph=40, rain_in_hr=0.3, snow_in_hr=1.5, load_lb=0)
    assert a.risk == H
    assert a.drivers == ["wind", "rain", "snow"]


def test_low_risk_has_no_drivers():
    assert assess(5, 0, 0, 0).drivers == []
