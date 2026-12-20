"""NEXUS Travel: route + weather and winter risk along the way + departure advice.

Road routes come from OSRM. Train and flight have NO live provider here: they are
planning-only estimates (straight-line distance, assumed average speeds) and are labelled so.
No schedules, availability, prices or bookings are produced.
"""

import asyncio
from datetime import datetime, timedelta, timezone
from typing import Any

from app.services import open_meteo, risk_engine
from app.services.geocoding import search
from app.services.routing import great_circle, haversine_km, road_route
from app.services.runtime import UpstreamError, utc_now_iso

SAMPLE_POINTS = 7
# Planning-only assumptions for modes without a live provider.
TRAIN_AVG_KMH = 55
TRAIN_ROUTE_FACTOR = 1.25  # rail distance is longer than straight line
FLIGHT_CRUISE_KMH = 750
FLIGHT_OVERHEAD_MIN = 150  # airport check-in, taxi, boarding

BASE_CHECKLIST = [
    "Check the latest forecast and AEGIS route risk before leaving.",
    "Carry warm layers for every traveller.",
    "Phone charged, power bank and offline maps.",
    "Water, snacks and any personal medication.",
    "Share your route and expected arrival time with someone.",
    "Note emergency numbers (India: 112).",
]
FACTOR_CHECKLIST = {
    "fog": "Fog expected: allow extra time, use low-beam/fog lights, avoid overtaking; consider a later start.",
    "cold": "Cold stress: thermal layers, gloves, a blanket in the vehicle, hot drinks.",
    "rain": "Rain: check wipers and tyres; avoid flooded underpasses and low-lying roads.",
    "snow_ice": "Snow/ice: check pass and road closures; carry chains/winter tyres where required.",
    "wind": "Strong wind: take care on bridges and open highways; secure luggage.",
}


# Budget assumptions (INR). Rough planning averages — NOT live fares or fuel prices.
BUDGET_ASSUMPTIONS = {
    "car_km_per_litre": 15,
    "fuel_price_per_litre": 105,
    "toll_per_km": 1.5,
    "food_per_traveller_per_4h": 250,
    "train_fare_per_km": 1.2,
    "flight_fare_per_km": 6,
    "flight_min_fare": 3000,
}


def estimate_budget(distance_km: float, duration_min: float, mode: str, travellers: int = 1, a: dict | None = None) -> dict:
    """Itemised one-way estimate. Formula mirrored in the frontend so users can edit assumptions."""
    a = {**BUDGET_ASSUMPTIONS, **(a or {})}
    meals = max(1, round(duration_min / 240))
    items = []
    if mode == "road":
        fuel = distance_km / a["car_km_per_litre"] * a["fuel_price_per_litre"]
        items.append({"label": "Fuel (one car)", "amount": round(fuel), "basis": f"{distance_km} km ÷ {a['car_km_per_litre']} km/L × ₹{a['fuel_price_per_litre']}/L"})
        items.append({"label": "Tolls", "amount": round(distance_km * a["toll_per_km"]), "basis": f"₹{a['toll_per_km']}/km (varies by highway)"})
    elif mode == "train":
        items.append({"label": "Train fares", "amount": round(distance_km * a["train_fare_per_km"] * travellers), "basis": f"₹{a['train_fare_per_km']}/km × {travellers} traveller(s), AC-class average"})
    else:
        fare = max(a["flight_min_fare"], distance_km * a["flight_fare_per_km"])
        items.append({"label": "Air fares", "amount": round(fare * travellers), "basis": f"max(₹{a['flight_min_fare']}, ₹{a['flight_fare_per_km']}/km) × {travellers}"})
    items.append({"label": "Food on the way", "amount": round(meals * a["food_per_traveller_per_4h"] * travellers), "basis": f"{meals} meal stop(s) × ₹{a['food_per_traveller_per_4h']} × {travellers}"})
    total = sum(i["amount"] for i in items)
    return {
        "currency": "INR",
        "travellers": travellers,
        "items": items,
        "total": total,
        "per_person": round(total / max(1, travellers)),
        "assumptions": a,
        "label": "Estimate from fixed assumptions — not live fares, fuel prices or tolls.",
    }


async def resolve(place: dict[str, Any]) -> dict[str, Any]:
    if place.get("lat") is not None:
        return {"name": place["name"], "lat": place["lat"], "lon": place["lon"], "full_name": place["name"]}
    matches = await search(place["name"], limit=1, with_boundary=False)
    if not matches:
        raise UpstreamError(f"Could not find “{place['name']}”.")
    m = matches[0]
    return {"name": place["name"], "lat": m["lat"], "lon": m["lon"], "full_name": m["full_name"]}


