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
REDIRECT_CSP = "base-uri 'self'; object-src 'none'; form-action 'self'"
COMMON_CSP = REDIRECT_CSP + "; script-src-attr 'none'"
REDIRECT_URL = BASE + "full-site-tools.html"
RECITATION_URL = BASE + "assets/scripture-companion/recitation-studio.html"
# The standalone studio alone has this independently reviewed exact policy.
RECITATION_CSP = "default-src 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'sha256-/K8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss='; script-src-attr 'none'; style-src 'self' 'sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg='; style-src-elem 'self' 'sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg='; style-src-attr 'none'; font-src 'self'; img-src 'none'; media-src 'none'; manifest-src 'none'; connect-src 'none'; worker-src 'none'; frame-src 'none'"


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
        self.page_url, self.policies, self.actions, self.event_attributes = page_url, [], [], []
        self.executable_seen, self.early = False, False
        self.prefix, self.refreshes = [], []
        self.legacy_head_open = True

    def handle_data(self, data):
        if data.strip():
            if not self.policies:
                self.prefix.append("#text")
            self.legacy_head_open = False

    def handle_endtag(self, tag):
        if not self.policies:
            self.prefix.append("/" + tag)
        self.legacy_head_open = False

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if not self.policies:
            self.prefix.append(tag)
        if tag not in ("html", "meta"):
            self.legacy_head_open = False
        if tag == "meta" and any(key == "http-equiv" and (value or "").lower() == "refresh" for key, value in pairs):
            self.refreshes.append((attrs.get("content", ""), self.legacy_head_open and sum(key == "http-equiv" for key, _ in pairs) == 1 and sum(key == "content" for key, _ in pairs) == 1))
        if tag == "meta" and any(key == "http-equiv" and (value or "").lower() == "content-security-policy" for key, value in pairs):
            # Browser parsing retains the first duplicate; dict(pairs) does not.
            assert sum(key == "http-equiv" for key, _ in pairs) == 1
            assert sum(key == "content" for key, _ in pairs) == 1
            self.policies.append(attrs.get("content", ""))
            # Restrict the approved early policy to an unambiguous HTML head.
            # Current full documents have an explicit head; the exact legacy
            # compatibility redirect alone uses a valid omitted head.
            head_prefix = ["html"] if self.page_url == REDIRECT_URL else ["html", "head"]
            self.early = not self.executable_seen and self.prefix[:len(head_prefix)] == head_prefix and all(tag == "meta" for tag in self.prefix[len(head_prefix):])
        if tag == "script" and (attrs.get("type") or "").lower() not in ("application/json", "application/ld+json"):
            self.executable_seen = True
        self.event_attributes.extend(key for key, _ in pairs if re.fullmatch(r"on[a-z][a-z0-9]*", key, re.I))
        if tag == "form":
            self.actions.append(attrs.get("action") or "")
        if "formaction" in attrs:
            self.actions.append(attrs.get("formaction") or "")


def assert_form_boundary(text, page_url):
    check = FormBoundary(page_url)
    check.feed(text)
    expected = RECITATION_CSP if page_url == RECITATION_URL else REDIRECT_CSP if page_url == REDIRECT_URL else COMMON_CSP
    assert check.policies == [expected] and check.early, (page_url, "one early exact CSP required")
    assert not check.event_attributes, (page_url, "executable event attributes not permitted")
    if page_url == REDIRECT_URL:
        assert not check.executable_seen and not check.actions, (page_url, "legacy redirect must remain inert")
        assert check.refreshes == [("0;url=./tools/", True)], (page_url, "one exact early legacy refresh required")
    origin = urlsplit(BASE)
    for action in check.actions:
        parsed = urlsplit(urljoin(page_url, action))
        assert (parsed.scheme, parsed.netloc) == (origin.scheme, origin.netloc), (page_url, "cross-origin native form destination")
    return len(check.actions)


