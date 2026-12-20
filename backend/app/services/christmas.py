"""Christmas Explorer: sample destinations enriched with live weather and winter risk.

Photos come from Wikipedia, fetched by the browser (Wikimedia asks automated server clients
to identify themselves with contact details; the browser call needs none).
"""

import asyncio
from typing import Any

from app.data.christmas_destinations import DESTINATIONS, LABEL
from app.services import open_meteo
from app.services.intelligence import assess_named
from app.services.runtime import utc_now_iso


async def listing() -> dict[str, Any]:
    await open_meteo.prefetch_forecasts([(d["lat"], d["lon"]) for d in DESTINATIONS])  # one request
    risk_results = await asyncio.gather(
        *(assess_named({"name": d["name"], "lat": d["lat"], "lon": d["lon"]}) for d in DESTINATIONS)
    )
    out = []
    for d, r in zip(DESTINATIONS, risk_results):
        a = r.get("assessment") if r.get("ok") else None
        out.append(
            {
                **d,
                "weather": a["current"] if a else None,
                "risk": {"score": a["score"], "level": a["level"], "main_factors": a["main_factors"]} if a else None,
                "daily": [{"date": x["date"], "score": x["score"], "level": x["level"]} for x in a["daily"]] if a else [],
                "risk_error": None if a else r.get("error"),
            }
        )
    return {"label": LABEL, "generated_at": utc_now_iso(), "destinations": out}
