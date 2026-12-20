"""OpenStreetMap Nominatim geocoding, proxied and cached by the backend.

Usage policy: https://operations.osmfoundation.org/policies/nominatim/
 - identify the application via User-Agent (settings.nominatim_user_agent)
 - at most 1 request per second (enforced with a lock)
 - cache results; attribution "© OpenStreetMap contributors" shown in the UI
"""

import asyncio
import time
from typing import Any

import httpx

from app.config import settings
from app.services.runtime import TTLCache, UpstreamError, get_client, record_failure, record_success, utc_now_iso

SEARCH_URL = "https://nominatim.openstreetmap.org/search"
SOURCE = "nominatim"
_cache = TTLCache(24 * 3600)
_lock = asyncio.Lock()
_last_call = float("-inf")

KINDS = {
    "country": "Country",
    "state": "State / Province",
    "state_district": "District",
    "region": "Region",
    "province": "Province",
    "county": "District",
    "district": "District",
    "city": "City",
    "town": "Town",
    "village": "Village",
    "suburb": "Suburb",
    "municipality": "Municipality",
    "local_authority": "Local authority",
}


def _normalise(r: dict[str, Any], with_boundary: bool) -> dict[str, Any]:
    kind_key = r.get("addresstype") or r.get("type") or ""
    bbox = [float(x) for x in r.get("boundingbox", [])] if r.get("boundingbox") else None
    geojson = r.get("geojson") or {}
    return {
        "id": f"{r.get('osm_type')}-{r.get('osm_id')}",
        "name": r.get("name") or r.get("display_name", "").split(",")[0],
        "full_name": r.get("display_name"),
        "kind": KINDS.get(kind_key, kind_key.replace("_", " ").capitalize() or "Place"),
        "lat": float(r["lat"]),
        "lon": float(r["lon"]),
        "bbox": {"south": bbox[0], "north": bbox[1], "west": bbox[2], "east": bbox[3]} if bbox else None,
        "boundary": geojson if with_boundary and "Polygon" in geojson.get("type", "") else None,
        "source": "OpenStreetMap (Nominatim)",
        "retrieved_at": utc_now_iso(),
    }


async def search(query: str, limit: int = 5, with_boundary: bool = True) -> list[dict[str, Any]]:
    global _last_call
    q = " ".join(query.split())[:120]
    key = f"{q.lower()}|{limit}|{with_boundary}"
    cached = _cache.get(key)
    if cached is not None:
        return cached

    async with _lock:
        wait = 1.1 - (time.monotonic() - _last_call)
        if wait > 0:
            await asyncio.sleep(wait)
        _last_call = time.monotonic()
        params = {
            "q": q,
            "format": "jsonv2",
            "limit": limit,
            "accept-language": "en",
        }
        if with_boundary:
            params.update(polygon_geojson=1, polygon_threshold=0.005)
        try:
            res = await get_client().get(SEARCH_URL, params=params, headers={"User-Agent": settings.nominatim_user_agent})
        except httpx.HTTPError as exc:
            record_failure(SOURCE, type(exc).__name__)
            raise UpstreamError("Location service is not reachable right now.") from exc

    if res.status_code == 429:
        record_failure(SOURCE, "rate limited")
        raise UpstreamError("Location service is busy. Please try again in a moment.")
    if res.status_code != 200:
        record_failure(SOURCE, f"HTTP {res.status_code}")
        raise UpstreamError(f"Location service returned an error (HTTP {res.status_code}).")
    record_success(SOURCE)
    results = [_normalise(r, with_boundary) for r in res.json()]
    _cache.set(key, results)
    return results
