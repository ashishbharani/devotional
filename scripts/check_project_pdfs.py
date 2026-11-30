"""Verify archived source bytes and complete native information pages."""

from hashlib import sha256
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from check_site import ROUTES

ROOT = Path(__file__).resolve().parent.parent
PDFS = {
    "about-me": "298735e925aa98b5b32e160137fb3d36a3218ccb23c1e21a3646693840062fe1",
    "contribution": "a7b105491f052db9a19ec8646b8dd6e39a8fd9b03c49930c78e914c75fdb932d",
    "foreword": "36517e5dfde0528206016671924328af45fd3d48de567a9f66a2ab14b60c6dad",
}
# Normalised full native article text, verified against the source documents.
# Current legal policies are independently checked below; unrelated publication hashes remain pinned.
NATIVE_TEXT_SHA = {
    "about": "dd5e784028a0a41473e898f5e2e24d2616bbd9a2488eebfcfd1ddddcdd3f3265",
    "foreword": "25ff19cefd11b9e1c672631e0654ea5bd60eaf31a833e9dd15041aeca827c480",
}


class Page(HTMLParser):
    def __init__(self, content):
        super().__init__()
        self.links = []
        self.headings = []
        self.description = None
        self.ids = []
        self.images = []
        self.native_text = []
        self.in_article = False
        self.in_contents = False
        self.feed(content)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "article" and "abp-project-info" in attrs.get("class", ""):
            self.in_article = True
        if tag == "nav" and "abp-info-contents" in attrs.get("class", ""):
            self.in_contents = True
        if attrs.get("id"):
            self.ids.append(attrs["id"])
        if tag == "img":
            self.images.append(attrs)
        if tag == "a":
            self.links.append(attrs)
        if tag in {"h1", "h2", "h3"}:
            self.headings.append(tag)
        if tag == "meta" and attrs.get("name") == "description":
            self.description = attrs.get("content")

    def handle_endtag(self, tag):
        if tag == "article":
            self.in_article = False
        if tag == "nav":
            self.in_contents = False

    def handle_data(self, data):
        if self.in_article and not self.in_contents:
            self.native_text.append(data)


