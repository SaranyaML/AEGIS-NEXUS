"""Storage for risk assessments.

STORAGE_BACKEND=memory   (default) — process memory, lost on restart; per-instance on Lambda
STORAGE_BACKEND=sqlite   (local persistence) — file at SQLITE_PATH (default backend/data/assessments.db);
                         survives restarts; single machine only — not for Lambda (its disk is ephemeral)
STORAGE_BACKEND=dynamodb (AWS) — table name from ASSESSMENTS_TABLE; items expire after 30 days (TTL)
STORAGE_BACKEND=redis    (Upstash Redis over HTTPS, e.g. from Vercel Storage) — persistent and shared by
                         every serverless instance. Chosen automatically when STORAGE_BACKEND is unset and
                         KV_REST_API_URL + KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL + _TOKEN) exist.
"""

import json
import logging
import os
import sqlite3
import threading
import time
from collections import deque
from decimal import Decimal
from typing import Any

logger = logging.getLogger("aegis.store")
TTL_DAYS = 30


class MemoryAssessmentStore:
    kind = "memory"

    def __init__(self, max_items: int = 200):
        self._items: deque[dict[str, Any]] = deque(maxlen=max_items)

    def save(self, record: dict[str, Any]) -> None:
        self._items.appendleft(record)

    def recent(self, limit: int = 20) -> list[dict[str, Any]]:
        return list(self._items)[:limit]

    fallback_reason = ""

    def describe(self) -> str:
        base = "In memory: lost when the backend restarts; not shared between instances"
        return f"{self.fallback_reason}. {base}" if self.fallback_reason else base

    def check(self) -> dict[str, Any]:
        detail = f"{len(self._items)} assessments held in memory"
        if self.fallback_reason:
            detail = f"{self.fallback_reason}; {detail}"
        return {"kind": self.kind, "persistent": False, "detail": detail}


class SqliteAssessmentStore:
    """Persistent local store: one SQLite file, newest-first queries, 30-day retention."""

    kind = "sqlite"

    def __init__(self, path: str):
        self.path = os.path.abspath(path)
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(self.path, check_same_thread=False)
        with self._lock, self._conn:
            self._conn.execute(
                "CREATE TABLE IF NOT EXISTS assessments ("
                "id TEXT PRIMARY KEY, generated_at TEXT NOT NULL, expires_at INTEGER NOT NULL, body TEXT NOT NULL)"
            )
            self._conn.execute("CREATE INDEX IF NOT EXISTS ix_generated ON assessments (generated_at DESC)")
            self._conn.execute("DELETE FROM assessments WHERE expires_at < ?", (int(time.time()),))

    def save(self, record: dict[str, Any]) -> None:
        try:
            with self._lock, self._conn:
                self._conn.execute(
                    "INSERT OR REPLACE INTO assessments (id, generated_at, expires_at, body) VALUES (?, ?, ?, ?)",
                    (record["id"], record["generated_at"], int(time.time()) + TTL_DAYS * 86400, json.dumps(record)),
                )
        except Exception:  # storage must never break a risk response
            logger.exception("Could not save assessment %s", record.get("id"))

    def recent(self, limit: int = 20) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT body FROM assessments ORDER BY generated_at DESC LIMIT ?", (limit,)
            ).fetchall()
        return [json.loads(r[0]) for r in rows]

    def describe(self) -> str:
        return f"SQLite file {os.path.basename(self.path)}: persists across restarts (this machine only)"

    def check(self) -> dict[str, Any]:
        with self._lock:
            (count,) = self._conn.execute("SELECT COUNT(*) FROM assessments").fetchone()
        return {"kind": self.kind, "persistent": True, "detail": f"Read OK: {count} stored assessments"}


def to_dynamo(value: Any) -> Any:
    """DynamoDB needs Decimal instead of float."""
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {k: to_dynamo(v) for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return [to_dynamo(v) for v in value]
    return value


def from_dynamo(value: Any) -> Any:
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, dict):
        return {k: from_dynamo(v) for k, v in value.items()}
    if isinstance(value, list):
        return [from_dynamo(v) for v in value]
    return value


class DynamoAssessmentStore:
    """One partition ("ASSESSMENT"), sorted by time — simple and sufficient for recent-history queries."""

    kind = "dynamodb"
    PK = "ASSESSMENT"

    def __init__(self, table_name: str):
        import boto3  # available in the Lambda runtime

        self.table = boto3.resource("dynamodb").Table(table_name)

    def save(self, record: dict[str, Any]) -> None:
        item = to_dynamo(
            {
                **record,
                "pk": self.PK,
                "sk": f"{record['generated_at']}#{record['id']}",
                "expires_at": int(time.time()) + TTL_DAYS * 86400,
            }
        )
        try:
            self.table.put_item(Item=item)
        except Exception:  # storage must never break a risk response
            logger.exception("Could not save assessment %s", record.get("id"))

    def recent(self, limit: int = 20) -> list[dict[str, Any]]:
        from boto3.dynamodb.conditions import Key

        res = self.table.query(KeyConditionExpression=Key("pk").eq(self.PK), ScanIndexForward=False, Limit=limit)
        return [
            {k: v for k, v in from_dynamo(item).items() if k not in {"pk", "sk", "expires_at"}}
            for item in res.get("Items", [])
        ]


