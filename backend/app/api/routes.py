"""HTTP API for AEGIS NEXUS."""

import asyncio
import time

from fastapi import APIRouter, HTTPException, Query

from app import __version__
from datetime import datetime

from app.schemas import BatchRiskRequest, JarvisRequest, TravelRequest
from app.services import christmas, travel
from app.services.jarvis import assistant as jarvis_assistant
from app.services.jarvis import llm as jarvis_llm
from app.services import connectivity, geocoding, open_meteo, risk_engine
from app.services.intelligence import assess_location, assess_named
from app.services.runtime import UpstreamError, source_status, utc_now_iso
from app.services.store import store

router = APIRouter()
_started = time.monotonic()

Lat = Query(..., ge=-90, le=90, description="Latitude in decimal degrees")
Lon = Query(..., ge=-180, le=180, description="Longitude in decimal degrees")


def _upstream(exc: UpstreamError) -> HTTPException:
    return HTTPException(status_code=502, detail=str(exc))


def _ai_status() -> dict:
    st = jarvis_llm.status()
    return {
        "name": st["provider"] or "local",
        "model": st["model"],
        "configured": st["configured"],
        "reason": st["reason"],
        "llm": st["verified"],  # True only after a real model call succeeded
        "last_call": st["last_call"],
        "fallback": "local rule-based command parser",
    }


@router.get("/", tags=["system"])
async def root():
    """Service index (so the API's base URL answers instead of returning 404)."""
    return {"name": "AEGIS NEXUS API", "version": __version__, "health": "/health", "docs": "/docs"}


@router.get("/health", tags=["system"])
async def health():
    """Real service status — upstream states reflect the most recent actual calls."""
    return {
        "status": "ok",
        "version": __version__,
        "time": utc_now_iso(),
        "uptime_seconds": round(time.monotonic() - _started),
        "storage": store.kind,
        "storage_detail": store.describe(),
        "ai_provider": _ai_status(),
        "data_sources": source_status(),
    }


async def _llm_probe_capped() -> dict:
    try:
        return await asyncio.wait_for(jarvis_llm.probe(), 20)
    except asyncio.TimeoutError:
        return {"ok": False, "configured": jarvis_llm.provider_config()["configured"], "detail": "Model check timed out after 20s"}


@router.post("/api/status/check", tags=["system"])
async def status_check():
    """Actively probe Open-Meteo, Nominatim and OSRM with one small real request each (rate-limited)
    and check that assessment storage can be read. Nothing is reported online without a real success."""
    # The upstream probes and the model probe run side by side; each has its own time limit.
    result, llm = await asyncio.gather(connectivity.check_all(), _llm_probe_capped())
    result["llm"] = llm
    try:
        result["storage"] = {"ok": True, **store.check()}
    except Exception as exc:  # noqa: BLE001 — report any storage failure as-is
        result["storage"] = {"ok": False, "kind": store.kind, "detail": type(exc).__name__}
    return result


@router.get("/api/geocode", tags=["geo"])
async def geocode(q: str = Query(..., min_length=1, max_length=120), limit: int = Query(5, ge=1, le=10)):
    try:
        return {"query": q, "results": await geocoding.search(q, limit=limit)}
    except UpstreamError as exc:
        raise _upstream(exc) from exc


@router.get("/api/elevation", tags=["geo"])
async def elevation(lat: float = Lat, lon: float = Lon):
    try:
        value = await open_meteo.fetch_elevation(lat, lon)
    except UpstreamError as exc:
        raise _upstream(exc) from exc
    return {"lat": lat, "lon": lon, "elevation_m": value, "source": "Copernicus DEM GLO-90 via Open-Meteo"}


@router.get("/api/weather", tags=["weather"])
async def weather(lat: float = Lat, lon: float = Lon):
    try:
        raw = await open_meteo.fetch_forecast_raw(lat, lon)
    except UpstreamError as exc:
        raise _upstream(exc) from exc
    return open_meteo.shape_weather(raw, lat, lon)


@router.get("/api/history", tags=["weather"])
async def history(lat: float = Lat, lon: float = Lon):
    """This year's 14-day window compared with the same dates last year."""
    try:
        raw = await open_meteo.fetch_forecast_raw(lat, lon)
        return await open_meteo.fetch_history_comparison(lat, lon, raw)
    except UpstreamError as exc:
        raise _upstream(exc) from exc


@router.get("/api/risk", tags=["risk"])
async def risk(lat: float = Lat, lon: float = Lon, name: str | None = Query(None, max_length=80)):
    try:
        return await assess_location(lat, lon, name=name)
    except UpstreamError as exc:
        raise _upstream(exc) from exc


@router.post("/api/risk/batch", tags=["risk"])
async def risk_batch(body: BatchRiskRequest):
    """Assess up to 12 locations (by coordinates or by name) in one call."""
    coords = [(i.lat, i.lon) for i in body.locations if i.lat is not None and i.lon is not None]
    await open_meteo.prefetch_forecasts(coords)  # one Open-Meteo request for all known coordinates
    results = await asyncio.gather(*(assess_named(item.model_dump()) for item in body.locations))
    return {"generated_at": utc_now_iso(), "results": results}


@router.get("/api/risk/methodology", tags=["risk"])
async def risk_methodology():
    return risk_engine.methodology()


@router.post("/api/travel/plan", tags=["travel"])
async def travel_plan(body: TravelRequest):
    """Route, weather and winter risk along the way, departure advice and checklist (planning only)."""
    if body.depart:
        try:
            datetime.fromisoformat(body.depart.replace("Z", "+00:00"))
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="depart must be an ISO 8601 date-time.") from exc
    try:
        return await travel.plan_trip(body.origin.model_dump(), body.destination.model_dump(), body.depart, body.mode)
    except UpstreamError as exc:
        raise _upstream(exc) from exc


@router.get("/api/christmas/destinations", tags=["christmas"])
async def christmas_destinations():
    """Sample destinations with live weather + risk and Wikipedia photos."""
    return await christmas.listing()


@router.post("/api/jarvis", tags=["jarvis"])
async def jarvis(body: JarvisRequest):
    """NEXUS JARVIS: parse a command, run the matching tools, return a reply + UI actions."""
    return await jarvis_assistant.handle(body.message, body.context.model_dump())


@router.get("/api/jarvis/suggestions", tags=["jarvis"])
async def jarvis_suggestions():
    return {"provider": jarvis_llm.provider_config()["provider"] or "local", "suggestions": jarvis_assistant.SUGGESTIONS}


@router.get("/api/assessments/recent", tags=["risk"])
async def recent_assessments(limit: int = Query(20, ge=1, le=100)):
    return {"storage": store.kind, "items": store.recent(limit)}
