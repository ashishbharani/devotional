"""MkDocs hook: generate every page of the site from data/collection.json.

Nothing under docs/ needs to be hand-written for the catalogue — the hook
creates virtual pages at build time:

    index.md                              cover / home
    foreword.md, disclaimer.md, legend.md, rules.md
    library.md                            Hindu Scriptures & Books Library
    master-index.md                       Integrated Master Index
    find.md                               full-text work finder
    a-z.md                                alphabetical work directory
    japa-counter.md                       local-only devotional counter
    categories/NN-slug/index.md           category sub-index (groups + forms)
    categories/NN-slug/<group>.md         one table page per deity / group
    assets/works-index.json               compact index used by the finder
"""

from __future__ import annotations

import html
import hashlib
import posixpath
import json
import re
from collections import OrderedDict
from pathlib import Path
from importlib.resources import files as resource_files
from urllib.parse import quote_plus, urlsplit

import csv
import logging
import os
import sys

from mkdocs.structure.files import File

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
from scripts.check_i18n import audit_catalogue  # noqa: E402
from scripts.search_index import build_search, lite_search_transport  # noqa: E402
from hooks.royal_home import hero, discovery, closing, daily_darshan, home_destinations  # noqa: E402
from hooks.exact_find import build_shards  # noqa: E402
from hooks.deity_art import approved_portrait, portrait as deity_portrait  # noqa: E402
from hooks.devotional_artwork import (  # noqa: E402
    category_profile, category_profile_asset, category_profile_thumbnail,
    deity_browse_controls, deity_browse_pager, defer_deity_thumbnail,
)
from hooks.catalogue_legacy import historical_html, previous_edition  # noqa: E402
from hooks import material_search_loading
from hooks import catalogue_country as country  # noqa: E402
from hooks.find_browse import browse_panel  # noqa: E402
from hooks.find_forms import form_panel, form_directory_pages  # noqa: E402
from hooks.find_occasion import occasion_panel  # noqa: E402
from hooks.find_work_identity import HANUMAN_CHALISA_ID, HANUMAN_CHALISA_SOURCES, find_work_identity  # noqa: E402

log = logging.getLogger("mkdocs.hooks.abp")

DATA_FILE = ROOT / "data" / "collection.json"
CORRECTIONS_FILE = ROOT / "data" / "corrections.csv"  # community fixes (see CONTRIBUTING.md)
ADDITIONS_FILE = ROOT / "data" / "additions.csv"  # community additions
SITE_NAME = ""  # populated from the canonical site_name in mkdocs.yml
PRACTICE_PREVIEW = False  # no partial public launch; explicitly enabled in staging only
LIVING_FESTIVAL_PREVIEW = False  # V2 includes both development and public release modes
LIVING_FESTIVAL_RELEASE = False
MATERIAL_SEARCH_VARIANT = None
EDITABLE = {
    "title": "title", "language": "language", "form": "form", "tier": "tier",
    "singer": "singer", "preferred singer": "singer", "recitation": "singer",
    "purposes": "purposes", "traditional purposes": "purposes",
    "best time": "best_time", "best_time": "best_time", "jyotisha": "jyotisha",
    "affliction": "affliction", "horoscope affliction": "affliction",
    "youtube": "url", "url": "url", "link": "url",
}
YT = "https://www.youtube.com/results?search_query="
PART_SIZE = 250  # works per page; bigger groups are split into parts
CONTINUED = re.compile(r"\s*[-–—]\s*CONTINUED\s*$", re.I)

COLUMNS = [
    ("#", "n"),
    ("Works", "w"),
    ("Language", "lang"),
    ("Form", "form"),
    ("Country", "tier"),
    ("Preferred Singer / Recitation", "singer"),
    ("Traditional Purposes", "purp"),
    ("Best Time", "time"),
    ("Jyotisha", "jyo"),
    ("Horoscope Affliction", "aff"),
]

I18N_TEXT = {
    "Hindu Scriptures & Books Library": "library",
    "Devotional Works": "index",
    "Find a Work": "find",
    "A–Z Work Directory": "directoryTitle",
    "Japa / Devotional Counter": "japaTitle",
    "My Favourites": "myFavourites",
    "Important Disclaimer & Terms of Access": "disclaimerTitle",
    "Works": "works",
    "Language": "language",
    "Form": "form",
    "Country": "country",
    "Preferred Singer / Recitation": "singer",
    "Traditional Purposes": "purposes",
    "Best Time": "bestTime",
    "Jyotisha": "jyotisha",
    "Horoscope Affliction": "affliction",
    "Found in": "foundIn",
}

VALUE_I18N = {
    "daily": "daily",
    "any time": "anyTime",
    "morning": "morning",
    "afternoon": "afternoon",
    "evening": "evening",
    "night": "night",
    "sunrise": "sunrise",
    "sunset": "sunset",
    "weekly": "weekly",
    "monthly": "monthly",
    "special occasions": "specialOccasions",
    "as needed": "asNeeded",
}

_data: dict | None = None
_pages: list[dict] = []  # linear reading order
_section_navigation: dict = {}
_discovery_filters: str = ""


# --------------------------------------------------------------------------- helpers


def sr(text: str) -> str:
    """Text for screen readers only."""
    return f'<span class="abp-sr">{text}</span>'


def esc(s: str) -> str:
    return html.escape(s or "", quote=True)


def _rgb(h):
    h = h.lstrip("#")
    return [int(h[i : i + 2], 16) for i in (0, 2, 4)]


def _lum(rgb):
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4

    r, g, b = map(ch, rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _contrast(a, b):
    la, lb = _lum(a), _lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def cat_ink(color: str, ratio: float = 4.8) -> str:
    """Darken a category colour until it reads as text (WCAG AA) on its own tinted background."""
    c = _rgb(color)
    paper = _rgb("#fbf6e8")
    bg = [round(c[i] * 0.17 + paper[i] * 0.83) for i in range(3)]
    bg = [round(255 * 0.25 + v * 0.75) for v in bg]  # lighter, glossy top half of bars
    t = 1.0
    while t > 0.2:
        ink = [round(v * t) for v in c]
        if _contrast(ink, bg) >= ratio:
            return "#%02x%02x%02x" % tuple(ink)
        t -= 0.02
    return "#2e241a"


def slugify(s: str) -> str:
    s = s.lower().replace("&", " and ")
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")[:80] or "section"


def fmt(n: int) -> str:
    return f"{n:,}"


def count_word(n: int, unit: str) -> str:
    """Preserve exact count formatting; inflect the visible English noun only."""
    return unit if n == 1 else unit + "s"


def title_case(s: str) -> str:
    return s if not s.isupper() else s.title().replace("'S", "'s")


def front_matter(**kw) -> str:
    return "---\n" + "\n".join(f"{k}: {json.dumps(v, ensure_ascii=False)}" for k, v in kw.items()) + "\n---\n\n"


def _read_csv(path: Path):
    """Rows of a community CSV as dicts with lower-case keys; '#' lines and blank lines are ignored."""
    if not path.exists():
        return []
    rows = []
    with path.open(encoding="utf-8-sig", newline="") as fh:
        lines = [ln for ln in fh if ln.strip() and not ln.lstrip().startswith("#")]
    for n, row in enumerate(csv.DictReader(lines), start=2):
        clean = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        if any(clean.values()):
            clean["_line"] = n
            rows.append(clean)
    return rows


def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "")).strip().casefold()