def _dynamo_describe(self) -> str:
    return f"Amazon DynamoDB table {self.table.name}: persistent, 30-day TTL"


def _dynamo_check(self) -> dict[str, Any]:
    self.table.load()  # real DescribeTable call
    return {"kind": self.kind, "persistent": True, "detail": f"Table {self.table.name} reachable"}


DynamoAssessmentStore.describe = _dynamo_describe
DynamoAssessmentStore.check = _dynamo_check



def _redis_credentials() -> tuple[str, str]:
    url = os.getenv("KV_REST_API_URL") or os.getenv("UPSTASH_REDIS_REST_URL") or ""
    token = os.getenv("KV_REST_API_TOKEN") or os.getenv("UPSTASH_REDIS_REST_TOKEN") or ""
    return url.strip().rstrip("/"), token.strip()


class RedisAssessmentStore:
    """Persistent store in Upstash Redis via its REST API (no extra dependency, works on serverless).

    One JSON value per assessment (expires after TTL_DAYS) plus a sorted-set index, newest first,
    trimmed to MAX_ITEMS. The token is sent only in the Authorization header and never logged.
    """

    kind = "redis"
    INDEX = "aegis:assessments"
    PREFIX = "aegis:assessment:"
    MAX_ITEMS = 500

    def __init__(self, url: str, token: str, timeout: float = 5.0):
        import httpx

        self.url = url
        self._client = httpx.Client(timeout=timeout, headers={"Authorization": f"Bearer {token}"})

    def _call(self, path: str, body: list) -> Any:
        res = self._client.post(f"{self.url}{path}", json=body)
        if res.status_code != 200:
            raise RuntimeError(f"Redis returned HTTP {res.status_code}")
        data = res.json()
        if isinstance(data, dict) and data.get("error"):
            raise RuntimeError(f"Redis error: {data['error']}")
        return data

    def _command(self, *args: Any) -> Any:
        return self._call("", [str(a) for a in args])["result"]

    def save(self, record: dict[str, Any]) -> None:
        try:
            rid = str(record["id"])
            results = self._call("/pipeline", [
                ["SET", self.PREFIX + rid, json.dumps(record), "EX", str(TTL_DAYS * 86400)],
                ["ZADD", self.INDEX, str(time.time()), rid],
                ["ZREMRANGEBYRANK", self.INDEX, "0", str(-(self.MAX_ITEMS + 1))],
            ])
            errors = [r["error"] for r in results if isinstance(r, dict) and r.get("error")]
            if errors:
                raise RuntimeError(errors[0])
        except Exception as exc:  # noqa: BLE001 — storage must never break a risk response
            logger.error("Could not save assessment %s to Redis (%s)", record.get("id"), type(exc).__name__)

    def recent(self, limit: int = 20) -> list[dict[str, Any]]:
        ids = self._command("ZREVRANGE", self.INDEX, 0, max(limit, 1) - 1) or []
        if not ids:
            return []
        values = self._command("MGET", *[self.PREFIX + i for i in ids]) or []
        return [json.loads(v) for v in values if v]

    def describe(self) -> str:
        return "Upstash Redis: persistent, shared by all backend instances, entries kept 30 days"

    def check(self) -> dict[str, Any]:
        count = self._command("ZCARD", self.INDEX)
        return {"kind": self.kind, "persistent": True, "detail": f"Read OK: {count} stored assessments"}


def _create_store():
    redis_url, redis_token = _redis_credentials()
    backend = os.getenv("STORAGE_BACKEND", "").strip().lower() or ("redis" if redis_url and redis_token else "memory")
    if backend == "redis":
        if not (redis_url and redis_token):
            fallback = MemoryAssessmentStore()
            fallback.fallback_reason = "STORAGE_BACKEND=redis but KV_REST_API_URL / KV_REST_API_TOKEN are not set"
            logger.error(fallback.fallback_reason)
            return fallback
        return RedisAssessmentStore(redis_url, redis_token)
    if backend == "dynamodb":
        table = os.getenv("ASSESSMENTS_TABLE")
        if not table:
            raise RuntimeError("STORAGE_BACKEND=dynamodb requires ASSESSMENTS_TABLE.")
        return DynamoAssessmentStore(table)
    if backend == "sqlite":
        default = os.path.join(os.path.dirname(__file__), "..", "..", "data", "assessments.db")
        path = os.getenv("SQLITE_PATH", default)
        try:
            return SqliteAssessmentStore(path)
        except Exception as exc:  # noqa: BLE001 — e.g. a read-only serverless filesystem (Vercel)
            # Never let storage stop the API from starting: fall back to memory and say so in /health.
            logger.error("SQLite store unavailable at %s (%s); using in-memory storage", path, type(exc).__name__)
            fallback = MemoryAssessmentStore()
            fallback.fallback_reason = f"SQLite unavailable ({type(exc).__name__}); using memory instead"
            return fallback
    return MemoryAssessmentStore()


store = _create_store()
