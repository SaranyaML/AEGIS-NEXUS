"""Open-Meteo client: multi-location prefetch and 429 retry (MOCKED transport, no network)."""

import asyncio
import unittest
from unittest import mock

import httpx

from app.services import open_meteo


def _payload(lat):
    return {"timezone": "Asia/Kolkata", "utc_offset_seconds": 19800, "elevation": 10, "current": {"temperature_2m": lat},
            "hourly": {"time": []}, "daily": {"time": []}}


class OpenMeteoBatchTest(unittest.TestCase):
    def setUp(self):
        open_meteo._forecast_cache._data.clear()

    def test_prefetch_uses_one_request_for_many_points(self):
        calls = []

        def handler(request):
            calls.append(request.url.params["latitude"])
            lats = request.url.params["latitude"].split(",")
            return httpx.Response(200, json=[_payload(float(x)) for x in lats])

        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        points = [(16.1 + i, 80.1 + i) for i in range(7)]
        with mock.patch.object(open_meteo, "get_client", lambda: client):
            async def run():
                await open_meteo.prefetch_forecasts(points)
                return [await open_meteo.fetch_forecast_raw(*p) for p in points]

            raws = asyncio.run(run())
        self.assertEqual(len(calls), 1)  # one HTTP request for 7 points, the rest served from cache
        self.assertEqual([r["current"]["temperature_2m"] for r in raws], [round(p[0], 4) for p in points])

    def test_retries_once_after_429(self):
        responses = [httpx.Response(429, headers={"retry-after": "0"}), httpx.Response(200, json=_payload(1.0))]
        client = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: responses.pop(0)))
        with mock.patch.object(open_meteo, "get_client", lambda: client):
            raw = asyncio.run(open_meteo.fetch_forecast_raw(20.0, 80.0))
        self.assertEqual(raw["current"]["temperature_2m"], 1.0)

    def test_second_429_is_reported_not_faked(self):
        client = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(429, headers={"retry-after": "0"})))
        with mock.patch.object(open_meteo, "get_client", lambda: client):
            with self.assertRaises(open_meteo.UpstreamError) as ctx:
                asyncio.run(open_meteo.fetch_forecast_raw(21.0, 80.0))
        self.assertIn("429", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
