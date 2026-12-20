"""Active connectivity checks for the backend's upstream providers (System Monitor).

Each probe makes one small, real request and records the outcome with the same status tracker the
normal API calls use, so a provider is only ever reported online after a request to it succeeded.
Probes are rate-limited (one full round per PROBE_INTERVAL seconds) to respect the public services'
usage policies — Nominatim in particular allows at most 1 request/second and no bulk polling.
"""

import asyncio
import time
from typing import Any

import httpx

from app.config import settings
from app.services import geocoding, routing
from app.services.runtime import get_client, record_failure, record_success, source_status, utc_now_iso

PROBE_INTERVAL = 60  # seconds between real probe rounds; calls inside the window get the last result
PROBE_TIMEOUT = 12.0  # hard cap per probe, so the System Monitor check always answers promptly
_lock = asyncio.Lock()
_last_round = float("-inf")  # not 0.0: monotonic() starts near 0 on a freshly booted serverless VM
_last_result: dict[str, Any] = {}

# Small, cheap, documented endpoints.
NOMINATIM_STATUS_URL = "https://nominatim.openstreetmap.org/status"
OSRM_PROBE_URL = "https://router.project-osrm.org/route/v1/driving/80.4365,16.3067;80.4500,16.3100"  # 2 points in Guntur
OPEN_METEO_PROBE_URL = "https://api.open-meteo.com/v1/elevation"


async def _probe(source: str, request) -> dict[str, Any]:
    started = time.perf_counter()
    try:
        res = await request()
    except httpx.HTTPError as exc:
        record_failure(source, f"{type(exc).__name__} (connectivity check)")
        return {"ok": False, "detail": type(exc).__name__}
    ms = round((time.perf_counter() - started) * 1000)
    ok, detail = _judge(source, res)
    if ok:
        record_success(source)
    else:
        record_failure(source, f"{detail} (connectivity check)")
    return {"ok": ok, "detail": detail, "latency_ms": ms}


def _judge(source: str, res: httpx.Response) -> tuple[bool, str]:
    if res.status_code == 429:
        return False, "rate limited (HTTP 429)"
    if res.status_code != 200:
        return False, f"HTTP {res.status_code}"
    try:
        data = res.json()
    except ValueError:
        return False, "unexpected response"
    if source == "nominatim" and data.get("status") != 0:
        return False, f"service reports: {data.get('message', 'not OK')}"
    if source == "osrm" and data.get("code") != "Ok":
        return False, f"service reports: {data.get('code')}"
    if source == "open-meteo" and not data.get("elevation"):
        return False, "no elevation in response"
    return True, "HTTP 200"


async def _capped(source: str, coro) -> dict[str, Any]:
    """Run one probe with a hard time limit; a timeout is reported as a failure, never as online."""
    try:
        return await asyncio.wait_for(coro, PROBE_TIMEOUT)
    except asyncio.TimeoutError:
        record_failure(source, f"no answer within {PROBE_TIMEOUT:g}s (connectivity check)")
        return {"ok": False, "detail": f"timed out after {PROBE_TIMEOUT:g}s"}


async def check_all() -> dict[str, Any]:
    """Run one probe round (or return the recent one) and the resulting source status."""
    global _last_round, _last_result
    async with _lock:
        fresh = time.monotonic() - _last_round >= PROBE_INTERVAL
        if fresh:
            ua = {"User-Agent": settings.nominatim_user_agent}
            client = get_client()

            async def nominatim_probe():
                # Share the per-service rate limiters with normal traffic.
                async with geocoding._lock:
                    try:
                        return await _probe(
                            "nominatim", lambda: client.get(NOMINATIM_STATUS_URL, params={"format": "json"}, headers=ua)
                        )
                    finally:
                        geocoding._last_call = time.monotonic()

            async def osrm_probe():
                async with routing._lock:
                    try:
                        return await _probe(
                            "osrm", lambda: client.get(OSRM_PROBE_URL, params={"overview": "false"}, headers=ua)
                        )
                    finally:
                        routing._last = time.monotonic()

            async def meteo_probe():
                return await _probe(
                    "open-meteo", lambda: client.get(OPEN_METEO_PROBE_URL, params={"latitude": 16.3, "longitude": 80.44})
                )

            # In parallel, each capped, so one slow provider cannot stall the whole check.
            nominatim, osrm, meteo = await asyncio.gather(
                _capped("nominatim", nominatim_probe()), _capped("osrm", osrm_probe()), _capped("open-meteo", meteo_probe())
            )
            _last_round = time.monotonic()
            _last_result = {"checked_at": utc_now_iso(), "probes": {"nominatim": nominatim, "osrm": osrm, "open-meteo": meteo}}
    return {**_last_result, "fresh": fresh, "data_sources": source_status()}