def main():
    for route in (*ROUTES, "about"):
        content = (ROOT / "site" / route / "index.html").read_text(encoding="utf-8")
        assert content.count('aria-label="About this project"') == 1, f"missing/duplicate footer: {route}"
    for name, expected in PDFS.items():
        for directory in ("docs", "site"):
            if name == "contribution" and directory == "site":
                assert not (ROOT / directory / "assets/pdfs/contribution.pdf").exists()
                continue
            file = ROOT / directory / "assets" / "pdfs" / f"{name}.pdf"
            assert sha256(file.read_bytes()).hexdigest() == expected, f"altered PDF: {file}"
        route = "about" if name == "about-me" else name
        if route == "contribution":
            assert not (ROOT / "site/contribution/index.html").exists(), "withheld contribution page published"
            continue
        page = Page((ROOT / "site" / route / "index.html").read_text(encoding="utf-8"))
        assert page.headings.count("h1") == 1, route
        assert page.description, f"missing description: {route}"
        native = " ".join(" ".join(page.native_text).split())
        # Freeze the reviewed replacement HTML, including the owner's domain
        # omission. Historical PDF assets have separate immutable-byte checks.
        native = native.replace("HDC — Hindu Devotional Collection", "Hindu Devotional Collections")
        assert sha256(native.encode()).hexdigest() == NATIVE_TEXT_SHA[route], f"native source text changed: {route}"
        assert not any(a.get("href", "").lower().endswith(".pdf") for a in page.links), f"PDF dependency: {route}"
        for image in page.images:
            if "assets/images/" not in image.get("src", ""):
                continue
            resolved = urlsplit(urljoin("https://example.test/devotional/" + route + "/", image["src"])).path
            assert resolved.startswith("/devotional/assets/images/"), resolved
            assert (ROOT / "site" / resolved.removeprefix("/devotional/")).exists(), resolved
    contribution = (ROOT / "docs/contribution.md").read_text(encoding="utf-8")
    for detail in ("38480100004053", "BARB0IPEDEL", "bharani.ashish@okhdfcbank", "5th character is zero (0)"):
        assert detail in contribution, f"payment detail missing: {detail}"
    for name in ("ashish-bharani-portrait.png",):
        assert (ROOT / "docs/assets/images" / name).read_bytes() == (ROOT / "site/assets/images" / name).read_bytes()
    qr = ROOT / "docs/assets/images/contribution-phonepe-qr.png"
    assert sha256(qr.read_bytes()).hexdigest() == "5b39a827661cf343bef76b4847a9a99568ed5b6758128da48571358fb75b0085", "original QR image changed"
    assert "There is no fixed or suggested contribution amount." in contribution
    assert "Suggested only:" not in contribution
    assert not (ROOT / "site/assets/images/contribution-phonepe-qr.png").exists()
    for file in (ROOT / "site").rglob("*.html"):
        content = file.read_text(encoding="utf-8")
        assert not re.search(r'''href\s*=\s*["'][^"']*contribution/''', content, re.I), f"withheld link: {file}"
    for relative in ("sitemap.xml", "search/search_index.json", "assets/universal-search.json"):
        content = (ROOT / "site" / relative).read_text(encoding="utf-8")
        assert 'contribution/' not in content and 'contribution.md' not in content, f"withheld route indexed: {relative}"
        assert '38480100004053' not in content and 'bharani.ashish@okhdfcbank' not in content, f"withheld payment data indexed: {relative}"
    legal_html = (ROOT / "site/disclaimer/index.html").read_text(encoding="utf-8")
    legal = Page(legal_html)
    source = Page((ROOT / "docs/disclaimer.md").read_text(encoding="utf-8"))
    normalise = lambda page: " ".join(" ".join(page.native_text).split()).replace("HDC — Hindu Devotional Collection", "Hindu Devotional Collections")
    assert legal.headings.count("h1") == 1
    assert legal.description
    assert normalise(legal) == normalise(source), "operative legal source/rendered mismatch"
    assert sorted(int(i.removeprefix("clause-")) for i in legal.ids if re.fullmatch(r"clause-\d+", i)) == list(range(1,126))
    assert len([i for i in legal.ids if i.startswith("part-")]) == 18
    assert all(f"appendix-{letter}" in legal.ids for letter in "abcd"), "legacy anchors"
    assert "Effective 1 December 2026" in normalise(legal)
    assert "bharani.law.chambers@gmail.com" in normalise(legal)
    for anchor in ("#clause-70", "#clause-72", "#part-xviii"):
        assert any(a.get("href") == anchor for a in legal.links), anchor
    assert not (ROOT / "site/assets/pdfs/disclaimer.pdf").exists()
    assert not (ROOT / "docs/assets/pdfs/disclaimer.pdf").exists()
    prohibited = re.compile(r"SHA-256|cryptographic hash|deployment checklist|Version 3\.1|upon approved publication|IMPORTANT LEGAL ARCHITECTURE", re.I)
    for route in ("", "terms", "disclaimer", "privacy", "browser", "copyright", "editorial", "grievance", "security", "contributions", "rights"):
        file = ROOT / "site/legal" / route / "index.html"
        html = file.read_text(encoding="utf-8")
        assert not prohibited.search(html), f"internal legal content published: {file}"
        assert "disclaimer.pdf" not in html, f"retired legal PDF linked: {file}"
    assert not prohibited.search(legal_html), "internal content on operative terms"
    assert "disclaimer.pdf" not in legal_html
    assert 'ashishbharani.github.io' not in normalise(legal)
    for relative in ("sitemap.xml", "search/search_index.json", "assets/universal-search.json"):
        content = (ROOT / "site" / relative).read_text(encoding="utf-8")
        assert "disclaimer.pdf" not in content, f"retired PDF indexed: {relative}"
        assert "33ed64eda3ae5d0bd859e1698925ee6f91792fbd8f2b7189c0415519b1349ed2" not in content, f"retired integrity value indexed: {relative}"
        assert "427455b32f6352c6e5f2aa9788c079c4775799aaaadaf835043566a97ace2d55" not in content, f"retired integrity value indexed: {relative}"
    print("Native page audit passed: current 125 clauses, 18 parts, legal policies and legacy anchors; retired legal PDF and contribution route withheld")


if __name__ == "__main__":
    main()
