"""A bounded text index of original-script opening lines, derived from hosted editions."""
import re
import base64
import hashlib
import json
import unicodedata
from html import escape
from pathlib import Path

from hooks.reader_books import pages

SCOPES = {"bhagavad-gita": "Bhagavad Gita", "hanuman-chalisa": "Hanuman Chalisa"}
SPEAKER = re.compile(r"(?:अर्जुन|सञ्जय|संजय|धृतराष्ट्र|श्रीभगवान्?)\s+उवाच[।॥\s]*\Z")


def first_line_index(books):
    records = []
    found = set()
    for book in books:
        slug = book["id"]
        if slug not in SCOPES:
            continue
        found.add(slug)
        for page in pages(book):
            route = page["path"].removeprefix("reader/")
            if not re.fullmatch(rf"{slug}/chapter-[1-9][0-9]*/(?:part-[1-9][0-9]*/)?", route):
                raise ValueError(f"Invalid verse route: {route}")
            for passage in page["passages"]:
                lines = (line.strip() for line in passage["text"].splitlines())
                line = next((line for line in lines if line and not SPEAKER.fullmatch(line)), None)
                pid = passage["id"]
                if not line or not re.fullmatch(r"[a-z0-9-]+", pid):
                    raise ValueError(f"Invalid verse opening: {pid}")
                records.append([slug, route, pid, passage["label"], line])
    if found != SCOPES.keys() or not records or len({record[2] for record in records}) != len(records):
        raise ValueError("First-line index requires both complete hosted editions with distinct IDs")
    return {"schema": 1, "openings": records}


# Editions whose original script has been inspected. Each selection is a
# bounded source-derived index, not a translation or guessed transcription.
REGIONAL = {
    "tiruppavai": ("Tamil", "ta", 0x0B80, 0x0BFF, False),
    "gunamala": ("Assamese", "as", 0x0980, 0x09FF, False),
    "adhyatma-ramayanam-kilippattu": ("Malayalam", "ml", 0x0D00, 0x0D7F, True),
    "manache-shlok": ("Marathi", "mr", 0x0900, 0x097F, False),
}
REGIONAL_MAX_BYTES = 167 * 1024  # no shard larger than the existing 2-book index


def regional_key(text):
    """NFC only; never remove marks or meaningful joiners."""
    return " ".join("".join(c if unicodedata.category(c)[0] in "LM" or c in "\u200c\u200d" else " "
                            for c in unicodedata.normalize("NFC", text)).split())


def regional_opening(text, low, high):
    first = next((line.strip() for line in text.splitlines() if line.strip()), "")
    # Preserve a complete literal prefix of the first source line. A long,
    # unbroken string is not split into fake words.
    if len(first) > 160:
        end = first.rfind(" ", 0, 161)
        if end < 1:
            return None
        first = first[:end].rstrip()
    key = regional_key(first)
    if len(key.split()) < 2 or not all(low <= ord(c) <= high or c in " \u200c\u200d" for c in key):
        return None
    return first


def regional_opening_indexes(books):
    """Return content-addressed shards and exact matching Find selections."""
    found = {}
    for book in books:
        slug = book["id"]
        if slug not in REGIONAL:
            continue
        language, lang, lo, hi, split = REGIONAL[slug]
        if slug in found or book["language"] != lang:
            raise ValueError(f"Unexpected original-script edition: {slug}")
        edition = book.get("edition", {})
        credits = {name: edition.get(name) for name in ("credit", "sourceUrl", "license", "licenseUrl", "sourceSha256", "sha256")}
        if (not all(isinstance(value, str) and value for value in credits.values())
                or credits["license"] != "CC BY-SA 4.0"
                or credits["licenseUrl"] != "https://creativecommons.org/licenses/by-sa/4.0/"
                or not re.fullmatch(r"https://(?:ta|mr|as|ml)\.wikisource\.org/.+", credits["sourceUrl"])
                or not all(re.fullmatch(r"[a-f0-9]{64}", credits[name]) for name in ("sourceSha256", "sha256"))):
            raise ValueError(f"Missing exact regional opening attribution: {slug}")
        found[slug] = []
        grouped = {}
        seen = set()
        total = 0
        for page in pages(book):
            route = page["path"].removeprefix("reader/")
            if not re.fullmatch(rf"{slug}/chapter-[1-9][0-9]*/(?:part-[1-9][0-9]*/)?", route):
                raise ValueError(f"Invalid regional passage route: {route}")
            group = page["chapter"]["number"] if split else 0
            row = grouped.setdefault(group, {"title": page["chapter"]["title"] if split else "Whole edition", "total": 0, "openings": []})
            for passage in page["passages"]:
                pid = passage["id"]
                total += 1
                row["total"] += 1
                if pid in seen or not re.fullmatch(r"[a-z0-9-]+", pid):
                    raise ValueError(f"Invalid regional passage identity: {pid}")
                seen.add(pid)
                opening = regional_opening(passage["text"], lo, hi)
                if opening:
                    row["openings"].append([slug, route, pid, passage["label"], opening])
        if not total or total != len(seen):
            raise ValueError(f"Incomplete regional reading edition: {slug}")
        for number, row in grouped.items():
            if not row["openings"]:
                raise ValueError(f"No usable regional opening in {slug}/{number}")
            data = {"schema": 2, "book": slug, "language": lang, "range": number, "total": row["total"],
                    "openings": row["openings"], "edition": credits, "changes": "Verbatim opening-line excerpts, selected and bounded to complete words; no translation."}
            raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            if len(raw) > REGIONAL_MAX_BYTES:
                raise ValueError(f"Regional opening shard exceeds existing size envelope: {slug}/{number}")
            digest = hashlib.sha256(raw).digest()
            path = f"assets/reader-openings/{slug}-{number}-{digest.hex()}.json"
            found[slug].append({"path": path, "body": raw, "integrity": "sha256-" + base64.b64encode(digest).decode("ascii"),
                                "title": book["title"], "language": language, "lang": lang, "range": number,
                                "range_title": row["title"], "indexed": len(data["openings"]), "total": row["total"], "slug": slug})
    if found.keys() != REGIONAL.keys():
        raise ValueError("Regional opening lookup requires all four exact hosted editions")
    return [shard for slug in REGIONAL for shard in found[slug]]


