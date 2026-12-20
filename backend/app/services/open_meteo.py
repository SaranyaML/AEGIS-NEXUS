"""Open-Meteo adapter: current conditions, hourly/daily forecast, recent days and historical archive.

Open-Meteo (https://open-meteo.com) is free for non-commercial use, needs no API key,
and is licensed CC BY 4.0 — attribution is shown in the UI.
"""

import asyncio
from datetime import date, datetime, timedelta
from typing import Any

import httpx

from app.config import settings
from app.services.runtime import TTLCache, UpstreamError, get_client, record_failure, record_success, utc_now_iso
from app.services.weather_codes import describe

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
ELEVATION_URL = "https://api.open-meteo.com/v1/elevation"
SOURCE = "open-meteo"

HOURLY_VARS = [
    "temperature_2m",
    "apparent_temperature",
    "relative_humidity_2m",
    "dew_point_2m",
    "precipitation",
    "snowfall",
    "weather_code",
    "visibility",
    "wind_speed_10m",
    "wind_gusts_10m",
]
DAILY_VARS = [
    "temperature_2m_max",
    "temperature_2m_min",
    "apparent_temperature_min",
    "precipitation_sum",
    "snowfall_sum",
    "wind_gusts_10m_max",
    "weather_code",
]
CURRENT_VARS = [
    "temperature_2m",
    "apparent_temperature",
    "relative_humidity_2m",
    "dew_point_2m",
    "precipitation",
    "weather_code",
    "visibility",
    "wind_speed_10m",
    "wind_gusts_10m",
]

_forecast_cache = TTLCache(settings.weather_cache_seconds)
_archive_cache = TTLCache(24 * 3600)
_elevation_cache = TTLCache(7 * 24 * 3600)

PAST_DAYS = 7
FORECAST_DAYS = 7


def _key(lat: float, lon: float) -> str:
    return f"{lat:.3f},{lon:.3f}"


async def _get_json(url: str, params: dict[str, Any]) -> Any:
    """GET with one retry on rate limiting (HTTP 429, honouring Retry-After up to 3 s) or a network blip."""
    for attempt in (1, 2):
        try:
            res = await get_client().get(url, params=params)
        except httpx.HTTPError as exc:
            if attempt == 1:
                await asyncio.sleep(1.0)
                continue
            record_failure(SOURCE, type(exc).__name__)
            raise UpstreamError("Weather service is not reachable right now.") from exc
        if res.status_code == 429 and attempt == 1:
            try:
                wait = min(3.0, float(res.headers.get("retry-after", "1.5")))
            except ValueError:
                wait = 1.5
            await asyncio.sleep(wait)
            continue
        break
    if res.status_code != 200:
        record_failure(SOURCE, f"HTTP {res.status_code}")
        if res.status_code == 429:
            raise UpstreamError("Weather service rate limit reached (HTTP 429). Please try again in a minute.")
        raise UpstreamError(f"Weather service returned an error (HTTP {res.status_code}).")
    record_success(SOURCE)
    return res.json()


def _rows(block: dict[str, Any], variables: list[str]) -> list[dict[str, Any]]:
    """Turn Open-Meteo's column arrays into a list of row dicts."""
    times = block.get("time", [])
    return [{"time": t, **{v: (block.get(v) or [None] * len(times))[i] for v in variables}} for i, t in enumerate(times)]


def _forecast_params(lats: str, lons: str) -> dict[str, Any]:
    return {
        "latitude": lats,
        "longitude": lons,
        "current": ",".join(CURRENT_VARS),
        "hourly": ",".join(HOURLY_VARS),
        "daily": ",".join(DAILY_VARS),
        "past_days": PAST_DAYS,
        "forecast_days": FORECAST_DAYS,
        "timezone": "auto",
        "wind_speed_unit": "kmh",
    }


def _shape_forecast(data: dict[str, Any]) -> dict[str, Any]:
    return {
        "timezone": data.get("timezone"),
        "utc_offset_seconds": data.get("utc_offset_seconds", 0),
        "elevation": data.get("elevation"),
        "current": data.get("current", {}),
        "hourly": _rows(data.get("hourly", {}), HOURLY_VARS),
        "daily": _rows(data.get("daily", {}), DAILY_VARS),
        "fetched_at": utc_now_iso(),
    }


async def fetch_forecast_raw(lat: float, lon: float) -> dict[str, Any]:
    """Full forecast payload (7 past days + 7 forecast days), cached for a few minutes."""
    key = _key(lat, lon)
    cached = _forecast_cache.get(key)
    if cached:
        return cached
    data = await _get_json(FORECAST_URL, _forecast_params(str(round(lat, 4)), str(round(lon, 4))))
    raw = _shape_forecast(data)
    _forecast_cache.set(key, raw)
    return raw


async def prefetch_forecasts(points: list[tuple[float, float]]) -> None:
    """Fetch every uncached point in ONE multi-location Open-Meteo request (instead of one request per
    point), filling the cache that fetch_forecast_raw reads. Failures are left to the per-point calls."""
    todo = []
    for lat, lon in points:
        k = _key(lat, lon)
        if _forecast_cache.get(k) is None and all(_key(*p) != k for p in todo):
            todo.append((lat, lon))
    for i in range(0, len(todo), 20):  # keep URLs short
        chunk = todo[i : i + 20]
        if len(chunk) == 1:
            continue  # a single point is fetched normally
        try:
            data = await _get_json(
                FORECAST_URL,
                _forecast_params(",".join(str(round(p[0], 4)) for p in chunk), ",".join(str(round(p[1], 4)) for p in chunk)),
            )
        except UpstreamError:
            return
        items = data if isinstance(data, list) else [data]
        if len(items) != len(chunk):
            return
        for (lat, lon), item in zip(chunk, items):
            _forecast_cache.set(_key(lat, lon), _shape_forecast(item))


