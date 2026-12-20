"""Verify canonical/indexable output invariants on the actual site build."""
import gzip
from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET

BASE = "https://ashishbharani.github.io/devotional/"
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"


class Head(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.meta, self.links = {}, []
        self.feed(text.partition("</head>")[0])

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if tag == "meta":
            self.meta.setdefault(attrs.get("name", attrs.get("property")), []).append(attrs.get("content", ""))
        if tag == "link":
            self.links.append(attrs)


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
    for url, path in indexed_paths(Path("site")):
        head = Head(path.read_text(encoding="utf-8"))
        robots = re.split(r"[\s,]+", " ".join(head.meta.get("robots", [])).casefold())
        assert not set(robots).intersection({"noindex", "none"}), path
        descriptions = head.meta["description"]
        assert len(descriptions) == 1 and descriptions[0].strip()
        canonical = [v.get("href") for v in head.links if v.get("rel") == "canonical"]
        assert canonical == [url], (path, canonical, url)
        assert head.meta["og:description"] == head.meta["twitter:description"] == descriptions, path
        count += 1
    sample = Path("site/categories/01-deities-sub-deities-and-divine-forms/agni/index.html")
    assert "Browse AGNI" in Head(sample.read_text(encoding="utf-8")).meta["description"][0]
    print(f"PASS Growth technical SEO: {count} sitemap routes, exact canonical and description metadata")


if __name__ == "__main__":
    main()
