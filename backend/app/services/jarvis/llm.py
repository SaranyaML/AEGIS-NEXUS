"""NEXUS JARVIS language-model layer (Google Gemini API or Amazon Bedrock).

The model never answers from memory about weather, places, risk or routes: it is given the same real tools
the local command parser uses (the Assistant's do_* handlers — geocoding, Open-Meteo, the rule-based risk
engine, OSRM travel planning) and must call them. Tool results are real data; the model only chooses tools
and writes the reply. Any failure (no credentials, timeout, quota, network) makes the caller fall back to
the local rule-based parser, and the reply says so.

Credentials come from environment variables only (backend/.env locally, Lambda environment / IAM role on
AWS). Nothing here is sent to the browser.
"""

from __future__ import annotations

import asyncio
import json
import time
from typing import TYPE_CHECKING, Any

import httpx

from app.config import settings
from app.services.runtime import get_client, record_failure, record_success, source_status, utc_now_iso

if TYPE_CHECKING:  # pragma: no cover
    from app.services.jarvis.assistant import Assistant

SOURCE = "llm"
MAX_TOOL_ROUNDS = 4
GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta"


class LLMUnavailable(Exception):
    """The language model could not produce a reply; message is safe to show to users."""


# ---------------------------------------------------------------- configuration

def provider_config() -> dict[str, Any]:
    """Which provider is selected and whether it has what it needs (no network calls)."""
    choice = settings.jarvis_llm_provider or ("gemini" if settings.gemini_api_key else "none")
    if choice in {"none", "local", "off"}:
        return {
            "provider": None,
            "model": None,
            "configured": False,
            "reason": "No language model configured: set GEMINI_API_KEY (or JARVIS_LLM_PROVIDER=bedrock with AWS credentials) in backend/.env",
        }
    if choice == "gemini":
        ok = bool(settings.gemini_api_key)
        return {
            "provider": "gemini",
            "model": settings.gemini_model,
            "configured": ok,
            "reason": None if ok else "JARVIS_LLM_PROVIDER=gemini but GEMINI_API_KEY is not set",
        }
    if choice == "bedrock":
        try:
            import boto3

            creds = boto3.Session().get_credentials()
        except Exception:  # noqa: BLE001
            creds = None
        return {
            "provider": "bedrock",
            "model": settings.bedrock_model_id,
            "region": settings.aws_region,
            "configured": creds is not None,
            "reason": None if creds else "JARVIS_LLM_PROVIDER=bedrock but no AWS credentials were found (run `aws configure` or use an IAM role)",
        }
    return {"provider": None, "model": None, "configured": False, "reason": f"Unknown JARVIS_LLM_PROVIDER “{choice}” (use gemini, bedrock or none)"}


def status() -> dict[str, Any]:
    """Configuration plus the outcome of the most recent REAL model call."""
    cfg = provider_config()
    last = source_status().get(SOURCE)
    return {**cfg, "last_call": last, "verified": bool(cfg["configured"] and last and last.get("state") == "online")}


# ---------------------------------------------------------------- tools

def _obj(props: dict[str, str] | None = None, required: list[str] | None = None) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": {k: {"type": "string", "description": v} for k, v in (props or {}).items()},
        "required": required or [],
    }


