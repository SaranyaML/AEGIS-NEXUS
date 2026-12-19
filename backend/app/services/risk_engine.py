"""AEGIS winter-risk engine — transparent, rule-based (NOT a trained machine-learning model).

The score (0–100) is the sum of points from five independent factors, each driven by
published thresholds applied to forecast weather over a time window (default: next 24 hours).
Every point awarded is explained. Scores are planning estimates, never official warnings.

Threshold sources / rationale:
  * Rainfall bands follow India Meteorological Department (IMD) 24-hour categories:
    moderate 15.6–64.4 mm, heavy 64.5–115.5 mm, very heavy ≥115.6 mm.
  * Visibility bands follow common aviation/road fog conventions (fog < 1000 m, dense fog < 200 m).
  * Cold uses apparent ("feels like") temperature; wind uses gust speed.
"""

from collections import defaultdict
from typing import Any

METHOD = {
    "id": "aegis-winter-rules",
    "version": "1.0",
    "type": "rule-based",
    "description": "Sum of points from five weather factors using fixed, published thresholds. Not a trained ML model.",
}

LEVELS = [
    {"id": "low", "label": "Low", "min": 0, "max": 24},
    {"id": "moderate", "label": "Moderate", "min": 25, "max": 49},
    {"id": "high", "label": "High", "min": 50, "max": 74},
    {"id": "severe", "label": "Severe", "min": 75, "max": 100},
]

# Each factor: metric used, comparison direction, ordered thresholds (most severe first).
FACTORS: list[dict[str, Any]] = [
    {
        "id": "cold",
        "label": "Cold stress",
        "metric": "Lowest apparent (feels-like) temperature",
        "unit": "°C",
        "direction": "below",
        "max_points": 35,
        "thresholds": [(-15, 35), (-5, 28), (0, 20), (5, 12), (10, 6)],
        "precaution": "Wear layered warm clothing; protect children, elderly people and outdoor workers from prolonged exposure.",
    },
    {
        "id": "fog",
        "label": "Fog / low visibility",
        "metric": "Lowest visibility",
        "unit": "m",
        "direction": "below",
        "max_points": 30,
        "thresholds": [(200, 30), (500, 24), (1000, 16), (2000, 8)],
        "precaution": "Avoid early-morning road travel if possible; use low-beam headlights, reduce speed and keep distance.",
    },
    {
        "id": "rain",
        "label": "Rainfall",
        "metric": "Total precipitation",
        "unit": "mm",
        "direction": "above",
        "max_points": 25,
        "thresholds": [(115.6, 25), (64.5, 18), (15.6, 10), (2.5, 4)],
        "precaution": "Expect wet roads and possible waterlogging; allow extra travel time and avoid flooded underpasses.",
    },
    {
        "id": "snow_ice",
        "label": "Snow / ice",
        "metric": "Total snowfall",
        "unit": "cm",
        "direction": "above",
        "max_points": 30,
        "thresholds": [(15, 30), (5, 22), (1, 14), (0.01, 8)],
        "precaution": "Check road and pass closures; carry chains or winter tyres where required and an emergency kit.",
    },
    {
        "id": "wind",
        "label": "Strong wind",
        "metric": "Highest wind gust",
        "unit": "km/h",
        "direction": "above",
        "max_points": 20,
        "thresholds": [(90, 20), (62, 14), (40, 7)],
        "precaution": "Secure loose objects; take care with high-sided vehicles and two-wheelers.",
    },
]

FREEZING_PRECIP_POINTS = 10  # added to snow/ice when precipitation falls at or below ~0 °C
FOG_PROXY_POINTS = 12  # when visibility data is missing but humidity/dew-point indicate fog


def level_for(score: float) -> dict[str, Any]:
    for lvl in LEVELS:
        if lvl["min"] <= score <= lvl["max"]:
            return lvl
    return LEVELS[-1]


def _values(hours: list[dict[str, Any]], key: str) -> list[float]:
    return [h[key] for h in hours if isinstance(h.get(key), (int, float))]


def _points(factor: dict[str, Any], value: float | None) -> tuple[int, str | None]:
    """Points for a metric value, plus the threshold that triggered them."""
    if value is None:
        return 0, None
    for threshold, pts in factor["thresholds"]:
        hit = value <= threshold if factor["direction"] == "below" else value >= threshold
        if hit:
            op = "≤" if factor["direction"] == "below" else "≥"
            return pts, f"{op} {threshold:g} {factor['unit']}"
    return 0, None