def canonical_work_id(category_num: int | str, group_name: str, form_name: str, work: dict) -> str:
    """Return an existing CWID or a stable content-derived identifier.

    The authoritative collection currently has no CWID field. The fallback is
    derived from the immutable source identity before community corrections are
    applied; it is never based on a generated row number, URL, or array index.
    """
    existing = work.get("cwid") or work.get("CWID") or work.get("work_id")
    if existing:
        return str(existing)
    identity = {
        "category": str(category_num),
        "group": group_name,
        "form": form_name,
        "work": {key: value for key, value in work.items() if key not in {"cwid", "CWID", "work_id"}},
    }
    raw = json.dumps(identity, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return "HDL2-CWID-" + hashlib.sha256(raw.encode("utf-8")).hexdigest()[:20].upper()


def apply_community_edits(cat: dict, merged: "OrderedDict[str, dict]", report: dict) -> None:
    """Apply data/corrections.csv and data/additions.csv to one category (before pages are built)."""
    num = str(cat["num"])
    # ---- corrections: category, group (optional), title, field, new value
    for row in report["corrections"]:
        if row.get("category", "").split(".")[0].strip() != num:
            continue
        where = f'corrections.csv line {row["_line"]}'
        field = _norm(row.get("field", ""))
        title = _norm(row.get("title", ""))
        group = _norm(row.get("group", ""))
        new = row.get("new value", row.get("new_value", ""))
        if not title or not field:
            log.warning(f"{where}: needs at least a title and a field")
            continue
        if field not in EDITABLE and field not in ("delete", "remove"):
            log.warning(f"{where}: unknown field '{row.get('field')}'. Use one of: {', '.join(sorted(set(EDITABLE)))} or delete")
            continue
        hits = 0
        for g in merged.values():
            if group and _norm(g["name"]) != group:
                continue
            for form, works in g["forms"].items():
                for w in list(works):
                    if _norm(w["title"]) != title:
                        continue
                    hits += 1
                    if field in ("delete", "remove"):
                        works.remove(w)
                        continue
                    key = EDITABLE[field]
                    if key == "title":
                        if w["url"] == YT + quote_plus(w["title"]):
                            w["url"] = YT + quote_plus(new)
                        w["title"] = new
                    elif key == "tier" and new and new.upper() not in ("T1", "T2", "T3", "T4"):
                        log.warning(f"{where}: tier must be T1, T2, T3 or T4 (got '{new}')")
                    elif key == "url" and new and not new.startswith(("https://", "http://")):
                        log.warning(f"{where}: the link must start with https://")
                    else:
                        w[key] = new.upper() if key == "tier" else new
        if hits:
            report["applied"] += 1
        else:
            log.warning(f"{where}: no work titled '{row.get('title')}' found in category {num}"
                        + (f" / group '{row.get('group')}'" if group else "") + " (check the spelling)")

    # ---- additions: category, group, form, title, language, tier, singer, purposes, best time, jyotisha, affliction, youtube
    for row in report["additions"]:
        if row.get("category", "").split(".")[0].strip() != num:
            continue
        where = f'additions.csv line {row["_line"]}'
        title, gname, fname = row.get("title", ""), row.get("group", ""), row.get("form", "")
        if not (title and gname and fname):
            log.warning(f"{where}: category, group, form and title are required")
            continue
        g = next((g for g in merged.values() if _norm(g["name"]) == _norm(gname)), None)
        if g is None:
            g = merged.setdefault(gname.upper(), {"name": gname.upper(), "page": 0, "forms": OrderedDict()})
            log.info(f"{where}: new group '{gname.upper()}' created in category {num}")
        fkey = next((k for k in g["forms"] if _norm(k) == _norm(fname)), fname.upper())
        tier = (row.get("tier") or "T2").upper()
        if tier not in ("T1", "T2", "T3", "T4"):
            log.warning(f"{where}: tier must be T1, T2, T3 or T4 (got '{row.get('tier')}')")
            continue
        url = row.get("youtube") or row.get("url") or YT + quote_plus(title)
        work = {
            "title": title, "url": url, "page": 0,
            "language": row.get("language", ""), "form": row.get("form", "").title(), "tier": tier,
            "singer": row.get("singer", row.get("preferred singer", "")),
            "purposes": row.get("purposes", row.get("traditional purposes", "")),
            "best_time": row.get("best time", row.get("best_time", "")),
            "jyotisha": row.get("jyotisha", ""), "affliction": row.get("affliction", row.get("horoscope affliction", "")),
        }
        work["cwid"] = canonical_work_id(num, gname, fkey, work)
        g["forms"].setdefault(fkey, []).append(work)
        report["added"] += 1


def _summary(report: dict) -> None:
    msg = f"Community edits: {report['applied']} correction(s) applied, {report['added']} work(s) added."
    log.info(msg)
    step = os.environ.get("GITHUB_STEP_SUMMARY")
    if step:
        with open(step, "a", encoding="utf-8") as fh:
            fh.write(f"### {msg}\n")


def load():
    global _data
    if _data is None:
        _data = country.source_edition(DATA_FILE)
        worldwide = country.validate_worldwide(json.loads((ROOT / "data" / "worldwide-works.json").read_text(encoding="utf-8")))
        report = {"corrections": _read_csv(CORRECTIONS_FILE), "additions": _read_csv(ADDITIONS_FILE), "applied": 0, "added": 0}
        known = {str(c["num"]) for c in _data["categories"]}
        if set(worldwide) - {int(n) for n in known}:
            raise ValueError("Worldwide import refers to an unknown canonical category")
        for name in ("corrections", "additions"):
            for row in report[name]:
                if row.get("category", "").split(".")[0].strip() not in known:
                    log.warning(f'{name}.csv line {row["_line"]}: unknown catalogue category "{row.get("category")}"')
        for cat in _data["categories"]:
            for source_group in cat["groups"]:
                for source_form in source_group["forms"]:
                    for work in source_form["works"]:
                        work["cwid"] = canonical_work_id(
                            cat["num"], source_group["name"], source_form["name"], work
                        )
                        work["_catalogue_v15"] = True
            merged: OrderedDict[str, dict] = OrderedDict()
            for g in cat["groups"]:
                tgt = merged.setdefault(g["name"], {"name": g["name"], "page": g["page"], "forms": OrderedDict()})
                for f in g["forms"]:
                    base = CONTINUED.sub("", f["name"]).strip()
                    tgt["forms"].setdefault(base, []).extend(f["works"])
            apply_community_edits(cat, merged, report)
            country.append_worldwide(merged, worldwide.get(cat["num"], ()))
            used = set()
            groups = []
            for g in merged.values():
                slug = slugify(g["name"])
                base, i = slug, 2
                while slug in used or slug == "index":
                    slug, i = f"{base}-{i}", i + 1
                used.add(slug)
                # headings with no rows (e.g. a super-heading like "SACRED RIVER DEITIES") are dropped
                forms = [{"name": k, "anchor": slugify(k), "works": v} for k, v in g["forms"].items() if v]
                if not forms:
                    continue
                group = {
                    "name": g["name"],
                    "slug": slug,
                    "page": g["page"],
                    "forms": forms,
                    "count": sum(len(f["works"]) for f in forms),
                }
                groups.append(group)
            cat["merged"] = groups
            cat["works_stated"] = sum(g["count"] for g in groups)  # live count (includes community edits)
            cat["slug"] = f"{cat['num']:02d}-{slugify(cat['title'])}"
            cat["dir"] = f"categories/{cat['slug']}"
            cat["url"] = cat["dir"] + "/"
            for group in groups:
                split_parts(cat, group)
        _summary(report)
    return _data


def split_parts(cat: dict, g: dict) -> None:
    """Split very large groups into pages of ~PART_SIZE works so phones stay fast.

    A form that crosses a page boundary continues on the next page, exactly like the
    "— CONTINUED" headings of the PDF. Part 1 keeps the group URL; later parts live at
    <group>/part-N/.
    """
    parts, cur, count, n = [], None, 0, 0
    # Paginate historical rows exactly as before. Appending the new edition
    # afterwards preserves each old part URL, form anchor and work landing.
    for edition in ("legacy", "v15", "worldwide"):
        cur, count = None, 0
        for f in g["forms"]:
            works = [w for w in f["works"] if
                     ("worldwide" if w.get("_worldwide") else "v15" if w.get("v15_addition") else "legacy") == edition]
            i = 0
            while i < len(works):
                remaining = len(works) - i
                if cur is None or count >= PART_SIZE:
                    cur, count = {"forms": [], "start": n}, 0
                    parts.append(cur)
                take = remaining if count + remaining <= PART_SIZE * 1.25 else PART_SIZE - count
                cur["forms"].append({"name": f["name"], "anchor": f["anchor"], "works": works[i : i + take],
                                     "start": n, "continued": i > 0 or "part" in f})
                f.setdefault("part", len(parts))
                n, i, count = n + take, i + take, count + take
    for k, part in enumerate(parts, 1):
        part["num"] = k
        part["src"] = f'{cat["dir"]}/{g["slug"]}.md' if k == 1 else f'{cat["dir"]}/{g["slug"]}/part-{k}.md'
        part["url"] = url_of(part["src"])
        part["count"] = sum(len(f["works"]) for f in part["forms"])
    for f in g["forms"]:
        f["url"] = parts[f["part"] - 1]["url"]
    g["parts"] = parts
    g["url"] = parts[0]["url"]


def rel(from_url: str, to_url: str) -> str:
    """Relative link between two directory-style site URLs (raw HTML is not rewritten by MkDocs)."""
    r = posixpath.relpath("/" + to_url, "/" + from_url)
    return "./" if r == "." else r.rstrip("/") + "/"


def url_of(src: str) -> str:
    """docs-relative src path -> site-relative directory URL."""
    if src == "index.md":
        return ""
    if src.endswith("/index.md"):
        return src[: -len("index.md")]
    return src[:-3] + "/"


# --------------------------------------------------------------------------- page builders


def i18n_attr(text: str, name: str = "data-i18n") -> str:
    """Translation marker for interface labels that have a native language equivalent."""
    key = I18N_TEXT.get(text)
    return f' {name}="{key}"' if key else ""


def titlebar(title: str, subtitle: str = "", kind: str = "", level: int = 1) -> str:
    sub = f'<p class="abp-titlebar__sub">{esc(subtitle)}</p>' if subtitle else ""
    focus = ' tabindex="-1"' if level == 1 else ""
    tag = "header" if level == 1 else "div"
    i18n = i18n_attr(title)
    return f'<{tag} class="abp-titlebar {kind}" markdown="0"><h{level}{focus} class="abp-titlebar__h"{i18n}>{esc(title)}</h{level}>{sub}</{tag}>\n\n'


def paragraphs(lines):
    """Merge visual lines into paragraphs using the vertical gap."""
    paras, cur, last = [], None, None
    for ln in lines:
        gap = (ln["y"] - last["y"]) if last else 99
        same = last and gap / max(ln["size"], 1) < 1.35 and ln["bold"] == last["bold"]
        if same:
            cur["text"] += " " + ln["text"]
            cur["x1"] = max(cur["x1"], ln["x1"])
        else:
            cur = dict(ln)
            paras.append(cur)
        last = ln
    return paras


def page_foreword(d):
    lines = d["front"]["foreword"]
    head, body = lines[0], lines[1:]
    box = [ln for ln in body if ln["bold"] and ln["y"] > 500]
    body = [ln for ln in body if ln not in box]
    out = ['<article class="abp-foreword" markdown="0">']
    out.append(f'<header class="abp-foreword__band"><h1 tabindex="-1" data-i18n="foreword">FOREWORD</h1><p>{SITE_NAME}</p></header>')
    out.append(f'<h2 class="abp-foreword__dedication">{esc(head["text"])}</h2>')
    out.append('<div class="abp-foreword__body">')
    for p in paragraphs(body):
        centred = p["x0"] > 150 and p["bold"]
        indent = p["x0"] > 150 and not p["bold"]
        cls = "abp-foreword__motto" if centred else ("abp-foreword__indent" if indent else "")
        out.append(f'<p class="{cls}">{esc(p["text"])}</p>')
    out.append("</div>")
    out.append('<div class="abp-foreword__box">' + "".join(f"<p>{esc(b['text'])}</p>" for b in box) + "</div>")
    out.append('<img class="abp-foreword__sign" src="../assets/images/signature.png" width="720" height="240" loading="lazy" decoding="async" alt="Signature — Ashish Bharani">')
    out.append("</article>")
    return "\n".join(out)


def render_notice_pages(pages):
    out = []
    for lines in pages:
        paras = paragraphs(lines)
        in_contact = False
        for p in paras:
            t = p["text"]
            if p["bold"] and t.isupper():
                in_contact = t == "CONTACT"
                out.append(f'<h2 class="abp-bar{" abp-bar--center" if in_contact else ""}">{esc(t)}</h2>')
            elif in_contact:
                # contact lines are single-spaced; split them back into lines
                pass
            else:
                out.append(f"<p>{esc(t)}</p>")
        if any(ln["text"] == "CONTACT" for ln in lines):
            idx = next(i for i, ln in enumerate(lines) if ln["text"] == "CONTACT")
            contact = [ln["text"] for ln in lines[idx + 1 :]]
            name, rest = contact[0], contact[1:]
            items = []
            for ln in rest:
                m = re.search(r"[\w.+-]+@[\w.-]+", ln)
                if m:
                    ln = esc(ln).replace(m.group(0), f'<a href="mailto:{m.group(0)}">{m.group(0)}</a>')
                else:
                    ln = esc(ln)
                items.append(ln)
            out.append(
                '<address class="abp-contact"><strong>' + esc(name) + "</strong><br>" + "<br>".join(items) + "</address>"
            )
    return out


def page_disclaimer(d):
    body = "\n".join(render_notice_pages(d["front"]["disclaimer"]))
    return titlebar("Important Disclaimer & Terms of Access", "Please read before using this publication") + (
        f'<div class="abp-notice" markdown="0">\n{body}\n</div>\n'
    )


def numbered_items(lines):
    digits = [ln for ln in lines if ln["text"].isdigit() and ln["bold"]]
    items = []
    for i, dg in enumerate(digits):
        y0 = dg["y"] - 12
        y1 = digits[i + 1]["y"] - 12 if i + 1 < len(digits) else 10_000
        region = [ln for ln in lines if y0 <= ln["y"] < y1 and ln is not dg]
        heading = " ".join(ln["text"] for ln in region if ln["bold"])
        text = " ".join(ln["text"] for ln in region if not ln["bold"])
        items.append((dg["text"], heading, text))
    return items


def page_legend(d):
    items = [it for pg in d["front"]["legend"] for it in numbered_items(pg)]
    cards = "\n".join(
        f'<div class="abp-card"><span class="abp-card__num" aria-hidden="true">{n}</span>{sr(f"Note {n}: ")}<div><h2 class="abp-card__title">{esc(h)}</h2><p>{esc(t)}</p></div></div>'
        for n, h, t in items
    )
    return titlebar("Legend — Publication Method", f"Guide · {len(items)} notes", "abp-titlebar--sand") + (
        '<p><a class="abp-btn" data-editorial-primary href="../master-index/">Browse the devotional catalogue</a></p>\n\n'
        f'<div class="abp-cards" markdown="0">\n{cards}\n</div>\n'
    )


def page_rules(d):
    items = [it for pg in d["front"]["rules"] for it in numbered_items(pg)]
    cards = "\n".join(
        f'<div class="abp-card abp-card--rule"><span class="abp-card__num" aria-hidden="true">{n}</span><div><p>{sr(f"Rule {n}: ")}{esc(t)}</p></div></div>'
        for n, h, t in items
    )
    return titlebar("Final Reconciliation Rules Applied", f"Rules 1–{len(items)}", "abp-titlebar--sage") + (
        '<p><a class="abp-btn" data-editorial-primary href="../legend/">Read the publication legend</a></p>\n\n'
        f'<div class="abp-cards" markdown="0">\n{cards}\n</div>\n'
    )


LIBRARY_READERS = json.loads((ROOT / "hooks" / "library_readers.json").read_text(encoding="utf-8"))
LIBRARY_V15 = json.loads((ROOT / "hooks" / "library_v15.json").read_text(encoding="utf-8"))["shelves"]
LIBRARY_BUTTONS = {
    "open": ("EXTERNAL EDITION", "EXTERNAL EDITION: Open {t} at its source"),
    "english": ("ENGLISH", "{t} in English"),
    "hindi": ("HINDI", "{t} in Hindi"),
    "sanskrit": ("SANSKRIT", "{t} in Sanskrit"),
    "find_english": ("FIND EN", "FIND EN: Search for {t} in English"),
    "find_hindi": ("FIND HI", "FIND HI: Search for {t} in Hindi"),
    "find_text": ("FIND TEXT", "FIND TEXT: Search for the text of {t}"),
    "listen": ("FIND RECORDINGS", "FIND RECORDINGS: Search YouTube for {t}"),
}


def library_link(button, value, title):
    """Distinguish search results from source links without changing their URLs."""
    label, accessible = LIBRARY_BUTTONS[button]
    url = urlsplit(value)
    host = (url.hostname or "").removeprefix("www.")
    if button.startswith("find_"):
        kind, cue = "edition-search", "Web search"
    elif button == "listen" and host == "youtube.com" and url.path == "/results":
        kind, cue = "audio-search", "YouTube search"
    else:
        kind, cue = "source", host
    return (
        f'<a class="abp-btn" data-book-action="{button}" data-book-link-kind="{kind}" href="{esc(value)}" target="_blank" rel="noopener noreferrer" '
        f'aria-label="{esc(accessible.format(t=title))} (opens in a new tab)" aria-description="{esc(cue)}. Internet needed.">'
        f'<span>{label}</span><small aria-hidden="true">{esc(cue)} · Internet needed</small></a>'
    )


HOSTED_LIBRARY_BOOKS = {
    "Bhagavad Gita": "bhagavad-gita",
    "Valmiki Ramayana": "valmiki-ramayana",
    "Ramcharitmanas": "ramcharitmanas",
    "Mahabharata": "mahabharata",
}


def hosted_library_books():
    from hooks.reader_books import additions_enabled, embedded_sections, load_books
    if not additions_enabled():
        return HOSTED_LIBRARY_BOOKS
    editions = {b["title"]: b["id"] for b in load_books() if b.get("edition")}
    # Library catalogues the same complete root text under the plural title.
    if "brahma-sutra" in editions.values():
        editions["Brahma Sutras"] = "brahma-sutra"
    if "adhyatma-ramayanam-kilippattu" in editions.values():
        editions["Adhyatma Ramayanam Kilippattu"] = "adhyatma-ramayanam-kilippattu"
    # These are ranges inside already hosted editions, not separate texts.
    sections = {item["title"]: item["start"].rstrip("/") for item in embedded_sections(load_books())}
    return {**HOSTED_LIBRARY_BOOKS, **editions, **sections}


# Reversible presentation-only migration. Each slug was independently verified
# complete and publicly available before this batch (#115 and #118).
# Do not automatically retire a title simply because it has a Reader handoff.
READER_MOVED_LIBRARY_SLUGS = frozenset({
    "bhagavad-gita", "valmiki-ramayana", "ramcharitmanas", "mahabharata",
    "hanuman-chalisa", "ashtavakra-gita", "patanjali-yoga-sutras", "katha-upanishad",
    "isha-upanishad", "kena-upanishad", "mundaka-upanishad", "aitareya-upanishad",
    "prashna-upanishad", "taittiriya-upanishad", "tiruppavai", "manache-shlok",
    "gunamala", "hatha-yoga-pradipika", "devi-mahatmya", "brahma-sutra", "yajnavalkya-smriti",
    "valmiki-ramayana/chapter-339", "mahabharata/chapter-1649", "mahabharata/chapter-704",
    "adhyatma-ramayanam-kilippattu", "kaivalya-upanishad", "chandogya-upanishad", "kaushitaki-upanishad",
})


def reader_library_resources(d, titles):
    """Carry the former Library links over with their original roles and external cues."""
    if not titles:
        return ""
    out = ['<details class="hdc-practice-details" data-reader-library-resources>',
           '<summary>External editions, translations and recordings</summary>',
           '<p>These are separate, external resources; completeness and numbering can differ from the hosted original.</p>']
    for shelf in (*d["library"], *LIBRARY_V15):
        for book in shelf["books"]:
            if book["title"] not in titles:
                continue
            reader = LIBRARY_READERS.get(book["title"], {})
            links = {**book["links"], **{k: v for k, v in reader.items() if k in ("open", "english", "hindi")}}
            out.append(f'<h3>{esc(book["title"])}</h3>')
            if reader.get("note"):
                out.append(f'<p>{esc(reader["note"])}</p>')
            out.append('<div class="abp-book__btns">' + "".join(
                library_link(k, links[k], book["title"]) for k in LIBRARY_BUTTONS if k in links) + '</div>')
    return "\n".join([*out, '</details>'])


def library_moved_index(d, hosted, reader_base, moved):
    """One text-link index, not a second set of book cards or text editions."""
    titles = {
        book["title"]: hosted[book["title"]]
        for shelf in (*d["library"], *LIBRARY_V15)
        for book in shelf["books"]
        if hosted.get(book["title"]) in moved
    }
    if not reader_base or not titles:
        return ""
    links = []
    for title, slug in sorted(titles.items(), key=lambda item: item[0].casefold()):
        kind = "Epic section" if "/" in slug else "Original text"
        related = ('<a class="hdc-library-read-here" data-library-related-reader '
                   f'href="{esc(reader_base + "sanatsujatiya-telang-1882/")}">'
                   '<span>Telang’s 1882 English translation</span><small>Separate historical edition</small></a>'
                   if title == "Sanatsujatiya" and "sanatsujatiya-telang-1882" in hosted.values() else "")
        if title == "Kaivalya Upanishad" and "kaivalya-upanishad-aiyar-1914" in hosted.values():
            related = ('<a class="hdc-library-read-here" data-library-related-reader '
                       f'href="{esc(reader_base + "kaivalya-upanishad-aiyar-1914/")}">'
                       '<span>Aiyar’s 1914 English translation</span><small>Separate historical edition</small></a>')
        if title == "Kena Upanishad" and "kena-upanishad-muller-1879" in hosted.values():
            related = ('<a class="hdc-library-read-here" data-library-related-reader '
                       f'href="{esc(reader_base + "kena-upanishad-muller-1879/")}">'
                       '<span>Müller’s 1879 English translation</span><small>Separate historical edition</small></a>')
        if title == "Kaushitaki Upanishad" and "kaushitaki-upanishad-cowell-1861" in hosted.values():
            related = ('<a class="hdc-library-read-here" data-library-related-reader '
                       f'href="{esc(reader_base + "kaushitaki-upanishad-cowell-1861/")}">'
                       '<span>Cowell’s 1861 English translation</span><small>Separate historical edition</small></a>')
        if title == "Manache Shlok" and "manache-shlok-1891" in hosted.values():
            related = ('<a class="hdc-library-read-here" data-library-related-reader '
                       f'href="{esc(reader_base + "manache-shlok-1891/")}">'
                       '<span>1891 Bombay edition</span><small>Separate historical Marathi edition</small></a>')
        links.append(
            f'<div data-library-moved-title><a class="hdc-library-read-here" '
            f'href="{esc(reader_base + slug + "/")}" aria-label="Read {esc(title)} in Sacred Reader">'
            f'<span>{esc(title)}</span><small>{kind}</small></a>{related}</div>'
        )
    return (
        '<div data-library-moved-shell><details class="hdc-practice-details" data-library-moved-list>'
        f'<summary>Read in Sacred Reader · {len(titles)} moved titles</summary>'
        '<p>These complete original-language editions or epic sections now live in the Reader; '
        'the links do not duplicate their texts.</p>' + "".join(links) + '</details></div>'
    )



def library_content(d, reader_base=None, show_hosted_filter=False, moved=frozenset()):

    hosted = hosted_library_books() if reader_base else {}
    if reader_base == "reader/":  # Keep the existing Home shelf presentation unchanged.
        hosted = {title: slug for title, slug in hosted.items() if slug not in {"adhyatma-ramayanam-kilippattu", "kaivalya-upanishad", "narayana-upanishad", "shvetashvatara-upanishad", "paduka-panchaka", "chandogya-upanishad", "kaushitaki-upanishad"}}
    shelves = [
        (i, shelf, [book for book in shelf["books"] if hosted.get(book["title"]) not in moved])
        for i, shelf in enumerate((*d["library"], *LIBRARY_V15), 1)
    ]
    shelves = [(i, shelf, books) for i, shelf, books in shelves if books]
    def shelf_label(shelf, books):
        label = shelf["subtitle"].title().replace("•", "·")
        # Numbered releases retain their original entry ranges after migrated
        # titles leave Library; show the actual count without renumbering them.
        if reader_base == "../reader/" and moved and label.startswith("Free Online Reading · Books "):
            label = label.replace(" · Books ", " · Original entries ", 1)
            label += f" · {len(books)} {'title' if len(books) == 1 else 'titles'}"
        return label

    shelf_links = "".join(
        f'<a href="#library-shelf-{i}">{esc(shelf_label(shelf, books))}</a>'
        for i, shelf, books in shelves
    )
    shelf_nav = f'<nav aria-label="Library shelves">{shelf_links}</nav>'
    if reader_base == "../reader/":
        shelf_nav = ('<details class="hdc-practice-details" data-library-shelves>'
                     '<summary>Browse shelves</summary>' + shelf_nav + '</details>')
    out = [
        '<div class="hdc-library-guide" markdown="0" data-hdc-library>',
        '<div data-library-filter hidden><label for="hdc-library-query">Find a book by title</label>'
        '<div class="hdc-library-query"><input id="hdc-library-query" type="search" maxlength="160">'
        '<button type="button" data-library-clear>Clear</button></div>'
        + ('<label class="hdc-library-access"><input type="checkbox" data-library-hosted-only> Hosted originals only</label>'
           if show_hosted_filter else '')
        + '<p role="status" aria-live="polite" data-library-count></p></div>',
        library_moved_index(d, hosted, reader_base, moved),
        shelf_nav + '</div>',
    ]
    for i, shelf, books in shelves:
        out.append(f'<h2 class="abp-shelf" id="library-shelf-{i}">{esc(shelf_label(shelf, books))}</h2>\n')
        cards = []
        for b in books:
            reader = LIBRARY_READERS.get(b["title"], {})
            links = {**b["links"], **{k: v for k, v in reader.items() if k in ("open", "english", "hindi")}}
            btns = "".join(library_link(k, links[k], b["title"]) for k in LIBRARY_BUTTONS if k in links)
            hosted_slug = hosted.get(b["title"])
            hosted_link = (
                f'<a class="hdc-library-read-here" data-book-reader href="{esc(reader_base + hosted_slug + "/")}" '
                f'aria-label="Read here: {esc(b["title"])}"><span>Read here</span><small>Original text</small></a>'
                if reader_base and hosted_slug else ""
            )
            if b["title"] == "Shvetashvatara Upanishad" and reader_base == "../reader/" and hosted_slug == "shvetashvatara-upanishad":
                hosted_link = ('<p class="abp-book__edition"><a class="hdc-library-read-here" data-book-reader href="../reader/shvetashvatara-upanishad/">'
                               'Read the 1917 original in Sacred Reader</a> · Separate external editions below are retained.</p>')
            if (b["title"] == "Shvetashvatara Upanishad" and reader_base == "../reader/"
                    and "shvetashvatara-upanishad-muller-1884" in hosted.values()):
                hosted_link += ('<p class="abp-book__edition"><a href="../reader/shvetashvatara-upanishad-muller-1884/">'
                                'Read Müller’s 1884 English translation in Sacred Reader</a> · '
                                'Separate historical edition, not a parallel rendering of the 1917 Sanskrit.</p>')
            if (b["title"] == "Kaushitaki Upanishad" and reader_base == "../reader/"
                    and "kaushitaki-upanishad-cowell-1861" in hosted.values()):
                hosted_link += ('<p class="abp-book__edition"><a href="../reader/kaushitaki-upanishad-cowell-1861/">'
                                'Read Cowell’s 1861 English translation in Sacred Reader</a> · '
                                'Separate Sanskrit and other external editions remain below.</p>')
            if (b["title"] == "Maitri Upanishad" and reader_base == "../reader/"
                    and "maitri-upanishad-muller-1884" in hosted.values()):
                hosted_link += ('<p class="abp-book__edition"><a class="hdc-library-read-here" data-library-related-reader '
                                'href="../reader/maitri-upanishad-muller-1884/">Read Müller’s 1884 English translation in Sacred Reader</a> · '
                                'Separate historical edition; external editions are retained, and no aligned Sanskrit original is supplied.</p>')
            if b["title"] == "Paduka Panchaka" and reader_base == "../reader/" and hosted_slug == "paduka-panchaka":
                hosted_link = ('<p class="abp-book__edition"><a class="hdc-library-read-here" data-book-reader href="../reader/paduka-panchaka/">'
                               'Read the 1924 original in Sacred Reader</a> · Separate external editions below are retained.</p>')
            if (b["title"] == "Atharva Veda" and reader_base == "../reader/"
                    and "atharvaveda-paippalada" in hosted.values()):
                hosted_link += ('<p class="abp-book__edition"><a href="../reader/atharvaveda-paippalada/">'
                                'Read the distinct Paippalāda recension in Sacred Reader</a> · '
                                'The external editions below are retained separately.</p>')
            if (b["title"] == "Markandeya Purana" and reader_base == "../reader/"
                    and hosted.get("Devi Mahatmya") == "devi-mahatmya"):
                hosted_link += (
                    '<p class="abp-book__edition"><a class="hdc-library-read-here" data-library-related-reader '
                    'href="../reader/devi-mahatmya/">Read the complete Devī Māhātmya in Sacred Reader</a>'
                    'Chapters 81–93 of the credited Mārkaṇḍeyapurāṇa witness; '
                    'not the whole Purāṇa. External editions below are retained.</p>')
            cards.append(
                f'<div class="abp-book"><div class="abp-book__cover" aria-hidden="true" style="--cover:{b["cover"]}">'
                f'<span>SACRED TEXT</span><i></i></div><h3>{esc(b["title"])}</h3>{hosted_link}'
                f'<div class="abp-book__btns">{btns}</div>'
                + (f'<p class="abp-book__edition">{esc(reader["note"])}</p>' if reader.get("note") else "") + '</div>'
            )
        out.append('<div class="abp-books" markdown="0">\n' + "\n".join(cards) + "\n</div>\n")
    return "\n".join(out)


def page_library(d):
    reader_base = "../reader/" if PRACTICE_PREVIEW else None
    from hooks.reader_books import additions_enabled
    moved = READER_MOVED_LIBRARY_SLUGS if reader_base and additions_enabled() else frozenset()
    originals = ""
    if moved:
        originals = (
            '<section class="hdc-early-content" aria-labelledby="hdc-library-reader-title" data-library-reader-migration>'
            '<h2 id="hdc-library-reader-title">Looking for a complete text?</h2>'
            '<p>Complete editions that are available to read here now live in the Sacred Reader. '
            'Use this Library for the other titles and external editions.</p>'
            '<p><a class="abp-reading-link" href="../reader/">Open Sacred Reader</a></p></section>'
        )
    elif reader_base:
        originals = (
            '<section class="hdc-early-content" aria-labelledby="hdc-originals-title">'
            '<h2 id="hdc-originals-title">Read original texts here</h2><ul>'
            + "".join(f'<li><a href="{esc(reader_base + slug + "/")}">{esc(title)}</a></li>'
                      for title, slug in hosted_library_books().items())
            + '</ul></section>'
        )
    return (
        titlebar("Hindu Scriptures & Books Library", "Find a title or browse the shelves", "abp-titlebar--slate")
        + originals
        + '<p class="abp-library-help">External editions may be partial; recording links open a YouTube search.</p>'
        + library_content(d, reader_base, show_hosted_filter=bool(reader_base and not moved), moved=moved)
    )


def page_vrat_katha_parayan(d):
    """Discovery links into existing canonical sections, not a partial keyword search."""
    literary = next(c for c in d["categories"] if c["num"] == 10)
    observances = next(c for c in d["categories"] if c["num"] == 7)
    out = [titlebar("Vrat Katha & Parayan", "Browse existing stories, recitations and observances", "abp-titlebar--sage"),
           '<p>Choose a collection below to browse its devotional works and existing reading/listening links. '
           'These are catalogue sections, not newly supplied full-text translations.</p>']
    for heading, key, groups in (
        ("Vrat Katha", "vrat-katha", [g for g in literary["merged"] if "vrat" in g["name"].lower() and "katha" in g["name"].lower()]),
        ("Parayan", "parayan", [g for g in literary["merged"] if "parayan" in g["name"].lower()]),
        ("Related Vrata Observances", "vrata-observances", [g for g in observances["merged"] if "vrat" in g["name"].lower()]),
    ):
        out.append(f'<h2 id="{key}">{heading}</h2><div class="abp-cards" markdown="0">')
        for group in groups:
            out.append(f'<div class="abp-card"><span class="abp-card__num" aria-hidden="true">❖</span><div><h3><a class="abp-reading-link" href="../{esc(group["url"])}">{esc(group["name"])}</a></h3>'
                       f'<p>{fmt(group["count"])} {count_word(group["count"], "work")} · Browse collection</p></div></div>')
        out.append('</div>')
    out.append(f'<div class="abp-reading-footer"><a class="abp-reading-link" href="../{esc(observances["url"])}">All festivals and observances</a>'
               f'<a class="abp-reading-link" href="../{esc(literary["url"])}">All devotional literary forms</a>'
               '<a class="abp-reading-link" href="../library/">Scriptures &amp; Books Library</a></div>')
    return "\n".join(out)


def category_bars(d, prefix=""):
    rows = []
    for c in d["categories"]:
        rows.append(
            f'<a class="abp-catbar" style="--abp-cat:{c["color"]};--abp-cat-ink:{cat_ink(c["color"])}" href="{prefix}{c["dir"]}/">'
            f'<span class="abp-catbar__num">{c["num"]}<span class="abp-sr">.</span></span>'
            f'<span class="abp-catbar__title" data-category-name="{c["num"]}">{esc(c["title"])}</span>'
            f'<span class="abp-catbar__stats"><span class="abp-sr">, </span>{fmt(c["works_stated"])} <span data-i18n="works">works</span> <span aria-hidden="true">|</span><span class="abp-sr">,</span> {fmt(c["sections_stated"])} <span data-i18n="sections">sections</span></span></a>'
        )
    return '<nav class="abp-catbars" markdown="0" aria-label="Categories" data-i18n-aria="categories">\n' + "\n".join(rows) + "\n</nav>\n"


def page_master(d):
    total = sum(c["works_stated"] for c in d["categories"])
    return (
        titlebar("Devotional Works", f'{len(d["categories"])} categories · {fmt(total)} works', "abp-titlebar--plum")
        + category_bars(d, "../")
    )


def panchang_location_controls(suffix):
    return (
        '<div class="abp-panchang__settings">'
        f'<label for="abp-panchang-location-{suffix}"><span>Change Location</span>'
        f'<input id="abp-panchang-location-{suffix}" type="search" list="abp-panchang-cities-{suffix}" '
        'data-panchang-location autocomplete="off" placeholder="Type a place, then Enter or Search"></label>'
        f'<datalist id="abp-panchang-cities-{suffix}" data-panchang-cities></datalist>'
        f'<label for="abp-panchang-convention-{suffix}"><span>Calendar</span>'
        f'<select id="abp-panchang-convention-{suffix}" data-panchang-convention>'
        '<option value="amanta">Amanta</option><option value="purnimanta">Purnimanta</option></select></label>'
        '<button type="button" class="abp-btn" data-panchang-geolocate>Use My Location</button>'
        f'<label for="abp-panchang-timezone-{suffix}"><span>Location timezone (IANA)</span>'
        f'<input id="abp-panchang-timezone-{suffix}" data-panchang-timezone type="text" autocomplete="off" '
        'placeholder="Asia/Kolkata" aria-describedby="abp-timezone-note-' + suffix + '"></label>'
        f'<small id="abp-timezone-note-{suffix}">City presets include their timezone. For device location, verify the selected timezone.</small>'
        '<details class="abp-location-manual"><summary>Manual coordinates (session only)</summary>'
        '<label>Latitude (north +)<input data-location-latitude type="number" min="-90" max="90" step="any"></label>'
        '<label>Longitude (east +)<input data-location-longitude type="number" min="-180" max="180" step="any"></label>'
        '<label>Elevation (metres; blank if unknown)<input data-location-altitude type="number" min="-500" max="10000" step="any"></label></details>'
        '</div>'
    )


def panchang_status(message="Calculating today’s Panchang…"):
    return f'<p class="abp-panchang__status" data-panchang-status role="status" aria-live="polite">{esc(message)}</p>'


def panchang_summary_card():
    tiles = [
        ("Tithi at Sunrise / तिथि", "tithi", "tithi-end", "Ends"),
        ("Paksha / पक्ष", "paksha", "convention", "Calendar"),
        ("Masa / मास", "masa", "convention", "Convention"),
        ("Nakshatra / नक्षत्र", "nakshatra", "nakshatra-end", "Ends"),
        ("Festival / Vrata / उत्सव-व्रत", "festival", None, None),
        ("Sunrise / सूर्योदय", "sunrise", None, None),
        ("Sunset / सूर्यास्त", "sunset", None, None),
        ("Moonrise / चन्द्रोदय", "moonrise", None, None),
        ("Moonset / चन्द्रास्त", "moonset", None, None),
    ]
    tile_html = []
    for label, field, subfield, sublabel in tiles:
        secondary = (
            f'<small>{sublabel}: <span data-panchang-field="{subfield}">—</span></small>' if subfield else ""
        )
        tile_html.append(
            f'<div class="abp-panchang__tile"><dt>{label}</dt><dd data-panchang-field="{field}">—</dd>{secondary}</div>'
        )
    return (
        '<details class="abp-home-index" markdown="0">'
        '<summary aria-expanded="false"><span aria-hidden="true">🕉</span><span>TODAY PANCHANG</span></summary>'
        '<section class="abp-panchang abp-panchang--home" data-panchang-view="summary" '
        'aria-labelledby="abp-panchang-home-title" markdown="0">'
        '<header class="abp-panchang__header"><h2 id="abp-panchang-home-title">'
        '<span aria-hidden="true">🕉</span> Today’s Panchang<br><span lang="hi">आज का पंचांग</span></h2>'
        '<p>Hindu date, Tithi, Nakshatra and today’s devotional calendar</p>'
        '<p data-panchang-field="location"></p>'
        '<strong class="abp-panchang__date" data-panchang-field="date">Today</strong></header>'
        + panchang_location_controls("home")
        + panchang_status()
        + '<dl class="abp-panchang__tiles">' + "".join(tile_html) + '</dl>'
        + panchang_timing_sections(3)
        + '<aside class="abp-panchang__devotional" data-panchang-devotional hidden>'
        '<h3>🙏 Today’s Devotional Significance</h3><p data-panchang-significance hidden></p><ul></ul></aside>'
        '<nav class="abp-panchang__actions" aria-label="Panchang tools">'
        '<a class="abp-panchang__cta abp-panchang__cta--full" href="panchang/">VIEW FULL PANCHANG →</a>'
        '<a class="abp-panchang__cta abp-panchang__cta--calendar" href="hindu-calendar/">MONTHLY PANCHANG →</a>'
        '<a class="abp-panchang__cta abp-panchang__cta--converter" href="date-converter/">Date Converter →</a>'
        '</nav><p class="abp-panchang__note">Calendar observances can vary by region and tradition.</p></section></details>\n'
    )


def panchang_timing_sections(level=2):
    return (
        f'<section class="abp-panchang__timings"><h{level}>TITHI TIMING</h{level}>'
        '<p class="abp-panchang__note">The tithi prevailing at local sunrise is traditionally used as the principal '
        'tithi of the Panchanga day. Later transitions are shown separately, through the next sunrise.</p>'
        '<ol class="abp-panchang__timeline" data-panchang-tithis></ol></section>'
        f'<section class="abp-panchang__muhurtas"><h{level}>SHUBH MUHURTA</h{level}>'
        '<dl class="abp-panchang__details" data-panchang-muhurtas></dl>'
        '<p class="abp-panchang__note">Local solar timings · Brahma: penultimate night division; Abhijit: 8th '
        'daylight division; Vijaya: 11th daylight division; Godhuli: sunset ±12 minutes. Traditions may differ.</p>'
        + (panchang_timing_explainer() if level == 2 and round1_preview_enabled() else '')
        + '</section>'
    )


def panchang_timing_explainer():
    """Explain which timing rules the current UI uses; never infer ritual windows."""
    return (
        '<details class="abp-location-manual" data-panchang-timing-explainer>'
        '<summary>What these timing windows mean</summary>'
        '<dl>'
        '<dt>Calculated daily windows</dt>'
        '<dd>The times above use the selected place’s sunrise and sunset. Brahma takes the next-to-last '
        'of 15 equal parts of the previous night. Abhijit and Vijaya take the 8th and 11th parts of '
        '15 equal daylight parts. Godhuli runs from 12 minutes before until 12 minutes after sunset.</dd>'
        '<dt>Published festival puja windows</dt>'
        '<dd>A festival-specific window is a separate entry with a city, tradition and source. '
        'The daily windows above are not a substitute for one. If no published window is shown, '
        'that does not mean the festival is cancelled or that its puja must be at sunrise.</dd>'
        '<dt>Before you use a time</dt>'
        '<dd>Check the selected city, date and timezone. Use both ends of the window, not just its midpoint. '
        'A window may cross midnight; check its end date. A blank result is not midnight.</dd>'
        '</dl>'
        '<p class="abp-panchang__note">These are the site’s stated calendar conventions, not personal '
        'muhurta advice. Traditions can use different rules.</p>'
        '</details>'
    )


def panchang_reading_guide():
    """Progressive disclosure only; calculation inputs and output remain untouched."""
    return (
        '<details class="abp-location-manual" data-panchang-reading-guide>'
        '<summary>How to read this Panchang</summary>'
        '<p>Start with the selected date, location and timezone above. The displayed day is location-dependent.</p>'
        '<dl>'
        '<dt>Tithi (lunar day)</dt><dd>A 12-degree interval of the Moon’s angular separation from the Sun. '
        'The principal tithi is the one at local sunrise; its ending time may fall on another civil date.</dd>'
        '<dt>Vara (weekday)</dt><dd>The traditional weekday used for the Panchang day.</dd>'
        '<dt>Nakshatra (lunar mansion)</dt><dd>One of 27 divisions of the Moon’s sidereal position.</dd>'
        '<dt>Yoga (calendar combination)</dt><dd>One of 27 divisions of the sum of the Sun and Moon’s sidereal longitudes.</dd>'
        '<dt>Karana (half-tithi)</dt><dd>A six-degree interval of the Moon’s angular separation from the Sun.</dd>'
        '<dt>Paksha and Masa</dt><dd>The lunar fortnight and month. Amanta months end at the new moon; '
        'Purnimanta months end at the full moon. Select your tradition above.</dd>'
        '<dt>Local sunrise and sunset</dt><dd>Solar event times for the selected observer. '
        'Unavailable events must not be interpreted as zero or midnight.</dd>'
        '</dl>'
        '<p class="abp-panchang__note">Observances and traditional timing rules may vary by region and sampradaya. '
        'These explanations are general calendar guidance, not individual astrological advice.</p>'
        + ('<p><a class="abp-btn" href="../tools/panchang-learning/">Learn one Panchang concept at a time</a></p>'
           if round1_preview_enabled() else '')
        + '</details>'
    )


def panchang_scope_navigation(view):
    """Ordinary links work without JS; the app adds the current civil date."""
    return '<nav class="hdc-panchang-crosslinks" aria-label="Calendar tools">' + ''.join(
        f'<a href="../{path}/" data-panchang-route="{path}">{label}</a>'
        for path, label in (("panchang", "Daily Panchang"), ("hindu-calendar", "Monthly calendar"),
                            ("date-converter", "Date converter")) if path != view
    ) + '</nav>'


def panchang_setting_context():
    return (
        '<p class="hdc-panchang-setting-context" aria-label="Current calculation settings">'
        '<span data-panchang-setting="place">Loading location…</span>'
        '<span>Calendar: <b data-panchang-setting="convention">—</b></span></p>'
    )


def page_panchang(d):
    return titlebar("Today’s Panchang", "Daily Hindu calendar for your selected location", "abp-titlebar--sand") + (
        '<section class="abp-panchang abp-panchang--page" data-panchang-view="full" markdown="0">'
        '<header class="hdc-panchang-orientation">'
        '<h2 class="abp-panchang__selected-date" data-panchang-field="date">Selected date</h2>'
        '<div class="hdc-panchang-location-line"><p class="abp-panchang__note" data-panchang-field="location">Location loading…</p>'
        '<button class="hdc-panchang-change-city" type="button" data-panchang-change-city aria-controls="abp-panchang-location-full" hidden>Change city</button>'
        '</div><p class="hdc-panchang-setting-context">Calendar: <b data-panchang-setting="convention">—</b></p>'
        '</header>'
        + panchang_status()
        + '<dl class="hdc-panchang-glance" aria-label="Panchang at a glance">'
        '<div><dt>Sunrise</dt><dd data-panchang-field="sunrise">—</dd></div>'
        '<div><dt>Tithi at sunrise</dt><dd data-panchang-field="tithi">—</dd></div>'
        '<div><dt>Nakshatra</dt><dd data-panchang-field="nakshatra">—</dd></div></dl>'
        '<div class="abp-panchang__daynav">'
        '<button type="button" class="abp-btn" data-date-shift="-1">← Previous Day</button>'
        '<button type="button" class="abp-btn" data-date-today>Today</button>'
        '<label for="abp-panchang-date"><span class="abp-sr">Choose date</span>'
        '<input id="abp-panchang-date" type="date" data-panchang-date></label>'
        '<button type="button" class="abp-btn" data-date-shift="1">Next Day →</button></div>'
        '<p hidden data-feedback-context-entry><button type="button" class="abp-btn" data-context-correction="date" aria-haspopup="dialog">Suggest a correction for this date</button></p>'
        + panchang_scope_navigation("panchang")
        + '<details class="hdc-panchang-settings" data-hdc-panchang-settings>'
        '<summary>Change location and calendar settings</summary>'
        '<p class="abp-panchang__note">The selected place and convention change these calculations, not the published festival puja window.</p>'
        '<p class="abp-panchang__note" data-puja-coverage-tip>Published festival puja timings have separate city coverage.</p>'
        + panchang_location_controls("full") + '</details>'
        + '<details class="hdc-panchang-settings hdc-panchang-compare" data-panchang-compare hidden>'
        '<summary>Compare two cities</summary>'
        '<p>Why can the same date look different? Each city has its own sunrise and daylight hours. '
        'A tithi can change between the two sunrises.</p>'
        '<form class="hdc-panchang-compare__grid">'
        '<label>First city<select required data-compare-city="first"></select></label>'
        '<label>Second city<select required data-compare-city="second"></select></label>'
        '<button type="submit" class="abp-btn">Compare for this date</button></form>'
        '<p>These are calculated local times (IST), not published festival or temple puja timings. '
        'Comparison does not change your saved location.</p>'
        '<p role="status" data-compare-status></p>'
        '<div class="hdc-panchang-compare__grid" data-compare-results></div></details>'
        + panchang_reading_guide()
        + '<dl class="abp-panchang__details" data-panchang-details></dl>'
        + panchang_timing_sections()
        + '<section class="abp-panchang__timings"><h2>Other Panchanga timings &amp; calendar</h2>'
        '<dl class="abp-panchang__details" data-panchang-additional></dl></section>'
        + '<section class="abp-panchang__observances"><h2>Festivals &amp; Vratas</h2><ul data-panchang-festivals></ul>'
        '<p>These are rule-based observances, not a local puja timetable. The festival-season display uses published civil dates; '
        'a sourced puja window, when available, is specific to a city and tradition.</p>'
        + ('<p><a class="abp-btn" data-puja-festival-context href="../tools/seasonal-practice/#festival-journeys">Read festival stories and regional traditions</a></p>' if PRACTICE_PREVIEW else "")
        + '</section><aside class="abp-panchang__devotional" data-panchang-devotional hidden><h2>Related devotional collection</h2>'
        '<p data-panchang-significance hidden></p><ul></ul></aside></section>\n'
    )


def page_hindu_calendar(d):
    month_options = "".join(
        f'<option value="{index}">{name}</option>' for index, name in enumerate(
            ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"), 1
        )
    )
    weekdays = "".join(f'<span>{day}</span>' for day in ("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"))
    return titlebar("Hindu Monthly Calendar", "Tithi and supported observances by civil month", "abp-titlebar--sand") + (
        '<section class="abp-panchang abp-panchang--calendar" data-panchang-view="calendar" markdown="0">'
        + panchang_setting_context()
        + '<p><a class="abp-btn" data-monthly-settings-jump href="#monthly-calendar-location">Change location and calendar settings</a></p>'
        + '<div class="abp-panchang__monthnav" data-calendar-navigation role="group" aria-label="Calendar month controls" tabindex="-1">'
        '<button type="button" class="abp-btn" data-month-prev disabled>← Previous Month</button>'
        '<button type="button" class="abp-btn" data-month-today disabled>Today</button>'
        f'<label for="abp-calendar-month"><span class="abp-sr">Month</span><select id="abp-calendar-month" data-calendar-month disabled>{month_options}</select></label>'
        '<label for="abp-calendar-year"><span class="abp-sr">Year</span><input id="abp-calendar-year" data-calendar-year type="number" min="1800" max="2200" inputmode="numeric" disabled></label>'
        '<button type="button" class="abp-btn" data-month-next disabled>Next Month →</button></div>'
        + panchang_status("Monthly calendar calculations require JavaScript. Month and year controls remain inactive until Panchang loads; the navigation links to related calendar tools remain available.")
        + f'<div class="abp-panchang-calendar__weekdays" aria-hidden="true">{weekdays}</div>'
        '<div class="abp-panchang-calendar__grid" data-calendar-grid role="group" aria-label="Hindu monthly calendar"></div>'
        '<p class="abp-panchang__note">Select a date to open its full Panchang. Festival observance can vary by region and tradition.</p>'
        '<h2 id="monthly-calendar-location" tabindex="-1">Location and calendar settings</h2>'
        + panchang_location_controls("calendar")
        + '<p><a class="abp-btn" data-monthly-dates-jump href="#abp-calendar-month">Back to month dates</a></p>'
        + panchang_scope_navigation("hindu-calendar")
        + ('<p><a class="abp-btn" href="../tools/seasonal-practice/">Browse practices by season</a></p>' if PRACTICE_PREVIEW else "")
        + '</section>\n'
    )


def page_date_converter(d):
    masa_options = "".join(
        f'<option value="{index}">{name}</option>' for index, name in enumerate(
            ("Chaitra", "Vaishakha", "Jyeshtha", "Ashadha", "Shravana", "Bhadrapada", "Ashwin", "Kartika", "Margashirsha", "Pausha", "Magha", "Phalguna")
        )
    )
    return titlebar("Hindu Date Converter", "Convert between Gregorian and Hindu lunar dates", "abp-titlebar--sand") + (
        '<section class="abp-panchang abp-panchang--converter" data-panchang-view="converter" markdown="0">'
        + panchang_setting_context()
        + panchang_scope_navigation("date-converter")
        + panchang_location_controls("converter")
        + '<fieldset class="abp-converter__modes"><legend>Conversion direction</legend>'
        '<label><input type="radio" name="abp-converter-mode" value="gregorian" checked> Gregorian → Hindu</label>'
        '<label><input type="radio" name="abp-converter-mode" value="hindu"> Hindu → Gregorian</label></fieldset>'
        '<div class="abp-converter__form" data-converter-gregorian-form><label for="abp-convert-gregorian">Gregorian date'
        '<input id="abp-convert-gregorian" type="date" data-convert-gregorian required></label>'
        '<button type="button" class="abp-btn abp-btn--big" data-convert-gregorian-button>Convert to Hindu date</button></div>'
        '<div class="abp-converter__form" data-converter-hindu-form hidden>'
        '<label for="abp-hindu-year">Vikram Samvat year<input id="abp-hindu-year" type="number" min="1500" max="3000" value="2083" inputmode="numeric" data-hindu-year></label>'
        f'<label for="abp-hindu-month">Masa<select id="abp-hindu-month" data-hindu-month>{masa_options}</select></label>'
        '<label for="abp-hindu-paksha">Paksha<select id="abp-hindu-paksha" data-hindu-paksha><option>Shukla</option><option>Krishna</option></select></label>'
        '<label for="abp-hindu-tithi">Tithi number (1–15)<input id="abp-hindu-tithi" type="number" min="1" max="15" value="1" inputmode="numeric" data-hindu-tithi></label>'
        '<label class="abp-converter__check"><input type="checkbox" data-hindu-adhika> Adhika Masa</label>'
        '<button type="button" class="abp-btn abp-btn--big" data-convert-hindu-button>Find Gregorian date</button></div>'
        + panchang_status("Choose a date and conversion direction.")
        + '<section class="abp-converter__output" data-converter-output hidden><h2>Conversion result</h2><dl></dl><ol data-converter-matches></ol></section>'
        '<p class="abp-panchang__note">Hindu → Gregorian conversion may return multiple dates. Results depend on location, sunrise and calendar convention.</p></section>\n'
    )


def page_home(d, contributions_enabled=False):
    total = sum(c["works_stated"] for c in d["categories"])
    groups = sum(len(c["merged"]) for c in d["categories"])
    return (
        '<div class="udhc-home" markdown="0">' + hero(PRACTICE_PREVIEW)
        + daily_darshan(panchang_summary_card(), PRACTICE_PREVIEW)
        + home_destinations()
        + '<ul class="abp-stats" aria-label="The collection in numbers">'
        f'<li><b>{fmt(total)}</b> <span data-i18n="works">works</span></li>'
        f'<li><b>{len(d["categories"])}</b> <span data-i18n="categories">categories</span></li>'
        f'<li><b>{fmt(groups)}</b> <span data-i18n="deitiesGroups">deities, traditions &amp; groups</span></li>'
        "</ul>\n\n" + discovery(d) +
        '<nav class="abp-home-actions" markdown="0" aria-label="Main sections" data-i18n-aria="mainSections">'
        '<div class="abp-home-actions__row">'
        '<a class="abp-btn abp-btn--big" href="foreword/" data-i18n="foreword">Foreword</a>'
        '<a class="abp-btn abp-btn--big" href="disclaimer/" data-i18n="disclaimer">Disclaimer</a>'
        "</div>"
        '<div class="abp-home-actions__row">'
        '<a class="abp-btn abp-btn--big" href="find/" data-i18n="find">Find a Work</a>'
        '<a class="abp-btn abp-btn--big" href="a-z/" data-i18n="directory">A–Z Directory</a>'
        "</div>"
        "</nav>\n\n"
        + '<details class="abp-home-index abp-home-library" markdown="0">'
        '<summary><span aria-hidden="true">📚</span><span data-i18n="library">Scriptures &amp; Books Library</span></summary>'
        '<p class="abp-home-index__link"><a href="library/" data-i18n="viewFullLibrary">View the full Scriptures &amp; Books Library page</a></p>'
        + library_content(d, "reader/" if PRACTICE_PREVIEW else None)
        + "</details>\n"
        '<details class="abp-home-index" markdown="0">'
        '<summary><span aria-hidden="true">🕉</span><span data-i18n="index">Devotional Works</span></summary>'
        '<p class="abp-home-index__link"><a href="master-index/" data-i18n="viewFullIndex">View the full Devotional Works page</a></p>'
        + category_bars(d)
        + "</details>\n"
        '<nav class="abp-home-utility" markdown="0" aria-label="Tools" data-i18n-aria="tools">'
        '<a class="abp-btn abp-btn--big" href="japa-counter/">'
        '<span aria-hidden="true">📿</span><span data-i18n="japa">Japa / Devotional Counter</span></a>'
        '<a class="abp-btn abp-btn--big" href="tools/indian-ephemeris/">Indian Ephemeris</a>'
        "</nav>\n" + closing(contributions_enabled) + '</div>'
    )


def category_group_portrait(c, g):
    """Keep new gallery assets confined to the Category 1 listing and profiles."""
    if c["num"] != 1:
        return ""
    profile = category_profile(g["url"]) if round1_preview_enabled() else None
    if not profile:
        return deity_portrait(g["name"], c["url"])
    width = category_profile_thumbnail(profile)
    asset = posixpath.relpath(f'assets/images/deity-gallery/{category_profile_asset(profile)}-{width}.webp', c["url"])
    # The linked heading already names the deity.
    return (f'<img class="abp-deity-portrait" src="{asset}" width="{width}" height="{width}" '
            'loading="lazy" decoding="async" alt="">')


def page_category(c):
    deity_browser = c["num"] == 1 and round1_preview_enabled()
    out = [titlebar(f"{c['num']}. {c['title']}", "Sections and deity subsections", "abp-titlebar--cat" + (" dhc-deity-compact-title" if deity_browser else ""))]
    category_totals = (
        f'<p class="abp-lede" markdown="0">{fmt(c["works_stated"])} <span data-i18n="works">works</span> · {fmt(len(c["merged"]))} groups · '
        f'{fmt(c["sections_stated"])} <span data-i18n="sections">sections</span></p>\n'
    )
    if not deity_browser:
        out.append(category_totals)
    if deity_browser:
        controls_index = len(out)
        out.append("")
        illustrated = 0
    out.append('<div class="abp-subindex"' + (' data-deity-grid="category" data-view="thumbnails"' if deity_browser else '') + ' markdown="0">')
    for g in c["merged"]:
        chips = "".join(
            f'<a href="{rel(c["url"], f["url"])}#{f["anchor"]}"><span data-transliterate-ui>{esc(f["name"])}</span>'
            f'<small><span class="abp-sr">, </span>{len(f["works"])}<span class="abp-sr"> {"work" if len(f["works"]) == 1 else "works"}</span></small></a>'
            for f in g["forms"]
        )
        parts = f' · {len(g["parts"])} pages' if len(g["parts"]) > 1 else ""
        portrait = category_group_portrait(c, g)
        browser_attrs = ""
        if deity_browser:
            slug = g["url"].rstrip("/").split("/")[-1]
            profile = category_profile(g["url"])
            versions = (1 + bool(profile["original"]) + bool(profile.get("featured"))) if profile else int(bool(portrait))
            illustrated += int(versions > 0)
            name = esc(g["name"] + " " + slug.replace("-", " "))
            browser_attrs = (f' id="deity-card-{esc(slug)}" tabindex="-1" '
                             f'data-gallery-name="{name}" data-gallery-variants="{versions}"')
            portrait = defer_deity_thumbnail(portrait) if portrait else '<span class="dhc-deity-no-art">No artwork yet</span>'
        if deity_browser:
            artwork_href = rel(c["url"], f'tools/art-gallery/{profile["gallery"]}/') if profile else ""
            artwork_link = (f'<p class="dhc-deity-artwork-link"><a href="{artwork_href}" aria-label="View artwork of {esc(g["name"])}">View artwork</a></p>'
                            if artwork_href else "")
            # Native disclosure: the artwork/name is the only collapsed card
            # content; preserve every former group/form link inside its details.
            out.append(
                f'<section class="abp-group"{browser_attrs}><details class="dhc-deity-disclosure">'
                '<summary class="dhc-deity-summary"><span class="dhc-deity-summary__art">'
                + portrait
                + f'</span><span class="dhc-deity-summary__label"><span data-transliterate-ui>{esc(g["name"])}</span>'
                '<span class="dhc-deity-summary__chevron" aria-hidden="true"></span></span></summary>'
                '<div class="dhc-deity-details">'
                f'<h2 class="abp-group__h"><a class="abp-group__bar" href="{rel(c["url"], g["url"])}">'
                f'<span data-transliterate-ui>{esc(g["name"])}</span><small><span class="abp-sr">, </span>{fmt(g["count"])} {count_word(g["count"], "work")}{parts}</small></a></h2>'
                + artwork_link
                + f'<nav class="abp-group__forms" aria-label="Forms of {esc(g["name"])}">{chips}</nav></div></details></section>'
            )
        else:
            out.append(
                f'<section class="abp-group"{browser_attrs}><h2 class="abp-group__h"><a class="abp-group__bar" href="{rel(c["url"], g["url"])}">'
                + portrait
                + f'<span data-transliterate-ui>{esc(g["name"])}</span><small><span class="abp-sr">, </span>{fmt(g["count"])} {count_word(g["count"], "work")}{parts}</small></a></h2>'
                f'<nav class="abp-group__forms" aria-label="Forms of {esc(g["name"])}">{chips}</nav></section>'
            )
    out.append("</div>\n")
    if deity_browser:
        out[controls_index] = deity_browse_controls("category", total=len(c["merged"]), illustrated=illustrated)
        out.append(deity_browse_pager("category"))
        out.append(category_totals)
    return "\n".join(out)


SR_HEAD = (
    '<thead class="abp-sr-head"><tr>'
    + "".join(f'<th scope="col"{i18n_attr(h)}>{"Number" if h == "#" else html.escape(h)}</th>' for h, _ in COLUMNS)
    + "</tr></thead>"
)

COLGROUP = (
    '<colgroup><col class="c-n"><col class="c-w"><col class="c-lang"><col class="c-form"><col class="c-tier">'
    '<col class="c-singer"><col class="c-purp"><col class="c-time"><col class="c-jyo"><col class="c-aff"></colgroup>'
)


def cell(v: str, cls: str, label: str) -> str:
    i18n = i18n_attr(label, "data-i18n-label")
    # The published catalogue stores many absent optional values as literal dashes.
    blank_optional = bool(v) and cls in {"singer", "purp", "time", "jyo", "aff"} and v.strip() in {"-", "–", "—"}
    if not v or blank_optional:
        return f'<td class="{cls} is-empty" data-label="{label}"{i18n}>{esc(v) if v else "—"}</td>'
    value_key = VALUE_I18N.get(_norm(v))
    value_i18n = f' data-i18n-value="{value_key}"' if value_key else ""
    transliterate = " data-transliterate-ui" if cls in ("form",) and not value_key else ""
    return f'<td class="{cls}" data-label="{label}"{i18n}{value_i18n}{transliterate}>{esc(v)}</td>'


def country_cell(work):
    codes = country.codes(work)
    if not codes:
        label = '<span data-i18n="countryUnverified">Unverified</span>'
    elif codes == ("IN",):
        label = '<span data-i18n="countryIndia">India</span>'
    else:
        label = esc(", ".join(country.COUNTRY_NAMES[code] for code in codes))
    record = work.get("_worldwide")
    if record:
        label += f' <a href="{esc(record["source"])}" rel="noopener noreferrer" target="_blank" title="{esc(record["source_title"])}">Source</a>'
    return f'<td class="tier" data-label="Country" data-i18n-label="country">{label}</td>'


def part_nav(g, part, where="top") -> str:
    if len(g["parts"]) == 1:
        return ""
    links = []
    for p in g["parts"]:
        label = f'{p["num"]}'
        if p is part:
            links.append(f'<span class="abp-parts__cur" aria-current="page"><span class="abp-sr">Page </span>{label}</span>')
        else:
            links.append(f'<a href="{rel(part["url"], p["url"])}"><span class="abp-sr">Page </span>{label}</a>')
    label = "Pages of this section" + (" (bottom)" if where == "bottom" else "")
    return f'<nav class="abp-parts" markdown="0" aria-label="{label}"><span aria-hidden="true">Page</span>{"".join(links)}</nav>\n'


def work_evidence(work: dict) -> str:
    """Describe only the evidence present in this row; preserve its outbound URL."""
    source = work.get("source_v15")
    page = source.get("page") if isinstance(source, dict) else None
    if type(page) is int and page > 0 and work.get("_catalogue_v15"):
        page_attr = f' data-source-page="{page}"'
        source_text = f'Source: v15 publication, page {page}.'
    else:
        page_attr = ""
        source_text = "No v15 page recorded for this work."
    search = str(work.get("url", "")).startswith("https://www.youtube.com/results?")
    availability = ("YouTube search results, not a verified recording." if search
                    else "Playback is not verified by this catalogue.")
    return (f'<details class="abp-work-evidence"{page_attr}><summary>Source &amp; availability</summary>'
            f'<p>{source_text} {availability}</p>'
            '<button type="button" data-work-correction aria-haspopup="dialog">Suggest a correction</button></details>')


HANUMAN_CHALISA_ROOM = "works/hanuman-chalisa/"


def page_group(c, g, part):
    out = [titlebar(f"{c['num']}. {c['title']}", "", "abp-titlebar--cat")]
    head = "".join(f'<th class="{k}"{i18n_attr(h)}>{esc(h)}</th>' for h, k in COLUMNS)
    first, last = part["start"] + 1, part["start"] + part["count"]
    info = f'{fmt(g["count"])} {count_word(g["count"], "work")} · {len(g["forms"])} {count_word(len(g["forms"]), "form")}'
    if len(g["parts"]) > 1:
        info = f'Page {part["num"]} of {len(g["parts"])} · works {fmt(first)}–{fmt(last)} of {fmt(g["count"])} · {len(g["forms"])} {count_word(len(g["forms"]), "form")}'
    out.append(
        f'<div class="abp-sheet abp-sheet--head" markdown="0" aria-hidden="true" data-search-exclude><table class="abp-table abp-table--head" role="presentation">{COLGROUP}'
        f"<thead><tr>{head}</tr></thead></table></div>\n"
        f'<div class="abp-groupbar" markdown="0"><h2 data-transliterate-ui>{esc(g["name"])}</h2><p>{info}</p></div>\n'
    )
    out.append('<p class="abp-catalogue-card-note" markdown="0">Blank fields are omitted from compact cards.</p>')
    profile = category_profile(g["url"]) if c["num"] == 1 and round1_preview_enabled() else None
    if profile:
        gallery = rel(part["url"], f'tools/art-gallery/{profile["gallery"]}/')
        out.append(f'<p class="abp-gallery-link" markdown="0"><a class="abp-btn" href="{gallery}">'
                   f'View {esc(profile["title"])} artwork gallery</a></p>')
    out.append(part_nav(g, part))
    if len(g["forms"]) > 1:
        here = {f["name"] for f in part["forms"]}
        chips = []
        for f in g["forms"]:
            href = ("" if f["url"] == part["url"] else rel(part["url"], f["url"])) + "#" + f["anchor"]
            cls = ' class="is-here"' if f["name"] in here else ""
            n_works = len(f["works"])
            chips.append(
                f'<a href="{href}"{cls}><span data-transliterate-ui>{esc(f["name"])}</span><small><span class="abp-sr">, </span>{n_works}'
                f'<span class="abp-sr"> {"work" if n_works == 1 else "works"}</span></small></a>'
            )
        chips = "".join(chips)
        out.append(
            f'<details class="abp-jumpbox" open markdown="0"><summary>Jump to a form ({len(g["forms"])})</summary>'
            f'<nav class="abp-jump" aria-label="Forms in this section">{chips}</nav></details>\n'
        )
    for f, navigation_anchor in zip(part["forms"], section_anchors(part)):
        name = f["name"] + (" — CONTINUED" if f["continued"] else "")
        if navigation_anchor != f["anchor"]:
            out.append(f'<span id="{esc(navigation_anchor)}" class="abp-section-anchor" aria-hidden="true"></span>')
        out.append(f'\n<h3 id="{f["anchor"]}" class="abp-formbar" data-transliterate-ui>{esc(name)}</h3>\n')
        rows = []
        canonical_location = f'{part["url"]}#{f["anchor"]}'
        for n, w in enumerate(f["works"], f["start"] + 1):
            rows.append(
                f'<tr data-work-id="{esc(w["cwid"])}"'
                + (f' id="work-{esc(w["cwid"])}"' if PRACTICE_PREVIEW or w["cwid"] in HANUMAN_CHALISA_SOURCES else "") + ">"
                + f'<td class="n">{n}</td>'
                f'<th scope="row" class="w"><a href="{esc(w["url"])}" target="_blank" rel="noopener" title="Search YouTube for this work">'
                f'<span class="abp-play" aria-hidden="true"></span><span class="abp-work-title">{esc(w["title"])}</span></a>'
                f'<button type="button" class="abp-favourite" data-work-id="{esc(w["cwid"])}" data-title="{esc(w["title"])}" data-location="{esc(canonical_location)}" '
                'aria-pressed="false" data-i18n-aria="addFavourite" aria-label="Add to favourites"><span aria-hidden="true">♡</span></button>'
                + work_evidence(w) + "</th>"
                + cell(w["language"], "lang", "Language")
                + cell(w["form"], "form", "Form")
                + country_cell(w)
                + cell(w["singer"], "singer", "Preferred Singer / Recitation")
                + cell(w["purposes"], "purp", "Traditional Purposes")
                + cell(w["best_time"], "time", "Best Time")
                + cell(w["jyotisha"], "jyo", "Jyotisha")
                + cell(w["affliction"], "aff", "Horoscope Affliction")
                + "</tr>"
            )
        out.append(
            f'<div class="abp-sheet abp-sheet--body" style="--rows:{len(f["works"])}" markdown="0">'
            f'<table class="abp-table" role="table" data-search-exclude data-category="{esc(c["title"])}" '
            f'data-group="{esc(g["name"])}" data-form="{esc(f["name"])}">'
            f'<caption class="abp-sr">{esc(g["name"])} — {esc(name)}, {len(f["works"])} {"work" if len(f["works"]) == 1 else "works"}</caption>'
            f'{COLGROUP}{SR_HEAD}<tbody>\n'
            + "\n".join(rows)
            + "\n</tbody></table></div>\n"
        )
    out.append(part_nav(g, part, "bottom"))
    out.append('<p id="abp-yt-desc" class="abp-sr" markdown="0">Opens a YouTube search for this work in a new tab.</p>\n')
    return "\n".join(out)


def ask_library_records(d):
    # Only publish exact actions backed by generated catalogue/Reader records.
    works = []
    for cat in d["categories"]:
        if str(cat["num"]).lstrip("0") != "1":
            continue
        for group in cat["merged"]:
            if group["name"].casefold() != "hanuman":
                continue
            for part in group["parts"]:
                for form in part["forms"]:
                    for work in form["works"]:
                        if work["title"].casefold() == "hanuman chalisa" and form["name"].casefold() == "chalisa":
                            anchor = "work-" + work["cwid"] if PRACTICE_PREVIEW else form["anchor"]
                            entry = [work["title"], work["language"], rel("ask-library/", part["url"]) + "#" + anchor,
                                     YT + quote_plus(work["title"])]
                            if work["cwid"] == HANUMAN_CHALISA_ID and work.get("_catalogue_v15"):
                                entry.append(rel("ask-library/", HANUMAN_CHALISA_ROOM))
                                works.insert(0, entry)
                            else:
                                works.append(entry)
    books, verses = [], {}
    if PRACTICE_PREVIEW:
        from hooks.reader_books import load_books, pages
        for book in load_books():
            books.append([book["title"], "../reader/" + book["id"] + "/"])
            if book["id"] == "bhagavad-gita":
                for page in pages(book):
                    for passage in page["passages"]:
                        chapter, verse = passage["id"].removeprefix("gita-").split("-", 1)
                        path = "../" + page["path"]
                        verses.setdefault(chapter, {}).setdefault(path, []).append(verse)
    return {"works": works, "books": books, "verses": verses}


def page_hanuman_chalisa(d):
    """Build a quiet work overview from the exact existing v15 row, never title guesses."""
    matches = [
        (part["url"], work)
        for category in d["categories"] if int(category["num"]) == 1
        for group in category["merged"] if group["name"].casefold() == "hanuman"
        for part in group["parts"]
        for form in part["forms"] if form["name"].casefold() == "chalisa"
        for work in form["works"] if work["cwid"] == HANUMAN_CHALISA_ID and work.get("_catalogue_v15")
    ]
    if len(matches) != 1:
        raise ValueError("Hanuman Chalisa work overview needs exactly one canonical v15 row")
    path, work = matches[0]
    if (work["title"], work["language"]) != ("Hanuman Chalisa", "Awadhi") or not work["url"].startswith(YT):
        raise ValueError("Review the Hanuman Chalisa work overview: verified source facts changed")
    from hooks.reader_books import additions_enabled
    reader_link = (f'<li><a href="{rel(HANUMAN_CHALISA_ROOM, "reader/hanuman-chalisa/chapter-1/")}">Read the complete original Awadhi text</a> · Sacred Reader</li>'
                   if PRACTICE_PREVIEW and additions_enabled() else '')
    catalogue = rel(HANUMAN_CHALISA_ROOM, path) + "#work-" + work["cwid"]
    source = work.get("source_v15")
    page = source.get("page") if isinstance(source, dict) else None
    citation = f"v15 publication, page {page}" if type(page) is int and page > 0 else "v15 catalogue entry; page not recorded"
    return (
        '<article class="hdc-work-room" aria-labelledby="work-overview-title" markdown="0">'
        f'<p><a href="{rel(HANUMAN_CHALISA_ROOM, "ask-library/")}">← Back to Ask the Library</a></p>'
        '<header><p class="hdc-work-room__label">Reading room · Work overview</p>'
        f'<h1 id="work-overview-title">{esc(work["title"])}</h1>'
        '<p>Original language: <strong>Awadhi</strong>. No full text or verified Hindi translation is hosted on this page.</p></header>'
        '<section aria-labelledby="work-formats"><h2 id="work-formats">Available formats</h2><ul>'
        + reader_link + f'<li><a href="{esc(catalogue)}">View catalogue reference</a> · Source record and details</li>'
        f'<li><a href="{esc(work["url"])}">Find recordings on YouTube</a> · Search results, not a verified recording</li>'
        '</ul></section><section aria-labelledby="work-source"><h2 id="work-source">Source</h2>'
        f'<p>{esc(citation)}. <span class="hdc-work-room__id">Record ID: {esc(work["cwid"])}</span></p>'
        '</section></article>'
    )


def page_ask_library(d):
    shortcuts = esc(json.dumps(ask_library_records(d), ensure_ascii=False, separators=(",", ":")))
    return titlebar("Ask the Library", "Get a quick route to a known work or verse", "abp-titlebar--slate") + (
        f'<section class="abp-search-assist" markdown="0" data-ask-library="{shortcuts}">'
        '<form action="../find/" method="get">'
        '<label for="ask-library-request">What would you like to read or find?</label>'
        '<input id="ask-library-request" name="w" type="search" maxlength="160" required autocomplete="off" '
        'placeholder="Title or verse" aria-describedby="ask-library-scope">'
        '<div class="abp-search-assist__actions"><button class="abp-btn" type="submit">Find a route</button></div>'
        '</form>'
        '<div class="hdc-ask-examples" data-ask-examples hidden role="group" aria-label="Try an example">'
        '<button type="button" data-ask-example="Open Hanuman Chalisa in Hindi">Hanuman Chalisa in Hindi</button>'
        '<button type="button" data-ask-example="Gita 2.47">Gita 2.47</button></div>'
        '<p id="ask-library-scope">Selected exact matches, without AI or the full catalogue download.</p>'
        '<p data-ask-status role="status"></p><ul data-ask-actions hidden></ul>'
        '<p><a href="../find/">Open full catalogue search</a> · '
        '<a href="../find/#catalogue-assist">Guided search and optional on-device AI</a></p></section>'
    )


def page_find(d, compact, quick_revision, regional_openings=()):
    opts = "".join(f'<option value="{c["num"]}">{c["num"]}. {esc(title_case(c["title"]))}</option>' for c in d["categories"])
    verified = ask_library_records(d)
    reader_routes = esc(json.dumps(verified["books"], ensure_ascii=False, separators=(",", ":")))
    quick = esc(json.dumps({"works": verified["works"], **{k: compact[k] for k in ("langs", "forms", "countries")},
                            "total": len(compact["works"]), "revision": quick_revision}, ensure_ascii=False, separators=(",", ":")))
    from hooks.reader_books import additions_enabled, recording_shelf_enabled
    hanuman_read = "reader/hanuman-chalisa/chapter-1/" if PRACTICE_PREVIEW and additions_enabled() else ""
    work_identity = find_work_identity(d, hanuman_read)
    if PRACTICE_PREVIEW:
        from hooks.find_work_identity import reviewed_upanishads
        work_identity["reviewedGroups"] = reviewed_upanishads(d)
        work_identity["gitaSource"] = "assets/reader-books/manifest.json"
        if recording_shelf_enabled():
            work_identity["gitaListen"] = "tools/recording-shelf/#recording-gita-chapter-one"
    encoded_identity = esc(json.dumps(work_identity, ensure_ascii=False, separators=(",", ":")))
    from hooks.reader_first_line import first_line_markup
    verse_find = first_line_markup(regional_openings) if round2_first_line_enabled() else ""
    recent = (
        '<details class="abp-search-assist" data-recent-finds hidden markdown="0"><summary>Recent finds</summary>'
        '<p>Optional. Keep up to eight catalogue entries you open from search on this device. '
        'Search terms are not saved. Other people using this browser profile could see this list.</p>'
        '<label class="abp-recent-toggle"><input type="checkbox"> Keep recent finds on this device</label>'
        '<p data-recent-empty></p><ol hidden></ol>'
        '<button type="button" class="abp-btn" data-clear-recent>Clear recent finds</button>'
        '<p role="status"></p></details>'
    ) if PRACTICE_PREVIEW and os.getenv("HDC_ROUND2_PREVIEW") == "1" else ""

    combine_listings = (
        '<div id="abp-combine-listing-controls" hidden><label>'
        '<input type="checkbox" id="abp-combine-listings" aria-describedby="abp-combine-hint"> '
        'Group matching catalogue listings</label><p id="abp-combine-hint">'
        'Groups only matching titles, languages, forms and original recording searches. Expand a group to open its sources. '
        'A shared search does not prove that editions or recordings are identical.</p></div>\n'
    ) if PRACTICE_PREVIEW else ""

    return titlebar("Find a Work", "Search titles, names and traditions", "abp-titlebar--slate") + (
        '<nav class="hdc-find-direct" aria-label="Browse the devotional collection" markdown="0">'
        '<a class="abp-btn" href="../master-index/" data-find-direct-catalogue>'
        '<strong data-i18n="index">Devotional Works</strong>'
        f'<span><span data-i18n="allCategories">All categories</span> ({len(d["categories"])})</span>'
        '</a></nav>\n'
        f'<div class="abp-finder" markdown="0" data-index="../assets/works-index.json" data-reader-routes="{reader_routes}" '
        f'data-quick-search="{quick}" data-work-identity="{encoded_identity}">\n'
        '<div class="abp-finder__controls">'
        '<label class="hdc-search-input-label" for="abp-q" data-i18n="searchWorks">Search works</label>'
        '<input type="search" id="abp-q" inputmode="search" enterkeyhint="search" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Search works" data-i18n-aria="searchWorks" placeholder="Try Hanuman Chalisa…" autocomplete="off">'
        '<div class="abp-search-assist__actions"><button class="abp-btn" type="button" id="abp-exact-submit">Search</button></div>'
        '<p id="abp-exact-help">Enter a title, deity or familiar phrase. Known originals and exact titles appear first.</p>'
        '<noscript><p>Search needs JavaScript. <a href="../master-index/">Browse the category index</a> instead.</p></noscript>'
        '<div id="abp-exact-source" hidden></div>'
        '</div><p class="hdc-extended-search"><button class="abp-btn" type="button" id="abp-full-search" hidden>Search full catalogue</button></p>'
        '<details class="hdc-finder-filters" id="abp-advanced-filters"><summary>Filters <span id="abp-active-filters" hidden></span></summary>'
        '<div class="hdc-finder-filters__fields">'
        f'<select id="abp-cat" aria-label="Category" data-i18n-aria="category"><option value="" data-i18n="allCategories">All categories</option>{opts}</select>'
        '<select id="abp-lang" aria-label="Language" data-i18n-aria="language"><option value="" data-i18n="allLanguages">All languages</option></select>'
        '<select id="abp-form" aria-label="Devotional form"><option value="">All devotional forms</option></select>'
        '<select id="abp-country" aria-label="Country" data-i18n-aria="country"><option value="" data-i18n="allCountries">All countries</option></select>'
        '</div><p class="abp-country-note">Country indicates a catalogue association, not necessarily where a work was composed. The original v15 collection is classified as India.</p></details>'
        '<p id="abp-legacy-tier-note" hidden>Only showing matches for the legacy filter in this link. <button type="button" id="abp-clear-legacy-tier">Remove old filter</button></p>\n'
        f'{recent}{verse_find}'
        '<div id="abp-suggestions" class="abp-search-suggestions" role="group" aria-label="Search suggestions"></div>'
        f'{combine_listings}'
        '<p class="abp-finder__status" id="abp-status" role="status" aria-live="polite">Enter a work title to search.</p>\n'
        '<div class="abp-search-recovery" id="abp-search-recovery" hidden>'
        '<p>Try a shorter title, a deity name, or spelling it in its original script.</p>'
        '<div id="abp-recovery-filters" class="abp-search-assist__actions"></div>'
        '<button type="button" class="abp-btn" id="abp-clear-filters" hidden>Clear search filters</button></div>'
        '<div class="abp-sheet"><table class="abp-table abp-table--finder" role="table"><caption class="abp-sr" data-i18n="searchResults">Search results</caption>'
        '<thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col" class="n">Number</th><th role="columnheader" scope="col" class="w" data-i18n="works">Works</th>'
        '<th role="columnheader" scope="col" class="lang" data-i18n="language">Language</th><th role="columnheader" scope="col" class="form" data-i18n="form">Form</th>'
        '<th role="columnheader" scope="col" class="tier" data-i18n="country">Country</th><th role="columnheader" scope="col" class="where" data-i18n="foundIn">Found in</th></tr></thead>'
        '<tbody id="abp-results" role="rowgroup"></tbody></table></div>\n'
        '<p class="abp-finder__more"><button type="button" class="abp-btn abp-btn--big" id="abp-more" data-i18n="showMore" hidden>Show more results</button></p>\n'
        '<p><button type="button" class="abp-btn" id="abp-retry-full" hidden>Retry search</button></p>'
        '<div id="abp-search-identities"></div><div id="abp-search-hierarchy"></div><div id="abp-search-related"></div>'
        + browse_panel(d) + occasion_panel(d) + form_panel(d, reader_available=PRACTICE_PREVIEW) +
        '<p><a class="abp-reading-link" href="../ask-library/">Ask the Library · Quick lookup for known titles and verses</a></p>'
        '<details class="abp-search-assist" id="catalogue-assist">'
        '<summary>Help me find a work</summary>'
        '<form data-assist-form hidden>'
        '<p>Describe what you want to find in English. Review the suggested search before using it.</p>'
        '<label for="catalogue-request">What are you looking for?</label>'
        '<input id="catalogue-request" maxlength="160" autocomplete="off" spellcheck="false" required '
        'placeholder="For example, Find Marathi aartis for Ganesha">'
        '<div class="abp-search-assist__actions">'
        '<button class="abp-btn" type="submit">Suggest a search</button>'
        '<button class="abp-btn" type="button" data-assist-ai hidden>Use on-device AI</button></div>'
        '<p data-assist-privacy hidden>Optional and free on supported desktop browsers. AI processing runs on this device. '
        'Your browser may download a model. The search you apply becomes part of the page address.</p>'
        '<p role="status" data-assist-status></p>'
        '<a class="abp-btn" data-assist-apply hidden></a>'
        '</form>'
        '<p class="abp-search-assist__examples">Try <a href="?w=Ganesha+aarti&amp;language=Marathi">Marathi Ganesha aartis</a>'
        ' or <a href="?w=Hanuman+Chalisa">Hanuman Chalisa</a>.</p>'
        '</details>'
        "</div>\n"
    )


def page_az(d):
    letters = "".join(
        f'<button type="button" class="abp-directory__letter" data-letter="{letter}" aria-pressed="false">{letter}</button>'
        for letter in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    )
    return titlebar("A–Z Work Directory", "Browse the canonical collection alphabetically", "abp-titlebar--slate") + (
        '<div class="abp-directory" markdown="0" data-index="../assets/works-index.json">\n'
        '<form class="abp-universal-entry" data-universal-search-form action="../find/" method="get" role="search" aria-label="Search the collection"><label>Search all names and works <input name="w" type="search" autocomplete="off" required></label><button class="abp-btn" type="submit">Search</button></form>'
        '<p class="abp-lede" data-i18n="directoryIntro">Choose a letter to browse works. Results are shown in small batches for speed.</p>\n'
        '<nav class="abp-directory__letters" aria-label="Choose a starting letter" data-i18n-aria="chooseLetter">'
        + letters
        + '<button type="button" class="abp-directory__letter" data-letter="#" aria-pressed="false">#</button>'
        + '<button type="button" class="abp-directory__letter abp-directory__letter--other" data-letter="other" aria-pressed="false" data-i18n="other">Other</button>'
        + "</nav>\n"
        '<p class="abp-directory__status" id="abp-directory-status" role="status" aria-live="polite" data-i18n="chooseLetter">Choose a starting letter.</p>\n'
        '<ol class="abp-directory__results" id="abp-directory-results"></ol>\n'
        '<p class="abp-directory__more"><button type="button" class="abp-btn abp-btn--big" id="abp-directory-more" data-i18n="showMore" hidden>Show more</button></p>\n'
        "</div>\n"
    )


def page_japa(d):
    presets = "".join(f'<button type="button" class="abp-japa__preset" data-target="{n}">{n}</button>' for n in (11, 21, 51, 108, 1008))
    history_attributes = ' data-japa-history-enabled' if PRACTICE_PREVIEW else ''
    return titlebar("Japa / Devotional Counter", "A private counter stored only on this device", "abp-titlebar--sand") + (
        f'<div class="abp-japa" id="abp-japa" markdown="0"{history_attributes}>\n'
        '<label class="abp-japa__name"><span data-i18n="practiceName">Practice name (optional)</span>'
        '<input id="abp-japa-name" type="text" maxlength="80" autocomplete="off" data-i18n-placeholder="practicePlaceholder" placeholder="Om Namah Shivaya, Gayatri Mantra, Prayer…"></label>\n'
        '<section class="abp-japa__dashboard" aria-label="Current counter" data-i18n-aria="currentCount">'
        '<div><span data-i18n="currentCount">Current count</span><strong id="abp-japa-count">0</strong></div>'
        '<div><span data-i18n="malasCompleted">Completed malas</span><strong id="abp-japa-malas">0</strong></div>'
        '<div><span data-i18n="remainder">Current mala</span><strong id="abp-japa-remainder">0 / 108</strong></div>'
        '<div><span data-i18n="todayTotal">Today’s total</span><strong id="abp-japa-today">0</strong></div>'
        "</section>\n"
        '<button type="button" class="abp-japa__tap" id="abp-japa-tap" aria-describedby="abp-japa-max-help"><span class="abp-japa__symbol" aria-hidden="true"></span><b data-i18n="tapToCount">Tap to count +1</b></button>\n'
        '<p class="abp-japa__announcement abp-sr" id="abp-japa-announcement" role="status" aria-live="polite"></p>\n'
        '<p id="abp-japa-max-help">Maximum: 100,008 repetitions per session.</p>\n'
        '<p id="abp-japa-limit-reached" role="status" hidden>Session limit reached. Start a fresh session to keep counting.</p>\n'
        '<div class="abp-japa__progress"><label for="abp-japa-progress" data-i18n="target">Target</label>'
        '<progress id="abp-japa-progress" max="108" value="0"></progress><span id="abp-japa-progress-text">0 / 108</span></div>\n'
        '<fieldset class="abp-japa__targets"><legend data-i18n="targetPresets">Target presets</legend><div>' + presets + '</div>'
        '<label><span data-i18n="customTarget">Custom target</span><input id="abp-japa-custom" type="number" min="1" max="100008" inputmode="numeric" aria-describedby="abp-japa-max-help">'
        '<button type="button" class="abp-btn" id="abp-japa-set-target" data-i18n="setTarget">Set target</button></label></fieldset>\n'
        '<div class="abp-japa__options"><label><input type="checkbox" id="abp-japa-haptic"><span data-i18n="haptic">Vibration</span></label>'
        '<label><input type="checkbox" id="abp-japa-sound"><span data-i18n="sound">Sound</span></label></div>\n'
        '<div class="abp-japa__actions"><button type="button" class="abp-btn abp-btn--big" id="abp-japa-undo" data-i18n="undo">Undo last tap</button>'
        '<button type="button" class="abp-btn abp-btn--big" id="abp-japa-fresh" data-i18n="freshSession">Fresh session</button>'
        '<button type="button" class="abp-btn abp-btn--big" id="abp-japa-reset" data-i18n="reset">Reset</button></div>\n'
        '<p class="abp-japa__privacy" data-i18n="counterPrivacy">Your counter stays in this browser. No account, tracking, or server is used.</p>\n'
        '<dialog class="abp-japa__dialog" id="abp-japa-dialog" aria-labelledby="abp-japa-dialog-title"><h2 id="abp-japa-dialog-title" data-i18n="confirm">Confirm</h2>'
        '<p id="abp-japa-dialog-message"></p><div><button type="button" class="abp-btn" data-cancel data-i18n="cancel">Cancel</button>'
        '<button type="button" class="abp-btn abp-btn--primary" data-confirm data-i18n="confirm">Confirm</button></div></dialog>\n'
        "</div>\n"
    ) + (japa_history_panel() if PRACTICE_PREVIEW else '')


def japa_history_panel():
    return (
        '<section class="hdc-practice notranslate" translate="no" id="japa-history" data-japa-history aria-label="Optional local Japa session history">\n'
        '<h2>Optional Japa session history</h2>\n'
        '<p>Start recording before counting, then Finish to save only the repetitions added with the existing counter. This does not create another counter or change your target, sound or saved counter. Ordinary Undo corrects the session total. Undo below its starting count, Fresh session or Reset cancels recording; start again afterwards. Leaving this page cancels an unfinished recording.</p>\n'
        '<p>Finishing stores counts and start/end timestamps as plain text in this browser profile, not prayer names or account data. Anyone using this profile can read them. Nothing is synchronized to Firebase. Up to 50 finished sessions are kept; the oldest is replaced when the limit is reached.</p>\n'
        '<div class="hdc-practice-controls"><button type="button" data-japa-session-start>Start recording a Japa session</button><button type="button" data-japa-session-finish disabled>Finish and save this session</button><button type="button" data-japa-session-cancel disabled>Cancel recording</button></div>\n'
        '<p data-japa-session-progress aria-live="off">No session recording.</p>\n'
        '<p data-japa-history-status role="status" aria-live="polite"></p>\n'
        '<h3>Finished sessions in this browser</h3><p data-japa-history-summary></p><ol data-japa-history-list></ol>\n'
        '<details class="hdc-practice-details" data-japa-history-erase><summary>Erase only Japa session history</summary><p>This does not reset the current counter, today’s total, target, Japa preferences, journey notes, routines, practice log, Reader progress or favourites.</p><label><input type="checkbox" data-japa-history-erase-consent>I want to erase only this browser’s Japa session history.</label><button type="button" data-japa-history-erase-confirm disabled>Erase saved Japa session history</button></details>\n'
        '<p><a href="../journeys/">My Devotional Journey</a></p>\n'
        '</section>\n'
    )


def page_favourites(d):
    shelf_link = ('<p><a href="../tools/saved-shelf/">Open your Personal Saved Shelf</a></p>'
                  if round1_preview_enabled() else '')
    return titlebar("My Favourites", "Saved devotional works on this device", "abp-titlebar--sand") + (
        f'<div class="abp-favourites-page" id="abp-favourites-page" markdown="0">\n{shelf_link}'
        '<p class="abp-favourites-page__privacy" data-i18n="favouritesPrivacy">Guest favourites stay on this device. Sign in to synchronize favourites across your devices.</p>'
        '<section class="abp-favourites-page__account" id="account"><h2 data-i18n="account">Account</h2><p id="abp-account-summary" data-i18n="signInGoogle">Sign in with Google</p>'
        '<button class="abp-btn" type="button" data-account-panel-sign-in hidden>Sign in with Google</button><p role="status" data-account-panel-status></p>'
        '<p>Optional sign-in needs JavaScript. You can still browse without an account.</p>'
        '<p>Google sign-in uses Firebase Authentication and synchronizes saved works. Signing out does not delete cloud records. Japa history, private journal, routines and Sacred Reader progress do not sync with your account. <a href="../legal/privacy/">Privacy Policy</a> · <a href="../legal/rights/">Manage personal data and account requests</a>.</p></section>'
        '<div class="abp-favourites-page__controls">'
        '<label><span data-i18n="searchFavourites">Search favourites</span><input type="search" id="abp-favourites-search" autocomplete="off"></label>'
        '<label><span data-i18n="category">Category</span><select id="abp-favourites-category"><option value="" data-i18n="allCategories">All categories</option></select></label>'
        '<label><span data-i18n="language">Language</span><select id="abp-favourites-language"><option value="" data-i18n="allLanguages">All languages</option></select></label>'
        '<label><span data-i18n="form">Form</span><select id="abp-favourites-form"><option value="" data-i18n="allForms">All forms</option></select></label>'
        '</div>'
        '<p id="abp-favourites-status" role="status" aria-live="polite" data-i18n="loading">Loading…</p>'
        '<ol class="abp-favourites-page__list" id="abp-favourites-list"></ol>'
        '<p class="abp-favourites-page__empty" id="abp-favourites-empty" data-i18n="noFavourites" hidden>No favourites saved yet.</p>'
        '</div>\n'
    )


def page_offline(d, base_path):
    shelf_path = esc(base_path.rstrip('/') + '/tools/offline-shelf/')
    shelf_link = (f'<p><a class="abp-btn" href="{shelf_path}" target="_self">Open Offline Shelf</a></p>'
                  if offline_shelf_enabled() else '')
    return titlebar("You are offline", "Previously visited pages may still be available", "abp-titlebar--sand") + (
        '<div class="abp-offline" markdown="0">'
        '<p data-i18n="offlineMessage">This page has not been saved on this device. Reconnect to the internet and try again.</p>'
        '<p><a class="abp-btn abp-btn--big" href="../" data-i18n="home">Home</a> '
        '<a class="abp-btn abp-btn--big" href="../favourites/" data-i18n="myFavourites">My Favourites</a></p>'
        '<p data-i18n="externalOnlineOnly">YouTube and external resources require an internet connection.</p>'
        f'{shelf_link}'
        '<details class="hdc-practice-details"><summary>What works offline?</summary><ul>'
        '<li><strong>Sacred Reader:</strong> chapters you opened while online may remain available on this device. Installing the app does not download whole books.</li>'
        '<li><strong>Saved works:</strong> browser-only favourites can remain available locally; account sync needs a connection.</li>'
        '<li><strong>Search and Panchang:</strong> an uncached index or calculation may need internet. Always confirm the city and date before using a saved timing.</li>'
        '</ul><p>Your browser can clear saved pages or space. Reconnect to load anything that is missing.</p></details>'
        '</div>\n'
    )


def works_index(d) -> str:
    """Compact finder index: shared lookup tables + one short array per work."""
    langs, forms, places = [], [], []
    li, fi, pi = {}, {}, {}
    rows = []
    for c in d["categories"]:
        for g in c["merged"]:
          for part in g["parts"]:
            for f in part["forms"]:
                key = f'{part["url"]}#{f["anchor"]}'
                if key not in pi:
                    pi[key] = len(places)
                    places.append([key, c["num"], f"{g['name']} › {f['name']}", title_case(c["title"])])
                for w in f["works"]:
                    if w["language"] not in li:
                        li[w["language"]] = len(langs)
                        langs.append(w["language"])
                    if w["form"] not in fi:
                        fi[w["form"]] = len(forms)
                        forms.append(w["form"])
                    url = 0 if w["url"] == YT + quote_plus(w["title"]) else w["url"]
                    row = [w["title"], url, li[w["language"]], fi[w["form"]], w["tier"], pi[key], w["cwid"]]
                    # An absent tail is permitted ONLY on the verified source edition.
                    if not w.get("_catalogue_v15"):
                        row.append(list(country.codes(w)))
                    rows.append(row)
    selected = {country.BASELINE_CODE} | {code for row in rows if len(row) > 7 for code in row[7]}
    labels = {code: country.COUNTRY_NAMES[code] for code in sorted(selected)}
    return json.dumps({"langs": langs, "forms": forms, "places": places, "works": rows,
                       "countries": {"baseline": country.BASELINE_CODE, "labels": labels,
                                     "hasUnverified": any(len(row) > 7 and not row[7] for row in rows)}},
                      ensure_ascii=False, separators=(",", ":"))


# --------------------------------------------------------------------------- mkdocs events


def on_config(config, **kw):
    global SITE_NAME, PRACTICE_PREVIEW, LIVING_FESTIVAL_PREVIEW, LIVING_FESTIVAL_RELEASE
    global MATERIAL_SEARCH_VARIANT
    material_source = resource_files("material").joinpath("templates", material_search_loading.UPSTREAM)
    MATERIAL_SEARCH_VARIANT = material_search_loading.prepare(
        material_source.read_bytes(), lazy=os.environ.get("HDC_LAZY_MATERIAL_SEARCH") == "1")
    SITE_NAME = config["site_name"]
    PRACTICE_PREVIEW = os.environ.get("HDC_PRACTICE_PREVIEW") == "1"
    config["extra"]["hdc_practice_preview"] = PRACTICE_PREVIEW
    LIVING_FESTIVAL_RELEASE = PRACTICE_PREVIEW and os.environ.get("HDC_LIVING_FESTIVAL_RELEASE") == "1"
    LIVING_FESTIVAL_PREVIEW = PRACTICE_PREVIEW and (
        LIVING_FESTIVAL_RELEASE or os.environ.get("HDC_LIVING_FESTIVAL_PREVIEW") == "1"
    )
    config["extra"]["hdc_living_festival_release"] = LIVING_FESTIVAL_RELEASE
    config["extra"]["hdc_living_festival_preview"] = LIVING_FESTIVAL_PREVIEW
    if LIVING_FESTIVAL_PREVIEW:
        # Never load the retired and current engines together.
        config["extra_css"] = [p for p in config["extra_css"] if p != "stylesheets/festivals.css"] + ["stylesheets/living-festivals.css"]
        config["extra_javascript"] = [p for p in config["extra_javascript"] if str(p) != "javascripts/abp-festivals.js"] + ["javascripts/abp-living-festivals.js"]
    if round1_preview_enabled():
        config["extra_javascript"] = config["extra_javascript"] + ["javascripts/hdc-personal-routine.js", "javascripts/hdc-practice-time.js", "javascripts/hdc-weekly-devotion.js", "javascripts/hdc-private-notes.js"]
        config["extra_javascript"].extend(["javascripts/hdc-saved-shelf.js", "javascripts/hdc-reader-backup.js"])
    from hooks.reader_books import verse_index_enabled
    if round1_preview_enabled() and verse_index_enabled():
        config["extra_javascript"].append("javascripts/hdc-reading-plans.js")
    if offline_shelf_enabled():
        config["extra_javascript"].append("javascripts/hdc-offline-shelf.js")
    if round1_preview_enabled():
        config["extra_javascript"].append("javascripts/hdc-artwork-detail.js")
    if not PRACTICE_PREVIEW:
        config["extra_css"] = [p for p in config["extra_css"] if p not in {"stylesheets/practice.css", "stylesheets/festivals.css"}]
        config["extra_javascript"] = [p for p in config["extra_javascript"] if str(p) not in {"javascripts/abp-local-state.js", "javascripts/abp-practice.js", "javascripts/abp-practice-loader.js", "javascripts/abp-festivals.js", "javascripts/abp-journeys.js", "javascripts/abp-discovery.js", "javascripts/abp-sharing.js", "javascripts/abp-section-shortcuts.js", "javascripts/abp-japa-history.js"}]
    d = load()
    translation_report, translation_errors = audit_catalogue(ROOT / "docs" / "assets" / "i18n.json")
    for line in translation_report:
        log.info(line)
    for error in translation_errors:
        log.warning(f"Translation audit: {error}")
    _pages.clear()
    _section_navigation.clear()
    _section_navigation.update(canonical_section_navigation(d))

    def add(src, title, section, **meta):
        _pages.append({"src": src, "title": title, "section": section, **meta})

    clean_release = str(config.get("extra", {}).get("hdc_cinematic_review")) == "1"
    add("index.md", "Home", "front")
    add("foreword.md", "Foreword", "front")
    add("about.md", "About Divine Hindu Cosmos" if clean_release else "About Me", "front")
    if config.get("extra", {}).get("contributions_enabled", False):
        add("contribution.md", "Support the Project", "front")
    add("disclaimer.md", "Disclaimer & Terms", "front")
    add("legend.md", "Legend", "front")
    add("rules.md", "Final Reconciliation Rules Applied", "front")
    add("library.md", "Hindu Scriptures & Books Library", "front")
    add("vrat-katha-parayan.md", "Vrat Katha & Parayan", "front")
    add("master-index.md", "Devotional Works", "front")
    for c in d["categories"]:
        add(f'{c["dir"]}/index.md', f'{c["num"]}. {title_case(c["title"])}', c["num"], cat=c)
        for g in c["merged"]:
            for part in g["parts"]:
                title = g["name"] if len(g["parts"]) == 1 else f'{g["name"]} (page {part["num"]} of {len(g["parts"])})'
                add(part["src"], title, c["num"], cat=c, group=g, part=part)
    if PRACTICE_PREVIEW:
        add("tools/index.md", "Site tools", "tools")
    add("find.md", "Find a Work", "tools")
    add("ask-library.md", "Ask the Library", "tools")
    add("a-z.md", "A–Z Work Directory", "tools")
    add("japa-counter.md", "Japa / Devotional Counter", "tools")
    add("favourites.md", "My Favourites", "tools")
    add("panchang.md", "Today’s Panchang", "tools")
    add("hindu-calendar.md", "Hindu Calendar", "tools")
    add("date-converter.md", "Date Converter", "tools")
    add("tools/indian-ephemeris/index.md", "Indian Ephemeris", "tools")
    add("tools/feedback/index.md", "Suggestion / Report Issue", "tools")

    # The shared header survives Material instant navigation: root-relative
    # links must retain the configured Pages subdirectory on every route.
    config["extra"]["navigation_base"] = urlsplit(config["site_url"]).path.rstrip("/") + "/"
    config["nav"] = [
        {"HOME": "index.md"},
        {"TODAY PANCHANG": [
            {"Today’s Panchang": "panchang.md"},
            {"Monthly / Hindu Calendar": "hindu-calendar.md"},
            {"Date Converter": "date-converter.md"},
            {"Indian Ephemeris": "tools/indian-ephemeris/index.md"},
        ]},
        {"DEVOTIONAL WORKS": [
            {f'Browse All {len(d["categories"])} Categories': "master-index.md"},
            {"Find a Work": "find.md"},
            {"Ask the Library": "ask-library.md"},
            {"A–Z Work Directory": "a-z.md"},
            {"My Favourites": "favourites.md"},
        ]},
        {"SCRIPTURES & BOOKS": "library.md"},
        {"TOOLS": [
            *([{"Site tools": "tools/index.md"}] if PRACTICE_PREVIEW else []),
            *([{"My Devotional Journey": "journeys.md"}, {"Explore the Collection": "explore.md"}, {"Sacred Reader": "reader/index.md"}] if PRACTICE_PREVIEW else []),
            {"Find a Work": "find.md"},
            {"A–Z Work Directory": "a-z.md"},
            {"Japa / Devotional Counter": "japa-counter.md"},
            {"My Favourites": "favourites.md"},
            {"Suggestion / Report Issue": "tools/feedback/index.md"},
        ]},
        {
            "ABOUT": [
                {("Foreword"): "foreword.md"},
                {("About Divine Hindu Cosmos" if clean_release else "About Me"): "about.md"},
                *([{"Contribution": "contribution.md"}] if config.get("extra", {}).get("contributions_enabled", False) else []),
                {"Disclaimer & Terms": "disclaimer.md"},
                {"Legend": "legend.md"},
                {"Reconciliation Rules": "rules.md"},
            ]
        },
    ]
    return config


def section_anchors(part):
    """Add stable navigation aliases for existing colliding form anchors."""
    seen = set()
    for form in part["forms"]:
        anchor = form["anchor"]
        if anchor in seen:
            anchor = "nav-section-" + form["works"][0]["cwid"]
        seen.add(form["anchor"])
        yield anchor


def canonical_section_navigation(d):
    """Publication order, shared with category indexes and the finder; never sorted.

    Form anchors are navigable sections. Split parts remain consecutive, including
    repeated form headings on separate URLs. Category landing pages are indexes,
    not devotional sections, so they do not interrupt the sequence.
    """
    ordered = [f'{part["url"]}#{anchor}'
               for cat in d["categories"] for group in cat["merged"]
               for part in group["parts"] for anchor in section_anchors(part)]
    neighbours = {}
    for i, url in enumerate(ordered):
        neighbours.setdefault(url.split("#", 1)[0], []).append({
            "anchor": url.split("#", 1)[1],
            "previous": ordered[i - 1] if i else None,
            "next": ordered[i + 1] if i + 1 < len(ordered) else None,
        })
    return neighbours


def discovery_filters(data):
    """Render native filter options from the same compact catalogue as Find."""
    categories = sorted({row[1]: row[3] for row in data["places"]}.items())
    fields = (
        ("category", "Category", "All categories", categories),
        ("language", "Language", "All languages", [(v, v) for v in data["langs"]]),
        ("form", "Devotional form", "All forms", [(v, v) for v in data["forms"]]),
    )
    return "\n".join(
        f'<label>{esc(label)} <select name="{name}"><option value="">{esc(empty)}</option>'
        + "".join(f'<option value="{esc(str(value))}">{esc(text)}</option>' for value, text in values)
        + "</select></label>"
        for name, label, empty, values in fields
    )


def discovery_start(d):
    category = next(c for c in d["categories"] if c["num"] == 1)
    groups = {g["name"]: g for g in category["merged"]}
    return (
        '<section class="hdc-early-content" aria-labelledby="hdc-explore-start-title">'
        '<h2 id="hdc-explore-start-title">Browse popular deities</h2><ul>'
        + "".join(f'<li><a href="../{esc(groups[key]["url"])}">{label}</a></li>'
                  for key, label in (("GANESHA", "Ganesha"), ("SHIVA / MAHESH", "Shiva"),
                                     ("VISHNU", "Vishnu"), ("HANUMAN", "Hanuman")))
        + '</ul></section>'
    )


def discovery_paths(d):
    """Preview discovery derived from existing catalogue groups; no new classifications."""
    categories = {c["num"]: c for c in d["categories"]}
    out = [
        '<nav aria-label="Choose how to explore" class="hdc-core-journey">'
        '<a href="#featured-devotion">Browse by deity</a>'
        '<a href="#documented-pathways">Browse by tradition</a>'
        '<a href="../library/">Scriptures and Books Library</a></nav>',
        '<h2 id="featured-devotion">Browse by deity</h2><div class="abp-cards" data-discovery-cards>',
    ]
    groups = {g["name"]: g for g in categories[1]["merged"]}
    for name, query in (("GANESHA", "Ganesha"), ("SHIVA / MAHESH", "Shiva"), ("VISHNU", "Vishnu"), ("HANUMAN", "Hanuman")):
        group = groups[name]
        art = deity_portrait(name, "explore/")
        out.append(f'<div class="abp-card"><span class="abp-card__num" aria-hidden="true">❖</span><div><h3><a class="abp-reading-link" href="../{esc(group["url"])}">{esc(group["name"])}</a></h3>{art}'
                   f'<p>{fmt(group["count"])} indexed works in the existing section.</p><p><a class="abp-reading-link" href="../find/?w={quote_plus(query)}">Documented aliases and related identities</a></p></div></div>')
    out.append('</div><h2 id="featured-works">Featured work references</h2><ul data-discovery-works>')
    featured = {"HDL2-CWID-25F980F2BD34A2107382", "HDL2-CWID-E73C30069833764A47B2"}
    found = set()
    for category in d["categories"]:
        for group in category["merged"]:
            for form in group["forms"]:
                for work in form["works"]:
                    if work["cwid"] in featured:
                        found.add(work["cwid"])
                        path = form["url"] + "#work-" + work["cwid"]
                        out.append(f'<li><a class="abp-reading-link" href="../{esc(path)}" data-featured-work-id="{esc(work["cwid"])}">{esc(work["title"])}</a> — {esc(group["name"])}; {esc(category["title"])}</li>')
    if found != featured:
        raise ValueError("Featured discovery work identities are missing; review the source rather than invent a replacement")
    out.append('</ul><p>Each link identifies an existing catalogue record in its original context. Other records with the same title remain distinct. Reading and listening availability remain those of the catalogue.</p>')
    out.append('<h2 id="documented-pathways">Browse by tradition or practice</h2><p>Open a category to see its sections.</p>')
    for number in (12, 3, 7, 5, 9):
        category = categories[number]
        out.append(f'<details class="hdc-practice-details" data-discovery-pathway="{number}"><summary>{esc(category["title"])}</summary><p><a href="../{esc(category["url"])}">Open complete category</a></p><ul>')
        for group in category["merged"]:
            out.append(f'<li><a href="../{esc(group["url"])}">{esc(group["name"])}</a></li>')
        out.append('</ul></details>')
    out.append('<p>For dates and location-dependent observances, use the <a href="../panchang/">existing Panchang</a> and <a href="../hindu-calendar/">Hindu Calendar</a>. Catalogue festival links do not announce observance dates.</p>')
    return "\n".join(out)


def on_page_markdown(markdown, page, config, **kw):
    if learning_paths_enabled():
        if page.file.src_uri == "tools/learning-paths/index.md":
            from hooks.learning_paths import render
            markdown = markdown.replace("<!-- DHC_LEARNING_PATHS -->", render())
        links = {
            "tools/index.md": "learning-paths/",
            "tools/first-visit/index.md": "../learning-paths/",
            "tools/family-practice-cards/index.md": "../learning-paths/",
            "journeys.md": "../tools/learning-paths/",
        }
        if page.file.src_uri in links:
            markdown += '\n\n<p><a class="abp-btn" href="' + links[page.file.src_uri] + '" target="_self">Guided learning paths</a> — read, discuss and explore sources together.</p>\n'
    if (str(config.get("extra", {}).get("hdc_cinematic_review")) == "1"
        and page.file.src_uri in {"about.md", "foreword.md"}):
        # The old editorial remains in source control, not in the redesigned build.
        path = ROOT / "templates" / "living-light" / "editorial" / page.file.src_uri
        _, front, markdown = path.read_text(encoding="utf-8").split("---", 2)
        for header in front.strip().splitlines():
            name, _, value = header.partition(":")
            if name in {"title", "description"}:
                page.meta[name] = value.strip()
        page.title = page.meta["title"]
    if not PRACTICE_PREVIEW:
        # Keep the informational guides usable in builds where Reader is withheld.
        reader_fallbacks = {
            "guides/deities.md": (
                ("For native hosted text, use the [Sacred Reader](../reader/index.md).",
                 "For sourced reading links, browse the [Scriptures & Books Library](../library.md)."),
            ),
            "guides/scriptures-and-editions.md": (
                ("[Open the Bhagavad Gita in Sacred Reader](../reader/bhagavad-gita/index.md) and choose a chapter. This opens the hosted original-language edition rather than sending you to a recording search.",
                 "[Look for the Bhagavad Gita in the Scriptures & Books Library](../library.md) and check the edition and reading link."),
                ("[Open the complete list of hosted Sacred Reader editions](../reader/index.md)",
                 "[Browse the Scriptures & Books Library](../library.md)"),
            ),
            "tools/recitation-studio/index.md": (
                ("[Return to the Sacred Reader](../../reader/index.md)",
                 "[Browse the Scriptures & Books Library](../../library.md)"),
                ('<a href="../../reader/bhagavad-gita/chapter-1/#reader-listen-shortcut-target">Bhagavad Gita, Chapter 1 (Sacred Reader)</a>',
                 '<a href="https://commons.wikimedia.org/wiki/Special:PermanentLink/822884058">Bhagavad Gita, Chapter 1 (Wikimedia Commons recording)</a>'),
                ('Sanskrit recitation by Soorya Hebbar. Open Listen and choose the chapter recording.',
                 'Sanskrit recitation by Soorya Hebbar. The linked provider page offers the recording.'),
            ),
        }
        for reader_link, library_link in reader_fallbacks.get(page.file.src_uri, ()):
            markdown = markdown.replace(reader_link, library_link)
    if page.file.src_uri == "guides/deities.md":
        from hooks.reader_books import additions_enabled
        if not PRACTICE_PREVIEW:
            markdown = markdown.replace("/ganesha/#work-HDL2-CWID-F7FDEBEF3115D064FADD", "/ganesha/")
            markdown = markdown.replace(
                "[Read the Shivaratri festival journey](../../tools/seasonal-practice/#maha-shivaratri-story)",
                "[Read the Ministry of Tourism’s Shivaratri guide](https://www.incredibleindia.gov.in/en/festivals-and-events/maharashtra/mahashivratri)",
            ).replace(
                ", an external recording selected in the [seasonal listening guide](../../tools/seasonal-practice/#seasonal-listening)",
                ", an external recording",
            )

        if not PRACTICE_PREVIEW or not additions_enabled():
            markdown = markdown.replace(
                "[Read Valmiki Ramayana, Sundara Kanda, Sarga 1](../../reader/valmiki-ramayana/chapter-339/) in Sacred Reader, or consult the [same sarga in the Sanskrit Documents edition]",
                "[Read Sundara Kanda, Sarga 1 in the Sanskrit Documents edition]",
            ).replace(
                "[Read the complete Awadhi Hanuman Chalisa](../../reader/hanuman-chalisa/chapter-1/) in Sacred Reader.",
                "[Find Hanuman Chalisa recitation searches](../../categories/01-deities-sub-deities-and-divine-forms/hanuman/). The catalogue links are searches, not specific performances.",
            )
    if page.file.src_uri == "reader/reading-plans/index.md":
        from hooks.reader_plans import plans
        markdown = markdown.replace("<!-- DHC_ROUND1_READING_PLANS -->", plans())
    if page.file.src_uri == "tools/puja-companion/index.md" and round1_preview_enabled():
        start = "<!-- DHC_ROUND1_PREP_START -->"
        end = "<!-- DHC_ROUND1_PREP_END -->"
        before, body = markdown.split(start, 1)
        _, after = body.split(end, 1)
        section = ROOT / "templates" / "round1" / "puja-preparation.md"
        markdown = before + section.read_text(encoding="utf-8") + "\n" + after
        markdown = markdown.replace("<!-- DHC_ROUND1_PRINT_LINK -->",
                                    "[Open the large-print Ganesha puja guide](../printable-puja-guides/index.md).")
    if page.file.src_uri == "tools/index.md":
        markdown = markdown.replace("<!-- DHC_ART_GALLERY -->",
            "- [Devotional Art Gallery](art-gallery/index.md)" if round1_preview_enabled() else "")
        markdown = markdown.replace("<!-- DHC_SAVED_SHELF -->",
            "- [Personal Saved Shelf](saved-shelf/index.md)" if round1_preview_enabled() else "")
        markdown = markdown.replace("<!-- DHC_OFFLINE_SHELF -->",
            '- [Offline Shelf](offline-shelf/index.md){ target="_self" }' if offline_shelf_enabled() else "")
        markdown = markdown.replace("<!-- DHC_SITE_UPDATES_LINK -->",
            "[What’s new on Divine Hindu Cosmos](../site-updates/index.md)"
            if online_darshan_preview_enabled(config) else "")
        markdown = markdown.replace("<!-- DHC_ROUND3_ONLINE_DARSHAN -->",
            "- [Official Online Darshan](online-darshan/index.md)" if online_darshan_preview_enabled(config) else "")
        markdown = markdown.replace("<!-- HDC_ROUND3_SOURCE_EXPLORER -->",
            "- [Source Explorer](../reader/source-explorer/index.md)" if round3_preview_enabled() else "")
        markdown = markdown.replace("<!-- DHC_ROUND3_INSTALL_HELP -->",
            "- [Install on your phone or tablet](install-help/index.md)" if round3_preview_enabled() else "")
        markdown = markdown.replace("<!-- DHC_RIGHTS_CREDITS_REGISTER -->",
            "- [Rights and Credits Register](rights-and-credits/index.md)" if round3_preview_enabled() else "")
        from hooks.royal_home import gita_picker
        from hooks.reader_books import recording_shelf_enabled
        markdown = markdown.replace("<!-- DHC_RECORDING_SHELF -->",
            "- [Licensed Recording Shelf](recording-shelf/)" if PRACTICE_PREVIEW and recording_shelf_enabled() else "")
        markdown = markdown.replace("<!-- DHC_ROUND1_PRINT_GUIDES -->",
                                    "- [Printable Puja Guides](printable-puja-guides/index.md)" if round1_preview_enabled() else "")
        markdown = markdown.replace("<!-- DHC_ROUND1_TODAY_PRACTICE -->",
                                    "- [Today’s Practice](todays-practice/index.md)" if round1_preview_enabled() else "")
        markdown = markdown.replace("<!-- DHC_ROUND1_ROUTINE -->",
                                    "- [My Devotional Routine](my-devotional-routine/index.md)" if round1_preview_enabled() else "")
        markdown = markdown.replace("<!-- DHC_ROUND1_FAMILY -->",
                                    "- [Family Practice Cards](family-practice-cards/index.md)" if round1_preview_enabled() else "")
        markdown = markdown.replace("<!-- DHC_ROUND1_FIRST_VISIT -->",
                                    "- [First Visit](first-visit/index.md)" if round1_preview_enabled() else "")
        markdown = markdown.replace("<!-- DHC_ROUND1_JOURNAL -->",
                                    "- [Private Prayer Journal](prayer-journal/index.md)" if round1_preview_enabled() else "")
        markdown = markdown.replace("<!-- DHC_ROUND1_WEEKLY -->",
                                    "- [Weekly Devotion](weekly-devotion/index.md)" if round1_preview_enabled() else "")
        appearance = str(config.get("extra", {}).get("hdc_cinematic_review")) == "1" and config["extra"].get("hdc_living_festival_release")
        markdown = markdown.replace("<!-- HDC_TOOLS_FESTIVAL_APPEARANCE -->",
                                    "- [Festival appearance](#festival-appearance)" if appearance else "")
        markdown = markdown.replace("<!-- HDC_TOOLS_GITA_PICKER -->", gita_picker("../") if PRACTICE_PREVIEW else "")
        if str(config.get("extra", {}).get("hdc_cinematic_review")) == "1":
            from hooks.tools_chamber import render_tools_chamber
            markdown = render_tools_chamber(markdown, online_darshan_preview_enabled(config))
    if page.file.src_uri == "works/hanuman-chalisa/index.md":
        markdown = markdown.replace("<!-- HDC_HANUMAN_CHALISA -->", page_hanuman_chalisa(load()))
    if page.file.src_uri == "catalogue-updates.md":
        from hooks.catalogue_updates import render_updates
        markdown = markdown.replace("<!-- HDC_CATALOGUE_UPDATES -->", render_updates(load(), PRACTICE_PREVIEW))
    if round3_preview_enabled() and page.file.src_uri == "tools/rights-and-credits/index.md":
        markdown = markdown.replace("<!-- DHC_ART_GALLERY -->",
            "[Browse credited artwork](../art-gallery/index.md)." if round1_preview_enabled() else "")
        from hooks.reader_books import recording_shelf_enabled
        markdown = markdown.replace("<!-- DHC_RIGHTS_RECORDING_SHELF -->",
            "[Open Licensed Recording Shelf](../recording-shelf/)" if recording_shelf_enabled() else "")
    if round3_preview_enabled() and page.file.src_uri == "reader/source-explorer/index.md":
        from hooks.reader_source_explorer import explorer
        markdown = markdown.replace("<!-- HDC_ROUND3_READER_SOURCES -->", explorer())
    if PRACTICE_PREVIEW and page.file.src_uri == "reader/index.md":
        from hooks.reader_books import hub, additions_enabled
        markdown = markdown.replace("<!-- DHC_SAVED_SHELF -->",
            "[Open your Personal Saved Shelf](../tools/saved-shelf/index.md)" if round1_preview_enabled() else "")
        titles = {"Sundara Kanda", "Narayaniya (Mahabharata)", "Sanatsujatiya", "Yajnavalkya Smriti", "Brahma Sutras", "Adhyatma Ramayanam Kilippattu", "Kaivalya Upanishad", "Chandogya Upanishad", "Kaushitaki Upanishad"}
        hosted = hosted_library_books() if additions_enabled() else {}
        moved = {title for title in titles if hosted.get(title) in READER_MOVED_LIBRARY_SLUGS}
        reader_hub_html = hub(reader_library_resources(load(), moved))
        if str(config.get("extra", {}).get("hdc_cinematic_review")) == "1" and "reader-verse-index-title" in reader_hub_html:
            from hooks.reader_hub_chamber import render_reader_hub
            markdown, reader_hub_html = render_reader_hub(markdown, reader_hub_html)
        markdown = markdown.replace("<!-- HDC_READER_BOOKS -->", reader_hub_html)
        markdown = markdown.replace("<!-- HDC_ROUND3_SOURCE_EXPLORER -->",
            "[Source Explorer: editions, credits and reuse](source-explorer/index.md)" if round3_preview_enabled() else "")
    if page.file.src_uri == "tools/saved-shelf/index.md":
        markdown = markdown.replace("<!-- DHC_OFFLINE_SHELF -->",
            '[Open Offline Shelf](../offline-shelf/index.md){ target="_self" }' if offline_shelf_enabled() else "")
    if PRACTICE_PREVIEW and page.file.src_uri == "explore.md":
        markdown = markdown.replace("<!-- HDC_DISCOVERY_START -->", discovery_start(load()))
        markdown = markdown.replace("<!-- HDC_DISCOVERY_FILTERS -->", _discovery_filters)
        markdown = markdown.replace("<!-- HDC_DISCOVERY_PATHS -->", discovery_paths(load()))
    # Also apply to hand-written overrides of catalogue pages.
    sections = _section_navigation.get(url_of(page.file.src_uri))
    if sections:
        page.meta["abp_sections"] = sections
        page.meta["abp_prev"] = sections[0]["previous"]
        page.meta["abp_next"] = sections[0]["next"]
    # Retain reading-order neighbours on the official HTML overrides without
    # changing the canonical devotional-section navigation above.
    if page.file.src_uri in {"foreword.md", "about.md", "contribution.md", "disclaimer.md"}:
        i = next(i for i, p in enumerate(_pages) if p["src"] == page.file.src_uri)
        page.meta.setdefault("abp_prev", url_of(_pages[i - 1]["src"]))
        page.meta.setdefault("abp_next", url_of(_pages[i + 1]["src"]))
    return markdown


def round1_preview_enabled():
    return PRACTICE_PREVIEW and os.getenv("HDC_ROUND1_PREVIEW") == "1"


def offline_shelf_enabled():
    from hooks.reader_books import verse_index_enabled
    return PRACTICE_PREVIEW and verse_index_enabled()


def round2_first_line_enabled():
    from hooks.reader_books import additions_enabled
    return PRACTICE_PREVIEW and additions_enabled() and os.getenv("HDC_ROUND2_PREVIEW") == "1"

def round3_preview_enabled():
    return PRACTICE_PREVIEW and os.getenv("HDC_ROUND3_PREVIEW") == "1"


def online_darshan_preview_enabled(config):
    return round3_preview_enabled() and str(config.get("extra", {}).get("hdc_cinematic_review")) == "1"


def learning_paths_enabled():
    from hooks.reader_books import additions_enabled, verse_index_enabled
    return round1_preview_enabled() and additions_enabled() and verse_index_enabled() and os.getenv("HDC_LEARNING_PATHS_PREVIEW") == "1"


def on_files(files, config, **kw):
    global _discovery_filters
    contributions_enabled = config.get("extra", {}).get("contributions_enabled", False)
    withheld = {"sanctuary.md", "assets/pdfs/disclaimer.pdf"}  # Retired public assets.
    if not PRACTICE_PREVIEW:
        withheld.update({"sanctuary.md", "reader/index.md", "reader/companion/index.md", "journeys.md", "explore.md", "tools/index.md"})
        # These editorial pages are reached through the practice Tools hub and
        # link back to it or the Temple Directory. Keep the whole set together
        # so a default build neither exposes the pages nor emits dead links.
        withheld.update({
            "tools/temple-directory/index.md",
            "tools/festival-recipe-cards/index.md",
            "tools/seasonal-practice/index.md",
            "tools/seasonal-practice/region-calendar/index.md",
            "tools/temple-directory/virtual-visit/index.md",
            "javascripts/mahalasa-panorama.js",
            "assets/temple-panorama/mahalasa-still.webp",
            "assets/temple-panorama/mahalasa-sphere.webp",
            "tools/sacred-rivers-ghats/index.md",
            "tools/temple-soundscape/index.md",
            "assets/temple-audio/kerala-chenda-vis-m-excerpt.mp3",
        })
    if not learning_paths_enabled():
        withheld.update({"tools/learning-paths/index.md", "javascripts/hdc-learning-paths.js", "stylesheets/learning-paths.css"})
    if not online_darshan_preview_enabled(config):
        withheld.update({"tools/online-darshan/index.md", "site-updates/index.md"})
    if not round3_preview_enabled():
        withheld.update({"tools/install-help/index.md", "reader/source-explorer/index.md", "tools/rights-and-credits/index.md"})
    if not round1_preview_enabled():
        withheld.update({"javascripts/hdc-artwork-detail.js", "tools/panchang-learning/index.md"})
        withheld.update({"tools/todays-practice/index.md", "javascripts/hdc-practice-time.js", "tools/first-visit/index.md", "tools/my-devotional-routine/index.md", "javascripts/hdc-personal-routine.js", "tools/family-practice-cards/index.md", "tools/printable-puja-guides/index.md", "tools/weekly-devotion/index.md", "javascripts/hdc-weekly-devotion.js", "tools/prayer-journal/index.md", "javascripts/hdc-private-notes.js"})
        withheld.update({"tools/saved-shelf/index.md", "javascripts/hdc-saved-shelf.js", "javascripts/hdc-reader-backup.js"})
    if not offline_shelf_enabled():
        withheld.update({"tools/offline-shelf/index.md", "javascripts/hdc-offline-shelf.js"})
    if not round2_first_line_enabled():
        withheld.add("javascripts/reader-first-line.mjs")
    from hooks.reader_books import GITA_LOW_DATA_ASSET, recording_shelf_enabled, verse_index_enabled
    if not (PRACTICE_PREVIEW and recording_shelf_enabled()):
        withheld.add(GITA_LOW_DATA_ASSET)
    if not (PRACTICE_PREVIEW and os.getenv("HDC_ROUND2_PREVIEW") == "1"):
        withheld.add("javascripts/dhc-recent-finds.mjs")
        withheld.add("javascripts/single-verse-audio.js")
        withheld.update(f"assets/reader-audio/gita-verse/ch2-{n}.mp3" for n in (48, 49, 50))

    if not (round1_preview_enabled() and verse_index_enabled()):
        withheld.update({"reader/prayer-stories/index.md", "reader/sacred-symbols/index.md"})
        withheld.update({"reader/scripture-family-tree/index.md", "reader/reading-plans/index.md", "reader/compare-gita-editions/index.md", "reader/review/gita-2-47/index.md", "reader/editions/gita-chapter-1-english/index.md", "reader/editions/gita-chapter-2-english/index.md", "reader/editions/gita-chapter-3-english/index.md", "reader/editions/gita-chapter-4-english/index.md", "reader/editions/gita-chapter-5-english/index.md", "reader/editions/gita-chapter-6-english/index.md", "reader/editions/gita-chapter-7-english/index.md", "reader/editions/gita-chapter-8-english/index.md", "reader/editions/gita-chapter-9-english/index.md", "reader/editions/gita-chapter-10-english/index.md", "reader/editions/gita-chapter-11-english/index.md", "reader/editions/gita-chapter-12-english/index.md", "reader/editions/gita-chapter-13-english/index.md", "reader/editions/gita-chapter-14-english/index.md", "reader/editions/gita-chapter-15-english/index.md", "reader/editions/gita-chapter-16-english/index.md", "reader/editions/gita-chapter-17-english/index.md", "reader/editions/gita-chapter-18-english/index.md", "reader/editions/kena-english/index.md", "reader/editions/mundaka-english/index.md", "reader/editions/katha-english/index.md", "reader/editions/prashna-english/index.md", "reader/editions/taittiriya-english/index.md", "reader/editions/aitareya-english/index.md", "reader/editions/yoga-sutras-english/index.md", "reader/editions/devi-mahatmya-pargiter-1904-english/index.md", "reader/editions/narayana-paduka-english/index.md", "reader/editions/isha-english/index.md", "reader/editions/shvetashvatara-chapter-1-english/index.md", "reader/editions/shvetashvatara-chapters-2-3-english/index.md", "reader/editions/shvetashvatara-chapter-4-english/index.md", "reader/editions/shvetashvatara-chapter-5-english/index.md", "reader/editions/shvetashvatara-chapter-6-english/index.md", "javascripts/hdc-reading-plans.js"})
    if not contributions_enabled:
        withheld.update({"contribution.md", "assets/pdfs/contribution.pdf", "assets/images/contribution-phonepe-qr.png"})
    for file in list(files):
        if file.src_uri in withheld or (
            str(config.get("extra", {}).get("hdc_cinematic_review")) == "1"
            and (file.src_uri.startswith("development/")
                 or file.src_uri == "assets/images/ashish-bharani-portrait.png")
        ):
            files.remove(file)
    d = load()
    compact = works_index(d)
    compact_data = json.loads(compact)
    quick_revision = hashlib.sha256(compact.encode("utf-8")).hexdigest()[:16]
    legacy, legacy_shards = previous_edition(ROOT / "data" / "hdc-v15-legacy.json", d, section_anchors,
                                            work_anchors=PRACTICE_PREVIEW)
    reader_books = None
    regional_openings = []
    if round2_first_line_enabled():
        from hooks.reader_books import load_books
        from hooks.reader_first_line import regional_opening_indexes
        reader_books = load_books()
        regional_openings = regional_opening_indexes(reader_books)
    builders = {
        "index.md": lambda p: page_home(d, contributions_enabled),
        "foreword.md": lambda p: page_foreword(d),
        "disclaimer.md": lambda p: page_disclaimer(d),
        "legend.md": lambda p: page_legend(d),
        "rules.md": lambda p: page_rules(d),
        "library.md": lambda p: page_library(d),
        "vrat-katha-parayan.md": lambda p: page_vrat_katha_parayan(d),
        "master-index.md": lambda p: page_master(d),
        "find.md": lambda p: page_find(d, compact_data, quick_revision, regional_openings),
        "ask-library.md": lambda p: page_ask_library(d),
        "a-z.md": lambda p: page_az(d),
        "japa-counter.md": lambda p: page_japa(d),
        "favourites.md": lambda p: page_favourites(d),
        "panchang.md": lambda p: page_panchang(d),
        "hindu-calendar.md": lambda p: page_hindu_calendar(d),
        "date-converter.md": lambda p: page_date_converter(d),
    }
    for i, p in enumerate(_pages):
        src = p["src"]
        if files.get_file_from_path(src):
            continue  # a hand-written page overrides the generated one
        if "group" in p:
            body = page_group(p["cat"], p["group"], p["part"])
        elif "cat" in p:
            body = page_category(p["cat"])
        else:
            body = builders[src](p)
        page_url = url_of(src)
        if page_url in legacy:
            body += "\n\n" + historical_html(page_url, legacy.pop(page_url), rel)
        meta = {
            "title": p["title"],
            "abp_prev": url_of(_pages[i - 1]["src"]) if i > 0 else None,
            "abp_next": url_of(_pages[i + 1]["src"]) if i + 1 < len(_pages) else None,
        }
        if "cat" in p:
            meta["abp_color"] = p["cat"]["color"]
            meta["abp_color_ink"] = cat_ink(p["cat"]["color"])
            meta["abp_category"] = f'{p["cat"]["num"]}. {title_case(p["cat"]["title"])}'
            meta["abp_category_url"] = url_of(f'{p["cat"]["dir"]}/index.md')
        if "group" in p or src == "index.md":
            meta["hide"] = ["navigation", "toc"]
        elif src != "disclaimer.md":
            meta["hide"] = ["toc"]
        # Presentation only: exact canonical names, never infer an avatar or
        # conflate a regional tradition with one of the supplied portraits.
        portraits = {"GANESHA": "ganesha", "SHIVA / MAHESH": "shiva",
                     "VISHNU": "vishnu", "KRISHNA": "krishna", "DURGA": "durga",
                     "SARASWATI": "saraswati", "NAVAGRAHA": "navagraha"}
        category_num = p.get("cat", {}).get("num")
        if category_num:
            meta["abp_symbol"] = next((symbol for symbol, numbers in (
                ("manuscript", {5, 10, 11, 20, 27}),
                ("temple", {4, 16, 24, 31, 39, 40}),
                ("lamp", {7, 8, 19, 29, 30, 36, 37, 38, 42}),
                ("sun", {26, 28, 35}), ("journey", {9, 41}),
                ("music", {14, 15}),
            ) if category_num in numbers), "lotus")
        if p.get("cat", {}).get("num") == 1 and "group" in p:
            approved = approved_portrait(p["group"]["name"])
            portrait = portraits.get(p["group"]["name"])
            profile = category_profile(p["group"]["url"]) if round1_preview_enabled() else None
            if profile:
                asset = f'assets/images/deity-gallery/{category_profile_asset(profile)}'
                meta["abp_portrait"] = f"{asset}-640.webp"
                meta["abp_portrait_large"] = f"{asset}-1254.webp"
                meta["abp_portrait_name"] = profile["title"]
            elif approved:
                meta["abp_portrait"] = f"assets/images/deities/{approved[0]}-640.webp"
                meta["abp_portrait_large"] = f"assets/images/deities/{approved[0]}-1254.webp"
                meta["abp_portrait_name"] = approved[1]
            elif portrait:
                meta["abp_portrait"] = "assets/images/royal-home/" + portrait + ".webp"
                meta["abp_portrait_name"] = title_case(p["group"]["name"])
        meta = {k: v for k, v in meta.items() if v is not None}
        files.append(File.generated(config, src, content=front_matter(**meta) + body))

    # Complete on-demand form directories are plain static navigation, not
    # a second search index or duplicate catalogue content.
    for src, title, body in form_directory_pages(d, section_anchors, titlebar, title_case):
        if files.get_file_from_path(src):
            raise ValueError(f"form directory collides with a manual page: {src}")
        files.append(File.generated(config, src, content=front_matter(
            title=title, hide=["navigation", "toc"], search={"exclude": True}, robots="noindex,follow"
        ) + body))

    for page_url, previous in legacy.items():
        src = page_url.rstrip("/") + ".md"
        if files.get_file_from_path(src):
            raise ValueError(f"historical route collides with a manual page: {src}")
        title = previous["title"]
        body = titlebar(title, "Previous edition", "abp-titlebar--cat")
        body += historical_html(page_url, previous, rel)
        files.append(File.generated(config, src, content=front_matter(
            title=title, hide=["navigation", "toc"], search={"exclude": True}, robots="noindex,follow"
        ) + body))
    for shard, values in sorted(legacy_shards.items()):
        files.append(File.generated(config, f"assets/legacy-work-refs/{shard}.json",
                                    content=json.dumps(values, ensure_ascii=False, separators=(",", ":"))))

    if round1_preview_enabled():
        from hooks.devotional_artwork import pages as artwork_pages
        for src, title, body in artwork_pages():
            files.append(File.generated(config, src, content=front_matter(title=title) + body))

    if PRACTICE_PREVIEW:
        from hooks.reader_books import DATA as reader_data, addition_assets, generated_pages, load_books, verse_index_enabled, verse_index_page
        from hooks.reader_translations import collect
        if reader_books is None:
            reader_books = load_books()
        if round1_preview_enabled():
            from hooks.reader_books import saved_passage_index
            files.append(File.generated(config, "assets/saved-passages.json", content=json.dumps(
                saved_passage_index(reader_books), ensure_ascii=False, separators=(",", ":"))))
        from hooks.reader_books import recording_shelf
        if recording_shelf_enabled():
            files.append(File.generated(config, "tools/recording-shelf/index.md", content=front_matter(
                title="Licensed Recording Shelf", hide=["navigation", "toc"], search={"exclude": True}, robots="noindex,follow"
            ) + "\n" + recording_shelf()))
        if round2_first_line_enabled():
            from hooks.reader_first_line import first_line_index
            files.append(File.generated(config, "assets/reader-first-lines.json", content=json.dumps(
                first_line_index(reader_books), ensure_ascii=False, separators=(",", ":"))))
            for shard in regional_openings:
                files.append(File.generated(config, shard["path"], content=shard["body"]))
        if verse_index_enabled():
            from hooks.reader_books import offline_gita_chapters
            for chapter, payload in offline_gita_chapters().items():
                files.append(File.generated(config, f"assets/reader-offline/bhagavad-gita-chapter-{chapter}.txt", content=payload))
            files.append(File.generated(config, "reader/verse-index/index.md", content=front_matter(
                title="Verse index", hide=["navigation", "toc"], search={"exclude": True}
            ) + "\n" + verse_index_page(reader_books)))
        reader_translation_index, reader_translation_assets = collect(reader_books)
        files.append(File.generated(config, "assets/reader-translations/index.json",
                                    content=json.dumps(reader_translation_index, ensure_ascii=False, separators=(",", ":"))))
        for target, value in sorted(reader_translation_assets.items()):
            files.append(File.generated(config, target, content=value))
        for src, title, body in generated_pages(books=reader_books, assets=reader_translation_assets):
            # Original books load on demand. Keep their full text out of the
            # first-install Material index; the chapter hub stays searchable,
            # and each reading page retains its original-text search control.
            files.append(File.generated(config, src, content=front_matter(title=title, hide=["toc"], search={"exclude": True}) + body))
        from hooks.reader_study import PAGE as study_page, TITLE as study_title, page as study_body
        # Explicit owner-approved public study edition. This is separate from
        # reviewed translation packs, the search index and the installation shell.
        files.append(File.generated(config, study_page + "index.md", content=front_matter(
            title=study_title, hide=["toc"], search={"exclude": True}, robots="noindex,follow"
        ) + "\n" + study_body()))
        for source in [*sorted(reader_data.iterdir()), *addition_assets()]:
            if source.is_file() and source.suffix in {".json", ".txt"}:
                files.append(File.generated(config, "assets/reader-books/" + source.name, content=source.read_bytes()))

    files.append(File.generated(config, "assets/works-index.json", content=compact))
    for shard, value in build_shards(compact_data):
        files.append(File.generated(config, f"assets/exact-find/{quick_revision}/{shard}.json", content=value))
    _discovery_filters = discovery_filters(compact_data) if PRACTICE_PREVIEW else ""
    search = build_search(d, compact_data, ROOT / "data" / "search-registry.json")
    graph = search.pop("edges")
    for name, value in (("universal-search.json", search), ("universal-search-lite.json", lite_search_transport(search)), ("identity-graph.json", graph)):
        files.append(File.generated(config, "assets/" + name, content=json.dumps(value, ensure_ascii=False, separators=(",", ":"))))
    if not files.get_file_from_path("offline.md"):
        offline_meta = {"title": "You are offline", "hide": ["navigation", "toc"]}
        files.append(File.generated(config, "offline.md", content=front_matter(**offline_meta)
                                    + page_offline(d, urlsplit(config["site_url"]).path)))
    return files


# --------------------------------------------------------------------------- PWA shell


def on_page_content(html, page, config, **kw):
    if PRACTICE_PREVIEW and round1_preview_enabled():
        from hooks.reader_books import additions_enabled
        if additions_enabled():
            from hooks.campus_related import insert
            return insert(html, url_of(page.file.src_uri))
    return html


def on_post_page(output, **kw):
    from hooks.route_features import rewrite as route_features
    output = route_features(output)
    if MATERIAL_SEARCH_VARIANT is None:
        return output
    output = material_search_loading.rewrite_page(output, MATERIAL_SEARCH_VARIANT[0])
    if (os.environ.get("HDC_LAZY_MATERIAL_SEARCH") == "1"
            and getattr(kw.get("page"), "url", None) == "find/"
            and round1_preview_enabled() and offline_shelf_enabled()
            and str(kw.get("config", {}).get("extra", {}).get("hdc_cinematic_review")) == "1"):
        output = material_search_loading.preload_find_startup(output)
    return output


def on_post_build(config, **kw):
    """Publish a versioned shell; preview adds bounded Material search helpers."""
    site = Path(config["site_dir"])
    if MATERIAL_SEARCH_VARIANT is not None:
        material_search_loading.publish(
            site, MATERIAL_SEARCH_VARIANT, lazy=os.environ.get("HDC_LAZY_MATERIAL_SEARCH") == "1")
        # Material's generated 404 is a theme template, not an MkDocs Page;
        # its native search must use the same input-aware profile as pages.
        not_found = site / "404.html"
        if not_found.is_file():
            raw = not_found.read_text(encoding="utf-8")
            updated = material_search_loading.rewrite_page(raw, MATERIAL_SEARCH_VARIANT[0])
            if updated != raw:
                not_found.write_text(updated, encoding="utf-8")
    # Fresh-account preparation is an explicit independent release gate.
    # The default must retain the original production project and legacy URLs.
    account_bundles = {}
    fresh_account_gate = os.environ.get("HDC_FRESH_FIREBASE_ACCOUNT", "0")
    if fresh_account_gate not in {"0", "1"}:
        raise ValueError("Invalid fresh account release gate")
    if fresh_account_gate == "1":
        if not PRACTICE_PREVIEW or os.environ.get("HDC_LAZY_MATERIAL_SEARCH") != "1":
            raise ValueError("Fresh account preparation requires the reviewed release layout")
        from scripts.firebase_fresh_account_bundle import publish as publish_fresh_account
        account_bundles = publish_fresh_account(site, str(config["site_url"]))
    if LIVING_FESTIVAL_RELEASE:
        policy_path = site / "assets" / "festivals" / "living-policy.json"
        policy = json.loads(policy_path.read_text(encoding="utf-8"))
        if policy.get("schema") != 1:
            raise ValueError("Living Festival release policy schema mismatch")
        if policy.get("releaseEnabled") is not True:
            raise ValueError("Release build requested without a reviewed festival policy")
        policy.update(enabled=True, previewEnabled=False, note="Public reviewed festival schedules; design previews are disabled.")
        policy.pop("releaseEnabled")
        policy_path.write_text(json.dumps(policy, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    # Preserve previous icon URLs as backups, not active install choices.
    from scripts.pwa_icon import publish_backed_shrine, publish_maskable, publish_shrine_maskable
    publish_maskable(site)
    publish_shrine_maskable(site)
    publish_backed_shrine(site)
    bundle = None
    practice_graph = {}
    if PRACTICE_PREVIEW:
        from scripts.stylesheet_bundle import publish_bundle
        bundle = publish_bundle(site, urlsplit(config['site_url']).path)
        from scripts.practice_release import publish as publish_practice_graph
        practice_graph = publish_practice_graph(site)
    tpl = (ROOT / "hooks" / "sw.template.js").read_text(encoding="utf-8")
    shell = [
        "", "offline/", "favourites/", "manifest.webmanifest", "stylesheets/abp.css", "stylesheets/feedback.css", "stylesheets/project-info.css", "stylesheets/search.css",
        "stylesheets/navigation.css", "stylesheets/royal-home.css", "stylesheets/sacred-site.css", "stylesheets/deity-art.css",
        "stylesheets/hdc-reader-catalogue.css",
        "stylesheets/hdc-header.css",
        "assets/i18n.json", "assets/images/logo.svg", "assets/images/icon-192.png", "assets/images/icon-512.png",
        "assets/images/icon-maskable-512.png", "assets/images/apple-touch-icon.png",
    ]
    shell.extend(f"assets/images/hdc-brand/{name}" for name in (
        "header-emblem.webp", "header-sunset.webp", "mobile-emblem-light.webp", "mobile-emblem-dark.webp", "emblem.webp", "favicon-32.png", "favicon-48.png",
        "navigation-corner-light.webp", "navigation-corner-dark.webp", "navigation-lotus-clear.webp",
        "navigation-corner-light-right.webp", "navigation-corner-dark-right.webp",
        "icon-192.png", "icon-512.png", "icon-maskable-512.png", "icon-maskable-512-v2.png", "apple-touch-icon.png",
        # Keep browser/fallback and any-purpose app icons in the existing shell.
        # Maskable variants are versioned and fetched on demand by install clients.
        "pwa-sapphire-192-31adb186-v2.png", "pwa-sapphire-512-31adb186-v2.png",
        "favicon-sapphire-48-31adb186-v2.png", "apple-touch-sapphire-180-31adb186-v2.png",
        # Same approved emblem, lossless derivatives for cold guest navigation.
        "header-living-light-128-77fbaeefa5654685.webp", "header-living-light-256-cb9931cfb9037f4d.webp",
    ))
    if PRACTICE_PREVIEW:
        shell.extend([bundle, "assets/stylesheet-bundle.json"])
        # Public route metadata only. Loaded on demand; never duplicate work favourites.
        shortcut_registry = {"schema": 1, "sections": [{"path": url_of(p["src"]), "title": p["title"]} for p in _pages if "cat" in p]}
        (site / "assets" / "section-shortcuts.json").write_text(json.dumps(shortcut_registry, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        shell.extend(["stylesheets/practice.css", "reader/", "journeys/", "explore/", "japa-counter/"])
        if offline_shelf_enabled():
            # Shelf links use document navigation so the existing worker can open this shell entry offline.
            shell.append("tools/offline-shelf/")
        shell.append("stylesheets/living-festivals.css" if LIVING_FESTIVAL_PREVIEW else "stylesheets/festivals.css")
        # Keep Material text search and instant navigation available for the
        # offline shell, even if the first search happens after going offline;
        # the larger universal-search payload pair remains on demand.
        shell.extend(["sitemap.xml", "assets/i18n.json", "search/search_index.json"])
        shell.extend(path.relative_to(site).as_posix() for path in sorted((site / "assets" / "javascripts" / "workers").glob("search.*.min.js")))
        shell.extend(["assets/images/deities/ganesha-640.webp", "assets/images/deities/shiva-640.webp"])
        shell.extend(path.relative_to(site).as_posix() for path in sorted((site / "assets" / "festivals").glob("*")) if path.is_file() and path.name.startswith(("living-", "puja-muhurta")) == LIVING_FESTIVAL_PREVIEW)
    shell.extend(f"javascripts/{path.name}" for path in sorted((site / "javascripts").glob("*.js"))
                 if (PRACTICE_PREVIEW or path.name not in {"abp-local-state.js", "abp-practice.js", "abp-practice-loader.js", "abp-festivals.js", "abp-journeys.js", "abp-discovery.js", "abp-sharing.js", "abp-section-shortcuts.js", "abp-japa-history.js"}) and (LIVING_FESTIVAL_PREVIEW or path.name != "abp-living-festivals.js")
                 and (not LIVING_FESTIVAL_PREVIEW or path.name != "abp-festivals.js")
                 and path.name != "hdc-learning-paths.js")
    shell.extend(practice_graph)
    shell.extend(f"javascripts/{path.name}" for path in sorted((site / "javascripts").glob("search-*.mjs")))
    # Generate the bounded UI-only retry graph before hashing/precaching.
    from scripts.panchang_retry_graph import publish as publish_panchang_retry_graph
    publish_panchang_retry_graph(site)
    shell.extend(path.relative_to(site).as_posix() for path in sorted((site / "assets" / "panchang").glob("*.mjs")))
    shell.append("assets/panchang/location-search.json")
    shell.extend(path.relative_to(site).as_posix() for pattern in (
        "assets/stylesheets/main.*.min.css", "assets/stylesheets/palette.*.min.css",
        "assets/javascripts/bundle.*.min.js",
    ) for path in sorted(site.glob(pattern)))
    # The eager variant replaces the native URL in every generated page. Cache
    # only that active bundle to avoid expanding the base offline shell; the
    # original Material file remains available for old addresses. The released
    # lazy profile retains its existing precache inventory unchanged.
    if MATERIAL_SEARCH_VARIANT and os.environ.get("HDC_LAZY_MATERIAL_SEARCH") != "1":
        shell = [path for path in shell if path != material_search_loading.UPSTREAM]
    shell = [path for path in dict.fromkeys(shell) if path == "" or (site / path).exists()]
    if account_bundles and (not all(path in shell for path in account_bundles) or not all(
        "javascripts/" + name in shell for name in ("abp-firebase-config.js", "abp-firebase.js", "abp-favourites.js", "abp-auth.js")
    )):
        raise ValueError("Fresh and legacy account paths must coexist in the same shell")
    reader_book_ids = []
    if PRACTICE_PREVIEW:
        from hooks.reader_books import load_books
        reader_book_ids = sorted(book["id"] for book in load_books())
    reader_cache_routes = json.dumps(reader_book_ids, separators=(",", ":"))
    signature = hashlib.sha256()
    signature.update(tpl.encode())
    signature.update(reader_cache_routes.encode())
    signature.update(json.dumps(account_bundles, sort_keys=True, separators=(",", ":")).encode())
    # Optional language packs and section metadata are versioned, not globally precached.
    for target in sorted((site / "assets" / "translations").glob("*.json")):
        signature.update(target.relative_to(site).as_posix().encode())
        signature.update(target.read_bytes())
    if PRACTICE_PREVIEW:
        # Books are on demand, not part of the first-install shell. Their
        # provenance/content still advances the worker version when edited.
        for target in sorted((site / "assets" / "reader-books").glob("*")):
            signature.update(target.name.encode())
            signature.update(target.read_bytes())
        # Reviewed parallel translations are never precached at installation;
        # their hashes invalidate old cached language/book combinations.
        for target in sorted((site / "assets" / "reader-translations").rglob("*.json")):
            signature.update(target.relative_to(site).as_posix().encode())
            signature.update(target.read_bytes())
    for name in ("works-index.json", "universal-search.json", "universal-search-lite.json", *(("section-shortcuts.json",) if PRACTICE_PREVIEW else ())):
        signature.update((site / "assets" / name).read_bytes())
    for target in sorted((site / "assets" / "legacy-work-refs").glob("*.json")):
        signature.update(target.read_bytes())
    # The large ephemeris assets affect the cache version but are never
    # precached on the homepage. A changed JS/WASM pair invalidates old caches.
    for target in sorted((site / "assets" / "ephemeris").rglob("*")):
        if target.is_file():
            signature.update(target.relative_to(site).as_posix().encode())
            signature.update(target.read_bytes())
    ephemeris_css = site / "stylesheets" / "ephemeris.css"
    if ephemeris_css.exists():
        signature.update(ephemeris_css.read_bytes())
    for path in shell:
        if "?" in path:
            signature.update(path.encode())
        target = site / (urlsplit(path).path or "index.html")
        if target.is_dir():
            target = target / "index.html"
        if target.is_file():
            signature.update(target.read_bytes())
    version = signature.hexdigest()[:12]
    from scripts.reader_release import stamp as stamp_reader_release
    stamp_reader_release(site, version)
    worker = tpl.replace("__UDHC_VERSION__", version)
    worker = worker.replace("__UDHC_SHELL__", json.dumps(shell, separators=(",", ":")))
    worker = worker.replace("__UDHC_READER_BOOKS__", reader_cache_routes)
    worker = worker.replace("__HDC_PRACTICE_GRAPH__", json.dumps(practice_graph, separators=(",", ":")))
    worker = worker.replace("__HDC_ACCOUNT_BUNDLES__", json.dumps(account_bundles, separators=(",", ":")))
    (site / "sw.js").write_text(worker, encoding="utf-8")
