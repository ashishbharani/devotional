"""Exact static form-directory coverage and built source-anchor verification."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from hooks.generate import load, section_anchors
from hooks.find_forms import FORM_SECTIONS

site = Path(sys.argv[1] if len(sys.argv) > 1 else "site").resolve()


class Directory(HTMLParser):
    def __init__(self, body):
        super().__init__()
        self.links = []
        self.count = self.listings = None
        self.categories = Counter()
        self.batches = []
        self.depth = 0
        self.batch_depth = None
        self.batch = 0
        self.feed(body)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "p" and "data-form-directory-count" in a:
            self.count = int(a["data-form-directory-count"])
            self.listings = int(a["data-form-directory-listings"])
        if tag == "details":
            self.depth += 1
            if "data-form-directory-category" in a:
                self.categories[a["data-form-directory-category"]] += 1
            if "data-form-directory-batch" in a:
                assert self.batch_depth is None
                self.batch_depth, self.batch = self.depth, 0
        if tag == "a" and "data-form-section" in a:
            href = urlsplit(a["href"])
            assert not href.scheme and not href.netloc and not href.query
            assert href.path.startswith("../../../categories/") and href.fragment
            path = href.path.removeprefix("../../../") + "#" + unquote(href.fragment)
            self.links.append((path, a["data-form-section"], int(a["data-form-listings"])))
            if self.batch_depth is not None:
                self.batch += 1

    def handle_endtag(self, tag):
        if tag == "details":
            if self.depth == self.batch_depth:
                self.batches.append(self.batch)
                self.batch_depth = None
            self.depth -= 1


d = load()
targets = {}
for cat in d["categories"]:
    for group in cat["merged"]:
        for part in group["parts"]:
            for form, anchor in zip(part["forms"], section_anchors(part)):
                path = f'{part["url"]}#{anchor}'
                assert path not in targets
                targets[path] = (form["name"], len(form["works"]), str(cat["num"]))

find_html = (site / "find/index.html").read_text(encoding="utf-8")
cache = {}
all_sections = total_listings = 0
for title, names, key in FORM_SECTIONS:
    path = site / f"find/forms/{key}/index.html"
    body = path.read_text(encoding="utf-8")
    assert f'data-form-directory-link="{key}"' in find_html
    assert f'data-form-directory="{key}"' in body
    assert len(body.encode()) < 260 * 1024, (key, "directory page budget")
    assert re.search(r'<meta name="robots" content="noindex,follow">', body)
    parsed = Directory(body)
    expected = {(path, form, count) for path, (form, count, _) in targets.items() if form in names}
    assert set(parsed.links) == expected and len(parsed.links) == len(expected), key
    assert parsed.count == len(expected)
    assert parsed.listings == sum(count for _, _, count in expected)
    assert set(parsed.categories) == {targets[path][2] for path, _, _ in expected}
    assert all(v == 1 for v in parsed.categories.values())
    assert all(0 < n <= 25 for n in parsed.batches), (key, parsed.batches)
    # Verify every destination exists in the actual compiled site and that
    # its actual section table contains exactly the credited listing count.
    for destination, form, n in parsed.links:
        filename, anchor = destination.split("#", 1)
        if filename not in cache:
            cache[filename] = (site / filename / "index.html").read_text(encoding="utf-8")
        html = cache[filename]
        match = re.search(r'(?<![-\w])id="' + re.escape(anchor) + r'"', html)
        assert match, destination
        table_start = html.find("<table", match.end())
        table_end = html.find("</table>", table_start)
        assert table_start >= 0 and table_end >= 0, destination
        # If this is a duplicate historical heading, the generator's
        # canonical alias points to the precise next table.
        rows = re.findall(r'<tr data-work-id="[^"]+"', html[table_start:table_end])
        assert len(rows) == n, (destination, n, len(rows))
    all_sections += len(expected)
    total_listings += parsed.listings
    print(f"PASS {key}: {len(expected)} exact sections, {parsed.listings} catalogue listings, {len(body.encode())} HTML bytes")
assert all_sections > 2000
print(f"PASS seven source directories: {all_sections:,} canonical section links and {total_listings:,} catalogue listings")
