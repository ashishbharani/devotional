import tempfile
import unittest
from pathlib import Path

from check_internal_refs import audit


class InternalReferenceTest(unittest.TestCase):
    def setUp(self):
        created = tempfile.TemporaryDirectory()
        self.addCleanup(created.cleanup)
        self.site = Path(created.name)
        self.put("index.html", "")

    def put(self, file, text):
        target = self.site / file
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")

    def test_resolves_generated_paths_and_encoded_fragments(self):
        self.put("guide/index.html", '<span id="मंत्र"></span><a name="legacy"></a>')
        self.put("media/read.pdf", "synthetic")
        self.put("assets/a.png", "synthetic")
        self.put("index.html", """
        <a href="guide?x=1#मंत्र">Guide</a>
        <a href="https://ashishbharani.github.io/devotional/guide/#legacy">Legacy</a>
        <a href="guide/#%E0%A4%AE%E0%A4%82%E0%A4%A4%E0%A5%8D%E0%A4%B0:~:text=hello">Text</a>
        <a href="guide/#TOP">Top</a>
        <a href="media/read.pdf#page=5">PDF</a><img src="/devotional/assets/a.png">
        """)
        self.assertEqual(audit(self.site), (2, []))

    def test_missing_route_fragment_and_asset_fail(self):
        self.put("index.html", '<a href="unknown/">X</a><a href="guide/#unavailable">Y</a><script src="missing.js"></script>')
        self.put("guide/index.html", "<article>Text without anchor</article>")
        _, failures = audit(self.site)
        self.assertEqual({x[0] for x in failures}, {"missing route", "missing HTML fragment", "missing asset"})

    def test_external_links_and_out_of_scope_are_not_fetched(self):
        self.put("index.html", '<a href="https://www.youtube.com/results?search_query=Prayer">Search</a><a href="/other-project/">Other</a><a href="mailto:a@example.test">Email</a>')
        self.assertFalse(audit(self.site)[1])

    def test_fragment_on_same_page_and_base(self):
        self.put("index.html", '<base href="/devotional/guide/"><a href="#keep">Jump</a>')
        self.put("guide/index.html", '<h2 id="keep">Here</h2>')
        self.assertFalse(audit(self.site)[1])


if __name__ == "__main__":
    unittest.main()
