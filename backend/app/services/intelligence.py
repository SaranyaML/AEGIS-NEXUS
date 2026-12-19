"""Combines weather data and the risk engine into location intelligence."""

import uuid
from typing import Any

from app.services import open_meteo, risk_engine
from app.services.geocoding import search
from app.services.runtime import UpstreamError, utc_now_iso
from app.services.store import store


async def assess_location(lat: float, lon: float, name: str | None = None, save: bool = True) -> dict[str, Any]:
    raw = await open_meteo.fetch_forecast_raw(lat, lon)
    window = open_meteo.hours_from_now(raw, 24)
    assessment = risk_engine.assess_hours(window)
    today = open_meteo.current_local_hour(raw)[:10]
    daily = [d for d in risk_engine.assess_daily(raw["hourly"]) if d["date"] >= today]
    weather = open_meteo.shape_weather(raw, lat, lon)

    record = {
        "id": uuid.uuid4().hex[:12],
        "name": name or f"{lat:.3f}, {lon:.3f}",
        "lat": lat,
        "lon": lon,
        "generated_at": utc_now_iso(),
        "method": risk_engine.METHOD,
        "window": {"start": window[0]["time"] if window else None, "hours": len(window), "timezone": raw["timezone"]},
        **assessment,
        "daily": daily,
        "current": weather["current"],
        "source": weather["source"],
        "disclaimer": "Planning estimate from forecast data — not an official warning.",
    }
    if save:
        store.save({k: record[k] for k in ("id", "name", "lat", "lon", "generated_at", "score", "level", "main_factors")})
    return record


async def assess_named(item: dict[str, Any]) -> dict[str, Any]:
    """Assess a watchlist entry; geocodes it by name if no coordinates were given."""
    name, lat, lon = item["name"], item.get("lat"), item.get("lon")
    resolved = None
    try:
        if lat is None:
            matches = await search(name, limit=1, with_boundary=False)
            if not matches:
                return {"name": name, "ok": False, "error": "Location not found."}
            resolved = matches[0]
            lat, lon = resolved["lat"], resolved["lon"]
        result = await assess_location(lat, lon, name=name)
        return {
            "name": name,
            "ok": True,
            "resolved_name": resolved["full_name"] if resolved else None,
            "lat": lat,
            "lon": lon,
            "assessment": result,
        }
    except UpstreamError as exc:
        return {"name": name, "ok": False, "error": str(exc)}
