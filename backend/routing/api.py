"""HTTP layer: request validation and the three endpoints."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from django.conf import settings
from rest_framework import serializers, status
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

from . import planner
from .services import mapbox
from .services.errors import ServiceError

log = logging.getLogger(__name__)

MAX_LOAD_LB = 200_000
MAX_DAYS_AHEAD = 7


class PlaceField(serializers.Field):
    """Either a free-text address or {"label", "lon", "lat"} from the autocomplete."""

    def to_internal_value(self, data):
        if isinstance(data, str):
            if not data.strip():
                raise serializers.ValidationError("Enter a location.")
            return data.strip()
        if isinstance(data, dict):
            try:
                lon, lat = float(data["lon"]), float(data["lat"])
            except (KeyError, TypeError, ValueError):
                raise serializers.ValidationError("Location needs numeric lon and lat.")
            if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                raise serializers.ValidationError("Coordinates out of range.")
            return mapbox.Place(label=str(data.get("label") or f"{lat:.4f}, {lon:.4f}"), position=(lon, lat))
        raise serializers.ValidationError("Invalid location.")


class PlanSerializer(serializers.Serializer):
    origin = PlaceField()
    destination = PlaceField()
    departure = serializers.DateTimeField()
    load_lb = serializers.FloatField(min_value=0, max_value=MAX_LOAD_LB)
    interval_mi = serializers.ChoiceField(choices=[10, 25, 50], default=25)

    def validate_departure(self, value: datetime) -> datetime:
        value = value.astimezone(timezone.utc)
        now = datetime.now(timezone.utc)
        if value < now - timedelta(hours=1):
            raise serializers.ValidationError("Departure must not be in the past.")
        if value > now + timedelta(days=MAX_DAYS_AHEAD):
            raise serializers.ValidationError(f"Departure must be within {MAX_DAYS_AHEAD} days (forecast range).")
        return value


class HeatmapSerializer(serializers.Serializer):
    corridor = serializers.ListField(
        child=serializers.ListField(
            child=serializers.ListField(child=serializers.FloatField(), min_length=2, max_length=2),
            min_length=2,
            max_length=2000,
        ),
        min_length=1,
        max_length=5,
    )
    departure = serializers.DateTimeField()
    load_lb = serializers.FloatField(min_value=0, max_value=MAX_LOAD_LB)


def _resolve(place) -> mapbox.Place:
    return place if isinstance(place, mapbox.Place) else mapbox.geocode(place)


@api_view(["GET"])
def health(request):
    # Report whether the Mapbox token is configured (never the token itself).
    return Response({"status": "ok", "mapbox_configured": bool(settings.MAPBOX_TOKEN)})


@api_view(["POST"])
def plan(request):
    s = PlanSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    trip = planner.TripRequest(
        origin=_resolve(d["origin"]),
        destination=_resolve(d["destination"]),
        departure=d["departure"],
        load_lb=d["load_lb"],
        interval_mi=float(d["interval_mi"]),
    )
    if trip.origin.position == trip.destination.position:
        raise ServiceError("Origin and destination are the same place.")
    return Response(planner.plan_trip(trip))


@api_view(["POST"])
def heatmap(request):
    s = HeatmapSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data
    lines = [[(p[0], p[1]) for p in line] for line in d["corridor"]]
    return Response(planner.corridor_heatmap(lines, d["departure"], d["load_lb"]))


def exception_handler(exc, context):
    if isinstance(exc, ServiceError):
        return Response({"error": exc.message}, status=exc.status)
    response = drf_exception_handler(exc, context)
    if response is not None:
        if isinstance(response.data, dict) and "error" not in response.data:
            response.data = {"error": _first_message(response.data), "fields": response.data}
        return response
    log.exception("Unhandled error", exc_info=exc)
    return Response({"error": "Unexpected server error."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


def _first_message(data) -> str:
    if isinstance(data, dict):
        for key, val in data.items():
            msg = _first_message(val)
            return msg if key in ("detail", "non_field_errors") else f"{key.replace('_', ' ')}: {msg}"
    if isinstance(data, list) and data:
        return _first_message(data[0])
    return str(data)