def validate_form_fixture():
    policy = f'<meta http-equiv=Content-Security-Policy content="{COMMON_CSP}">'
    meta = '<!doctype html><html><head>' + policy + '</head>'
    redirect_meta = f'<!doctype html><html><meta http-equiv=Content-Security-Policy content="{REDIRECT_CSP}">'
    redirect_refresh = '<meta http-equiv="refresh" content="0;url=./tools/">'
    redirect_valid = redirect_meta + redirect_refresh + '<p><a href="./tools/">Open tools</a></p></html>'
    assert assert_form_boundary(redirect_valid, REDIRECT_URL) == 0
    assert assert_form_boundary(meta + '<body><form action="../find/"><button formaction="?w=Rama">Search</button></form></body></html>', BASE + "tools/") == 2
    for html in [meta + '<form action="https://example.invalid/"></form>', meta + '<form><button formaction="//example.invalid/">Go</button></form>', meta + '<form action="javascript:example"></form>', meta.replace("</head>", policy + "</head>"), meta.replace(policy, "<script>void 0</script>" + policy)]:
        try:
            assert_form_boundary(html, BASE)
        except AssertionError:
            continue
        raise AssertionError("form-boundary negative fixture incorrectly accepted")
    old_policy = meta.replace(COMMON_CSP, REDIRECT_CSP)
    extra_negatives = [
        (BASE, old_policy),
        (RECITATION_URL, old_policy),
        (BASE + "about/", old_policy),
        (BASE + "full-site-tools.html/extra", old_policy),
        (REDIRECT_URL, redirect_valid.replace(REDIRECT_CSP, COMMON_CSP)),
        (REDIRECT_URL, redirect_valid.replace("</html>", "<script>void 0</script></html>")),
        (REDIRECT_URL, redirect_valid.replace("</html>", '<form action="./tools/"></form></html>')),
        (BASE, meta.replace("script-src-attr 'none'", "script-src-attr 'unsafe-inline'")),
        (BASE, meta + '<button onclick="void 0">Open</button>'),
        (BASE, meta + '<img src="missing.png" ONERROR="void 0">'),
    ]
    # A correct literal outside the active head is not browser enforcement.
    misplaced_negatives = [
        (BASE, '<!doctype html><html><head><title>Example</title></head><body>' + policy + '</body></html>'),
        (BASE, meta.replace(policy, "<template>" + policy + "</template>")),
        (BASE, meta.replace(policy, "<title>" + policy + "</title>")),
        (BASE, meta.replace(policy, "<p>Body begins" + policy + "</p>")),
        (BASE, meta.replace("<head>", "")),
        (REDIRECT_URL, redirect_valid.replace(redirect_refresh, "")),
        (REDIRECT_URL, redirect_valid.replace("0;url=./tools/", "0;url=https://example.invalid/")),
        (REDIRECT_URL, redirect_valid.replace("0;url=./tools/", "0;url=./find/")),
        (REDIRECT_URL, redirect_valid.replace(redirect_refresh, redirect_refresh + redirect_refresh)),
        (REDIRECT_URL, redirect_valid.replace(redirect_refresh, "<body>" + redirect_refresh)),
        (REDIRECT_URL, redirect_valid.replace('content="0;url=./tools/"', 'content="0;url=https://example.invalid/" content="0;url=./tools/"')),
    ]
    extra_negatives.extend(misplaced_negatives)
    for url, html in extra_negatives:
        try:
            assert_form_boundary(html, url)
        except AssertionError:
            continue
        raise AssertionError("attribute-policy or redirect negative fixture incorrectly accepted")
    strong_policy = f'<meta http-equiv="Content-Security-Policy" content="{RECITATION_CSP}">'
    strong_meta = '<!doctype html><html><head>' + strong_policy + '</head>'
    # A stronger policy is permitted only at the exact reviewed standalone URL.
    assert assert_form_boundary(strong_meta + '<form action="?practice=1"></form>', RECITATION_URL) == 1
    strict_negatives = [
        (RECITATION_URL, meta),
        (BASE, strong_meta),
        (BASE + "assets/scripture-companion/recitation-studio.html/extra", strong_meta),
        (RECITATION_URL, strong_meta.replace("script-src 'sha256-/K8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss=';", "script-src 'self';")),
        (RECITATION_URL, strong_meta.replace("script-src 'sha256-/K8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss=';", "script-src 'self' 'unsafe-inline';")),
        (RECITATION_URL, strong_meta.replace("script-src 'sha256-/K8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss=';", "script-src 'none';")),
        (RECITATION_URL, strong_meta.replace("sha256-/K8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss=", "sha256-AK8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss=")),
        (RECITATION_URL, strong_meta.replace("script-src-attr 'none'", "script-src-attr 'unsafe-inline'")),
        (RECITATION_URL, strong_meta.replace("form-action 'self'", "form-action https://example.invalid")),
        (RECITATION_URL, strong_meta.replace("default-src 'none';", "default-src 'none'; script-src *;")),
        (RECITATION_URL, strong_meta.replace("1CS1cj2U", "2CS1cj2U")),
        (RECITATION_URL, strong_meta.replace("</head>", strong_policy + "</head>")),
        (RECITATION_URL, strong_meta.replace(strong_policy, '<script type="application/ecmascript">void 0</script>' + strong_policy)),
        (RECITATION_URL, strong_meta.replace(strong_policy, '<script type="importmap">{}</script>' + strong_policy)),
        (RECITATION_URL, strong_meta.replace('content="', 'content="script-src *" content="', 1)),
        (RECITATION_URL, strong_meta.replace('http-equiv="Content-Security-Policy"', 'http-equiv="refresh" http-equiv="Content-Security-Policy"')),
        (RECITATION_URL, strong_meta + '<form action="https://example.invalid/"></form>'),
        (RECITATION_URL, strong_meta + '<button formaction="//example.invalid/">Go</button>'),
    ]
    for page_url, html in strict_negatives:
        assert (page_url, html) != (RECITATION_URL, strong_meta), "standalone CSP negative mutated nothing"
        try:
            assert_form_boundary(html, page_url)
        except AssertionError:
            continue
        raise AssertionError("strict standalone CSP negative fixture incorrectly accepted")


