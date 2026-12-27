"""Synthetic assertions for the manual source-fetch CPython security gate."""
import io
import http.client
import sys
import unittest
from collections import namedtuple
from unittest.mock import patch

import fetch_reader_epics
import propose_festival_calendar_review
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
