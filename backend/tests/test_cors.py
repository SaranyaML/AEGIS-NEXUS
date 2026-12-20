import importlib
import os
import unittest
from unittest import mock

from fastapi.testclient import TestClient


def client_with(env):
    with mock.patch.dict(os.environ, env):
        import app.config
        import app.main

        importlib.reload(app.config)
        importlib.reload(app.main)
        return TestClient(app.main.app)


class CorsTest(unittest.TestCase):
    def tearDown(self):
        client_with({})  # restore module state

    def preflight(self, client, origin):
        return client.options(
            "/api/jarvis",
            headers={"Origin": origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"},
        )

    def test_listed_origin_allowed_and_foreign_refused(self):
        c = client_with({"ALLOWED_ORIGINS": "https://aegis-nexus.pages.dev/", "ALLOWED_ORIGIN_REGEX": ""})
        self.assertEqual(self.preflight(c, "https://aegis-nexus.pages.dev").headers.get("access-control-allow-origin"),
                         "https://aegis-nexus.pages.dev")
        self.assertIsNone(self.preflight(c, "https://evil.example").headers.get("access-control-allow-origin"))

    def test_regex_allows_cloudflare_previews_only(self):
        c = client_with({"ALLOWED_ORIGINS": "https://aegis-nexus.pages.dev",
                         "ALLOWED_ORIGIN_REGEX": r"^https://([a-z0-9-]+\.)?aegis-nexus\.pages\.dev$"})
        ok = self.preflight(c, "https://3f2a1b.aegis-nexus.pages.dev")
        self.assertEqual(ok.headers.get("access-control-allow-origin"), "https://3f2a1b.aegis-nexus.pages.dev")
        bad = self.preflight(c, "https://aegis-nexus.pages.dev.evil.example")
        self.assertIsNone(bad.headers.get("access-control-allow-origin"))


if __name__ == "__main__":
    unittest.main()
