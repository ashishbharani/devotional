"""Verify the exact public study edition without treating it as reviewed."""
import hashlib
import html
import json
from html.parser import HTMLParser
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from hooks.reader_study import APPROVED_SHA, DRAFT, SOURCE_SHA, PAGE, approved_units, page as study_page
from hooks.reader_books import load_books
from hooks.reader_translations import collect


class PublicStudy(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.entries = {}
        self.pid = None
        self.lang = None
        self.txt = []
        self.robots = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "article" and a.get("id", "").startswith("study-gita-1-"):
            self.pid = a["id"].removeprefix("study-")
            assert self.pid not in self.entries
            self.entries[self.pid] = {}
        if tag == "p" and self.pid and a.get("data-study-language"):
            self.lang = a["data-study-language"]
            assert self.lang in ("en", "hi") and a.get("lang") == self.lang
            assert a.get("translate") == "no"
            self.txt = []
        if tag == "meta" and a.get("name") == "robots":
            self.robots.append(a.get("content"))
    def handle_data(self, text):
        if self.lang:
            self.txt.append(text)
    def handle_endtag(self, tag):
        if tag == "p" and self.lang:
            self.entries[self.pid][self.lang] = "".join(self.txt)
            self.lang = None
        if tag == "article":
            self.pid = None

units = {p["id"]: {code: unit[code] for code in ("en", "hi")}
         for p, unit, _ in approved_units()}
assert len(units) == 47
body = study_page()
assert "Provisional AI-assisted study translations · not independently reviewed" in body
assert "source Unlicense" in body and "local source licence" in body
assert "94 in total" in body and "Edition date: 23 December 2026" in body
assert "not a completed translation of the book or a reviewed Reader edition" in body
assert "Owner-approved for publication" not in body
assert "स्वामी की स्वीकृति" not in body
approval = (ROOT / "review/reader-translation-drafts/README.md").read_text()
assert "owner accepted and explicitly authorized publishing" in approval
assert "AI-assisted study translations, not independently reviewed" in approval
# Owner acceptance is a public study decision, NOT a reviewed pack.
index, assets = collect(load_books())
assert not any(path.endswith("/bhagavad-gita/hi.json") for path in assets)
for value in assets.values():
    if isinstance(value, str):
        assert json.loads(DRAFT.read_text())["passages"]["gita-1-1"]["en"] not in value
assert hashlib.sha256(DRAFT.read_bytes()).hexdigest() == APPROVED_SHA
if len(sys.argv) > 1:
    site = Path(sys.argv[1])
    study = site / PAGE / "index.html"
    chapter = site / "reader/bhagavad-gita/chapter-1/index.html"
    if len(sys.argv) > 2 and sys.argv[2] == "disabled":
        assert not study.exists()
        assert not chapter.exists() or "chapter-1-study/" not in chapter.read_text()
        print("PASS the non-Reader build does not expose provisional translations")
    else:
        raw = study.read_text(encoding="utf8")
        parser = PublicStudy()
        parser.feed(raw)
        parser.close()
        assert parser.entries == units, "Published study text differs from approved snapshot"
        assert any("noindex" in (x or "") for x in parser.robots)
        assert "not independently reviewed" in raw
        assert all(note in html.unescape(raw) for _, _, note in approved_units() if note)
        for p, _, _ in approved_units():
            assert p["text"] in html.unescape(raw)
            assert f"../chapter-1/#{p['id']}" in raw
        assert "chapter-1-study/" in chapter.read_text(encoding="utf8")
        assert "chapter-1-study/" not in (site / "sitemap.xml").read_text()
        assert not (site / "review/reader-translation-drafts").exists()
        assert not (site / "assets/reader-translations/bhagavad-gita/hi.json").exists()
        print("PASS 94 exact published study strings, 47 source passages, four notes, noindex, link, no reviewed-pack claims")
else:
    print("PASS fixed scope: 94 owner-approved study candidates, no change to reviewed collector")
