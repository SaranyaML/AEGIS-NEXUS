"""Storage for risk assessments.

Phase 4: in-memory store (lost on restart). Phase 7 adds a DynamoDB implementation
with the same interface, selected by the STORAGE_BACKEND environment variable.
"""

from collections import deque
from typing import Any


class MemoryAssessmentStore:
    kind = "memory"

    def __init__(self, max_items: int = 200):
        self._items: deque[dict[str, Any]] = deque(maxlen=max_items)

    def save(self, record: dict[str, Any]) -> None:
        self._items.appendleft(record)

    def recent(self, limit: int = 20) -> list[dict[str, Any]]:
        return list(self._items)[:limit]


store = MemoryAssessmentStore()