def first_line_markup(regional=()):
    options = ['<option value="classic">Bhagavad Gita and Hanuman Chalisa · Devanagari</option>']
    book_links = {}
    for row in regional:
        label = f'{row["title"]} · {row["range_title"]} · {row["language"]} ({row["indexed"]}/{row["total"]})'
        opts = {"value": row["path"], "data-integrity": row["integrity"], "data-book": row["slug"],
                "data-lang": row["lang"], "data-language": row["language"], "data-range": str(row["range"]),
                "data-indexed": str(row["indexed"]), "data-total": str(row["total"]), "data-title": row["title"]}
        options.append("<option " + " ".join(f'{k}="{escape(v, quote=True)}"' for k, v in opts.items()) + ">" + escape(label) + "</option>")
        book_links[row["slug"]] = row["title"]
    # Source-linked no-script fallback remains independent of the search.
    fallback = "".join(f'<li><a href="../reader/{escape(slug, quote=True)}/">{escape(title)}</a></li>' for slug, title in book_links.items())
    report = ''
    if regional:
        total = sum(row["total"] for row in regional)
        indexed = sum(row["indexed"] for row in regional)
        report = f'<p>Four regional editions: {indexed:,} of {total:,} reading-unit openings indexed; {total-indexed:,} short or unsupported openings are not indexed. These are opening lines, not every verse within a reading unit.</p>'
    module = (Path(__file__).resolve().parent.parent / "docs/javascripts/reader-first-line.mjs").read_bytes()
    module_hash = hashlib.sha256(module).digest()
    module_tag = ('<script type="module" src="../javascripts/reader-first-line.mjs?v=' + module_hash.hex()
                  + '" integrity="sha256-' + base64.b64encode(module_hash).decode("ascii") + '"></script>')
    return (
        '<details class="abp-search-assist" id="reader-first-line" markdown="0">'
        '<summary>Find a verse by its first line</summary>'
        '<p id="reader-first-line-scope">Search the original opening words of a verse, poem, source block or reading unit. '
        'Choose the edition and, for the Malayalam Ramayana, a kāṇḍam. This does not search the full text, translations or other books.</p>'
        + report +
        '<form hidden data-first-line-form aria-label="Search verse openings">'
        '<label for="reader-first-line-book">Edition or reading range</label>'
        '<select id="reader-first-line-book" data-first-line-book aria-describedby="reader-first-line-scope">'
        + "".join(options) + '</select>'
        '<label for="reader-first-line-query">First words of the verse or reading unit</label>'
        '<input type="search" id="reader-first-line-query" dir="auto" maxlength="180" autocomplete="off" '
        'aria-describedby="reader-first-line-scope" required>'
        '<p data-first-line-script>Enter at least two words in Devanagari.</p>'
        '<div class="abp-search-assist__actions"><button class="abp-btn" type="submit">Find verse</button></div>'
        '</form><p role="status" data-first-line-status></p><ol data-first-line-results hidden></ol><p data-first-line-credit hidden></p>'
        '<p><a href="../reader/">Browse Sacred Reader</a></p>'
        + (f'<ul>{fallback}</ul>' if fallback else '')
        + module_tag + '</details>\n'
    )
