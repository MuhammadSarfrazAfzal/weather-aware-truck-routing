from datetime import datetime, timedelta, timezone

import pytest

from routing.domain.checkpoints import place_checkpoints
from routing.domain.geo import haversine_mi
from routing.services.weather import HourlySeries, sample_at

# A straight line due north: 1 degree of latitude ~= 69.09 miles.
LINE = [(-100.0, 35.0 + i * 0.1) for i in range(11)]  # ~69 miles
TOTAL_MI = haversine_mi(LINE[0], LINE[-1])


def test_checkpoints_every_interval_plus_destination():
    cps = place_checkpoints(LINE, 25, total_duration_s=3600)
    assert [round(c.mile) for c in cps] == [0, 25, 50, round(TOTAL_MI)]
    assert cps[-1].position == pytest.approx(LINE[-1])


def test_tiny_final_stub_is_merged():
    # 69.1 mi at 23-mi spacing would leave a 0.1-mi stub after mile 69; it is dropped.
    cps = place_checkpoints(LINE, 23, total_duration_s=3600)
    assert [round(c.mile) for c in cps] == [0, 23, 46, 69]
    assert cps[-1].mile == pytest.approx(TOTAL_MI)


def test_eta_uses_segment_durations():
    # First half of the route is twice as slow as the second half.
    durations = [400.0] * 5 + [200.0] * 5
    cps = place_checkpoints(LINE, TOTAL_MI / 2, total_duration_s=3000, segment_durations_s=durations)
    mid = cps[1]
    assert mid.offset_s == pytest.approx(2000, rel=0.01)
    assert cps[-1].offset_s == pytest.approx(3000)


def test_eta_falls_back_to_constant_speed():
    cps = place_checkpoints(LINE, TOTAL_MI / 2, total_duration_s=3000)
    assert cps[1].offset_s == pytest.approx(1500, rel=0.01)


START = datetime(2026, 1, 1, 12, tzinfo=timezone.utc)
SERIES = HourlySeries(
    start=START,
    wind_mph=[10, 20, 40],
    gust_mph=[15, 25, 50],
    rain_in=[0.0, 0.3, 0.05],  # value at index i covers the hour ending at START+i
    snow_in=[0.0, 0.0, 1.2],
    temp_f=[30, 32, 34],
)


def test_wind_is_interpolated():
    s = sample_at(SERIES, START + timedelta(minutes=30))
    assert s.wind_mph == pytest.approx(15)


def test_precip_uses_hour_containing_eta():
    # 12:30 lies in the hour ending 13:00 -> index 1
    s = sample_at(SERIES, START + timedelta(minutes=30))
    assert s.rain_in_hr == pytest.approx(0.3)
    # 13:30 lies in the hour ending 14:00 -> index 2
    s = sample_at(SERIES, START + timedelta(minutes=90))
    assert s.snow_in_hr == pytest.approx(1.2)


def test_sample_clamps_outside_range():
    s = sample_at(SERIES, START + timedelta(hours=10))
    assert s.wind_mph == 40
