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
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    environment: str = os.getenv("AEGIS_ENV", "development")
    allowed_origins: list[str] = field(
        default_factory=lambda: _list("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    )
    # Identifies this application to OpenStreetMap Nominatim, as its usage policy requires.
    nominatim_user_agent: str = os.getenv("NOMINATIM_USER_AGENT", "AEGIS-NEXUS/0.4 (Winter Hacks 2026 project)")
    weather_cache_seconds: int = int(os.getenv("WEATHER_CACHE_SECONDS", "600"))
    http_timeout_seconds: float = float(os.getenv("HTTP_TIMEOUT_SECONDS", "10"))


settings = Settings()
