"""Local (rule-based) natural-language command parser for NEXUS JARVIS.

Turns a sentence into an intent + entities using ordered regular expressions.
This is deliberately transparent and deterministic: it is the offline fallback,
and the same intent names are used when an LLM provider is plugged in later.
"""

import re
from dataclasses import dataclass, field

NAV_TARGETS = {
    "dashboard": "/",
    "command centre": "/",
    "command center": "/",
    "home": "/",
    "earth": "/earth",
    "3d earth": "/earth",
    "globe": "/earth",
    "map": "/earth",
    "risk": "/risk",
    "risk analytics": "/risk",
    "analytics": "/risk",
    "alerts": "/alerts",
    "alert centre": "/alerts",
    "alert center": "/alerts",
    "notifications": "/alerts",
    "travel": "/travel",
    "nexus travel": "/travel",
    "christmas": "/christmas",
    "christmas explorer": "/christmas",
    "resources": "/resources",
    "resource forecasting": "/resources",
    "predictive": "/predictive",
    "predictive winter intelligence": "/predictive",
    "winter intelligence": "/predictive",
    "outlook": "/predictive",
    "forecast outlook": "/predictive",
    "geospatial": "/geospatial",
    "geospatial intelligence": "/geospatial",
    "comparison": "/geospatial",
    "settings": "/settings",
    "preferences": "/settings",
    "system": "/system",
    "system monitor": "/system",
    "monitor": "/system",
    "status": "/system",
    "jarvis": "/jarvis",
}

PRONOUNS = {"it", "there", "here", "this", "that", "this place", "that place", "this location", "that location"}

_TRAILING = re.compile(
    r"(\s+(please|now|right now|today|tonight|for me|thanks|thank you|on the map|on the globe|weather|conditions))+$",
    re.I,
)


def clean_place(text: str) -> str:
    s = text.strip().strip(".?!,;:'\"").strip()
    s = re.sub(r"^(the|a|an)\s+", "", s, flags=re.I)
    s = _TRAILING.sub("", s).strip().strip(".?!,")
    return s[:80]


@dataclass
class Parsed:
    intent: str
    entities: dict = field(default_factory=dict)


# Ordered (intent, pattern). First match wins; more specific patterns come first.
_P = lambda p: re.compile(p, re.I)  # noqa: E731
RULES: list[tuple[str, re.Pattern]] = [
    ("help", _P(r"^(help|what can you do|what do you do|commands|capabilities|how do (i|you) use)\b")),
    ("greeting", _P(r"^(hi|hello|hey|good (morning|afternoon|evening)|namaste)\b[\s!.,]*(jarvis)?[\s!.]*$")),
    ("theme", _P(r"\b(switch|change|set|turn|use)\b.*\b(?P<theme>light|dark)\b")),
    (
        "plan_trip",
        _P(r"(?:plan|organi[sz]e|prepare)?\s*(?:a|my)?\s*(?:christmas\s+|holiday\s+|road\s+)?(?:trip|journey|route|travel|drive)\s+from\s+(?P<a>.+?)\s+to\s+(?P<b>.+)$"),
    ),
    ("route_weather", _P(r"\b(weather|conditions|risk)\b.*\b(along|on|for)\b\s+(my|the)\s+(route|journey|trip)")),
    ("christmas", _P(r"\bchristmas\b.*\b(destination|place|spot|idea|event|trip)s?\b|\b(find|suggest|show|recommend)\b.*\b(christmas|festive)\b")),
    ("budget", _P(r"\bbudget\b")),
    ("checklist", _P(r"\b(checklist|packing list|what should i (pack|carry|take))\b")),
    ("summary", _P(r"\b(summari[sz]e|summary|intelligence report|status report|brief me|briefing|situation report)\b")),
    ("elevated", _P(r"\b(elevated|high|highest|severe|dangerous|worst)\b.*\brisk\b|\bwhich\b.*\b(locations|places|cities)\b.*\brisk\b|\brisky\b")),
    ("risk_map", _P(r"\brisk\s+(map|layer|overlay)\b")),
    (
        "compare",
        _P(r"\bcompare\s+(?:the\s+)?(?:weather|risk|conditions|temperature)?\s*(?:between|of|for|in|at)?\s*(?P<a>.+?)\s+(?:and|with|vs\.?|versus|to)\s+(?P<b>.+)$"),
    ),
    ("compare", _P(r"^(?P<a>[\w\s,.'-]+?)\s+(?:vs\.?|versus)\s+(?P<b>[\w\s,.'-]+)$")),
    ("add_watchlist", _P(r"^(?:please\s+)?(?:add|watch|monitor|track)\s+(?P<p>.+?)(?:\s+to\s+(?:my\s+|the\s+)?watch\s*list)?$")),
    (
        "weather",
        _P(r"\b(?:weather|temperature|forecast|conditions)\s+(?:like\s+)?(?:in|at|for|of|near)\s+(?P<p>.+)$"),
    ),
    ("weather", _P(r"\bis it (?:cold|foggy|raining|snowing|windy) in (?P<p>.+)$")),
    (
        "analyse",
        _P(r"\b(?:analy[sz]e|assess|evaluate|inspect|check)\s+(?:the\s+)?(?:winter\s+)?(?:risk\s+)?(?:in|for|at|of)?\s*(?P<p>.+)$"),
    ),
    ("analyse", _P(r"\b(?:winter\s+)?risk\s+(?:in|for|at|of|near)\s+(?P<p>.+)$")),
    ("navigate", _P(r"^(?:open|go to|show(?: me)?|take me to|navigate to|switch to)\s+(?:the\s+)?(?P<t>[a-z0-9 ]+?)\s*(?:page|module|section|screen|tab)?$")),
    ("follow_up", _P(r"^(?:and\s+)?(?:what|how)\s+about\s+(?P<p>.+)$")),
    (
        "show",
        _P(r"\b(?:show(?:\s+me)?|zoom(?:\s+in)?(?:\s+(?:into|to|on))?|fly\s+to|go\s+to|take\s+me\s+to|find|locate|where\s+is|explore|navigate\s+to|display)\s+(?P<p>.+)$"),
    ),
]


def parse(text: str) -> Parsed:
    t = " ".join(text.split())
    for intent, pattern in RULES:
        m = pattern.search(t)
        if not m:
            continue
        g = {k: v for k, v in m.groupdict().items() if v}
        if intent == "navigate":
            target = g.get("t", "").strip().lower()
            if target in NAV_TARGETS:
                return Parsed("navigate", {"path": NAV_TARGETS[target], "target": target})
            continue  # e.g. "show India" → falls through to "show"
        if intent == "theme":
            return Parsed("theme", {"theme": g["theme"].lower()})
        if "p" in g:
            place = clean_place(g["p"])
            if not place:
                continue
            return Parsed(intent, {"place": place})
        if "a" in g and "b" in g:
            return Parsed(intent, {"a": clean_place(g["a"]), "b": clean_place(g["b"])})
        return Parsed(intent, {})
    return Parsed("unknown", {})


def is_pronoun(place: str) -> bool:
    return place.strip().lower() in PRONOUNS
