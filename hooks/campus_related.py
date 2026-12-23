"""Small citation-backed campus pilot; does not alter search identity or saved state."""
import json
from functools import lru_cache
from html import escape
from pathlib import Path
from posixpath import relpath
import re
from urllib.parse import urlsplit

REGISTRY = Path(__file__).resolve().parents[1] / "data/campus-related.json"
TYPES = {
    "DEVOTION": "Devotional text",
    "TEXT_MENTION": "Textual mention",
    "TEXT_TRADITION": "Distinct literary tradition",
    "CATALOGUE_DEVOTION": "Catalogue devotion",
    "SAME_WORK_REFERENCE": "Same text · catalogue reference",
    "OBSERVANCE": "Observance",
    "REGIONAL_OBSERVANCE": "Regional observance",
    "TEMPLE_DEITY": "Temple deity",
    "REGIONAL_FORM": "Regional divine form",
}

@lru_cache(maxsize=1)
def registry():
    data = json.loads(REGISTRY.read_text(encoding="utf-8"))
    if data["schema"] != 1:
        raise ValueError("Campus registry schema mismatch")
    nodes, edges = data["nodes"], data["edges"]
    pairs = set()
    for edge in edges:
        a, b = edge["source"], edge["target"]
        if a not in nodes or b not in nodes or a == b or edge["type"] not in TYPES:
            raise ValueError("Invalid campus relationship")
        key = (a, b, edge["type"])
        if key in pairs or not edge["claim"] or not edge["citation"] or not edge["scope"]:
            raise ValueError("Duplicate or unsourced campus relationship")
        pairs.add(key)
        if edge["url"].startswith("local:"):
            if not edge["url"][6:].startswith(("categories/", "works/", "reader/")):
                raise ValueError("Unexpected campus source route")
        elif urlsplit(edge["url"]).scheme != "https" or not urlsplit(edge["url"]).netloc:
            raise ValueError("Campus sources require HTTPS")
    for node in nodes.values():
        if node["kind"] == "external":
            if not node["route"].startswith("https://") or node["anchor"]:
                raise ValueError("Invalid external campus route")
        elif not re.fullmatch(r"(?:categories|works|reader)/[a-z0-9/-]+/", node["route"]):
            raise ValueError("Invalid local campus route")
    return data

def href(current, target):
    if target.startswith("https://"):
        return target
    path, _, fragment = target.partition("#")
    return relpath("/" + path, "/" + current).rstrip("/") + "/" + ("#" + fragment if fragment else "")

def related(current):
    data = registry()
    nodes = data["nodes"]
    rows = []
    for edge in data["edges"]:
        a, b = nodes[edge["source"]], nodes[edge["target"]]
        if a["route"] == current:
            target = b
            direction = "outgoing"
        elif edge["reciprocal"] and b["route"] == current:
            target = a
            direction = "incoming"
        else:
            continue
        route = target["route"] + ("#" + target["anchor"] if target["anchor"] else "")
        if route == current:
            continue
        link = href(current, route)
        citation = edge["url"]
        citation = href(current, citation[6:]) if citation.startswith("local:") else citation
        external = target["kind"] == "external"
        rows.append(
            f'<li data-campus-type="{edge["type"]}" data-campus-direction="{direction}">'
            f'<span class="hdc-campus-kind">{escape(TYPES[edge["type"]])} · {escape(edge["scope"])}</span>'
            f'<a class="hdc-campus-target" href="{escape(link, quote=True)}">{escape(target["title"])}'
            f'{" (official external site)" if external else ""}</a>'
            f'<p>{escape(edge["claim"])}</p><a class="hdc-campus-source" href="{escape(citation, quote=True)}">'
            f'Source: {escape(edge["citation"])}</a>'
            f'<small>Checked <time datetime="{data["reviewed"]}">{data["reviewed"]}</time></small></li>'
        )
    if not rows:
        return ""
    return ('<details class="hdc-campus-related abp-jumpbox" data-campus-related>'
            '<summary>Related devotional paths · sources (' + str(len(rows)) + ')</summary>'
            '<p>Read, explore or visit another documented path. A mention is not a devotion; '
            'distinct sources and regional observances retain their own identity. '
            'No festival dates or temple schedules are inferred.</p><ul>' + "".join(rows) + '</ul></details>')

def insert(html, current):
    block = related(current)
    if not block:
        return html
    if "data-campus-related" in html:
        raise ValueError("Duplicate campus panel")
    # Catalogue headings repeat the category name. Keep the actual group name
    # above this panel. Other pages have a single h1, which may be inside header.
    if current.startswith("categories/"):
        pattern = r'<div class="abp-groupbar"[^>]*>.*?</div>'
    elif current.startswith("works/"):
        pattern = r'</header>'
    else:
        pattern = r'</h1>\s*<p>.*?</p>'
    match = re.search(pattern, html, flags=re.S)
    if not match:
        raise ValueError(f"Campus insertion point changed: {current}")
    return html[:match.end()] + "\n" + block + "\n" + html[match.end():]
