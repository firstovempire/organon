"""Тесты синхронизации scripts/cloud.py: HTTP подменён, сети нет."""
from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest
from typing import Dict, List, Optional, Tuple

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import cloud  # noqa: E402

ENV = {"SUPABASE_URL": "https://x.supabase.co/", "SUPABASE_KEY": "pk", "ORGANON_EMAIL": "a@b.c", "ORGANON_PASSWORD": "pw"}


class FakeHttp:
    """Записывает запросы и отвечает по префиксу пути."""

    def __init__(self, routes: Dict[str, Tuple[int, object]]) -> None:
        self.routes = routes
        self.calls: List[Tuple[str, str, Dict[str, str], Optional[bytes]]] = []

    def __call__(self, method: str, url: str, headers: Dict[str, str], body: Optional[bytes]) -> Tuple[int, bytes]:
        self.calls.append((method, url, headers, body))
        for prefix, (status, value) in self.routes.items():
            if url.startswith("https://x.supabase.co" + prefix):
                return status, json.dumps(value).encode("utf-8")
        raise AssertionError("неожиданный запрос " + url)


def ok_routes(docs: Optional[list] = None) -> Dict[str, Tuple[int, object]]:
    return {"/auth/v1/token": (200, {"access_token": "tok"}), "/rest/v1/docs?select": (200, docs or []), "/rest/v1/docs?on_conflict": (201, None)}


class CloudTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.data = self.tmp.name

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def run_main(self, argv: List[str], http: FakeHttp) -> int:
        return cloud.main(argv, env=dict(ENV), http=http, data_dir=self.data)

    def test_pull_writes_known_docs_only(self) -> None:
        http = FakeHttp(ok_routes([{"name": "state", "body": {"a": "я"}}, {"name": "../evil", "body": 1}]))
        self.assertEqual(self.run_main(["pull"], http), 0)
        with open(os.path.join(self.data, "state.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f), {"a": "я"})
        self.assertEqual(sorted(os.listdir(self.data)), ["state.json"])
        # запрос к данным идёт с токеном пользователя, а не только с публичным ключом
        self.assertEqual(http.calls[1][2]["Authorization"], "Bearer tok")

    def test_push_feedback_by_default(self) -> None:
        cloud.write_doc(self.data, "feedback", {"days": {"2026-12-04": {"xp": []}}})
        http = FakeHttp(ok_routes())
        self.assertEqual(self.run_main(["push"], http), 0)
        method, url, headers, body = http.calls[-1]
        self.assertEqual(method, "POST")
        self.assertIn("merge-duplicates", headers["Prefer"])
        self.assertEqual(json.loads(body.decode("utf-8")), {"name": "feedback", "body": {"days": {"2026-12-04": {"xp": []}}}})

    def test_push_site_doc_needs_force(self) -> None:
        cloud.write_doc(self.data, "state", {"x": 1})
        http = FakeHttp(ok_routes())
        self.assertEqual(self.run_main(["push", "state"], http), 1)
        self.assertFalse(any("on_conflict" in c[1] for c in http.calls))
        self.assertEqual(self.run_main(["push", "state", "--force"], http), 0)
        self.assertTrue(any("on_conflict" in c[1] for c in http.calls))

    def test_unknown_doc_rejected(self) -> None:
        self.assertEqual(self.run_main(["push", "secrets"], FakeHttp(ok_routes())), 1)

    def test_bad_login_stops_before_data(self) -> None:
        http = FakeHttp({"/auth/v1/token": (400, {"error": "invalid_grant"})})
        self.assertEqual(self.run_main(["pull"], http), 1)
        self.assertEqual(len(http.calls), 1)
        self.assertEqual(os.listdir(self.data), [])

    def test_missing_env(self) -> None:
        self.assertEqual(cloud.main(["pull"], env={}, http=FakeHttp({}), data_dir=self.data), 2)

    def test_read_env(self) -> None:
        path = os.path.join(self.data, ".env")
        with open(path, "w", encoding="utf-8") as f:
            f.write('# комментарий\nSUPABASE_URL="https://y"\nORGANON_PASSWORD=a=b\n\n')
        self.assertEqual(cloud.read_env(path), {"SUPABASE_URL": "https://y", "ORGANON_PASSWORD": "a=b"})


if __name__ == "__main__":
    unittest.main()
