import os
import tempfile
import unittest

from app.services.store import SqliteAssessmentStore


class SqliteStoreTest(unittest.TestCase):
    def test_persists_across_instances_newest_first(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "a.db")
            s1 = SqliteAssessmentStore(path)
            s1.save({"id": "a", "generated_at": "2026-12-20T01:00:00+00:00", "score": 10.5})
            s1.save({"id": "b", "generated_at": "2026-12-20T02:00:00+00:00", "score": 62})
            s1._conn.close()
            s2 = SqliteAssessmentStore(path)  # simulates a backend restart
            self.assertEqual([r["id"] for r in s2.recent()], ["b", "a"])
            self.assertEqual(s2.recent()[1]["score"], 10.5)
            self.assertTrue(s2.check()["persistent"])
            s2._conn.close()

    def test_unwritable_path_falls_back_to_memory_and_says_so(self):
        from unittest import mock

        from app.services import store as store_module

        with tempfile.TemporaryDirectory() as tmp:
            blocker = os.path.join(tmp, "file")
            open(blocker, "w").close()  # a file where a directory is needed: makedirs fails
            env = {"STORAGE_BACKEND": "sqlite", "SQLITE_PATH": os.path.join(blocker, "sub", "a.db")}
            with mock.patch.dict(os.environ, env):
                s = store_module._create_store()
        self.assertEqual(s.kind, "memory")
        self.assertFalse(s.check()["persistent"])
        self.assertIn("SQLite unavailable", s.describe())


if __name__ == "__main__":
    unittest.main()