PLACE = {"place": "Place name (city, district, state, country), or 'it' for the place discussed last"}
# name -> (description, JSON schema, Assistant handler, argument mapping)
TOOLS: dict[str, tuple[str, dict[str, Any], str]] = {
    "show_place": ("Fly the 3D Earth to a place and show it.", _obj(PLACE, ["place"]), "do_show"),
    "analyse_winter_risk": (
        "Live weather plus the AEGIS rule-based winter-risk score (0-100) and its contributing factors for a place.",
        _obj(PLACE, ["place"]),
        "do_analyse",
    ),
    "get_weather": ("Current weather for a place (Open-Meteo).", _obj(PLACE, ["place"]), "do_weather"),
    "compare_places": (
        "Compare current weather and winter risk of two places.",
        _obj({"a": "First place", "b": "Second place"}, ["a", "b"]),
        "do_compare",
    ),
    "elevated_risk_locations": ("Watched locations whose winter risk is Moderate or higher right now.", _obj(), "do_elevated"),
    "open_risk_map": ("Open the 3D Earth with the risk layer showing every watched location.", _obj(), "do_risk_map"),
    "summarise_watchlist": ("Intelligence summary of the user's watched locations.", _obj(), "do_summary"),
    "plan_trip": (
        "Plan a road trip: OSRM route, distance, duration and winter risk along the route.",
        _obj({"a": "Start place", "b": "Destination"}, ["a", "b"]),
        "do_plan_trip",
    ),
    "route_weather": ("Weather and risk along the most recently planned trip.", _obj(), "do_route_weather"),
    "christmas_destinations": ("Sample Christmas destinations with live weather and risk.", _obj(), "do_christmas"),
    "trip_budget": ("Estimated budget for the most recently planned trip.", _obj(), "do_budget"),
    "travel_checklist": ("Winter travel safety checklist.", _obj(), "do_checklist"),
    "add_to_watchlist": ("Add a place to the user's watchlist.", _obj(PLACE, ["place"]), "do_add_watchlist"),
    "open_page": (
        "Open an app module: dashboard, earth, risk, alerts, travel, christmas, resources, predictive, geospatial, jarvis, system, settings.",
        _obj({"target": "Module name"}, ["target"]),
        "do_navigate",
    ),
    "set_theme": ("Switch the app theme.", {"type": "object", "properties": {"theme": {"type": "string", "enum": ["dark", "light"]}}, "required": ["theme"]}, "do_theme"),
}


async def run_tool(assistant: Assistant, name: str, args: dict[str, Any]) -> dict[str, Any]:
    """Execute one tool with the real Assistant handler; returns what the model sees."""
    from app.services.jarvis.parser import NAV_TARGETS as PAGES  # local import: avoid a cycle
    from app.services.runtime import UpstreamError

    spec = TOOLS.get(name)
    if not spec:
        return {"error": f"Unknown tool {name}"}
    handler = getattr(assistant, spec[2])
    args = {k: str(v)[:120] for k, v in (args or {}).items() if v is not None}
    try:
        if name == "open_page":
            target = args.get("target", "").lower().strip()
            path = PAGES.get(target) or PAGES.get(target.replace(" page", ""))
            if not path:
                return {"error": f"No module called {target}"}
            text = await handler(path=path, target=target)
        elif name == "set_theme":
            text = await handler(theme=args.get("theme", "dark"))
        else:
            text = await handler(**args)
    except UpstreamError as exc:
        return {"error": f"A data service failed: {exc}"}
    except TypeError:
        return {"error": "Missing or invalid arguments"}
    assistant.tools_used.append(name)
    result: dict[str, Any] = {"result": text}
    if assistant.data is not None:
        compact = json.dumps(assistant.data, default=str)
        result["data"] = json.loads(compact) if len(compact) <= 6000 else {"note": "large result shown to the user as cards", "type": assistant.data.get("type")}
    return result


def _system_prompt(assistant: Assistant) -> str:
    ctx = assistant.context or {}
    watch = ", ".join(w.get("name", "") for w in (ctx.get("watchlist") or [])[:12]) or "none"
    last = (assistant.last_location or {}).get("name") or "none"
    return (
        "You are NEXUS JARVIS, the assistant inside AEGIS NEXUS, a winter-intelligence, geospatial and smart-travel app "
        "focused on India. "
        f"Today (UTC) is {utc_now_iso()[:10]}. The user's watchlist: {watch}. Place discussed last: {last}.\n"
        "Rules:\n"
        "- For ANY weather, temperature, visibility, risk score, route, distance or place fact, call a tool. Never state numbers "
        "that did not come from a tool result in this conversation.\n"
        "- The winter-risk score is a transparent rule-based engine (cold, fog, rain, snow/ice, wind), not machine learning, "
        "and a planning estimate, not an official warning.\n"
        "- If a tool returns an error, say plainly what failed. Do not guess.\n"
        "- Never call a trip or place 'safe'. Report the risk level and score, and say it is a planning estimate.\n"
        "- Tools return current conditions and the next-24-hour risk (trips: risk at the computed arrival times for a departure now). "
        "If the user asks about a different time, say what time the data actually covers.\n"
        "- When the user wants to see a place or map, use show_place / open_risk_map / open_page so the app navigates.\n"
        "- Reply in plain text (no markdown tables), at most about 120 words. The app shows tool results as cards, so "
        "summarise rather than repeat every number.\n"
        "- Politely decline requests unrelated to weather, winter safety, places, travel or this app."
    )


