"""Compatibility pages for bookmarked works from the former public catalogue."""
from __future__ import annotations

from collections import defaultdict
import html
import json
from pathlib import Path
import re
from urllib.parse import urlsplit


PAGE_PATH = re.compile(r"categories/(?:[a-z0-9-]+/){2,3}")
WORK_ID = re.compile(r"HDL2-CWID-[A-F0-9]{20}")


def previous_edition(path, catalogue, section_anchors, *, work_anchors):
    """Return old-page render data and on-demand routine reference shards."""
    if not Path(path).is_file():
        return {}, {}
    legacy = json.loads(Path(path).read_text(encoding="utf-8"))
    if legacy.get("schema") != 1:
        raise ValueError("unknown historical catalogue schema")
    current_works = {}
    current_anchors = {}
    for cat in catalogue["categories"]:
        for group in cat["merged"]:
            for part in group["parts"]:
                page = part["url"]
                current_anchors[page] = set(section_anchors(part))
                for form in part["forms"]:
                    for work in form["works"]:
                        key = work["cwid"]
                        anchor = f"work-{key}" if work_anchors else form["anchor"]
                        current_works[key] = page + "#" + anchor
                        current_anchors[page].add(anchor)

    pages = {}
    shards = defaultdict(dict)
    previous_ids = set()
    for page, data in legacy["pages"].items():
        if not PAGE_PATH.fullmatch(page):
            raise ValueError(f"invalid historical page path: {page}")
        history = []
        occupied = set(current_anchors.get(page, ()))
        for anchor, label, works in data["sections"]:
            entries = []
            for key, title, listening in works:
                if not WORK_ID.fullmatch(key) or key in previous_ids:
                    raise ValueError(f"invalid historical work ID: {key}")
                previous_ids.add(key)
                work_anchor = f"work-{key}"
                target = current_works.get(key)
                if not target:
                    shards[key[10].lower()][key] = [title, page + "#" + work_anchor]
                if work_anchor in occupied:
                    continue
                if urlsplit(listening).scheme not in ("http", "https") or not urlsplit(listening).hostname:
                    raise ValueError(f"invalid historical listening link: {key}")
                entries.append((work_anchor, title, target, listening))
                occupied.add(work_anchor)
            legacy_anchor = anchor if anchor not in occupied else ""
            if legacy_anchor:
                occupied.add(legacy_anchor)
            if entries or legacy_anchor:
                history.append((legacy_anchor, label, entries))
        if history:
            pages[page] = {"title": data["title"], "sections": history}
    if len(previous_ids) != legacy["work_count"]:
        raise ValueError("historical catalogue count does not reconcile")
    return pages, dict(shards)


def historical_html(page, data, relative):
    """Keep old fragments functional without inserting them into search."""
    escape = html.escape
    output = ['<section class="abp-legacy" markdown="0" data-search-exclude>',
              '<h2>Previous edition references</h2>',
              '<p>These entries keep saved links from the previous catalogue working. '
              'They are separate from the current edition.</p>']
    for anchor, label, entries in data["sections"]:
        attribute = f' id="{escape(anchor)}"' if anchor else ""
        output.append(f"<h3{attribute}>{escape(label)}</h3>")
        if entries:
            output.append("<ul>")
            for work_anchor, title, target, listening in entries:
                if target:
                    dest, fragment = target.split("#", 1)
                    href, action = relative(page, dest) + "#" + fragment, "Open in the current edition"
                    attrs = ""
                else:
                    href, action = listening, "Open saved listening link"
                    attrs = ' target="_blank" rel="noopener"'
                output.append(f'<li id="{escape(work_anchor)}"><span>{escape(title)}</span> '
                              f'<a href="{escape(href)}"{attrs}>{action}</a></li>')
            output.append("</ul>")
        else:
            output.append('<p>Some entries from this section may have moved. <a href="'
                          + escape(relative(page, "find/")) + '">Find them in the current catalogue</a>.</p>')
    output.append("</section>")
    return "\n".join(output)