def _sample_along(geometry: list[list[float]], count: int) -> list[dict[str, float]]:
    """Evenly spaced points along a [lon, lat] polyline, with the fraction of total distance."""
    cum = [0.0]
    for (lo1, la1), (lo2, la2) in zip(geometry, geometry[1:]):
        cum.append(cum[-1] + haversine_km(la1, lo1, la2, lo2))
    total = cum[-1] or 1
    out, j = [], 0
    for i in range(count):
        target = total * i / (count - 1)
        while j < len(cum) - 2 and cum[j + 1] < target:
            j += 1
        lon, lat = geometry[min(j + (1 if i == count - 1 else 0), len(geometry) - 1)]
        out.append({"lat": lat, "lon": lon, "fraction": i / (count - 1), "km": round(target, 1)})
    return out


def _window_at(raw: dict[str, Any], when_utc: datetime, half_hours: int = 1) -> list[dict[str, Any]]:
    """Hourly rows around a UTC instant, using the location's own UTC offset."""
    local = when_utc + timedelta(seconds=raw.get("utc_offset_seconds", 0))
    start = (local - timedelta(hours=half_hours)).strftime("%Y-%m-%dT%H:00")
    end = (local + timedelta(hours=half_hours)).strftime("%Y-%m-%dT%H:00")
    return [h for h in raw["hourly"] if start <= h["time"] <= end]


