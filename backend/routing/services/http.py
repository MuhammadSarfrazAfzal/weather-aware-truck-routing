"""Shared HTTP session for the upstream APIs.

Retries briefly on connection problems (DNS hiccups, dropped connections,
502/503/504) so one network blip doesn't fail a whole trip plan. Connection
pooling also makes the many weather and routing calls faster.
"""

from __future__ import annotations

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

_retry = Retry(
    total=3,
    connect=3,
    read=2,
    status=2,
    backoff_factor=0.4,  # 0.4s, 0.8s, 1.6s
    status_forcelist=(502, 503, 504),
    allowed_methods=frozenset({"GET"}),
    raise_on_status=False,
)

session = requests.Session()
session.mount("https://", HTTPAdapter(max_retries=_retry, pool_connections=4, pool_maxsize=16))


def describe(exc: requests.RequestException) -> str:
    """Short reason for logs, without the request URL (it can contain an access token)."""
    reason = type(exc).__name__
    text = str(exc)
    for hint in ("NameResolutionError", "Failed to resolve", "timed out", "Connection refused", "Connection reset"):
        if hint in text:
            return f"{reason}: {hint}"
    return reason
