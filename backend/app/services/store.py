"""Storage for risk assessments.

STORAGE_BACKEND=memory   (default, local development) — lost on restart
STORAGE_BACKEND=dynamodb (AWS) — table name from ASSESSMENTS_TABLE; items expire after 30 days (TTL)
"""

import logging
import os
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


def _create_store():
    backend = os.getenv("STORAGE_BACKEND", "memory").lower()
    if backend == "dynamodb":
        table = os.getenv("ASSESSMENTS_TABLE")
        if not table:
            raise RuntimeError("STORAGE_BACKEND=dynamodb requires ASSESSMENTS_TABLE.")
        return DynamoAssessmentStore(table)
    return MemoryAssessmentStore()


store = _create_store()
