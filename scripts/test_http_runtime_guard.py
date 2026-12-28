"""Synthetic assertions for the manual source-fetch CPython security gate."""
import io
import http.client
import json
import sys
import unittest
from collections import namedtuple
from unittest.mock import patch

import fetch_reader_epics
import propose_festival_calendar_review
import pages_catalogue_provenance
import qualified_release
import pages_release_smoke
from http_runtime_guard import require_patched_http_runtime

Version = namedtuple("Version", "major minor micro releaselevel serial")


class RuntimeGuard(unittest.TestCase):
    def test_version_floor_and_final_release(self):
        for minor, fixed in ((12, 17), (13, 19), (14, 11), (15, 3)):
            for micro, level, accepted in ((fixed - 1, "final", False),
                                            (fixed, "candidate", False),
                                            (fixed, "final", True)):
                with self.subTest(minor=minor, micro=micro, level=level), patch(
                    "http_runtime_guard.sys.version_info", Version(3, minor, micro, level, 0)
                ):
                    if accepted:
                        require_patched_http_runtime()
                    else:
                        with self.assertRaisesRegex(RuntimeError, "3.14.11"):
                            require_patched_http_runtime()

    def test_unpatched_fetch_paths_stop_before_network(self):
        with patch("http_runtime_guard.sys.version_info", Version(3, 12, 16, "final", 0)):
            for function, args, target in (
                (fetch_reader_epics.fetch, ("https://example.invalid/synthetic",), "fetch_reader_epics.urllib.request.urlopen"),
                (propose_festival_calendar_review.fetch, (("onam", 2028),), "propose_festival_calendar_review.urlopen"),
            ):
                with patch(target) as opener, self.assertRaisesRegex(RuntimeError, "3.14.11"):
                    function(*args)
                opener.assert_not_called()

    def test_release_fetch_paths_reject_old_runtime_before_network(self):
        with patch("http_runtime_guard.sys.version_info", Version(3, 14, 4, "final", 0)):
            for function, args, target in (
                (pages_catalogue_provenance.github_metadata, ({},), "pages_catalogue_provenance.urlopen"),
                (qualified_release.fetch_metadata, ({}, {}), "qualified_release.urlopen"),
                (pages_release_smoke.read_exact, ("find/", "a"*40, 0), "pages_release_smoke.build_opener"),
            ):
                with patch(target) as opener, self.assertRaisesRegex(RuntimeError, "3.14.11"):
                    function(*args)
                opener.assert_not_called()

    def test_patched_release_fetches_preserve_exact_mocked_witnesses(self):
        try:
            require_patched_http_runtime()
        except RuntimeError:
            self.skipTest("Fixed interpreter required for release fetch qualification")
        ctx = {"commit": "a"*40, "run": "12345", "attempt": "1"}
        expected = {"artifact_id": "67890", "artifact_digest": "d"*64}
        name = qualified_release.artifact_name(ctx)
        meta = {"id": 67890, "name": name, "workflow_run": {"id": 12345, "head_sha": ctx["commit"]},
                "expired": False, "digest": "sha256:" + expected["artifact_digest"]}
        response = lambda obj: io.BytesIO(json.dumps(obj).encode())
        env = {"GITHUB_API_URL": "https://api.example.invalid", "GITHUB_REPOSITORY": "synthetic/repo", "GH_TOKEN": "fixture-only"}
        payload = {"total_count": 1, "artifacts": [meta]}
        with patch.dict("os.environ", env):
            with patch("qualified_release.urlopen", return_value=response(payload)) as opener:
                qualified_release.fetch_metadata(ctx, expected)
                opener.assert_called_once()
                request, = opener.call_args.args
                self.assertEqual(request.full_url, f"{env['GITHUB_API_URL']}/repos/synthetic/repo/actions/runs/12345/artifacts?name={name}")
                self.assertEqual(opener.call_args.kwargs, {"timeout": 10})
            with patch("pages_catalogue_provenance.urlopen", return_value=response(payload)) as opener:
                self.assertEqual(pages_catalogue_provenance.github_metadata({"run_id": ctx["run"], "artifact_name": name}), meta)
                opener.assert_called_once()
                request, = opener.call_args.args
                self.assertEqual(request.full_url, f"{env['GITHUB_API_URL']}/repos/synthetic/repo/actions/runs/12345/artifacts?name={name}")
        class Witness(io.BytesIO):
            def geturl(self):
                return pages_release_smoke.PUBLIC + "find/?release_check=" + ctx["commit"] + "&retry=0"
        with patch("pages_release_smoke.build_opener") as opener:
            opener.return_value.open.return_value = Witness(b"exact fixture")
            self.assertEqual(pages_release_smoke.read_exact("find/", ctx["commit"], 0), b"exact fixture")
            opener.return_value.open.assert_called_once()
            request, = opener.return_value.open.call_args.args
            self.assertEqual(request.full_url, Witness().geturl())
            self.assertEqual(opener.return_value.open.call_args.kwargs, {"timeout": 20})

    def test_actual_patched_parser_and_synthetic_download(self):
        try:
            require_patched_http_runtime()
        except RuntimeError:
            self.skipTest("Fixed interpreter required for actual parser qualification")

        class Socket:
            def __init__(self, body): self.body = body
            def makefile(self, *_, **__):
                return io.BytesIO(b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n" + self.body)

        valid = http.client.HTTPResponse(Socket(b"1\r\nX\r\n0\r\n\r\n"))
        valid.begin()
        self.assertEqual(valid.read(1), b"X")
        valid.close()
        invalid = http.client.HTTPResponse(Socket(b"-1\r\nX\r\n0\r\n\r\n"))
        invalid.begin()
        with self.assertRaises(http.client.IncompleteRead) as error:
            invalid.read(1)
        self.assertEqual(error.exception.partial, b"")
        self.assertTrue(invalid.isclosed())

        class Response:
            def __enter__(self): return self
            def __exit__(self, *_): return False
            def read(self): return b'{"synthetic":true}'

        with patch("fetch_reader_epics.urllib.request.urlopen", return_value=Response()) as opener:
            self.assertEqual(fetch_reader_epics.fetch("https://example.invalid/synthetic"), b'{"synthetic":true}')
            opener.assert_called_once()


if __name__ == "__main__":
    unittest.main()
