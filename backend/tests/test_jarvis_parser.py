"""Parser tests: every example command from the project brief must map to the right intent."""

import unittest

from app.services.jarvis.parser import parse

CASES = [
    ("Show India.", "show", {"place": "India"}),
    ("Zoom into Andhra Pradesh.", "show", {"place": "Andhra Pradesh"}),
    ("Analyse Guntur.", "analyse", {"place": "Guntur"}),
    ("Show locations with elevated winter risk.", "elevated", {}),
    ("Compare weather between Guntur and Hyderabad.", "compare", {"a": "Guntur", "b": "Hyderabad"}),
    ("Show the geographical risk map.", "risk_map", {}),
    ("Plan a Christmas trip from Guntur to Hyderabad.", "plan_trip", {"a": "Guntur", "b": "Hyderabad"}),
    ("Check weather conditions along my route.", "route_weather", {}),
    ("Find suitable Christmas destinations.", "christmas", {}),
    ("Estimate my travel budget.", "budget", {}),
    ("Prepare a travel checklist.", "checklist", {}),
    ("Summarise the current intelligence report.", "summary", {}),
    # extras
    ("What's the weather in New Delhi?", "weather", {"place": "New Delhi"}),
    ("What is the winter risk in Shimla", "analyse", {"place": "Shimla"}),
    ("what about Hyderabad?", "follow_up", {"place": "Hyderabad"}),
    ("analyse it", "analyse", {"place": "it"}),
    ("open settings", "navigate", {"path": "/settings", "target": "settings"}),
    ("open the system monitor", "navigate", {"path": "/system", "target": "system monitor"}),
    ("show the predictive winter intelligence page", "navigate", {"path": "/predictive"}),
    ("go to geospatial intelligence", "navigate", {"path": "/geospatial"}),
    ("go to the alert centre", "navigate", {"path": "/alerts", "target": "alert centre"}),
    ("Add Srinagar to my watchlist", "add_watchlist", {"place": "Srinagar"}),
    ("switch to light mode", "theme", {"theme": "light"}),
    ("Guntur vs Hyderabad", "compare", {"a": "Guntur", "b": "Hyderabad"}),
    ("hello jarvis", "greeting", {}),
    ("what can you do", "help", {}),
    ("asdf qwerty", "unknown", {}),
]


class ParserTests(unittest.TestCase):
    def test_cases(self):
        for text, intent, entities in CASES:
            with self.subTest(text=text):
                p = parse(text)
                self.assertEqual(p.intent, intent)
                for k, v in entities.items():
                    self.assertEqual(p.entities.get(k), v)


if __name__ == "__main__":
    unittest.main()
