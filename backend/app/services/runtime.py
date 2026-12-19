"""Shared runtime helpers: HTTP client, TTL cache and real data-source status tracking."""

import time
from datetime import datetime, timezone
from typing import Any

import httpx

from app.config import settings

_client: httpx.AsyncClient | None = None


def get_client() -> httpx.AsyncClient:
    """One pooled async HTTP client for all upstream calls."""
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=settings.http_timeout_seconds, follow_redirects=True)
    return _client


async def close_client() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


class TTLCache:
    """Small in-memory cache with per-entry expiry (sufficient for a single process / Lambda container)."""

    def __init__(self, ttl_seconds: int, max_items: int = 500):
        self.ttl = ttl_seconds
        self.max_items = max_items
        self._data: dict[str, tuple[float, Any]] = {}

    def get(self, key: str) -> Any | None:
        hit = self._data.get(key)
        if not hit:
            return None
        expires, value = hit
        if expires < time.monotonic():
            self._data.pop(key, None)
            return None
        return value

    def set(self, key: str, value: Any) -> None:
        if len(self._data) >= self.max_items:
            self._data.pop(next(iter(self._data)))
        self._data[key] = (time.monotonic() + self.ttl, value)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# --- Real status of each upstream data source (shown on the System page) ---
_source_status: dict[str, dict[str, Any]] = {}


def record_success(source: str) -> None:
    entry = _source_status.setdefault(source, {})
    entry.update(state="online", last_success=utc_now_iso())


def record_failure(source: str, detail: str) -> None:
    entry = _source_status.setdefault(source, {})
    entry.update(state="offline", last_error=utc_now_iso(), detail=detail)


def source_status() -> dict[str, dict[str, Any]]:
    return {name: dict(value) for name, value in _source_status.items()}


class UpstreamError(Exception):
    """An external data provider failed; message is safe to show to users."""