def _route_score(raws: list[dict[str, Any]], points: list[dict[str, Any]], depart: datetime, duration_min: float):
    """Max point risk for a departure time; also returns per-point details."""
    details = []
    for raw, p in zip(raws, points):
        eta = depart + timedelta(minutes=duration_min * p["fraction"])
        rows = _window_at(raw, eta)
        if not rows:
            details.append({**p, "eta": eta.isoformat(), "available": False})
            continue
        a = risk_engine.assess_hours(rows)
        mid = rows[len(rows) // 2]
        details.append(
            {
                **p,
                "eta": eta.isoformat(),
                "available": True,
                "score": a["score"],
                "level": a["level"],
                "main_factors": a["main_factors"],
                "factor_points": {f["id"]: f["points"] for f in a["factors"]},
                "temperature": mid.get("temperature_2m"),
                "apparent": mid.get("apparent_temperature"),
                "visibility": mid.get("visibility"),
                "precipitation": mid.get("precipitation"),
                "gust": mid.get("wind_gusts_10m"),
                "code": mid.get("weather_code"),
            }
        )
    scored = [d["score"] for d in details if d.get("available")]
    return (max(scored) if scored else None), details


async def plan_trip(origin: dict, destination: dict, depart_iso: str | None, mode: str) -> dict[str, Any]:
    a, b = await asyncio.gather(resolve(origin), resolve(destination))
    now = datetime.now(timezone.utc)
    depart = datetime.fromisoformat(depart_iso.replace("Z", "+00:00")) if depart_iso else now
    if depart.tzinfo is None:
        depart = depart.replace(tzinfo=timezone.utc)

    notes: list[str] = []
    straight = haversine_km(a["lat"], a["lon"], b["lat"], b["lon"])
    if mode == "road":
        route = await road_route(a, b)
        geometry, distance_km, duration_min = route["geometry"], route["distance_km"], route["duration_min"]
        route_source, estimate_kind = route["source"], "routed"
    elif mode == "train":
        geometry = great_circle(a["lat"], a["lon"], b["lat"], b["lon"])
        distance_km = round(straight * TRAIN_ROUTE_FACTOR, 1)
        duration_min = round(distance_km / TRAIN_AVG_KMH * 60)
        route_source, estimate_kind = "Planning estimate (no live rail data)", "estimate"
        notes.append(
            f"Train: no live rail provider is connected. Distance assumes {TRAIN_ROUTE_FACTOR}× straight line and an "
            f"average of {TRAIN_AVG_KMH} km/h. No schedules, availability or fares are shown."
        )
    else:
        geometry = great_circle(a["lat"], a["lon"], b["lat"], b["lon"])
        distance_km = round(straight, 1)
        duration_min = round(distance_km / FLIGHT_CRUISE_KMH * 60 + FLIGHT_OVERHEAD_MIN)
        route_source, estimate_kind = "Planning estimate (no live flight data)", "estimate"
        notes.append(
            f"Flight: no live airline provider is connected. Time assumes {FLIGHT_CRUISE_KMH} km/h cruise plus "
            f"{FLIGHT_OVERHEAD_MIN} min of airport time. Weather is checked at departure and arrival only."
        )

    points = _sample_along(geometry, 2 if mode == "flight" else SAMPLE_POINTS)
    if mode == "train":  # label positions in estimated rail kilometres, matching distance_km
        for p in points:
            p["km"] = round(p["km"] * TRAIN_ROUTE_FACTOR, 1)
    points[0]["label"], points[-1]["label"] = a["name"], b["name"]
    for p in points[1:-1]:
        p["label"] = f"km {round(p['km'])}"

    await open_meteo.prefetch_forecasts([(p["lat"], p["lon"]) for p in points])  # one request for all points
    raws = await asyncio.gather(*(open_meteo.fetch_forecast_raw(p["lat"], p["lon"]) for p in points))
    score, details = _route_score(raws, points, depart, duration_min)

    forecast_end = datetime.fromisoformat(raws[0]["hourly"][-1]["time"]).replace(tzinfo=timezone.utc) - timedelta(
        seconds=raws[0].get("utc_offset_seconds", 0)
    )
    if depart < now - timedelta(hours=1):
        notes.append("The departure time is in the past; showing conditions for that time from recent model data.")
    if depart + timedelta(minutes=duration_min) > forecast_end:
        notes.append("Part of this journey is beyond the 7-day forecast range, so some points have no weather data.")

    # Departure advice: try departures from 6 h before to 6 h after the requested time.
    options = []
    for offset in range(-6, 7):
        t = depart + timedelta(hours=offset)
        if t < now - timedelta(minutes=30) or t + timedelta(minutes=duration_min) > forecast_end:
            continue
        s, d = _route_score(raws, points, t, duration_min)
        if s is None:
            continue
        fog_points = sum(1 for x in d if x.get("available") and x["factor_points"].get("fog", 0) > 0)
        options.append({"depart": t.isoformat(), "offset_hours": offset, "score": s, "level": risk_engine.level_for(s)["id"], "fog_points": fog_points})
    best = min(options, key=lambda o: (o["score"], abs(o["offset_hours"]))) if options else None

    advice = None
    if best and score is not None:
        if best["offset_hours"] == 0 or best["score"] >= score:
            advice = "Your chosen departure time is already the lowest-risk option within ±6 hours."
        else:
            when = "later" if best["offset_hours"] > 0 else "earlier"
            advice = (
                f"Leaving {abs(best['offset_hours'])} h {when} lowers the route risk from {score} to {best['score']}"
                + (" by avoiding fog along the way." if best["fog_points"] < max((o["fog_points"] for o in options), default=0) else ".")
            )

    factor_ids = {fid for d in details if d.get("available") for fid, pts in d["factor_points"].items() if pts > 0}
    checklist = BASE_CHECKLIST + [FACTOR_CHECKLIST[f] for f in ("fog", "cold", "rain", "snow_ice", "wind") if f in factor_ids]
    # Factors along the route, most frequent first.
    counts: dict[str, int] = {}
    for d in details:
        for f in d.get("main_factors", []) if d.get("available") else []:
            counts[f] = counts.get(f, 0) + 1
    main_factors = sorted(counts, key=lambda f: -counts[f])

    return {
        "generated_at": utc_now_iso(),
        "mode": mode,
        "origin": a,
        "destination": b,
        "depart": depart.isoformat(),
        "arrive": (depart + timedelta(minutes=duration_min)).isoformat(),
        "distance_km": distance_km,
        "straight_line_km": round(straight, 1),
        "duration_min": duration_min,
        "route_kind": estimate_kind,
        "route_source": route_source,
        "geometry": geometry,
        "route_risk": {"score": score, "level": risk_engine.level_for(score) if score is not None else None, "main_factors": main_factors},
        "points": details,
        "departure_options": options,
        "best_departure": best,
        "advice": advice,
        "checklist": checklist,
        "budget": estimate_budget(distance_km, duration_min, mode, travellers=1),
        "notes": notes,
        "weather_source": "Open-Meteo forecast (CC BY 4.0) at each point's estimated arrival time",
        "disclaimer": "Planning estimate only — no live traffic, schedules, availability, prices or bookings.",
    }
