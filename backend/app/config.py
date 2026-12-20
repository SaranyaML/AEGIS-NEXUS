"""Runtime configuration, read from environment variables (and backend/.env locally).

Never hard-code secrets here: set them in the environment or in an untracked .env file.
"""

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

# Load backend/.env by path, so it works whatever directory the server is started from.
load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def _list(name: str, default: str) -> list[str]:
    # Trailing slashes are dropped: browsers send "https://site.app", never "https://site.app/".
    return [item.strip().rstrip("/") for item in os.getenv(name, default).split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    environment: str = os.getenv("AEGIS_ENV", "development")
    allowed_origins: list[str] = field(
        # The deployed Vercel frontend is included so production works even if ALLOWED_ORIGINS is unset.
        # Setting ALLOWED_ORIGINS replaces this whole list.
        default_factory=lambda: _list(
            "ALLOWED_ORIGINS",
            "https://aegis-nexus-coral.vercel.app,http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
        )
    )
    # Optional full-match regex for extra origins, e.g. per-deployment preview URLs on Cloudflare Pages.
    allowed_origin_regex: str = os.getenv("ALLOWED_ORIGIN_REGEX", "").strip()
    # Identifies this application to OpenStreetMap Nominatim, as its usage policy requires.
    nominatim_user_agent: str = os.getenv("NOMINATIM_USER_AGENT", "AEGIS-NEXUS/0.4 (Winter Hacks 2026 project)")
    weather_cache_seconds: int = int(os.getenv("WEATHER_CACHE_SECONDS", "600"))
    http_timeout_seconds: float = float(os.getenv("HTTP_TIMEOUT_SECONDS", "10"))

    # ---- NEXUS JARVIS language model (optional; the local rule-based parser is always the fallback) ----
    # JARVIS_LLM_PROVIDER: "gemini" | "bedrock" | "none". Empty = gemini if GEMINI_API_KEY is set, else none.
    # Bedrock is never chosen automatically, because its model calls are billed to your AWS account.
    jarvis_llm_provider: str = os.getenv("JARVIS_LLM_PROVIDER", "").strip().lower()
    gemini_api_key: str = field(default=os.getenv("GEMINI_API_KEY", "").strip(), repr=False)
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
    # Any Bedrock model that supports the Converse API with tool use, enabled in your account and region.
    bedrock_model_id: str = os.getenv("BEDROCK_MODEL_ID", "amazon.nova-lite-v1:0").strip()
    aws_region: str = os.getenv("AWS_REGION", os.getenv("AWS_DEFAULT_REGION", "us-east-1")).strip()
    llm_timeout_seconds: float = float(os.getenv("LLM_TIMEOUT_SECONDS", "25"))


settings = Settings()
