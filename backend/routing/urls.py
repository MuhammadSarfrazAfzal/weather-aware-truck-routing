from django.urls import path

from . import api

urlpatterns = [
    path("health", api.health),
    path("plan", api.plan),
    path("heatmap", api.heatmap),
]
