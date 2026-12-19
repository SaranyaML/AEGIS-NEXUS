"""Unit tests for the rule-based risk engine.  Run:  python -m unittest discover -s tests"""

import unittest

from app.services.risk_engine import assess_hours, level_for


def hour(**overrides):
    base = {
        "time": "2026-12-20T00:00",
        "temperature_2m": 22.0,
        "apparent_temperature": 22.0,
        "relative_humidity_2m": 60,
        "dew_point_2m": 14.0,
        "precipitation": 0.0,
        "snowfall": 0.0,
        "weather_code": 1,
        "visibility": 20000.0,
        "wind_speed_10m": 8.0,
        "wind_gusts_10m": 15.0,
    }
    base.update(overrides)
    return base


def points(result, factor_id):
    return next(f["points"] for f in result["factors"] if f["id"] == factor_id)


class RiskEngineTests(unittest.TestCase):
    def test_mild_weather_is_low(self):
        r = assess_hours([hour() for _ in range(24)])
        self.assertEqual(r["score"], 0)
        self.assertEqual(r["level"]["id"], "low")
        self.assertEqual(r["data_quality"]["rating"], "good")

    def test_dense_fog_scores_30(self):
        hours = [hour() for _ in range(24)]
        hours[5]["visibility"] = 150
        self.assertEqual(points(assess_hours(hours), "fog"), 30)

    def test_cold_threshold_boundaries(self):
        self.assertEqual(points(assess_hours([hour(apparent_temperature=10)] * 24), "cold"), 6)
        self.assertEqual(points(assess_hours([hour(apparent_temperature=10.1)] * 24), "cold"), 0)
        self.assertEqual(points(assess_hours([hour(apparent_temperature=-20)] * 24), "cold"), 35)

    def test_imd_heavy_rain_band(self):
        hours = [hour(precipitation=2.7) for _ in range(24)]  # 64.8 mm/24h → heavy
        self.assertEqual(points(assess_hours(hours), "rain"), 18)

    def test_freezing_precipitation_adds_ice_points(self):
        hours = [hour(temperature_2m=-1, apparent_temperature=-4, precipitation=0.5) for _ in range(24)]
        self.assertEqual(points(assess_hours(hours), "snow_ice"), 10)

    def test_fog_proxy_when_visibility_missing(self):
        hours = [hour(visibility=None, relative_humidity_2m=98, temperature_2m=12, dew_point_2m=11.5) for _ in range(6)]
        r = assess_hours(hours)
        self.assertEqual(points(r, "fog"), 12)
        self.assertTrue(any("estimated" in n for f in r["factors"] for n in f["notes"]))

    def test_score_capped_at_100(self):
        hours = [
            hour(apparent_temperature=-25, visibility=100, precipitation=6, snowfall=2, wind_gusts_10m=100, temperature_2m=-5)
            for _ in range(24)
        ]
        r = assess_hours(hours)
        self.assertEqual(r["score"], 100)
        self.assertEqual(r["level"]["id"], "severe")

    def test_levels(self):
        self.assertEqual(level_for(24)["id"], "low")
        self.assertEqual(level_for(25)["id"], "moderate")
        self.assertEqual(level_for(74)["id"], "high")
        self.assertEqual(level_for(75)["id"], "severe")


if __name__ == "__main__":
    unittest.main()
