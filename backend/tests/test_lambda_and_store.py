"""Lambda adapter + DynamoDB store tests (no AWS needed: a fake table records the calls)."""

import json
import unittest
from decimal import Decimal

from app.services.store import DynamoAssessmentStore, from_dynamo, to_dynamo


def http_api_event(path: str, method: str = "GET", origin: str = "http://localhost:5173") -> dict:
    return {
        "version": "2.0",
        "routeKey": "$default",
        "rawPath": path,
        "rawQueryString": "",
        "headers": {"host": "example.execute-api.ap-south-1.amazonaws.com", "origin": origin},
        "requestContext": {
            "http": {"method": method, "path": path, "protocol": "HTTP/1.1", "sourceIp": "127.0.0.1", "userAgent": "test"},
            "stage": "$default",
            "requestId": "test",
            "routeKey": "$default",
            "accountId": "123",
            "apiId": "api",
            "domainName": "example.execute-api.ap-south-1.amazonaws.com",
            "domainPrefix": "example",
            "time": "20/Dec/2026:00:00:00 +0000",
            "timeEpoch": 0,
        },
        "isBase64Encoded": False,
    }


class FakeTable:
    def __init__(self):
        self.items = []

    def put_item(self, Item):  # noqa: N803 (boto3 naming)
        self.items.append(Item)

    def query(self, **_kwargs):
        return {"Items": list(reversed(self.items))}


class LambdaHandlerTests(unittest.TestCase):
    def test_health_through_lambda_handler(self):
        from app.lambda_handler import handler

        res = handler(http_api_event("/health"), None)
        self.assertEqual(res["statusCode"], 200)
        body = json.loads(res["body"])
        self.assertEqual(body["status"], "ok")

    def test_unknown_route_is_404(self):
        from app.lambda_handler import handler

        res = handler(http_api_event("/nope"), None)
        self.assertEqual(res["statusCode"], 404)


class DynamoStoreTests(unittest.TestCase):
    def test_float_round_trip(self):
        data = {"score": 62, "lat": 34.0837, "nested": {"t": -4.2, "none": None}, "list": [1.5, 2]}
        stored = to_dynamo(data)
        self.assertIsInstance(stored["lat"], Decimal)
        self.assertNotIn("none", stored["nested"])
        self.assertEqual(from_dynamo(stored), {"score": 62, "lat": 34.0837, "nested": {"t": -4.2}, "list": [1.5, 2]})

    def test_save_and_recent(self):
        store = DynamoAssessmentStore.__new__(DynamoAssessmentStore)
        store.table = FakeTable()
        store.save({"id": "a1", "name": "Srinagar", "lat": 34.08, "lon": 74.8, "generated_at": "2026-12-20T00:00:00+00:00", "score": 62,
                    "level": {"id": "high", "label": "High", "min": 50, "max": 74}, "main_factors": ["Fog / low visibility"]})
        item = store.table.items[0]
        self.assertEqual(item["pk"], "ASSESSMENT")
        self.assertTrue(item["sk"].startswith("2026-12-20T00:00:00"))
        self.assertIn("expires_at", item)
        recent = store.recent(5)
        self.assertEqual(recent[0]["name"], "Srinagar")
        self.assertEqual(recent[0]["lat"], 34.08)
        self.assertNotIn("pk", recent[0])


if __name__ == "__main__":
    unittest.main()
