"""NEXUS JARVIS — executes parsed intents with the application's real tools.

Every number in a reply comes from a tool call (geocoding, Open-Meteo, the risk engine).
If a tool fails, JARVIS says so instead of guessing.
"""

import asyncio
import uuid
from typing import Any
from urllib.parse import quote, urlencode

from app.services import christmas, travel
from app.services.geocoding import search
from app.services.intelligence import assess_location, assess_named
from app.services.jarvis import llm
from app.services.jarvis.parser import is_pronoun, parse
from app.services.runtime import UpstreamError, utc_now_iso

PROVIDER = "local"

SUGGESTIONS = [
    "Show India",
    "Zoom into Andhra Pradesh",
    "Analyse Guntur",
    "Compare weather between Guntur and Hyderabad",
    "Show locations with elevated winter risk",
    "Show the geographical risk map",
    "Plan a Christmas trip from Guntur to Hyderabad",
    "Prepare a travel checklist",
    "Summarise the current intelligence report",
]

WINTER_CHECKLIST = [
    "Check the forecast and AEGIS risk score for your start, route and destination the evening before.",
    "Plan to travel after fog clears (usually late morning) when visibility is forecast below 1 km.",
    "Warm layers, a hat and gloves for every traveller.",
    "Phone charged, power bank, and offline maps downloaded.",
    "Drinking water and non-perishable snacks.",
    "Basic first-aid kit and any personal medication.",
    "Vehicle: lights, wipers, tyres and fuel checked; reflective triangle on board.",
    "Share your route and expected arrival time with someone.",
    "Note local emergency numbers (India: 112).",
]


def _fmt_t(v: Any) -> str:
    return f"{round(v)}°C" if isinstance(v, (int, float)) else "unknown temperature"


def _fmt_vis(v: Any) -> str:
    if not isinstance(v, (int, float)):
        return "unknown visibility"
    return f"{v / 1000:.1f} km visibility" if v >= 1000 else f"{round(v)} m visibility"


def _risk_path(name: str, lat: float, lon: float) -> str:
    return "/risk?" + urlencode({"lat": f"{lat:.4f}", "lon": f"{lon:.4f}", "name": name})


def _earth_path(query: str) -> str:
    return f"/earth?q={quote(query)}"


def _risk_card(a: dict[str, Any]) -> dict[str, Any]:
    return {
        "name": a["name"],
        "lat": a["lat"],
        "lon": a["lon"],
        "score": a["score"],
        "level": a["level"],
        "main_factors": a["main_factors"],
        "temperature": a["current"]["temperature"],
        "apparent": a["current"]["apparent"],
        "visibility": a["current"]["visibility"],
        "description": a["current"]["description"],
        "precautions": a["precautions"][:2],
    }