def _history(assistant: Assistant) -> list[dict[str, str]]:
    """Recent turns from the browser (user/assistant text only), oldest first, alternating, starting with user."""
    turns = []
    for t in (assistant.context.get("history") or [])[-8:]:
        role = "user" if t.get("role") == "user" else "assistant"
        text = (t.get("text") or "").strip()[:1000]
        if not text:
            continue
        if turns and turns[-1]["role"] == role:
            turns[-1]["text"] += "\n" + text
        else:
            turns.append({"role": role, "text": text})
    while turns and turns[0]["role"] != "user":
        turns.pop(0)
    if turns and turns[-1]["role"] == "user":  # the current message is appended separately
        turns.pop()
    return turns


# ---------------------------------------------------------------- Gemini (REST, function calling)

def _gemini_schema(schema: dict[str, Any]) -> dict[str, Any]:
    return schema  # Gemini accepts this OpenAPI subset as-is


async def _gemini(assistant: Assistant, message: str) -> str:
    url = f"{GEMINI_BASE}/models/{settings.gemini_model}:generateContent"
    headers = {"x-goog-api-key": settings.gemini_api_key, "Content-Type": "application/json"}
    contents = [
        {"role": "user" if t["role"] == "user" else "model", "parts": [{"text": t["text"]}]} for t in _history(assistant)
    ]
    contents.append({"role": "user", "parts": [{"text": message}]})
    body_base = {
        "systemInstruction": {"parts": [{"text": _system_prompt(assistant)}]},
        "tools": [{"functionDeclarations": [
            {"name": n, "description": d, "parameters": _gemini_schema(s)} for n, (d, s, _) in TOOLS.items()
        ]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 1024},
    }
    for _ in range(MAX_TOOL_ROUNDS + 1):
        try:
            res = await get_client().post(url, headers=headers, json={**body_base, "contents": contents}, timeout=settings.llm_timeout_seconds)
        except httpx.HTTPError as exc:
            raise LLMUnavailable(f"Gemini not reachable ({type(exc).__name__})") from exc
        if res.status_code != 200:
            raise LLMUnavailable(f"Gemini returned HTTP {res.status_code}: {_gemini_error(res)}")
        data = res.json()
        cand = (data.get("candidates") or [{}])[0]
        content = cand.get("content") or {}
        parts = content.get("parts") or []
        calls = [p["functionCall"] for p in parts if "functionCall" in p]
        if not calls:
            text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
            if not text:
                raise LLMUnavailable(f"Gemini returned no text (finish reason {cand.get('finishReason', 'unknown')})")
            return text
        contents.append(content)
        responses = []
        for call in calls:
            out = await run_tool(assistant, call.get("name", ""), call.get("args") or {})
            responses.append({"functionResponse": {"name": call.get("name", ""), "response": out}})
        contents.append({"role": "user", "parts": responses})
    raise LLMUnavailable("Gemini used too many tool steps")


def _gemini_error(res: httpx.Response) -> str:
    try:
        return str(res.json().get("error", {}).get("message", ""))[:200]
    except ValueError:
        return res.text[:200]


# ---------------------------------------------------------------- Amazon Bedrock (Converse API, tool use)

_bedrock_client = None


def _bedrock():
    global _bedrock_client
    if _bedrock_client is None:
        import boto3
        from botocore.config import Config

        _bedrock_client = boto3.client(
            "bedrock-runtime",
            region_name=settings.aws_region,
            config=Config(read_timeout=settings.llm_timeout_seconds, connect_timeout=5, retries={"max_attempts": 1}),
        )
    return _bedrock_client


async def _bedrock_converse(**kwargs: Any) -> dict[str, Any]:
    try:
        return await asyncio.to_thread(_bedrock().converse, **kwargs)
    except Exception as exc:  # botocore ClientError / EndpointConnectionError / NoCredentialsError …
        code = getattr(exc, "response", {}).get("Error", {}).get("Code") if hasattr(exc, "response") else None
        msg = getattr(exc, "response", {}).get("Error", {}).get("Message", "") if hasattr(exc, "response") else str(exc)
        raise LLMUnavailable(f"Bedrock {code or type(exc).__name__}: {str(msg)[:200]}") from exc


async def _bedrock_chat(assistant: Assistant, message: str) -> str:
    messages = [{"role": t["role"], "content": [{"text": t["text"]}]} for t in _history(assistant)]
    messages.append({"role": "user", "content": [{"text": message}]})
    tool_config = {"tools": [{"toolSpec": {"name": n, "description": d, "inputSchema": {"json": s}}} for n, (d, s, _) in TOOLS.items()]}
    for _ in range(MAX_TOOL_ROUNDS + 1):
        res = await _bedrock_converse(
            modelId=settings.bedrock_model_id,
            system=[{"text": _system_prompt(assistant)}],
            messages=messages,
            toolConfig=tool_config,
            inferenceConfig={"maxTokens": 1024, "temperature": 0.3},
        )
        msg = res.get("output", {}).get("message", {})
        blocks = msg.get("content") or []
        uses = [b["toolUse"] for b in blocks if "toolUse" in b]
        if not uses:
            text = "".join(b.get("text", "") for b in blocks).strip()
            if not text:
                raise LLMUnavailable(f"Bedrock returned no text (stop reason {res.get('stopReason')})")
            return text
        messages.append(msg)
        results = []
        for use in uses:
            out = await run_tool(assistant, use.get("name", ""), use.get("input") or {})
            results.append({"toolResult": {"toolUseId": use["toolUseId"], "content": [{"json": out}], "status": "error" if "error" in out else "success"}})
        messages.append({"role": "user", "content": results})
    raise LLMUnavailable("Bedrock used too many tool steps")


# ---------------------------------------------------------------- entry points

async def chat(assistant: Assistant, message: str) -> str:
    """One JARVIS turn through the configured model. Raises LLMUnavailable on any failure."""
    cfg = provider_config()
    if not cfg["configured"]:
        raise LLMUnavailable(cfg["reason"])
    runner = _gemini if cfg["provider"] == "gemini" else _bedrock_chat
    try:
        text = await asyncio.wait_for(runner(assistant, message), timeout=settings.llm_timeout_seconds + 5)
    except asyncio.TimeoutError as exc:
        record_failure(SOURCE, f"timed out after {settings.llm_timeout_seconds + 5:.0f} s")
        raise LLMUnavailable("The language model timed out") from exc
    except LLMUnavailable as exc:
        record_failure(SOURCE, str(exc))
        raise
    record_success(SOURCE)
    return text


PROBE_INTERVAL = 600  # seconds; a probe is a real (tiny) model call
_probe_lock = asyncio.Lock()
_last_probe = float("-inf")  # not 0.0: monotonic() starts near 0 on a fresh VM
_last_probe_result: dict[str, Any] = {}


async def probe() -> dict[str, Any]:
    """Verify the configured model with one minimal real call (at most once every 10 minutes)."""
    global _last_probe, _last_probe_result
    cfg = provider_config()
    if not cfg["configured"]:
        return {"ok": False, "configured": False, "detail": cfg["reason"]}
    async with _probe_lock:
        if time.monotonic() - _last_probe < PROBE_INTERVAL and _last_probe_result.get("model") == cfg["model"]:
            return {**_last_probe_result, "cached": True}
        started = time.perf_counter()
        try:
            if cfg["provider"] == "gemini":
                res = await get_client().post(
                    f"{GEMINI_BASE}/models/{settings.gemini_model}:generateContent",
                    headers={"x-goog-api-key": settings.gemini_api_key},
                    json={"contents": [{"role": "user", "parts": [{"text": "Reply with the word OK."}]}],
                          "generationConfig": {"maxOutputTokens": 16, "temperature": 0}},
                    timeout=15,
                )
                if res.status_code != 200:
                    raise LLMUnavailable(f"Gemini returned HTTP {res.status_code}: {_gemini_error(res)}")
            else:
                await _bedrock_converse(
                    modelId=settings.bedrock_model_id,
                    messages=[{"role": "user", "content": [{"text": "Reply with the word OK."}]}],
                    inferenceConfig={"maxTokens": 5, "temperature": 0},
                )
            record_success(SOURCE)
            result = {"ok": True, "configured": True, "detail": f"Model call succeeded in {round((time.perf_counter() - started) * 1000)} ms"}
        except LLMUnavailable as exc:
            record_failure(SOURCE, str(exc))
            result = {"ok": False, "configured": True, "detail": str(exc)}
        except httpx.HTTPError as exc:
            record_failure(SOURCE, type(exc).__name__)
            result = {"ok": False, "configured": True, "detail": f"Not reachable ({type(exc).__name__})"}
        _last_probe = time.monotonic()
        _last_probe_result = {**result, "provider": cfg["provider"], "model": cfg["model"], "checked_at": utc_now_iso()}
        return _last_probe_result
