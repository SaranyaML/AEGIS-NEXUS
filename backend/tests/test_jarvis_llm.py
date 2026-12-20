"""JARVIS language-model adapter: tool-calling loop and fallback.

These tests use a MOCKED Gemini HTTP transport (no network, no credentials). They check the adapter's
protocol handling and the fallback path; they are not evidence that a real model works — the System
Monitor's live probe is.
"""

import asyncio
import dataclasses
import json
import unittest
from unittest import mock

import httpx

from app.services.jarvis import assistant, llm


def _client(responses):
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(json.loads(request.content))
        status, body = responses.pop(0)
        return httpx.Response(status, json=body)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler)), calls


GEMINI = dataclasses.replace(llm.settings, jarvis_llm_provider="gemini", gemini_api_key="test-key", gemini_model="test-model")


class JarvisLLMTest(unittest.TestCase):
    def run_async(self, coro):
        return asyncio.run(coro)

    def test_not_configured_uses_local_parser(self):
        none = dataclasses.replace(llm.settings, jarvis_llm_provider="none", gemini_api_key="")
        with mock.patch.object(llm, "settings", none):
            out = self.run_async(assistant.handle("Prepare a travel checklist", {}))
        self.assertFalse(out["llm"])
        self.assertEqual(out["provider"], "local")
        self.assertIsNone(out["fallback_reason"])

    def test_tool_call_then_text(self):
        client, calls = _client([
            (200, {"candidates": [{"content": {"role": "model", "parts": [{"functionCall": {"name": "travel_checklist", "args": {}}}]}}]}),
            (200, {"candidates": [{"content": {"role": "model", "parts": [{"text": "Here is your winter checklist."}]}}]}),
        ])
        with mock.patch.object(llm, "settings", GEMINI), mock.patch.object(llm, "get_client", lambda: client):
            out = self.run_async(assistant.handle("What should I pack for a foggy drive?", {"history": [
                {"role": "user", "text": "Hi"}, {"role": "assistant", "text": "Hello"}]}))
        self.assertTrue(out["llm"])
        self.assertEqual(out["provider"], "gemini:test-model")
        self.assertEqual(out["tools_used"], ["travel_checklist"])
        self.assertEqual(out["reply"], "Here is your winter checklist.")
        # history was sent, then the tool result went back as a functionResponse
        self.assertEqual([c["role"] for c in calls[0]["contents"]], ["user", "model", "user"])
        fr = calls[1]["contents"][-1]["parts"][0]["functionResponse"]
        self.assertEqual(fr["name"], "travel_checklist")
        self.assertIn("result", fr["response"])

    def test_provider_error_falls_back(self):
        client, _ = _client([(403, {"error": {"message": "API key not valid"}})])
        with mock.patch.object(llm, "settings", GEMINI), mock.patch.object(llm, "get_client", lambda: client):
            out = self.run_async(assistant.handle("Prepare a travel checklist", {}))
        self.assertFalse(out["llm"])
        self.assertEqual(out["provider"], "local")
        self.assertIn("HTTP 403", out["fallback_reason"])
        self.assertIn("API key not valid", out["fallback_reason"])


if __name__ == "__main__":
    unittest.main()
