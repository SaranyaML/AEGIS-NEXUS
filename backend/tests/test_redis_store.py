import json
import os
import unittest
from unittest import mock

import httpx

from app.services import store as store_module
from app.services.store import RedisAssessmentStore


class FakeUpstash:
    """Minimal Upstash REST emulator: SET/ZADD/ZREMRANGEBYRANK/ZREVRANGE/MGET/ZCARD."""

    def __init__(self, token):
        self.token, self.kv, self.zset = token, {}, {}

    def run(self, cmd):
        op, *a = cmd
        if op == "SET":
            self.kv[a[0]] = a[1]
            return "OK"
        if op == "ZADD":
            self.zset[a[2]] = float(a[1])
            return 1
        ordered = sorted(self.zset, key=self.zset.get)  # ascending score
        if op == "ZREMRANGEBYRANK":
            start, stop = int(a[1]), int(a[2])
            stop = len(ordered) + stop if stop < 0 else stop
            if stop < start:  # Redis: an empty range removes nothing (no Python negative slicing)
                return 0
            for m in ordered[start:stop + 1]:
                del self.zset[m]
            return 1
        if op == "ZREVRANGE":
            return list(reversed(ordered))[int(a[1]):int(a[2]) + 1]
        if op == "MGET":
            return [self.kv.get(k) for k in a]
        if op == "ZCARD":
            return len(self.zset)
        raise AssertionError(op)

    def handler(self, request: httpx.Request):
        if request.headers.get("authorization") != f"Bearer {self.token}":
            return httpx.Response(401, json={"error": "Unauthorized"})
        body = json.loads(request.content)
        if request.url.path.endswith("/pipeline"):
            return httpx.Response(200, json=[{"result": self.run(c)} for c in body])
        return httpx.Response(200, json={"result": self.run(body)})


def make_store(fake, token="t0ken"):
    s = RedisAssessmentStore("https://fake.upstash.io", token)
    s._client = httpx.Client(transport=httpx.MockTransport(fake.handler), headers={"Authorization": f"Bearer {token}"})
    return s


class RedisStoreTest(unittest.TestCase):
    def test_persists_newest_first_and_trims(self):
        fake = FakeUpstash("t0ken")
        s = make_store(fake)
        with mock.patch.object(RedisAssessmentStore, "MAX_ITEMS", 3), mock.patch.object(store_module.time, "time") as t:
            for i, rid in enumerate(["a", "b", "c", "d"]):
                t.return_value = 1000 + i
                s.save({"id": rid, "generated_at": f"2026-12-20T0{i}:00:00+00:00", "score": i})
        self.assertEqual([r["id"] for r in s.recent()], ["d", "c", "b"])  # "a" trimmed
        again = make_store(fake)  # a new serverless instance sees the same data
        self.assertEqual(again.recent(2)[0]["id"], "d")
        self.assertEqual(again.check(), {"kind": "redis", "persistent": True, "detail": "Read OK: 3 stored assessments"})

    def test_bad_token_fails_check_but_never_breaks_save(self):
        s = make_store(FakeUpstash("right"), token="wrong")
        s.save({"id": "x", "generated_at": "2026-12-20T00:00:00+00:00"})  # logged, not raised
        with self.assertRaises(RuntimeError):
            s.check()

    def test_auto_selected_from_vercel_variables(self):
        env = {"KV_REST_API_URL": "https://fake.upstash.io/", "KV_REST_API_TOKEN": "t", "STORAGE_BACKEND": ""}
        with mock.patch.dict(os.environ, env):
            self.assertEqual(store_module._create_store().kind, "redis")
        with mock.patch.dict(os.environ, {"STORAGE_BACKEND": "redis", "KV_REST_API_URL": "", "KV_REST_API_TOKEN": "",
                                          "UPSTASH_REDIS_REST_URL": "", "UPSTASH_REDIS_REST_TOKEN": ""}):
            s = store_module._create_store()
            self.assertEqual(s.kind, "memory")
            self.assertIn("not set", s.describe())


if __name__ == "__main__":
    unittest.main()