def assess_hours(hours: list[dict[str, Any]]) -> dict[str, Any]:
    """Score a window of hourly forecast rows (Open-Meteo variable names)."""
    temps = _values(hours, "temperature_2m")
    apparent = _values(hours, "apparent_temperature")
    visibility = _values(hours, "visibility")
    precip = _values(hours, "precipitation")
    snow = _values(hours, "snowfall")
    gusts = _values(hours, "wind_gusts_10m")

    metrics = {
        "cold": min(apparent) if apparent else (min(temps) if temps else None),
        "fog": min(visibility) if visibility else None,
        "rain": round(sum(precip), 1) if precip else None,
        "snow_ice": round(sum(snow), 2) if snow else None,
        "wind": max(gusts) if gusts else None,
    }

    # Hours that look foggy from humidity/dew point (used only when visibility is unavailable).
    fog_proxy_hours = sum(
        1
        for h in hours
        if isinstance(h.get("relative_humidity_2m"), (int, float))
        and isinstance(h.get("temperature_2m"), (int, float))
        and isinstance(h.get("dew_point_2m"), (int, float))
        and h["relative_humidity_2m"] >= 95
        and (h["temperature_2m"] - h["dew_point_2m"]) <= 1
        and (h.get("wind_speed_10m") or 0) < 10
    )
    freezing_precip_hours = sum(
        1
        for h in hours
        if isinstance(h.get("temperature_2m"), (int, float))
        and (h.get("precipitation") or 0) > 0
        and h["temperature_2m"] <= 0.5
    )

    factors = []
    for f in FACTORS:
        value = metrics[f["id"]]
        pts, rule = _points(f, value)
        notes = []
        if f["id"] == "fog" and value is None and fog_proxy_hours >= 3:
            pts, rule = FOG_PROXY_POINTS, "humidity ≥ 95% and dew-point spread ≤ 1 °C for ≥ 3 h"
            notes.append("Visibility data unavailable; estimated from humidity and dew point.")
        if f["id"] == "snow_ice" and freezing_precip_hours:
            pts = min(f["max_points"], pts + FREEZING_PRECIP_POINTS)
            notes.append(f"Precipitation near or below freezing for {freezing_precip_hours} h (icing possible).")
            rule = (rule + " + " if rule else "") + "freezing precipitation"

        if value is None and pts > 0:
            explanation = f"Estimated: {rule} → {pts} points."
        elif value is None:
            explanation = "No data available for this factor."
        elif pts == 0:
            explanation = f"{f['metric']} {value:g} {f['unit']} — no risk threshold met."
        else:
            explanation = f"{f['metric']} {value:g} {f['unit']} meets threshold {rule} → {pts} points."
        factors.append(
            {
                "id": f["id"],
                "label": f["label"],
                "metric": f["metric"],
                "value": value,
                "unit": f["unit"],
                "points": pts,
                "max_points": f["max_points"],
                "rule": rule,
                "explanation": explanation,
                "notes": notes,
                "available": value is not None,
            }
        )

    score = min(100, sum(f["points"] for f in factors))
    available = sum(1 for f in factors if f["available"])
    quality = "good" if available == len(factors) and len(hours) >= 20 else ("partial" if available >= 3 else "poor")
    precautions = [f["precaution"] for f, r in zip(FACTORS, factors) if r["points"] > 0]
    if not precautions:
        precautions = ["No winter-weather precautions indicated beyond normal care."]

    return {
        "score": score,
        "level": level_for(score),
        "factors": factors,
        "main_factors": [f["label"] for f in sorted(factors, key=lambda x: -x["points"]) if f["points"] > 0][:3],
        "precautions": precautions,
        "data_quality": {
            "rating": quality,
            "factors_with_data": available,
            "factors_total": len(factors),
            "hours_analysed": len(hours),
        },
    }


def assess_daily(raw_hourly: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Score each calendar day separately (local time) — used for trend charts."""
    by_day: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for h in raw_hourly:
        by_day[h["time"][:10]].append(h)
    out = []
    for day in sorted(by_day):
        result = assess_hours(by_day[day])
        out.append(
            {
                "date": day,
                "score": result["score"],
                "level": result["level"]["id"],
                "main_factors": result["main_factors"],
                "factor_points": {f["id"]: f["points"] for f in result["factors"]},
            }
        )
    return out


def methodology() -> dict[str, Any]:
    return {
        "method": METHOD,
        "levels": LEVELS,
        "window": "Next 24 hours from the current local hour (daily trend: each calendar day).",
        "factors": [
            {
                "id": f["id"],
                "label": f["label"],
                "metric": f["metric"],
                "unit": f["unit"],
                "direction": f["direction"],
                "max_points": f["max_points"],
                "thresholds": [{"value": t, "points": p} for t, p in f["thresholds"]],
                "precaution": f["precaution"],
            }
            for f in FACTORS
        ],
        "extras": {
            "freezing_precipitation_points": FREEZING_PRECIP_POINTS,
            "fog_proxy_points": FOG_PROXY_POINTS,
        },
        "disclaimer": "AEGIS NEXUS risk scores are automated planning estimates from forecast data. "
        "They are not official warnings. Always follow your national meteorological service and local authorities.",
    }