def audit_form_boundaries(site):
    validate_form_fixture()
    paths = sorted(site.rglob("*.html"))
    assert paths and (site / "index.html").is_file(), "missing built site"
    form_actions = 0
    for path in paths:
        form_actions += assert_form_boundary(path.read_text(encoding="utf-8"), urljoin(BASE, path.relative_to(site).as_posix()))
    assert (site / "assets/scripture-companion/recitation-studio.html").is_file(), "missing strict standalone studio"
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
        assert head.meta["Content-Security-Policy"] == [COMMON_CSP], path
        assert head.meta["og:title"] == head.meta["twitter:title"] == [head.title], path
        entries = [json.loads(value) for value in head.structured]
        webpages = [entry for entry in entries if entry.get("@type") == "WebPage"]
        assert len(webpages) == 1, path
        assert webpages[0]["name"] == head.title and webpages[0]["url"] == url, path
        if "description" in webpages[0]:
            assert webpages[0]["description"] == description, path
        count += 1
    assert (Path("site") / "robots.txt").read_text(encoding="utf-8") == f"Sitemap: {BASE}sitemap.xml\n"
    # Keep the operative public notices aligned with the disabled-by-default location policy.
    policy = json.loads((Path("site") / "assets/panchang/location-search.json").read_text(encoding="utf-8"))
    assert policy["enabled"] is False, "online place search must remain disabled by default"
    for route in ("privacy", "browser"):
        html = (Path("site") / f"legal/{route}/index.html").read_text(encoding="utf-8")
        assert "Online India place search is disabled by default." in html, route
        assert "If explicitly enabled by the Operator" in html and "rather than GPS" in html, route
    print("PASS both rendered location notices match the default-off provider policy")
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
