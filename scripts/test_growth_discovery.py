"""Prove the rendered feed lands on existing heading IDs and dates stay sourced."""
from pathlib import Path
from html.parser import HTMLParser
import json
import sys
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hooks.growth import alternates, reviewed_festivals

site = Path("site")
class Page(HTMLParser):
    ids = set()
    def handle_starttag(self, tag, attrs):
        id = dict(attrs).get("id")
        if id:
            self.ids.add(id)

page = Page()
landing = site / "site-updates/index.html"
items = []
if landing.is_file():
    page.feed((site / "site-updates/index.html").read_text(encoding="utf-8"))
    items = ET.parse(site / "feed.xml").findall("./channel/item")
    assert items and len({i.findtext("guid") for i in items}) == len(items)
else:
    assert not (site / "feed.xml").exists(), "RSS leaked a disabled editorial surface"
for i in items:
    url = i.findtext("link")
    assert url.startswith("https://ashishbharani.github.io/devotional/site-updates/#")
    assert url.split("#", 1)[1] in page.ids, url
    assert i.findtext("pubDate").endswith("GMT")
out = json.loads((site / "assets/festivals/reviewed-discovery.json").read_text(encoding="utf-8"))
assert out == reviewed_festivals(Path("docs/assets/festivals").glob("[0-9][0-9][0-9][0-9].json"))
assert out["events"] and all(x["sources"] and x["limitations"] for x in out["events"])
good = {"en": "en/", "hi": "hi/"}
assert alternates([good], {"en/": "en", "hi/": "hi"}) == {"en/": good, "hi/": good}
for bad in ({"en/": "en"}, {"en/": "en", "hi/": "en"}):
    try:
        alternates([good], bad)
    except ValueError:
        pass
    else:
        raise AssertionError(bad)
if landing.is_file():
    assert "hreflang=" not in landing.read_text(encoding="utf-8")
print(f"PASS Growth discovery: {len(items)} actual RSS anchors, {len(out['events'])} reviewed festival entries, valid reciprocal language fixture")
