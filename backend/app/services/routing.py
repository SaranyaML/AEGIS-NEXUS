"""Road routing via the public OSRM demo server (OpenStreetMap data).

Policy (https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy): light use only,
identify the application, max 1 request/second → we cache results and serialise calls.
Durations are free-flow estimates: they do NOT include live traffic.
"""

import asyncio
import math
import time
from typing import Any

import httpx

from app.config import settings
from app.services.runtime import TTLCache, UpstreamError, get_client, record_failure, record_success

OSRM_URL = "https://router.project-osrm.org/route/v1/driving/{a_lon},{a_lat};{b_lon},{b_lat}"
SOURCE = "osrm"
_cache = TTLCache(6 * 3600)
_lock = asyncio.Lock()
_last = float("-inf")


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def great_circle(lat1: float, lon1: float, lat2: float, lon2: float, n: int = 32) -> list[list[float]]:
    """Points along the great-circle arc, as [lon, lat] pairs."""
    p1, l1, p2, l2 = map(math.radians, (lat1, lon1, lat2, lon2))
    d = 2 * math.asin(math.sqrt(math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin((l2 - l1) / 2) ** 2))
    if d == 0:
        return [[lon1, lat1], [lon2, lat2]]
    pts = []
    for i in range(n + 1):
        f = i / n
        a, b = math.sin((1 - f) * d) / math.sin(d), math.sin(f * d) / math.sin(d)
        x = a * math.cos(p1) * math.cos(l1) + b * math.cos(p2) * math.cos(l2)
        y = a * math.cos(p1) * math.sin(l1) + b * math.cos(p2) * math.sin(l2)
        z = a * math.sin(p1) + b * math.sin(p2)
        pts.append([math.degrees(math.atan2(y, x)), math.degrees(math.atan2(z, math.hypot(x, y)))])
    return pts


async def road_route(a: dict[str, float], b: dict[str, float]) -> dict[str, Any]:
    global _last
    key = f"{a['lat']:.4f},{a['lon']:.4f}|{b['lat']:.4f},{b['lon']:.4f}"
    cached = _cache.get(key)
    if cached:
        return cached
    url = OSRM_URL.format(a_lon=a["lon"], a_lat=a["lat"], b_lon=b["lon"], b_lat=b["lat"])
    async with _lock:
        wait = 1.05 - (time.monotonic() - _last)
        if wait > 0:
            await asyncio.sleep(wait)
        _last = time.monotonic()
        try:
            res = await get_client().get(
                url,
                params={"overview": "full", "geometries": "geojson", "steps": "false"},
                headers={"User-Agent": settings.nominatim_user_agent},
            )
        except httpx.HTTPError as exc:
            record_failure(SOURCE, type(exc).__name__)
            raise UpstreamError("Routing service is not reachable right now.") from exc
    if res.status_code != 200:
        record_failure(SOURCE, f"HTTP {res.status_code}")
        raise UpstreamError(f"Routing service returned an error (HTTP {res.status_code}).")
    data = res.json()
    if data.get("code") != "Ok" or not data.get("routes"):
        record_success(SOURCE)
        raise UpstreamError("No road route was found between these places.")
    record_success(SOURCE)
    route = data["routes"][0]
    coords = route["geometry"]["coordinates"]
    # Keep payloads small: thin very long geometries to ~600 points.
    step = max(1, len(coords) // 600)
    thinned = coords[::step] + ([coords[-1]] if coords[-1] is not coords[::step][-1] else [])
    result = {
        "distance_km": round(route["distance"] / 1000, 1),
        "duration_min": round(route["duration"] / 60),
        "geometry": thinned,
        "source": "OSRM (OpenStreetMap data) — free-flow time, excludes live traffic",
    }
    _cache.set(key, result)
    return result