def current_local_hour(raw: dict[str, Any]) -> str:
    """The current hour in the location's local time, formatted like Open-Meteo hourly times."""
    cur = raw.get("current", {}).get("time")  # e.g. 2026-12-20T01:00 (local)
    if cur:
        return cur[:13] + ":00"
    return datetime.utcnow().strftime("%Y-%m-%dT%H:00")


def hours_from_now(raw: dict[str, Any], count: int) -> list[dict[str, Any]]:
    start = current_local_hour(raw)
    upcoming = [h for h in raw["hourly"] if h["time"] >= start]
    return upcoming[:count]


def shape_weather(raw: dict[str, Any], lat: float, lon: float) -> dict[str, Any]:
    """Public weather payload for the frontend."""
    cur = raw["current"]
    today = current_local_hour(raw)[:10]
    daily = []
    for d in raw["daily"]:
        kind = "today" if d["time"] == today else ("past" if d["time"] < today else "forecast")
        daily.append(
            {
                "date": d["time"],
                "kind": kind,
                "temp_max": d["temperature_2m_max"],
                "temp_min": d["temperature_2m_min"],
                "apparent_min": d["apparent_temperature_min"],
                "precipitation": d["precipitation_sum"],
                "snowfall": d["snowfall_sum"],
                "gust_max": d["wind_gusts_10m_max"],
                "code": d["weather_code"],
                "description": describe(d["weather_code"]),
            }
        )
    hourly = [
        {
            "time": h["time"],
            "temperature": h["temperature_2m"],
            "apparent": h["apparent_temperature"],
            "humidity": h["relative_humidity_2m"],
            "dew_point": h["dew_point_2m"],
            "precipitation": h["precipitation"],
            "snowfall": h["snowfall"],
            "visibility": h["visibility"],
            "wind": h["wind_speed_10m"],
            "gust": h["wind_gusts_10m"],
            "code": h["weather_code"],
        }
        for h in hours_from_now(raw, 48)
    ]
    return {
        "location": {
            "lat": lat,
            "lon": lon,
            "timezone": raw["timezone"],
            "elevation": raw["elevation"],
        },
        "current": {
            "time": cur.get("time"),
            "temperature": cur.get("temperature_2m"),
            "apparent": cur.get("apparent_temperature"),
            "humidity": cur.get("relative_humidity_2m"),
            "dew_point": cur.get("dew_point_2m"),
            "precipitation": cur.get("precipitation"),
            "visibility": cur.get("visibility"),
            "wind": cur.get("wind_speed_10m"),
            "gust": cur.get("wind_gusts_10m"),
            "code": cur.get("weather_code"),
            "description": describe(cur.get("weather_code")),
        },
        "hourly": hourly,
        "daily": daily,
        "units": {"temperature": "°C", "precipitation": "mm", "snowfall": "cm", "wind": "km/h", "visibility": "m"},
        "source": {
            "name": "Open-Meteo",
            "url": "https://open-meteo.com",
            "license": "CC BY 4.0",
            "kind": "forecast",
            "note": "Current values and forecasts are model output. Past days are modelled, not station observations.",
            "fetched_at": raw["fetched_at"],
        },
    }


async def fetch_history_comparison(lat: float, lon: float, raw: dict[str, Any]) -> dict[str, Any]:
    """Same calendar window one year earlier, from the Open-Meteo historical archive (ERA5-based)."""
    dates = [d["time"] for d in raw["daily"]]
    if not dates:
        return {"days": [], "source": None}
    start = date.fromisoformat(dates[0])
    end = date.fromisoformat(dates[-1])
    try:
        last_start = start.replace(year=start.year - 1)
        last_end = end.replace(year=end.year - 1)
    except ValueError:  # 29 Feb
        last_start, last_end = start - timedelta(days=365), end - timedelta(days=365)

    key = f"{_key(lat, lon)}|{last_start}|{last_end}"
    archive = _archive_cache.get(key)
    if archive is None:
        data = await _get_json(
            ARCHIVE_URL,
            {
                "latitude": round(lat, 4),
                "longitude": round(lon, 4),
                "start_date": last_start.isoformat(),
                "end_date": last_end.isoformat(),
                "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
                "timezone": "auto",
            },
        )
        archive = _rows(data.get("daily", {}), ["temperature_2m_max", "temperature_2m_min", "precipitation_sum"])
        _archive_cache.set(key, archive)

    days = []
    for this_year, last_year in zip(raw["daily"], archive):
        days.append(
            {
                "date": this_year["time"],
                "last_year_date": last_year["time"],
                "temp_max": this_year["temperature_2m_max"],
                "temp_min": this_year["temperature_2m_min"],
                "precipitation": this_year["precipitation_sum"],
                "last_year_temp_max": last_year["temperature_2m_max"],
                "last_year_temp_min": last_year["temperature_2m_min"],
                "last_year_precipitation": last_year["precipitation_sum"],
            }
        )
    return {
        "days": days,
        "source": {
            "name": "Open-Meteo Historical Weather API (ERA5 reanalysis)",
            "url": "https://open-meteo.com/en/docs/historical-weather-api",
            "kind": "historical",
        },
    }


async def fetch_elevation(lat: float, lon: float) -> float | None:
    key = _key(lat, lon)
    cached = _elevation_cache.get(key)
    if cached is not None:
        return cached
    data = await _get_json(ELEVATION_URL, {"latitude": round(lat, 5), "longitude": round(lon, 5)})
    values = data.get("elevation") or []
    value = values[0] if values and isinstance(values[0], (int, float)) else None
    if value is not None:
        _elevation_cache.set(key, value)
    return value
