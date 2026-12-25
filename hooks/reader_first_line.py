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
SANSKRIT = {
    "kaivalya-upanishad": ("Sanskrit (Devanagari)", "sa", 0x0900, 0x097F, False),
    "narayana-upanishad": ("Sanskrit (Devanagari)", "sa", 0x0900, 0x097F, False),
    "shvetashvatara-upanishad": ("Sanskrit (Devanagari)", "sa", 0x0900, 0x097F, False),
    "aitareya-upanishad": ("Sanskrit (Devanagari)", "sa", 0x0900, 0x097F, False),
    "isha-upanishad": ("Sanskrit (Devanagari)", "sa", 0x0900, 0x097F, False),
    "kena-upanishad": ("Sanskrit (Devanagari)", "sa", 0x0900, 0x097F, False),
    "mundaka-upanishad": ("Sanskrit (Devanagari)", "sa", 0x0900, 0x097F, False),
}
SANSKRIT_REUSE = {
    "kaivalya-upanishad": ("Public domain (historical Sanskrit text)", "https://creativecommons.org/publicdomain/mark/1.0/", "https://archive.org/download/wg206/WG206-1925-TheSaivaUpanishads_text.pdf"),
    "narayana-upanishad": ("CC0 1.0 Universal", "https://creativecommons.org/publicdomain/zero/1.0/", "https://ambuda.org/texts/narayanatharvashiraupanishat/"),
    "shvetashvatara-upanishad": ("CC0 1.0 Universal", "https://creativecommons.org/publicdomain/zero/1.0/", "https://archive.org/details/ishaetc108upanishadsnirnaysagar_202001"),
    "aitareya-upanishad": ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/", "https://sa.wikisource.org/wiki/Special:PermanentLink/230282"),
    "isha-upanishad": ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/", "https://sa.wikisource.org/wiki/Special:PermanentLink/37761"),
    "kena-upanishad": ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/", "https://sa.wikisource.org/wiki/Special:PermanentLink/407400"),
    "mundaka-upanishad": ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/", "https://sa.wikisource.org/wiki/Special:PermanentLink/415828"),
}
# The three source IAST editions remain Roman-script source witnesses.
# No generated transliteration or accent folding.
ROMAN = {
    "katha-upanishad": ("Sanskrit (source IAST)", "sa-Latn", None, None, False),
    "prashna-upanishad": ("Sanskrit (source IAST)", "sa-Latn", None, None, False),
    "taittiriya-upanishad": ("Sanskrit (source IAST)", "sa-Latn", None, None, False),
}
ROMAN_REUSE = {
    "katha-upanishad": ("CC BY-NC-SA 4.0", "https://creativecommons.org/licenses/by-nc-sa/4.0/", "https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_kathopaniSad.xml"),
    "prashna-upanishad": ("CC BY-NC-SA 4.0", "https://creativecommons.org/licenses/by-nc-sa/4.0/", "https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_praznopaniSad-comm.xml"),
    "taittiriya-upanishad": ("CC BY-NC-SA 4.0", "https://creativecommons.org/licenses/by-nc-sa/4.0/", "https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_taittirIyopaniSad-zaMkarabhASya.xml"),
}
ROMAN_WORDS = re.compile(r"[A-Za-zāīūṛṝḷḹṅñṭḍṇśṣṃḥṁĀĪŪṚṜḶḸṄÑṬḌṆŚṢṂḤṀ]+(?: [A-Za-zāīūṛṝḷḹṅñṭḍṇśṣṃḥṁĀĪŪṚṜḶḸṄÑṬḌṆŚṢṂḤṀ]+)+\Z")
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
    if low is None and not ROMAN_WORDS.fullmatch(key):
        return None
    if low is not None and (len(key.split()) < 2 or not all(low <= ord(c) <= high or c in " \u200c\u200d" for c in key)):
        return None
    return first


def regional_opening_indexes(books):
    """Return content-addressed shards and exact matching Find selections."""
    found = {}
    scopes = {**REGIONAL, **SANSKRIT, **ROMAN}
    for book in books:
        slug = book["id"]
        if slug not in scopes:
            continue
        language, lang, lo, hi, split = scopes[slug]
        if slug in found or book["language"] != lang:
            raise ValueError(f"Unexpected original-script edition: {slug}")
        edition = book.get("edition", {})
        credits = {name: edition.get(name) for name in ("credit", "sourceUrl", "license", "licenseUrl", "sourceSha256", "sha256")}
        reuse_terms = {**SANSKRIT_REUSE, **ROMAN_REUSE}
        reuse = ((credits["license"], credits["licenseUrl"], credits["sourceUrl"]) == reuse_terms[slug]
                 if slug in reuse_terms else
                 credits["license"] == "CC BY-SA 4.0"
                 and credits["licenseUrl"] == "https://creativecommons.org/licenses/by-sa/4.0/"
                 and isinstance(credits["sourceUrl"], str)
                 and re.fullmatch(r"https://(?:ta|mr|as|ml)\.wikisource\.org/.+", credits["sourceUrl"]))
        if (not all(isinstance(value, str) and value for value in credits.values())
                or not reuse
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
    if not REGIONAL.keys() <= found.keys() or (found.keys() & SANSKRIT.keys() and not SANSKRIT.keys() <= found.keys()) or (found.keys() & ROMAN.keys() and not ROMAN.keys() <= found.keys()):
        raise ValueError("Opening lookup requires complete enabled edition groups")
    return [shard for slug in scopes if slug in found for shard in found[slug]]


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
        total = sum(row["total"] for row in regional if row["slug"] in REGIONAL)
        indexed = sum(row["indexed"] for row in regional if row["slug"] in REGIONAL)
        report = f'<p>Four regional editions: {indexed:,} of {total:,} reading-unit openings indexed; {total-indexed:,} short or unsupported openings are not indexed. These are opening lines, not every verse within a reading unit.</p>'
        sanskrit = [row for row in regional if row["slug"] in SANSKRIT]
        if sanskrit:
            stotal = sum(row["total"] for row in sanskrit)
            sindex = sum(row["indexed"] for row in sanskrit)
            report += f'<p>Seven Sanskrit Upanishads: {sindex:,} of {stotal:,} reading-unit openings indexed; {stotal-sindex:,} short or unsupported openings are not indexed.</p>'
        roman = [row for row in regional if row["slug"] in ROMAN]
        if roman:
            rtotal = sum(row["total"] for row in roman)
            rindex = sum(row["indexed"] for row in roman)
            report += f'<p>Three source IAST Upanishads: {rindex:,} of {rtotal:,} reading-unit openings indexed; {rtotal-rindex:,} short or unsupported openings are not indexed. Search the source spelling and diacritics, not a newly generated transliteration.</p>'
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
