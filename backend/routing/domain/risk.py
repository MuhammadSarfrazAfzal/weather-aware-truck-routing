"""Weather risk classification: the risk table and load rules from the brief.

Boundary convention
-------------------
The brief's bands share edges (e.g. rain "0.10-0.25" and "0.25-0.50"). We apply
one rule everywhere: **a value exactly on a shared edge belongs to the higher
(more dangerous) band**. The one exception is the top edge, where the brief is
explicit: "No Travel" is strictly ">1.00" for rain and ">3.0" for snow, so
exactly 1.00 in/hr rain or 3.0 in/hr snow is Severe. Wind's top band is "≥55",
so 55 mph is No Travel.

Wind values are compared as measured (not rounded), so 34.6 mph is Moderate
and 35.0 mph is High.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import IntEnum


class Risk(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def label(self) -> str:
        return {
            Risk.LOW: "Low",
            Risk.MODERATE: "Moderate",
            Risk.HIGH: "High",
            Risk.SEVERE: "Severe",
            Risk.NO_TRAVEL: "No Travel",
        }[self]

    @property
    def key(self) -> str:
        return self.name.lower()


# Lower bounds of the Moderate, High and Severe bands (inclusive).
_WIND_BANDS = (25.0, 35.0, 45.0)
_RAIN_BANDS = (0.10, 0.25, 0.50)
_SNOW_BANDS = (0.5, 1.0, 2.0)

WIND_NO_TRAVEL_MPH = 55.0  # >= is No Travel
RAIN_NO_TRAVEL_IN_HR = 1.00  # > is No Travel
SNOW_NO_TRAVEL_IN_HR = 3.0  # > is No Travel

# Load rules
HEAVY_LOAD_NO_TRAVEL_LB = 30_000  # 45-54 mph and load > this -> No Travel
HEAVY_LOAD_SEVERE_LB = 40_000  # 35-44 mph and load > this -> Severe


def _banded(value: float, bands: tuple[float, float, float]) -> Risk:
    moderate, high, severe = bands
    if value >= severe:
        return Risk.SEVERE
    if value >= high:
        return Risk.HIGH
    if value >= moderate:
        return Risk.MODERATE
    return Risk.LOW


def classify_wind(wind_mph: float) -> Risk:
    if wind_mph >= WIND_NO_TRAVEL_MPH:
        return Risk.NO_TRAVEL
    return _banded(wind_mph, _WIND_BANDS)


def classify_rain(rain_in_hr: float) -> Risk:
    if rain_in_hr > RAIN_NO_TRAVEL_IN_HR:
        return Risk.NO_TRAVEL
    return _banded(rain_in_hr, _RAIN_BANDS)


def classify_snow(snow_in_hr: float) -> Risk:
    if snow_in_hr > SNOW_NO_TRAVEL_IN_HR:
        return Risk.NO_TRAVEL
    return _banded(snow_in_hr, _SNOW_BANDS)


def apply_load_rules(wind_risk: Risk, load_lb: float) -> Risk:
    """Raise the wind risk for heavy loads.

    Heavy trucks are more exposed to crosswind rollover, so:
      * >=55 mph                       -> No Travel (already from the table)
      * 45-54 mph (Severe) + >30,000 lb -> No Travel
      * 35-44 mph (High)   + >40,000 lb -> Severe
    """
    if wind_risk == Risk.SEVERE and load_lb > HEAVY_LOAD_NO_TRAVEL_LB:
        return Risk.NO_TRAVEL
    if wind_risk == Risk.HIGH and load_lb > HEAVY_LOAD_SEVERE_LB:
        return Risk.SEVERE
    return wind_risk


@dataclass(frozen=True)
class Assessment:
    risk: Risk
    wind: Risk  # after load rules
    rain: Risk
    snow: Risk
    load_adjusted: bool  # True when a load rule raised the wind risk

    @property
    def drivers(self) -> list[str]:
        """Which factors produced the overall risk (empty when Low)."""
        if self.risk == Risk.LOW:
            return []
        return [
            name
            for name, level in (("wind", self.wind), ("rain", self.rain), ("snow", self.snow))
            if level == self.risk
        ]


def assess(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> Assessment:
    """Overall checkpoint risk = worst of wind (after load rules), rain and snow."""
    raw_wind = classify_wind(wind_mph)
    wind = apply_load_rules(raw_wind, load_lb)
    rain = classify_rain(rain_in_hr)
    snow = classify_snow(snow_in_hr)
    return Assessment(
        risk=max(wind, rain, snow),
        wind=wind,
        rain=rain,
        snow=snow,
        load_adjusted=wind != raw_wind,
    )