class Assistant:
    def __init__(self, message: str, context: dict[str, Any]):
        self.message = message
        self.context = context or {}
        self.actions: list[dict[str, Any]] = []
        self.data: dict[str, Any] | None = None
        self.last_location = self.context.get("last_location")
        self.last_intent = self.context.get("last_intent")
        self.last_trip = self.context.get("last_trip")
        self.tools_used: list[str] = []

    # ---------- helpers ----------
    async def locate(self, place: str) -> dict[str, Any] | None:
        """Resolve a place name (or a pronoun like 'it') to coordinates."""
        if is_pronoun(place):
            return self.last_location
        matches = await search(place, limit=1, with_boundary=False)
        if not matches:
            return None
        m = matches[0]
        loc = {"name": m["name"], "full_name": m["full_name"], "kind": m["kind"], "lat": m["lat"], "lon": m["lon"]}
        self.last_location = loc
        return loc

    def navigate(self, path: str, label: str, auto: bool = True) -> None:
        self.actions.append({"type": "navigate", "path": path, "label": label, "auto": auto})

    def not_found(self, place: str) -> str:
        if is_pronoun(place):
            return "I'm not sure which place you mean. Name a location first, for example “Analyse Guntur”."
        return f"I couldn't find “{place}” on the map. Try a different spelling or a nearby city."

    # ---------- intents ----------
    async def run(self) -> dict[str, Any]:
        parsed = parse(self.message)
        intent, e = parsed.intent, parsed.entities

        # "What about Hyderabad?" → repeat the previous place-based intent.
        if intent == "follow_up":
            intent = self.last_intent if self.last_intent in {"analyse", "weather", "show"} else "analyse"

        handler = getattr(self, f"do_{intent}", None) or self.do_unknown
        try:
            reply = await handler(**e)
        except UpstreamError as exc:
            reply = f"I couldn't complete that because a data service failed: {exc}"
            intent = "error"

        if intent not in {"error", "unknown", "help", "greeting"}:
            self.last_intent = intent
        return {
            "id": uuid.uuid4().hex[:12],
            "provider": PROVIDER,
            "intent": intent,
            "reply": reply,
            "data": self.data,
            "actions": self.actions,
            "context": {"last_location": self.last_location, "last_intent": self.last_intent, "last_trip": self.last_trip},
            "generated_at": utc_now_iso(),
        }

    async def do_help(self) -> str:
        self.data = {"type": "suggestions", "items": SUGGESTIONS}
        return (
            "I can fly the globe to any place, analyse winter risk, check and compare weather, find your "
            "highest-risk watched locations, summarise the situation, prepare a travel checklist and open any module. "
            "Here are some things to try."
        )

    async def do_greeting(self) -> str:
        return "Hello. NEXUS JARVIS is online in local command mode. Ask me to show a place or analyse its winter risk."

    async def do_theme(self, theme: str) -> str:
        self.actions.append({"type": "set_theme", "theme": theme, "auto": True, "label": f"{theme.title()} theme"})
        return f"Switching to the {theme} theme."

    async def do_navigate(self, path: str, target: str) -> str:
        self.navigate(path, f"Open {target}")
        return f"Opening {target}."

    async def do_show(self, place: str) -> str:
        loc = await self.locate(place)
        if not loc:
            return self.not_found(place)
        self.navigate(_earth_path(loc["name"] if is_pronoun(place) else place), f"Show {loc['name']}")
        kind = f" ({loc['kind']})" if loc.get("kind") else ""
        country = (loc.get("full_name") or "").split(",")[-1].strip()
        label = loc["name"] if not country or country == loc["name"] else f"{loc['name']}, {country}"
        return f"Showing {label}{kind} on the 3D Earth."

    async def do_analyse(self, place: str) -> str:
        loc = await self.locate(place)
        if not loc:
            return self.not_found(place)
        a = await assess_location(loc["lat"], loc["lon"], name=loc["name"])
        self.data = {"type": "risk", "items": [_risk_card(a)]}
        self.navigate(_risk_path(loc["name"], loc["lat"], loc["lon"]), "Open full analysis", auto=False)
        self.navigate(_earth_path(loc["name"]), "Show on globe", auto=False)
        factors = ", ".join(f.lower() for f in a["main_factors"])
        drivers = f"driven by {factors}" if factors else "with no factor meeting a risk threshold"
        return (
            f"{loc['name']}: winter risk is {a['level']['label']} with a score of {a['score']} out of 100 for the next "
            f"24 hours, {drivers}. It is {_fmt_t(a['current']['temperature'])} now, feels like "
            f"{_fmt_t(a['current']['apparent'])}, with {_fmt_vis(a['current']['visibility'])}. "
            f"This is a rule-based estimate, not an official warning."
        )

    async def do_weather(self, place: str) -> str:
        loc = await self.locate(place)
        if not loc:
            return self.not_found(place)
        a = await assess_location(loc["lat"], loc["lon"], name=loc["name"])
        c = a["current"]
        self.data = {"type": "risk", "items": [_risk_card(a)]}
        self.navigate(_risk_path(loc["name"], loc["lat"], loc["lon"]), "Open forecast and risk", auto=False)
        today = a["daily"][0] if a["daily"] else None
        return (
            f"In {loc['name']} it is {_fmt_t(c['temperature'])} and {c['description'].lower()}, feels like "
            f"{_fmt_t(c['apparent'])}, humidity {c['humidity']}%, wind {round(c['wind'] or 0)} km/h, "
            f"{_fmt_vis(c['visibility'])}."
            + (f" Today's winter-risk score is {today['score']}." if today else "")
            + " Source: Open-Meteo forecast model."
        )

    async def do_compare(self, a: str, b: str) -> str:
        loc_a, loc_b = await self.locate(a), await self.locate(b)
        if not loc_a:
            return self.not_found(a)
        if not loc_b:
            return self.not_found(b)
        ra, rb = await asyncio.gather(
            assess_location(loc_a["lat"], loc_a["lon"], name=loc_a["name"]),
            assess_location(loc_b["lat"], loc_b["lon"], name=loc_b["name"]),
        )
        self.data = {"type": "comparison", "items": [_risk_card(ra), _risk_card(rb)]}
        ta, tb = ra["current"]["temperature"], rb["current"]["temperature"]
        diff = ""
        if isinstance(ta, (int, float)) and isinstance(tb, (int, float)) and abs(ta - tb) >= 0.5:
            colder, warmer = (loc_a, loc_b) if ta < tb else (loc_b, loc_a)
            diff = f" {colder['name']} is {abs(ta - tb):.1f}°C colder than {warmer['name']}."
        higher = ra if ra["score"] > rb["score"] else rb
        risk_line = (
            f" Both have the same risk score ({ra['score']})."
            if ra["score"] == rb["score"]
            else f" {higher['name']} has the higher winter risk ({higher['score']}, {higher['level']['label']})."
        )
        self.navigate(_risk_path(loc_a["name"], loc_a["lat"], loc_a["lon"]), f"Analyse {loc_a['name']}", auto=False)
        self.navigate(_risk_path(loc_b["name"], loc_b["lat"], loc_b["lon"]), f"Analyse {loc_b['name']}", auto=False)
        return (
            f"{loc_a['name']}: {_fmt_t(ta)}, {ra['current']['description'].lower()}, risk {ra['score']} "
            f"({ra['level']['label']}). {loc_b['name']}: {_fmt_t(tb)}, {rb['current']['description'].lower()}, "
            f"risk {rb['score']} ({rb['level']['label']}).{diff}{risk_line}"
        )

    async def _watchlist_results(self) -> list[dict[str, Any]]:
        watch = (self.context.get("watchlist") or [])[:12]
        results = await asyncio.gather(*(assess_named(w) for w in watch))
        return [r for r in results if r.get("ok")]

    async def do_elevated(self) -> str:
        if not self.context.get("watchlist"):
            self.navigate("/", "Open Command Centre", auto=False)
            return "Your watchlist is empty. Add locations on the Command Centre (or say “Add Srinagar to my watchlist”) and I'll rank them by risk."
        results = await self._watchlist_results()
        elevated = sorted(
            (r for r in results if r["assessment"]["score"] >= 25), key=lambda r: -r["assessment"]["score"]
        )
        self.navigate("/earth?layer=risk", "Show risk map", auto=False)
        if not elevated:
            self.data = {"type": "risk", "items": [_risk_card(r["assessment"]) for r in results]}
            return f"None of your {len(results)} watched locations has elevated winter risk in the next 24 hours — all are Low."
        self.data = {"type": "risk", "items": [_risk_card(r["assessment"]) for r in elevated]}
        names = ", ".join(f"{r['name']} ({r['assessment']['score']}, {r['assessment']['level']['label']})" for r in elevated)
        return f"{len(elevated)} of {len(results)} watched locations have elevated winter risk: {names}."

    async def do_risk_map(self) -> str:
        self.navigate("/earth?layer=risk", "Show risk map")
        return "Opening the 3D Earth with the risk layer: each watched location is marked by its current winter-risk level."

    async def do_summary(self) -> str:
        if not self.context.get("watchlist"):
            return "There's nothing to summarise yet — your watchlist is empty. Add locations to monitor and ask again."
        results = await self._watchlist_results()
        if not results:
            return "I couldn't assess any watched location right now."
        counts: dict[str, int] = {}
        for r in results:
            lvl = r["assessment"]["level"]["label"]
            counts[lvl] = counts.get(lvl, 0) + 1
        top = max(results, key=lambda r: r["assessment"]["score"])
        temps = [r["assessment"]["current"]["temperature"] for r in results if isinstance(r["assessment"]["current"]["temperature"], (int, float))]
        coldest = min(results, key=lambda r: r["assessment"]["current"]["apparent"] if isinstance(r["assessment"]["current"]["apparent"], (int, float)) else 99)
        self.data = {"type": "risk", "items": sorted((_risk_card(r["assessment"]) for r in results), key=lambda x: -x["score"])}
        self.navigate("/risk", "Open Risk Analytics", auto=False)
        breakdown = ", ".join(f"{v} {k}" for k, v in counts.items())
        return (
            f"Intelligence summary for {len(results)} watched locations: {breakdown}. "
            f"Highest risk is {top['name']} at {top['assessment']['score']} ({top['assessment']['level']['label']}), driven by "
            f"{', '.join(f.lower() for f in top['assessment']['main_factors']) or 'no single factor'}. "
            + (f"Temperatures range from {_fmt_t(min(temps))} to {_fmt_t(max(temps))}; " if temps else "")
            + f"it feels coldest in {coldest['name']} ({_fmt_t(coldest['assessment']['current']['apparent'])})."
        )

    async def _plan(self, origin: str, destination: str, mode: str = "road") -> dict[str, Any] | str:
        loc_a, loc_b = await self.locate(origin), await self.locate(destination)
        if not loc_a:
            return self.not_found(origin)
        if not loc_b:
            return self.not_found(destination)
        plan = await travel.plan_trip(
            {"name": loc_a["name"], "lat": loc_a["lat"], "lon": loc_a["lon"]},
            {"name": loc_b["name"], "lat": loc_b["lat"], "lon": loc_b["lon"]},
            None,
            mode,
        )
        self.last_trip = {"origin": loc_a["name"], "destination": loc_b["name"], "mode": mode}
        return plan

    def _trip_path(self) -> str:
        t = self.last_trip
        return "/travel?" + urlencode({"from": t["origin"], "to": t["destination"], "mode": t["mode"]})

    async def do_plan_trip(self, a: str, b: str) -> str:
        plan = await self._plan(a, b)
        if isinstance(plan, str):
            return plan
        self.navigate(self._trip_path(), "Open NEXUS Travel")
        r = plan["route_risk"]
        hours, mins = divmod(plan["duration_min"], 60)
        risk = f"Route risk is {r['level']['label']} ({r['score']})" if r["score"] is not None else "Route weather is unavailable"
        factors = f", mainly {', '.join(f.lower() for f in r['main_factors'][:2])}" if r["main_factors"] else ""
        self.data = {"type": "trip", "distance_km": plan["distance_km"], "duration_min": plan["duration_min"], "risk": r, "advice": plan["advice"], "budget_total": plan["budget"]["total"]}
        return (
            f"{plan['origin']['name']} to {plan['destination']['name']} by road: {plan['distance_km']} km, about "
            f"{hours} h {mins} min without traffic. {risk} if you leave now{factors}. "
            f"{plan['advice'] or ''} I've opened NEXUS Travel with the route on the globe."
        ).replace("  ", " ")

    async def do_route_weather(self) -> str:
        if not self.last_trip:
            self.navigate("/travel", "Open NEXUS Travel")
            return "Tell me the trip first, for example “Plan a trip from Guntur to Hyderabad”."
        plan = await self._plan(self.last_trip["origin"], self.last_trip["destination"], self.last_trip["mode"])
        if isinstance(plan, str):
            return plan
        self.navigate(self._trip_path(), "Open route", auto=False)
        pts = [p for p in plan["points"] if p.get("available")]
        if not pts:
            return "Weather along this route is not available right now."
        worst = max(pts, key=lambda p: p["score"])
        temps = [p["temperature"] for p in pts if isinstance(p["temperature"], (int, float))]
        vis = [p["visibility"] for p in pts if isinstance(p["visibility"], (int, float))]
        risk_line = (
            "No winter-risk threshold is met anywhere along the route."
            if worst["score"] == 0
            else f"Highest risk is at {worst['label']} ({worst['score']}, {worst['level']['label']}), mainly {', '.join(f.lower() for f in worst['main_factors'])}."
        )
        return (
            f"Along {plan['origin']['name']} → {plan['destination']['name']} if you leave now: temperatures "
            f"{_fmt_t(min(temps))} to {_fmt_t(max(temps))}, {_fmt_vis(min(vis))} at the worst point. "
            f"{risk_line} {plan['advice'] or ''}"
        ).strip()

    async def do_christmas(self) -> str:
        data = await christmas.listing()
        ok = [d for d in data["destinations"] if d["risk"]]
        best = sorted(ok, key=lambda d: d["risk"]["score"])[:3]
        self.navigate("/christmas", "Open Christmas Explorer")
        self.data = {
            "type": "risk",
            "items": [
                {
                    "name": d["name"], "lat": d["lat"], "lon": d["lon"], "score": d["risk"]["score"], "level": d["risk"]["level"],
                    "main_factors": d["risk"]["main_factors"], "temperature": d["weather"]["temperature"], "apparent": d["weather"]["apparent"],
                    "visibility": d["weather"]["visibility"], "description": d["weather"]["description"], "precautions": [],
                }
                for d in best
            ],
        }
        names = ", ".join(f"{d['name']} ({d['risk']['level']['label']}, {round(d['weather']['temperature'])}°C)" for d in best)
        return f"From {len(ok)} sample Christmas destinations, the lowest winter risk right now: {names}. These are curated examples, not verified event listings."

    async def do_budget(self) -> str:
        if not self.last_trip:
            self.navigate("/travel", "Open NEXUS Travel")
            return "Plan a trip first (for example “Plan a trip from Guntur to Hyderabad”) and I'll estimate its budget."
        plan = await self._plan(self.last_trip["origin"], self.last_trip["destination"], self.last_trip["mode"])
        if isinstance(plan, str):
            return plan
        b = plan["budget"]
        self.navigate(self._trip_path(), "Adjust in NEXUS Travel", auto=False)
        parts = "; ".join(f"{i['label']} ₹{i['amount']:,}" for i in b["items"])
        return f"Estimated one-way cost for {plan['origin']['name']} → {plan['destination']['name']}: ₹{b['total']:,} ({parts}). {b['label']}"

    async def do_checklist(self) -> str:
        self.data = {"type": "checklist", "title": "Winter travel checklist (general guidance)", "items": WINTER_CHECKLIST}
        return "Here is a winter travel checklist. It's general guidance — check local advisories for your route."

    async def do_add_watchlist(self, place: str) -> str:
        loc = await self.locate(place)
        if not loc:
            return self.not_found(place)
        self.actions.append(
            {"type": "add_watchlist", "name": loc["name"], "lat": loc["lat"], "lon": loc["lon"], "auto": True, "label": "Add to watchlist"}
        )
        return f"Adding {loc['name']} to your watchlist. I'll include it in alerts and summaries."

    async def do_unknown(self, **_: Any) -> str:
        self.data = {"type": "suggestions", "items": SUGGESTIONS[:5]}
        return "I didn't understand that command. I'm running in local command mode (no language model), so I work best with commands like these:"


async def handle(message: str, context: dict[str, Any]) -> dict[str, Any]:
    """Language model first (when configured); the local rule-based parser is the fallback."""
    cfg = llm.provider_config()
    if not cfg["configured"]:
        out = await Assistant(message, context).run()
        return {**out, "llm": False, "fallback_reason": None}

    assistant = Assistant(message, context)
    try:
        reply = await llm.chat(assistant, message)
    except llm.LLMUnavailable as exc:
        out = await Assistant(message, context).run()  # fresh state: discard partial tool effects
        return {**out, "llm": False, "fallback_reason": f"Language model unavailable ({exc}); answered by the local command parser."}

    return {
        "id": uuid.uuid4().hex[:12],
        "provider": f"{cfg['provider']}:{cfg['model']}",
        "llm": True,
        "fallback_reason": None,
        "intent": "llm",
        "tools_used": assistant.tools_used,
        "reply": reply,
        "data": assistant.data,
        "actions": assistant.actions,
        "context": {"last_location": assistant.last_location, "last_intent": assistant.last_intent, "last_trip": assistant.last_trip},
        "generated_at": utc_now_iso(),
    }
