"""Storage for risk assessments.

STORAGE_BACKEND=memory   (default) — process memory, lost on restart; per-instance on Lambda
STORAGE_BACKEND=sqlite   (local persistence) — file at SQLITE_PATH (default backend/data/assessments.db);
                         survives restarts; single machine only — not for Lambda (its disk is ephemeral)
STORAGE_BACKEND=dynamodb (AWS) — table name from ASSESSMENTS_TABLE; items expire after 30 days (TTL)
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


def _create_store():
    backend = os.getenv("STORAGE_BACKEND", "memory").lower()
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
