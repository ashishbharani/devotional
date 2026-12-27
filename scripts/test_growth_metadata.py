"""Verify canonical/indexable output invariants on the actual site build."""
import gzip
import json
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit, urljoin
from xml.etree import ElementTree as ET

BASE = "https://ashishbharani.github.io/devotional/"
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"


class Head(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.meta, self.links, self.structured, self.title = {}, [], [], ""
        self.in_title, self.in_jsonld = False, False
        self.feed(text.partition("</head>")[0])

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if tag == "meta":
            self.meta.setdefault(attrs.get("name", attrs.get("property", attrs.get("http-equiv"))), []).append(attrs.get("content", ""))
        if tag == "link":
            self.links.append(attrs)
        if tag == "title":
            self.in_title = True
        if tag == "script" and attrs.get("type") == "application/ld+json":
            self.in_jsonld = True
            self.structured.append("")

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.in_jsonld:
            self.structured[-1] += data

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if tag == "script":
            self.in_jsonld = False


class FormBoundary(HTMLParser):
    def __init__(self, page_url):
        super().__init__()
        self.page_url, self.policies, self.actions = page_url, [], []
        self.executable_seen, self.early = False, False

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if tag == "meta" and attrs.get("http-equiv", "").lower() == "content-security-policy":
            self.policies.append(attrs.get("content", ""))
            self.early = not self.executable_seen
        if tag == "script" and attrs.get("type", "").lower() in ("", "module", "text/javascript", "application/javascript"):
            self.executable_seen = True
        if tag == "form":
            self.actions.append(attrs.get("action") or "")
        if "formaction" in attrs:
            self.actions.append(attrs.get("formaction") or "")


def assert_form_boundary(text, page_url):
    check = FormBoundary(page_url)
    check.feed(text)
    expected = "base-uri 'self'; object-src 'none'; form-action 'self'"
    assert check.policies == [expected] and check.early, (page_url, "one early exact CSP required")
    origin = urlsplit(BASE)
    for action in check.actions:
        parsed = urlsplit(urljoin(page_url, action))
        assert (parsed.scheme, parsed.netloc) == (origin.scheme, origin.netloc), (page_url, "cross-origin native form destination")
    return len(check.actions)


def validate_form_fixture():
    meta = "<meta http-equiv=Content-Security-Policy content=\"base-uri 'self'; object-src 'none'; form-action 'self'\">"
    assert assert_form_boundary(meta + '<form action="../find/"><button formaction="?w=Rama">Search</button></form>', BASE + "tools/") == 2
    for html in [meta + '<form action="https://example.invalid/"></form>', meta + '<form><button formaction="//example.invalid/">Go</button></form>', meta + '<form action="javascript:example"></form>', meta + meta, '<script>void 0</script>' + meta]:
        try:
            assert_form_boundary(html, BASE)
        except AssertionError:
            continue
        raise AssertionError("form-boundary negative fixture incorrectly accepted")


def audit_form_boundaries(site):
    validate_form_fixture()
    paths = sorted(site.rglob("*.html"))
    assert paths and (site / "index.html").is_file(), "missing built site"
    form_actions = 0
    for path in paths:
        form_actions += assert_form_boundary(path.read_text(encoding="utf-8"), urljoin(BASE, path.relative_to(site).as_posix()))
    print(f"PASS exact early CSP and same-origin native form actions: {len(paths)} HTML files, {form_actions} form/submitter declarations")


def indexed_paths(site):
    xml = (site / "sitemap.xml").read_bytes()
    assert gzip.decompress((site / "sitemap.xml.gz").read_bytes()) == xml
    locs = [n.text for n in ET.fromstring(xml).iter(NS + "loc")]
    assert len(locs) == len(set(locs)) and len(locs) > 2000
    for url in locs:
        parsed = urlsplit(url)
        assert url.startswith(BASE) and not parsed.query and not parsed.fragment, url
        relative = unquote(url.removeprefix(BASE))
        assert all(part not in {".", ".."} for part in relative.split("/")), url
        yield url, site / (relative + ("index.html" if not relative or relative.endswith("/") else ""))


def main():
    count = 0
    seen = {}
    for url, path in indexed_paths(Path("site")):
        head = Head(path.read_text(encoding="utf-8"))
        robots = re.split(r"[\s,]+", " ".join(head.meta.get("robots", [])).casefold())
        assert not set(robots).intersection({"noindex", "none"}), path
        descriptions = head.meta["description"]
        assert len(descriptions) == 1 and descriptions[0].strip()
        canonical = [v.get("href") for v in head.links if v.get("rel") == "canonical"]
        assert canonical == [url], (path, canonical, url)
        assert head.meta["og:description"] == head.meta["twitter:description"] == descriptions, path
        description = descriptions[0]
        assert description != "Current operative policy of Divine Hindu Cosmos.", path
        if url != BASE:
            assert not description.startswith("A Pan-India Multilingual Devotional Reference"), path
        normalized = " ".join(description.split()).casefold()
        assert normalized not in seen, (description, seen.get(normalized), path)
        seen[normalized] = path
        assert head.meta["referrer"] == ["strict-origin-when-cross-origin"], path
        assert head.meta["Content-Security-Policy"] == ["base-uri 'self'; object-src 'none'; form-action 'self'"], path
        assert head.meta["og:title"] == head.meta["twitter:title"] == [head.title], path
        entries = [json.loads(value) for value in head.structured]
        webpages = [entry for entry in entries if entry.get("@type") == "WebPage"]
        assert len(webpages) == 1, path
        assert webpages[0]["name"] == head.title and webpages[0]["url"] == url, path
        if "description" in webpages[0]:
            assert webpages[0]["description"] == description, path
        count += 1
    assert (Path("site") / "robots.txt").read_text(encoding="utf-8") == f"Sitemap: {BASE}sitemap.xml\n"
    # Preserve the original base/object restrictions and validate native form destinations.
    audit_form_boundaries(Path("site"))
    legacy_markup = re.compile(r"<(?:base|object|embed)(?:[\s/>])", re.IGNORECASE)
    for path in Path("site").rglob("*.html"):
        assert not legacy_markup.search(path.read_text(encoding="utf-8")), path
    sample = Path("site/categories/01-deities-sub-deities-and-divine-forms/agni/index.html")
    assert "Browse AGNI" in Head(sample.read_text(encoding="utf-8")).meta["description"][0]
    print(f"PASS Growth technical SEO: {count} sitemap routes, exact canonical, title, unique descriptions, social and WebPage metadata")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--form-boundary-only":
        audit_form_boundaries(Path(sys.argv[2]))
    else:
        assert len(sys.argv) == 1, "unsupported argument"
        main()
