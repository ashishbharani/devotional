"""Static discovery metadata; no network or changes to devotional calculations."""
from datetime import date, datetime, time, timezone
from email.utils import format_datetime
from html import unescape
from markdown.extensions.toc import slugify
from pathlib import Path
import json
import re
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
ALTERNATES = ROOT / "data/growth-language-editions.json"
SITE_UPDATES = "site-updates/"
CARD = "assets/images/hdc-growth/site-updates.jpg"
FESTIVALS = "assets/festivals/reviewed-discovery.json"


def alternates(registry, public_pages):
    """Only genuine editorial equivalents, with self and reciprocal entries."""
    output = {}
    for group in registry:
        if "x-default" in group or len(group) < 2 or len(set(group.values())) != len(group):
            raise ValueError("Expected at least two distinct authored language editions")
        for lang, route in group.items():
            if not re.fullmatch(r"[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*", lang):
                raise ValueError(f"Invalid language tag: {lang}")
            if route in output or public_pages.get(route) != lang:
                raise ValueError(f"Page is absent, private, repeated, or not authored in {lang}: {route}")
            output[route] = group
    return output


def feed(base, markdown):
    rss = ET.Element("rss", {"version": "2.0", "xmlns:atom": "http://www.w3.org/2005/Atom"})
    channel = ET.SubElement(rss, "channel")
    homepage = urljoin(base, SITE_UPDATES)
    for key, value in (("title", "Divine Hindu Cosmos site updates"), ("link", homepage),
                       ("description", "Reviewed news and improvements from Divine Hindu Cosmos.")):
        ET.SubElement(channel, key).text = value
    ET.SubElement(channel, "atom:link", {"href": urljoin(base, "feed.xml"), "rel": "self", "type": "application/rss+xml"})
    dated, seen = None, set()
    for line in markdown.splitlines():
        if line.startswith("## "):
            dated = datetime.strptime(line[3:].strip(), "%d %B %Y").date()
        if line.startswith("### "):
            title = unescape(line[4:].strip())
            anchor = slugify(title, "-")
            if not dated or not anchor or anchor in seen:
                raise ValueError(f"Missing or ambiguous editorial anchor: {title}")
            seen.add(anchor)
            item = ET.SubElement(channel, "item")
            url = homepage + "#" + anchor
            for key, value in (("title", title), ("link", url), ("guid", url), ("pubDate",
                format_datetime(datetime.combine(dated, time.min, tzinfo=timezone.utc), usegmt=True))):
                ET.SubElement(item, key).text = value
    return ET.tostring(rss, encoding="utf-8", xml_declaration=True)


def reviewed_festivals(paths):
    entries = []
    for path in sorted(paths):
        registry = json.loads(path.read_text(encoding="utf-8"))
        for record in registry.get("events", []):
            if record.get("status") != "reviewed":
                continue
            start, end = date.fromisoformat(record["start"]), date.fromisoformat(record["end"])
            if start > end or start.year != registry["year"]:
                raise ValueError(f"Invalid festival date: {record['id']}")
            sources = record.get("sources", [])
            if not sources or not all(
                urlsplit(s.get("url", "")).scheme == "https" and urlsplit(s["url"]).netloc
                and s.get("label") and s.get("pinpoint") for s in sources
            ) or not record.get("limitations"):
                continue
            fields = ("id", "name", "start", "end", "regions", "tradition", "sources", "limitations")
            entries.append({key: record[key] for key in fields})
    if len({item["id"] for item in entries}) != len(entries):
        raise ValueError("Repeated festival identifier")
    return {"schema": 1, "kind": "reviewed-reference-civil-days", "events": entries}


def generated_resources(site_url, *, publish_feed):
    output = {
        FESTIVALS: json.dumps(reviewed_festivals((ROOT / "docs/assets/festivals").glob("[0-9][0-9][0-9][0-9].json")),
                              ensure_ascii=False, indent=2).encode("utf-8"),
    }
    if publish_feed:
        source = ROOT / "docs/site-updates/index.md"
        output["feed.xml"] = feed(site_url, source.read_text(encoding="utf-8"))
    return output
