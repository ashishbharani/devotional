import tempfile
import unittest
from pathlib import Path

from pages_release_smoke import ASSET, EXPECTED, HANUMAN, HTML_WITNESSES, RejectRedirects, capture, verify

COMMIT = "a" * 40
CHAPTER = "reader/bhagavad-gita/chapter-2/"
SOURCES = {"ask-library/": '<a href="../find/#catalogue-assist">Find</a>',
           "works/hanuman-chalisa/": '<a href="../../' + HANUMAN + '#work-HDL2-CWID-25F980F2BD34A2107382">Source</a><a href="../../reader/hanuman-chalisa/chapter-1/">Read</a>'}


class ReleaseWitnessTest(unittest.TestCase):
    def setUp(self):
        self.scratch = tempfile.TemporaryDirectory()
        self.addCleanup(self.scratch.cleanup)
        self.site = Path(self.scratch.name)
        self.get = lambda path: self.site / (path + "index.html" if path in HTML_WITNESSES else path)
        for path, ids in HTML_WITNESSES.items():
            file = self.get(path)
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text("".join(f'<span id="{i}"></span>' for i in ids) + SOURCES.get(path, ""), encoding="utf-8")
        for path in EXPECTED:
            if path not in HTML_WITNESSES:
                self.get(path).parent.mkdir(parents=True, exist_ok=True)
                self.get(path).write_bytes(b"// exact candidate")
        self.witness = capture(self.site, COMMIT)

    def verify(self, reader=None, attempts=1):
        verify(self.witness, COMMIT, reader or (lambda p, *_: self.get(p).read_bytes()),
               attempts=attempts, sleep=lambda _: None)

    def test_verifies_exact_release(self):
        self.verify()

    def test_does_not_accept_old_successful_http_response(self):
        self.get(ASSET).write_bytes(b"// old version, still HTTP 200")
        with self.assertRaisesRegex(ValueError, "public bytes differ"):
            self.verify()

    def test_public_witness_redirect_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "attempted a redirect"):
            RejectRedirects().redirect_request(None, None, 302, "", {}, "https://example.test/")

    def test_wrong_commit_is_rejected_before_network(self):
        self.witness["commit"] = "b" * 40
        with self.assertRaisesRegex(ValueError, "exact expected commit"):
            self.verify(reader=lambda *_: self.fail("unexpected network access"))

    def test_missing_anchor_stops_capture(self):
        self.get(CHAPTER).write_text("<p>Wrong content</p>")
        with self.assertRaisesRegex(ValueError, "missing expected anchors"):
            capture(self.site, COMMIT)

    def test_missing_source_link_stops_capture(self):
        self.get("works/hanuman-chalisa/").write_text('<a href="../../library/">Library</a>')
        with self.assertRaisesRegex(ValueError, "missing link"):
            capture(self.site, COMMIT)

    def test_rechecks_whole_set_during_release_rollout(self):
        calls = {0: [], 1: []}
        def rolling(path, _commit, attempt):
            calls[attempt].append(path)
            if attempt == 0 and path == ASSET:
                return b"// stale"
            return self.get(path).read_bytes()
        self.verify(reader=rolling, attempts=2)
        for pass_paths in calls.values():
            self.assertCountEqual(pass_paths, EXPECTED)


if __name__ == "__main__":
    unittest.main()
