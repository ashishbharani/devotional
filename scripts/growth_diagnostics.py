"""Offline growth diagnostics and review plans. This CLI cannot transmit requests."""
import argparse
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

from test_growth_metadata import BASE, Head, indexed_paths


def assemble(site, changes):
    canonical = {}
    for url, file in indexed_paths(site):
        head = Head(file.read_text(encoding="utf-8"))
        candidates = [link.get("href") for link in head.links if link.get("rel") == "canonical"]
        robots = re.split(r"[\s,]+", " ".join(head.meta.get("robots", [])).casefold())
        if candidates != [url] or set(robots).intersection({"none", "noindex"}):
            raise ValueError(f"Nonpublic sitemap entry: {url}")
        canonical[url] = next(iter(head.meta.get("og:title", [])), "")
    if len(changes) > 100 or len(changes) != len(set(changes)):
        raise ValueError("Provide at most 100 unique changed canonical URLs")
    if any(url not in canonical for url in changes):
        raise ValueError("Changed URL must be an exact public canonical URL in the built sitemap")
    feed_path = site / "feed.xml"
    reviewed = json.loads((site / "assets/festivals/reviewed-discovery.json").read_text(encoding="utf-8"))
    previews = []
    items = ET.parse(feed_path).getroot().findall("./channel/item") if feed_path.is_file() else []
    for item in items[:3]:
        url, title = item.findtext("link", ""), item.findtext("title", "")
        if url.split("#", 1)[0] not in canonical or not title:
            raise ValueError("Feed entry has no public canonical parent or title")
        previews.append({"text": f"{title}\n{url}", "parse_mode": None})
    return {
        "external_delivery": "disabled",
        "diagnostics": {"canonical_pages": len(canonical), "reviewed_festival_entries": len(reviewed["events"]),
                        "telegram_preview_messages": len(previews)},
        "indexnow_review": {"status": "dry-run-only", "host": urlsplit(BASE).netloc, "urlList": changes,
                            "activation_blocker": "Must prove ownership and key placement for the project path; no key read or submission attempted."},
        "telegram_review": {"status": "dry-run-only", "messages": previews},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", type=Path, default=Path("site"))
    parser.add_argument("--changed-url", action="append", default=[])
    a = parser.parse_args()
    print(json.dumps(assemble(a.site, a.changed_url), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
