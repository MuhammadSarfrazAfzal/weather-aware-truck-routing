"""Hourly forecasts from Open-Meteo (free, no key, many locations per request).

Units are requested directly from the API: wind in mph, rain and snowfall in
inches. Open-Meteo reports rain/showers/snowfall as the amount in the
*preceding* hour, so the value stamped 14:00 is the rate during 13:00-14:00.

Sampling at a checkpoint ETA:
  * wind is linearly interpolated between the two surrounding hours;
  * rain and snow use the hour that contains the ETA (the value stamped at the
    next full hour), i.e. the rate the truck is actually driving through.

Rain = ``rain + showers`` (both liquid). Gusts and temperature are returned for
display only; the brief's wind thresholds are applied to sustained wind.
"""

from __future__ import annotations

import logging
import math
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import requests
from django.core.cache import cache

from ..domain.geo import LonLat
from .errors import ServiceError
from .http import describe, session

log = logging.getLogger(__name__)

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
TIMEOUT_S = 20
BATCH_SIZE = 100  # locations per request (keeps URLs short)
HOURLY_VARS = ("wind_speed_10m", "wind_gusts_10m", "rain", "showers", "snowfall", "temperature_2m")
FORECAST_HORIZON_DAYS = 15


@dataclass(frozen=True)
class HourlySeries:
    start: datetime  # UTC, on the hour
    wind_mph: list[float]
    gust_mph: list[float]
    rain_in: list[float]
    snow_in: list[float]
    temp_f: list[float]

    def __len__(self) -> int:
        return len(self.wind_mph)


@dataclass(frozen=True)
class WeatherSample:
    wind_mph: float
    gust_mph: float
    rain_in_hr: float
    snow_in_hr: float
    temp_f: float


def floor_hour(dt: datetime) -> datetime:
    return dt.astimezone(timezone.utc).replace(minute=0, second=0, microsecond=0)


def _fmt(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M")


def _num(values: list, i: int) -> float:
    v = values[i] if i < len(values) else None
    return 0.0 if v is None else float(v)


def _cache_key(p: LonLat, start: datetime, hours: int) -> str:
    return f"om:{p[1]:.2f}:{p[0]:.2f}:{_fmt(start)}:{hours}"


def _fetch_batch(points: list[LonLat], start: datetime, hours: int) -> list[HourlySeries]:
    end = start + timedelta(hours=hours - 1)
    params = {
        "latitude": ",".join(f"{lat:.4f}" for _, lat in points),
        "longitude": ",".join(f"{lon:.4f}" for lon, _ in points),
        "hourly": ",".join(HOURLY_VARS),
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "temperature_unit": "fahrenheit",
        "timezone": "GMT",
        "start_hour": _fmt(start),
        "end_hour": _fmt(end),
    }
    try:
        resp = session.get(FORECAST_URL, params=params, timeout=TIMEOUT_S)
    except requests.RequestException as exc:
        log.warning("Open-Meteo request failed: %s", describe(exc))
        raise ServiceError("Could not reach the weather service. Please try again.", 502) from exc
    if resp.status_code == 429:
        raise ServiceError("Weather service rate limit reached; try again shortly.", 503)
    data = resp.json()
    if resp.status_code >= 400:
        raise ServiceError(f"Weather service error: {data.get('reason', resp.status_code)}", 502)

    items = data if isinstance(data, list) else [data]
    series = []
    for item in items:
        h = item["hourly"]
        n = len(h["time"])
        series.append(
            HourlySeries(
                start=start,
                wind_mph=[_num(h["wind_speed_10m"], i) for i in range(n)],
                gust_mph=[_num(h["wind_gusts_10m"], i) for i in range(n)],
                rain_in=[_num(h["rain"], i) + _num(h["showers"], i) for i in range(n)],
                snow_in=[_num(h["snowfall"], i) for i in range(n)],
                temp_f=[_num(h["temperature_2m"], i) for i in range(n)],
            )
        )
    return series


def fetch_hourly(points: list[LonLat], start: datetime, hours: int) -> list[HourlySeries]:
    """Hourly series for each point, beginning at ``start`` (UTC, on the hour)."""
    if not points:
        return []
    start = floor_hour(start)
    now = datetime.now(timezone.utc)
    if start + timedelta(hours=hours) > now + timedelta(days=FORECAST_HORIZON_DAYS):
        raise ServiceError("Forecasts are only available about 15 days ahead.")

    results: list[HourlySeries | None] = [cache.get(_cache_key(p, start, hours)) for p in points]
    missing = [i for i, r in enumerate(results) if r is None]
    batches = [missing[i : i + BATCH_SIZE] for i in range(0, len(missing), BATCH_SIZE)]

    def run(batch: list[int]) -> tuple[list[int], list[HourlySeries]]:
        return batch, _fetch_batch([points[i] for i in batch], start, hours)

    if batches:
        with ThreadPoolExecutor(max_workers=4) as pool:
            for batch, series in pool.map(run, batches):
                for i, s in zip(batch, series):
                    results[i] = s
                    cache.set(_cache_key(points[i], start, hours), s, 15 * 60)
    return results  # type: ignore[return-value]


def sample_at(series: HourlySeries, when: datetime) -> WeatherSample:
    """Weather the truck experiences at ``when`` (see module docstring)."""
    hours_from_start = (when - series.start).total_seconds() / 3600
    last = len(series) - 1
    x = max(0.0, min(float(last), hours_from_start))
    i0 = int(math.floor(x))
    i1 = min(i0 + 1, last)
    frac = x - i0
    # Precip stamped at hour H covers (H-1, H]; the hour containing `when` ends at ceil(x).
    ip = min(last, int(math.ceil(hours_from_start)) if hours_from_start > 0 else 0)
    return WeatherSample(
        wind_mph=series.wind_mph[i0] + (series.wind_mph[i1] - series.wind_mph[i0]) * frac,
        gust_mph=series.gust_mph[i0] + (series.gust_mph[i1] - series.gust_mph[i0]) * frac,
        rain_in_hr=series.rain_in[ip],
        snow_in_hr=series.snow_in[ip],
        temp_f=series.temp_f[i0] + (series.temp_f[i1] - series.temp_f[i0]) * frac,
    )
