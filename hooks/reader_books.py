"""Preview-only static original-language book pages; reuse existing Reader state/UI."""
from __future__ import annotations

import hashlib
import html
import json
import os
import re
import posixpath
from pathlib import Path
from functools import cache
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "reader-books"
ADDITIONS = ROOT / "data" / "reader-additions"
HISTORICAL_ENGLISH = {"kaushitaki-upanishad-cowell-1861": 1861, "shvetashvatara-upanishad-muller-1884": 1884, "sanatsujatiya-telang-1882": 1882, "maitri-upanishad-muller-1884": 1884, "kena-upanishad-muller-1879": 1879, "kaivalya-upanishad-aiyar-1914": 1914}
UNNUMBERED_HISTORICAL_ENGLISH = frozenset({"sanatsujatiya-telang-1882", "kaivalya-upanishad-aiyar-1914"})



def additions_enabled():
    return os.getenv("HDC_READER_ADDITIONS") == "1" and os.getenv("HDC_CINEMATIC_REVIEW") == "1"


def verse_index_enabled():
    return additions_enabled() and os.getenv("HDC_ROUND1_PREVIEW") == "1"


def addition_metadata():
    if not additions_enabled():
        return {}
    doc = json.loads((ADDITIONS / "edition-sources.json").read_text(encoding="utf-8"))
    if doc["schema"] != 1:
        raise ValueError("Unsupported Reader addition manifest")
    editions = doc["editions"]
    if verse_index_enabled():
        extra = json.loads((ADDITIONS / "edition-sources-round1.json").read_text(encoding="utf-8"))
        if extra["schema"] != 1 or editions.keys() & extra["editions"].keys():
            raise ValueError("Unsupported or duplicate Round 1 edition manifest entries")
        editions = {**editions, **extra["editions"]}
    level10 = json.loads((ADDITIONS / "edition-sources-level10.json").read_text(encoding="utf-8"))
    if level10["schema"] != 1 or editions.keys() & level10["editions"].keys():
        raise ValueError("Unsupported or duplicate Level 10 edition manifest entries")
    editions = {**editions, **level10["editions"]}
    level50 = json.loads((ADDITIONS / "edition-sources-level50.json").read_text(encoding="utf-8"))
    if level50["schema"] != 1 or editions.keys() & level50["editions"].keys():
        raise ValueError("Unsupported or duplicate Level 50 edition manifest entries")
    return {**editions, **level50["editions"]}


def addition_assets():
    metadata = addition_metadata()
    if metadata:
        yield ADDITIONS / "edition-sources.json"
        if verse_index_enabled():
            yield ADDITIONS / "edition-sources-round1.json"
        yield ADDITIONS / "edition-sources-level10.json"
        yield ADDITIONS / "edition-sources-level50.json"
        yield ADDITIONS / "HANUMAN-MIT.txt"
        for entry in metadata.values():
            yield ADDITIONS / entry["download"]
            for item in entry.get("supplementary", []):
                yield ADDITIONS / item["file"]


@cache
def offline_gita_chapters():
    """On-demand plain text. Do not add full books to the PWA install cache."""
    if not verse_index_enabled():
        return {}
    source = json.loads((DATA / "manifest.json").read_text(encoding="utf-8"))["sources"]["gita"]
    origin = f'{source["repository"]}/blob/{source["commit"]}/{source["path"]}'
    notice = (DATA / "GITA-UNLICENSE.txt").read_text(encoding="utf-8").strip()
    gita = next(book for book in load_books() if book["id"] == "bhagavad-gita")
    return {
        chapter["number"]: ("Divine Hindu Cosmos · Bhagavad Gita\n"
            f'{chapter["title"]} · Original Sanskrit\n'
            f'Source: {origin}\n'
            'This is the same chapter text as Sacred Reader. No translation is included.\n\n'
            + '\n\n'.join(f'{v["label"]}\n{v["text"]}' for v in chapter["passages"])
            + '\n\nSource reuse notice\n' + notice + '\n').encode("utf-8")
        for chapter in gita["chapters"]
    }


def offline_gita_link(book, page, relative):
    if book["id"] != "bhagavad-gita" or not verse_index_enabled():
        return ""
    chapter = page["chapter"]["number"]
    payload = offline_gita_chapters()[chapter]
    size = len(payload)
    digest = hashlib.sha256(payload).hexdigest()
    shelf = relative("tools/offline-shelf")
    return ('<div data-offline-save>'
            f'<p>Sanskrit chapter · Plain text, {size:,} bytes.</p>'
            '<div class="hdc-practice-controls">'
            f'<button type="button" data-save-offline data-offline-chapter="{chapter}" data-size="{size}" data-sha256="{digest}" hidden>Save to Offline Shelf</button>'
            f'<a class="abp-btn" href="{html.escape(shelf)}" target="_self">Open Offline Shelf</a></div>'
            '<p data-offline-save-status role="status"></p></div>')


def source_credit(book, relative):
    entry = book.get("edition")
    if not entry:
        return ""
    esc = html.escape
    asset = relative("assets/reader-books").rstrip("/") + "/"
    manifest = "edition-sources-round1.json" if book["id"] == "brahma-sutra" else "edition-sources.json"
    if book["id"] in {"atharvaveda-paippalada", "adhyatma-ramayanam-kilippattu"}:
        manifest = "edition-sources-level10.json"
    if book["id"] in {"kaushitaki-upanishad", "manache-shlok-1891", "chandogya-upanishad", "kaivalya-upanishad", "narayana-upanishad", "shvetashvatara-upanishad", "paduka-panchaka", *HISTORICAL_ENGLISH}:
        manifest = "edition-sources-level50.json"
    license_url = entry["licenseUrl"]
    if not license_url.startswith("https://"):
        license_url = asset + license_url
    adaptation = ('<p>Devanagari display transliterated from the credited source IAST. The edition’s reuse terms apply.</p>'
                  if projected_sanskrit(book) else '')
    extra = ""
    for item in entry.get("supplementary", []):
        label = {"apparatus": "Full scholarly apparatus (structured JSON)", "revisions": "Pinned source revisions and contributor histories (JSON)", "print-witness": "Historical print source locators and variant references (JSON)"}[item["role"]]
        extra += f'<p><a href="{esc(asset + item["file"])}" download>{esc(label)}</a> · {item["bytes"]:,} bytes · Same reuse terms.</p>'
    if book["id"] == "narayana-upanishad":
        extra += '<p><a href="https://ambuda.org/proofing/texts/narayanatharvashiraupanishat/report">Ambuda source quality report</a> · <a href="https://archive.org/details/IsadiVimsottaropanishadahSktTextOnly194">1948 printed source witness</a> · <a href="https://ambuda.org/texts/downloads/narayanatharvashiraupanishat.xml">Original CC0 TEI witness</a></p>'
    if book["id"] == "shvetashvatara-upanishad":
        extra += '<p><a href="https://archive.org/details/ishaetc108upanishadsnirnaysagar_202001/page/n134/mode/1up">1917 printed source, first page</a> · <a href="https://archive.org/details/ishaetc108upanishadsnirnaysagar_202001/page/n140/mode/1up">Last printed page</a></p>'
    if book["id"] == "atharvaveda-paippalada":
        extra += '<p><a href="https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_paippalAdasaMhitA.xml">Original GRETIL TEI XML, including complete edition front matter</a></p>'
    return (f'<details class="hdc-practice-details hdc-reader-credit"><summary>Edition and reuse</summary>'
            f'<p>{esc(entry["languageLabel"])}. {esc(entry["note"])}</p>'
            + adaptation +
            f'<p><a href="{esc(entry["sourceUrl"])}">{esc(entry["credit"])}</a> · '
            f'<a href="{esc(license_url)}">{esc(entry["license"])}</a> · '
            f'<a href="{esc(asset + entry["download"])}">Edition data</a> · '
            f'<a href="{esc(asset + manifest)}">Source manifest</a></p>' + extra + '</details>')


def language_label(book):
    if projected_sanskrit(book):
        return "Sanskrit in Devanagari with source IAST"
    if book.get("edition"):
        return book["edition"]["languageLabel"]
    return "Original Awadhi and Sanskrit" if book["language"] == "awa" else "Original Sanskrit"


def roman_sanskrit(book):
    return book.get("language") == "sa-Latn" and bool(book.get("edition"))


def projected_sanskrit(book):
    return roman_sanskrit(book) and book["edition"].get("displayScript", "deva") == "deva"


def load_books():
    manifest = json.loads((DATA / "manifest.json").read_text(encoding="utf-8"))
    books = []
    for filename, digest in manifest["outputs"].items():
        raw = (DATA / filename).read_bytes()
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError(f"Reader text hash changed: {filename}; inspect and reimport")
        book = json.loads(raw)
        ids = [p["id"] for c in book["chapters"] for p in c["passages"]]
        if not ids or len(ids) != len(set(ids)):
            raise ValueError("Missing or duplicate Reader passage IDs")
        books.append(book)
    for slug, edition in addition_metadata().items():
        if (not re.fullmatch(r"[a-z0-9-]+", slug) or edition["download"] != slug + ".json"
                or not edition["sourceUrl"].startswith("https://")
                or {"MIT": "HANUMAN-MIT.txt", "CC BY-NC-SA 4.0": "https://creativecommons.org/licenses/by-nc-sa/4.0/", "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/", "Public domain (historical Sanskrit text)": "https://creativecommons.org/publicdomain/mark/1.0/", "Public domain (historical English translation)": "https://creativecommons.org/publicdomain/mark/1.0/", "Public domain (historical Marathi text)": "https://creativecommons.org/publicdomain/mark/1.0/", "CC0 1.0 Universal": "https://creativecommons.org/publicdomain/zero/1.0/"}.get(edition["license"]) != edition["licenseUrl"]
                or not re.fullmatch(r"[a-f0-9]{64}", edition["sourceSha256"])):
            raise ValueError("Unexpected Reader addition source metadata: " + slug)
        if edition["license"] == "Public domain (historical Sanskrit text)" and slug not in {"kaivalya-upanishad", "paduka-panchaka", "kaushitaki-upanishad"}:
            raise ValueError("Unapproved historical print witness: " + slug)
        if edition["license"] == "Public domain (historical Marathi text)" and slug != "manache-shlok-1891":
            raise ValueError("Unapproved historical Marathi print witness: " + slug)
        if edition["license"] == "CC0 1.0 Universal" and slug not in {"narayana-upanishad", "shvetashvatara-upanishad"}:
            raise ValueError("Unapproved CC0 proofing witness: " + slug)
        if edition["license"] == "Public domain (historical English translation)" and slug not in HISTORICAL_ENGLISH:
            raise ValueError("Unapproved historical English print witness: " + slug)
        raw = (ADDITIONS / edition["download"]).read_bytes()
        if hashlib.sha256(raw).hexdigest() != edition["sha256"]:
            raise ValueError("Reader addition text hash changed: " + slug)
        book = json.loads(raw)
        if (book["schema"] != 1 or book["id"] != slug or book["language"] not in {"awa", "sa-Latn", "sa", "ta", "mr", "as", "ml", "en"}
                or not book["chapters"]):
            raise ValueError("Unexpected Reader addition schema: " + slug)
        if (book["language"] == "en") != (slug in HISTORICAL_ENGLISH):
            raise ValueError("Unapproved standalone English edition: " + slug)
        ids = []
        for number, chapter in enumerate(book["chapters"], 1):
            if chapter["number"] != number or not chapter["passages"]:
                raise ValueError("Missing or unexpected Reader addition chapter: " + slug)
            for passage in chapter["passages"]:
                if not re.fullmatch(r"[-a-z0-9]{1,80}", passage["id"]) or not passage["text"].strip():
                    raise ValueError("Invalid Reader passage: " + slug)
                ids.append(passage["id"])
        if len(set(ids)) != len(ids):
            raise ValueError("Duplicate Reader addition passage IDs: " + slug)
        if slug == "kaushitaki-upanishad":
            from hooks.reader_corpus_kaushitaki1861 import validate
        elif slug == "manache-shlok-1891":
            from hooks.reader_corpus_manache1891 import validate
        elif slug == "chandogya-upanishad":
            from hooks.reader_corpus_chandogya import validate
        elif slug == "kaivalya-upanishad":
            from hooks.reader_corpus_level50 import validate
        elif slug == "narayana-upanishad":
            from hooks.reader_corpus_narayana import validate
        elif slug == "shvetashvatara-upanishad":
            from hooks.reader_corpus_shvetashvatara import validate
        elif slug == "paduka-panchaka":
            from hooks.reader_corpus_paduka1924 import validate
        elif slug == "kaushitaki-upanishad-cowell-1861":
            from hooks.reader_corpus_cowell1861 import validate
        elif slug == "shvetashvatara-upanishad-muller-1884":
            from hooks.reader_corpus_muller1884 import validate
        elif slug == "sanatsujatiya-telang-1882":
            from hooks.reader_corpus_telang1882 import validate
        elif slug == "maitri-upanishad-muller-1884":
            from hooks.reader_corpus_maitri1884 import validate
        elif slug == "kena-upanishad-muller-1879":
            from hooks.reader_corpus_kena1879 import validate
        elif slug == "kaivalya-upanishad-aiyar-1914":
            from hooks.reader_corpus_aiyar1914 import validate
        else:
            from hooks.reader_corpus_level10 import validate
        validate(book, edition, ADDITIONS)
        book["edition"] = edition
        books.append(book)
    return books


def pages(book):
    if book["id"] == "hanuman-chalisa":
        sections = {chapter["passages"][0]["id"]: chapter["title"] for chapter in book["chapters"]}
        return [{"path": "reader/hanuman-chalisa/chapter-1/", "title": book["title"] + " — Complete Awadhi text",
                 "chapter": book["chapters"][0], "part": 1, "sections": sections,
                 "passages": [verse for chapter in book["chapters"] for verse in chapter["passages"]]}]
    result = []
    for chapter in book["chapters"]:
        size = 80 if book["id"] == "bhagavad-gita" else 25
        for start in range(0, len(chapter["passages"]), size):
            part = start // size + 1
            base = f"reader/{book['id']}/chapter-{chapter['number']}/"
            path = base + (f"part-{part}/" if part > 1 else "")
            result.append({"path": path, "title": f"{book['title']} — {chapter['title']}" + (f" · Part {part}" if part > 1 else ""),
                           "chapter": chapter, "part": part, "passages": chapter["passages"][start:start + size]})
    return result


def saved_passage_index(books):
    """Resolve older bookmarks by stable ID without depending on a stored URL."""
    routes, passages = [], {}
    for book in books:
        for page in pages(book):
            route = len(routes)
            routes.append([page["path"], book["title"]])
            for passage in page["passages"]:
                if passage["id"] in passages:
                    raise ValueError(f'Duplicate saved passage ID: {passage["id"]}')
                passages[passage["id"]] = [route, passage["label"]]
    return {"routes": routes, "passages": passages}


def verse_index_groups(books):
    """Compact chapter/section ranges derived from the emitted passage IDs."""
    indexed = []
    for book in books:
        slug = book["id"]
        if slug == "bhagavad-gita":
            groups = []
            for page in pages(book):
                chapter = page["chapter"]["number"]
                groups.append((f"Chapter {chapter}", page["path"], f"gita-{chapter}-", "Verse", 1, page["passages"]))
        elif slug == "hanuman-chalisa":
            page, = pages(book)
            passages = page["passages"]
            groups = [
                ("Opening dohas", page["path"], "chalisa-doha-", "Doha", 1, passages[:2]),
                ("Chaupais", page["path"], "chalisa-chaupai-", "Chaupai", 1, passages[2:-1]),
                ("Closing doha", page["path"], "chalisa-doha-", "Doha", 3, passages[-1:]),
            ]
        else:
            continue
        for _, path, prefix, _, start, entries in groups:
            expected = [f"{prefix}{i}" for i in range(start, start + len(entries))]
            if not entries or [p["id"] for p in entries] != expected:
                raise ValueError(f"Reader verse index does not match {path} {prefix}")
        indexed.append((book["title"], groups))
    return indexed


def verse_index_form(books):
    """The compact selector has one option per chapter, never per text body."""
    esc = html.escape
    out = [
        '<section aria-labelledby="reader-verse-index-title"><h2 id="reader-verse-index-title">Verse index</h2>',
        '<p>Go straight to a numbered verse or passage in the hosted edition.</p>',
        '<form data-reader-verse-index action="verse-index/" hidden>',
        '<p><label for="reader-index-group">Scripture and chapter</label> ',
        '<select id="reader-index-group" data-reader-index-group>',
    ]
    for title, groups in verse_index_groups(books):
        out.append(f'<optgroup label="{esc(title)}">')
        for name, path, prefix, label, start, entries in groups:
            out.append(
                f'<option value="{esc(prefix + str(start))}" data-path="{esc(path)}" '
                f'data-prefix="{esc(prefix)}" data-label="{esc(label)}" data-start="{start}" '
                f'data-count="{len(entries)}">{esc(name)}</option>'
            )
        out.append('</optgroup>')
    out += [
        '</select></p><p><label for="reader-index-passage">Verse or passage</label> ',
        '<select id="reader-index-passage" data-reader-index-passage></select></p>',
        '<p><button type="submit">Open verse</button></p>',
        '<p role="status" data-reader-index-status></p></form>',
        '<p><a href="verse-index/">Browse all verse links</a></p></section>',
    ]
    return "\n".join(out)


def verse_index_page(books):
    """Native links remain usable without JavaScript and load only on request."""
    esc = html.escape
    out = [
        '# Verse index', '', '<div markdown="0">',
        '<p><a href="../">Back to Sacred Reader</a></p>',
        '<p>Choose a chapter or section, then open a verse. The numbering follows the hosted edition.</p>',
    ]
    for title, groups in verse_index_groups(books):
        out.append(f'<h2>{esc(title)}</h2>')
        for name, path, _, label, start, entries in groups:
            relative = path.removeprefix("reader/")
            out.append(f'<details class="hdc-practice-details"><summary>{esc(name)} · {quantity_label(len(entries), "passage")}</summary><ul>')
            out.extend(
                f'<li><a href="../{esc(relative)}#{esc(p["id"])}">{esc(label)} {i}</a></li>'
                for i, p in enumerate(entries, start)
            )
            out.append('</ul></details>')
    out.append('</div>')
    return "\n".join(out)



def reading_level_guide():
    """Curate entry points, not a difficulty rating for entire sacred texts."""
    levels = (
        ("introductory", "Introductory", (
            ("Read one passage on action and its fruits", "bhagavad-gita/chapter-2/#gita-2-47",
             "Bhagavad Gita 2.47. Start with a single verse rather than a whole chapter."),
            ("Read Hanuman Chalisa", "hanuman-chalisa/chapter-1/",
             "Read the complete Awadhi text on one page, one couplet or verse at a time."),
        )),
        ("intermediate", "Intermediate", (
            ("Follow a Reading Plan", "reading-plans/", "Return for a passage each day, with no daily deadline."),
            ("Read Bhagavad Gita, Chapter 2", "bhagavad-gita/chapter-2/", "Read the whole dialogue around the introductory verse."),
        )),
        ("specialist", "Specialist", (
            ("Compare Gita verse numbering", "compare-gita-editions/", "Check how references correspond across two editions."),
            ("Browse the Verse Index", "verse-index/", "Find exact references across hosted editions."),
        )),
    )
    options = ''.join(f'<option value="{key}">{label}</option>' for key, label, _ in levels)
    out = ['<details class="hdc-practice-details" data-reader-level-guide>',
           '<summary>Find reading by level</summary>',
           '<p>Choose how much context or detail you want today. These labels describe the reading task, '
           'not the value or difficulty of a scripture. The linked passages may be in the original language.</p>',
           '<div class="hdc-practice-controls" data-reader-level-controls hidden>'
           '<label for="hdc-reading-level">Reading level</label><select id="hdc-reading-level" data-reader-level-select><option value="">All levels</option>'
           + options + '</select></div><p data-reader-level-status role="status"></p>']
    for key, label, entries in levels:
        out.append(f'<div data-reader-level="{key}"><h3>{label}</h3><ul>')
        for title, href, note in entries:
            out.append(f'<li><a href="{href}">{title}</a> · {note}</li>')
        out.append('</ul></div>')
    out.append('</details>')
    return ''.join(out)


def embedded_sections(books):
    """Exact ranges already present in the credited epic editions; no new passage IDs."""
    specs = (
        ("Sundara Kanda", "valmiki-ramayana", 339, 406, "Sundara Kanda", "Valmiki Ramayana · all 68 sargas"),
        ("Narayaniya (Mahabharata)", "mahabharata", 1649, 1667, "Shanti Parva", "Mahabharata · Shanti Parva 321–339 (critical edition)"),
        ("Sanatsujatiya", "mahabharata", 704, 708, "Udyoga Parva", "Mahabharata · Udyoga Parva 41–45 (critical edition)"),
    )
    by_id = {book["id"]: book for book in books}
    result = []
    for title, book_id, start, end, group, description in specs:
        chapter_list = by_id[book_id]["chapters"][start-1:end]
        if ([chapter["number"] for chapter in chapter_list] != list(range(start,end+1))
                or any(chapter["group"].split(". ",1)[-1] != group or not chapter["passages"] for chapter in chapter_list)):
            raise ValueError("Embedded epic section no longer matches source: " + title)
        # The existing epic import includes each whole sarga/chapter as one stable unit.
        if book_id == "mahabharata":
            prefix, first = ("mbh-12-", 321) if group == "Shanti Parva" else ("mbh-5-", 41)
            expected = [prefix + str(n) for n in range(first,first+len(chapter_list))]
            if [chapter["passages"][0]["id"] for chapter in chapter_list] != expected:
                raise ValueError("Embedded Mahabharata boundaries changed: " + title)
        elif [chapter["title"] for chapter in chapter_list] != [f"Sundara Kanda — Sarga {n}" for n in range(1,69)]:
            raise ValueError("Embedded Sundara Kanda boundaries changed")
        result.append({"title":title,"description":description,"start":f"{book_id}/chapter-{start}/",
                       "end":f"{book_id}/chapter-{end}/","book":book_id+"/"})
    return result


def quantity_label(count, unit):
    """Keep a visible quantity grammatically singular only for exactly one."""
    return f"{count} {unit}{'' if count == 1 else 's'}"


def hub(external_resources=""):
    from hooks.reader_translations import review_inventory
    from hooks.reader_authentic_recordings import coverage_summary, coverage_badge
    books = load_books()
    recordings = {book["id"]: authentic_recording_inventory(book) for book in books}
    inventory = review_inventory(books)["books"]
    labels = {"en": "English", "hi": "Hindi", "mr": "Marathi", "gu": "Gujarati",
              "bn": "Bengali", "pa": "Punjabi", "te": "Telugu", "kn": "Kannada",
              "ml": "Malayalam", "ta": "Tamil"}
    guides = []
    if verse_index_enabled():
        guides.extend([
            '<p><a href="prayer-stories/">Stories Behind the Prayers</a> · <a href="sacred-symbols/">Sacred Symbols Guide</a></p>',
            '<p><a href="reading-plans/">Reading Plans</a> · Read over seven or thirty sessions.</p>',
            '<p><a href="scripture-family-tree/">Scripture Family Tree</a> · Follow selected passages to their larger works.</p>',
        ])
    if recording_shelf_enabled():
        guides.append('<p><a href="../tools/recording-shelf/">Licensed Recording Shelf</a> · Human recitation with source and license.</p>')
    out = [
           '<section aria-label="Hosted original-language and historical translation editions" markdown="0">',
           '<p class="hdc-reader-hub-resume" data-reader-hub-resume hidden>'
           '<a data-reader-hub-continue>Continue reading</a><small>Saved in this browser</small></p>',
           '<h2>Choose a book</h2>',
           '<p>Open a book, choose a chapter, then read. Your bookmarks and reading progress stay in this browser.</p>',
           *(['<details class="hdc-practice-details" id="reader-guides"><summary data-i18n="tools">Tools</summary>' + ''.join(guides) + '</details>'] if guides else []),
           coverage_summary(recordings.values()),
           *([reading_level_guide()] if verse_index_enabled() else []),
           '<form class="hdc-library-guide hdc-reader-catalogue-filter" role="search" '
           'aria-label="Find a Sacred Reader edition" data-i18n-aria="readerCatalogueSearchAria" data-reader-catalogue-filter hidden>'
           '<label for="reader-catalogue-query" data-i18n="readerCatalogueSearchLabel">Find a Reader edition</label>'
           '<div class="hdc-library-query"><input id="reader-catalogue-query" type="search" '
           'maxlength="160" placeholder="Search by book title" data-i18n-placeholder="readerCataloguePlaceholder">'
           '<button type="button" data-reader-catalogue-clear data-i18n="readerCatalogueClear">Clear</button></div>'
           '<details class="hdc-practice-details"><summary data-reader-catalogue-filter-summary data-i18n="readerCatalogueSummary">'
           'Language, translations and recordings</summary>'
           '<div class="hdc-reader-catalogue-options">'
           '<label><span id="reader-catalogue-language-label" data-i18n="readerCatalogueHostedLanguage">Hosted text language</span><select aria-labelledby="reader-catalogue-language-label" data-reader-catalogue-language>'
           '<option value="" data-i18n="readerCatalogueAnyLanguage">Any language</option></select></label>'
           '<label><span id="reader-catalogue-translation-label" data-i18n="readerCatalogueTranslations">Reviewed passage translations</span><select aria-labelledby="reader-catalogue-translation-label" data-reader-catalogue-translation>'
           '<option value="" data-i18n="readerCatalogueAnyCoverage">Any coverage</option><option value="some" data-i18n="readerCatalogueAtLeastOne">At least one reviewed passage</option>'
           '</select></label>'
           '<label><span id="reader-catalogue-recording-label" data-i18n="readerCatalogueRecordings">Authentic human recordings</span><select aria-labelledby="reader-catalogue-recording-label" data-reader-catalogue-recording>'
           '<option value="" data-i18n="readerCatalogueAnyCoverage">Any coverage</option><option value="partial" data-i18n="readerCataloguePartial">Partial Reader edition</option>'
           '<option value="separate" data-i18n="readerCatalogueSeparate">Separate short witness</option>'
           '<option value="unavailable" data-i18n="readerCatalogueNoRecording">No verified recording available</option></select></label>'
           '</div><p data-i18n="readerCatalogueCoverageNote">Translation and recording filters indicate available coverage, not complete books. '
           'Device read-aloud and external editions are not counted.</p></details>'
           '<p data-reader-catalogue-status role="status" aria-live="polite" aria-atomic="true"></p></form>',
           '<div class="hdc-reader-books" data-reader-catalogue>']
    for book in books:
        legacy = '<p id="gita-2-47"><a href="bhagavad-gita/chapter-2/#gita-2-47">Bhagavad Gita 2.47</a></p>' if book['id']=='bhagavad-gita' else ''
        title = html.escape(book["title"])
        slug = html.escape(book["id"])
        short = book["id"] == "hanuman-chalisa"
        desc = ("43 passages" if short else quantity_label(len(book["chapters"]), "reading chapter")) + " · " + language_label(book)
        # Use the same validated counts as the full translation coverage panel.
        row = inventory[book["id"]]
        reviewed = [f'{labels[code]}: {item["reviewedPassages"]:,} of {row["sourcePassages"]:,} passages reviewed'
                    for code, item in row["languages"].items() if item["reviewedPassages"]]
        status = "; ".join(reviewed) if reviewed else "No reviewed translation hosted"
        edition_status = ('<p data-reader-edition-status><strong>Historical English translation hosted here.</strong> '
                          + html.escape(quantity_label(len(book["chapters"]), "chapter") + ", " +
                                        quantity_label(row["sourcePassages"], "prose paragraph" if book["id"] == "kaivalya-upanishad-aiyar-1914" else "page-based reading segment" if book["id"] in UNNUMBERED_HISTORICAL_ENGLISH else "numbered passage") + "; not aligned to Sanskrit.") + "</p>"
                          if book["language"] == "en" else
                          '<p data-reader-edition-status><strong>Original text hosted here.</strong> '
                          + html.escape(status) + '.</p>')
        action = "Read complete text" if short else "Choose a chapter →"
        href = slug + ("/chapter-1/" if short else "/")
        reviewed_codes = " ".join(code for code in labels if row["languages"][code]["reviewedPassages"])
        hosted_language = book["language"].split("-", 1)[0]
        out.append(f'<article data-reader-edition="{slug}" data-reader-edition-title="{title}" '
                   f'data-reader-hosted-language="{html.escape(hosted_language)}" '
                   f'data-reader-reviewed-languages="{html.escape(reviewed_codes)}"><h3><a href="{slug}/">{title}</a></h3><p>{html.escape(desc)}</p>{edition_status}{coverage_badge(recordings[book["id"]])}<a href="{href}">{action}</a>{legacy}</article>')
    out.append('</div>')
    # Keep the primary book catalogue first. The verse index retains its
    # existing anchor and form, reachable directly from the hero shortcuts.
    if verse_index_enabled():
        out.append(verse_index_form(books))
    if additions_enabled():
        out.append('<section aria-label="Complete sections within the epics" data-reader-embedded-sections>'
                   '<h2>Read complete sections within the epics</h2>'
                   '<p>Open the existing Sanskrit edition at the precise section. Other editions may number chapters differently.</p><ul>')
        for item in embedded_sections(books):
            related = (' · <a href="sanatsujatiya-telang-1882/">Telang’s separate 1882 historical English edition</a>'
                       if item["title"] == "Sanatsujatiya" and "sanatsujatiya-telang-1882" in addition_metadata() else "")
            out.append(f'<li><a href="{html.escape(item["start"])}">{html.escape(item["title"])}</a> · '
                       f'{html.escape(item["description"])} · <a href="{html.escape(item["end"])}">Last chapter</a> · '
                       f'<a href="{html.escape(item["book"])}">Full epic contents</a>{related}</li>')
        out.append('</ul></section>')
    if external_resources:
        out.append(external_resources)
    out.append(
        '<details id="translation-coverage" class="hdc-practice-details">'
        '<summary>What can I read in another language?</summary>'
        '<p>Changing the site language changes the interface where translations are available. '
        'It does not translate the scripture. Only separately reviewed, source-linked Reader passages count below. '
        'The Library also lists external editions whose coverage can differ.</p><ul>')
    for book in books:
        row = inventory[book["id"]]
        coverage = [f'{labels[code]}: {value["reviewedPassages"]:,} of {row["sourcePassages"]:,} passages'
                    for code, value in row["languages"].items() if value["reviewedPassages"]]
        status = ("Historical English translation: " + quantity_label(row["sourcePassages"], "prose paragraph" if book["id"] == "kaivalya-upanishad-aiyar-1914" else "page-based reading segment" if book["id"] in UNNUMBERED_HISTORICAL_ENGLISH else "numbered passage") + "; separate edition, not aligned"
                  if book["language"] == "en" else "; ".join(coverage) or "No reviewed on-site passage translations yet")
        out.append(f'<li><strong>{html.escape(book["title"])}</strong> · {html.escape(status)}</li>')
    out.append('</ul></details><p>Open chapters online before reading them offline.</p></section>')
    return "\n".join(out)


def contents(book):
    from hooks.reader_authentic_recordings import coverage_panel
    credit = source_credit(book, lambda path: "../../" + path + "/")
    recordings = coverage_panel(authentic_recording_inventory(book), "reader/" + book["id"] + "/")
    if book["id"] == "hanuman-chalisa":
        return (f'# {book["title"]}\n\n<p><a href="../">All books</a></p>'
                '<p>Read the two opening dohas, all 40 chaupais and the closing doha together in the original Awadhi.</p>'
                '<p><a href="chapter-1/">Read the complete Awadhi text</a></p>' + recordings + credit)
    out=[f'# {book["title"]}\n','<p><a href="../">All books</a></p>', recordings]
    if projected_sanskrit(book):
        out.append('<p>Read in Devanagari or open the credited source IAST on each reading page.</p>')
    if book["language"] == "en":
        count = sum(len(chapter["passages"]) for chapter in book["chapters"])
        if book["id"] == "kaivalya-upanishad-aiyar-1914":
            out.append('<p>Read five unnumbered prose paragraphs, a separate closing formula, and three historical source notes. This normalized 1914 historical English edition has four provisional glyph readings, is not a Sanskrit original or a parallel translation, and follows its own source. <a href="../kaivalya-upanishad/">Read the separate Adyar Sanskrit edition</a>.</p>')
        elif book["id"] in UNNUMBERED_HISTORICAL_ENGLISH:
            out.append(f'<p>Read the complete six-chapter 1882 historical English translation in {count} page-based reading segments. '
                       'These are reading segments, not printed verse numbers. This is a separate historical edition, '
                       'not a Sanskrit original or a parallel translation.</p>'
                       '<p><a href="../mahabharata/chapter-704/">Read Sanatsujatiya within the separate Sanskrit Mahabharata</a>. '
                       'No passage-by-passage alignment is implied.</p>')
        else:
            out.append(f'<p>Read all {count} numbered English translation passages as printed in {HISTORICAL_ENGLISH[book["id"]]}. '
                       'This is a separate historical edition, not a Sanskrit original or a parallel translation.</p>')
    if book["id"] == "kaushitaki-upanishad":
        out.append('<p>Read 50 numbered original Sanskrit passages, in four chapters, with four separate chapter colophons. <a href="../kaushitaki-upanishad-cowell-1861/">Read Cowell’s separate 1861 English translation</a>. No passage alignment is implied.</p>')
    if book["id"] == "kaushitaki-upanishad-cowell-1861" and "kaushitaki-upanishad" in addition_metadata():
        out.append('<p><a href="../kaushitaki-upanishad/">Read the separate 1861 Sanskrit root edition</a>. No passage alignment is implied.</p>')
    if book["id"] == "kaivalya-upanishad" and "kaivalya-upanishad-aiyar-1914" in addition_metadata():
        out.append('<p><a href="../kaivalya-upanishad-aiyar-1914/">Read Aiyar’s separate 1914 historical English translation</a>. No passage alignment is implied.</p>')
    if book["id"] == "maitri-upanishad-muller-1884":
        out.append('<p>All seven prapâthakas are included. The translator notes that VI and VII are regarded as supplementary in the commentator’s tradition, and that his historical rendering is often tentative. Chapter VI continues on a second reading page.</p>')
    if book["id"] == "shvetashvatara-upanishad" and "shvetashvatara-upanishad-muller-1884" in addition_metadata():
        out.append('<p><a href="../shvetashvatara-upanishad-muller-1884/">Read Müller’s separate 1884 historical English translation</a>. Numbering follows its own edition.</p>')
    if book["id"] == "shvetashvatara-upanishad-muller-1884":
        out.append('<p><a href="../shvetashvatara-upanishad/">Read the separate 1917 Sanskrit edition</a>. No paragraph-by-paragraph alignment is implied.</p>')
    if book["id"] == "kena-upanishad" and "kena-upanishad-muller-1879" in addition_metadata():
        out.append('<p><a href="../kena-upanishad-muller-1879/">Read Müller’s separate 1879 historical English translation</a>. No passage alignment is implied.</p>')
    if book["id"] == "kena-upanishad-muller-1879":
        out.append('<p>All four khandas, printed pages 147–153, are included. Müller notes competing explanations and calls IV.4–5 hypothetical. <a href="../kena-upanishad/">Read the separate Sanskrit Kena edition</a>. No passage-by-passage alignment is implied.</p>')
    out.append('<h2>Choose a chapter</h2><div data-book-contents>')
    groups={}
    for chapter in book['chapters']:
        groups.setdefault(chapter.get('group','Chapters'),[]).append(chapter)
    for name,chapters in groups.items():
        if len(groups)>1:out.append(f'<details class="hdc-practice-details"><summary>{html.escape(name)} · {len(chapters)} chapters</summary>')
        out.append('<ol>')
        for chapter in chapters:out.append(f'<li><a href="chapter-{chapter["number"]}/">{html.escape(chapter["title"])}</a></li>')
        out.append('</ol>')
        if len(groups)>1:out.append('</details>')
    out.append('</div>')
    if credit:out.append(credit)
    return '\n'.join(out)


QUIET_TEMPLATE = '<template data-reader-quiet-template><div data-reader-quiet-tools><label><input type="checkbox" data-reader-quiet-toggle aria-label="Focus on one passage at a time"> Focus on one passage at a time</label><p data-reader-quiet-hint>Read one passage, then move to the next. Page search shows all matches; the full original remains available.</p><nav data-reader-quiet-nav hidden aria-label="Focused passage navigation"><p data-reader-quiet-position role="status" aria-live="polite"></p><div class="hdc-practice-controls"><button type="button" data-reader-quiet-prev>Previous passage</button><button type="button" data-reader-quiet-next>Next passage</button><button type="button" data-reader-quiet-exit>Show all passages</button></div></nav></div></template>'


def controls(export_enabled=False, quiet_enabled=False):
    markup = '''<div class="hdc-practice-controls">
<label hidden>Reading passage <select data-reader-select></select></label>
<button type="button" data-bookmark aria-pressed="false">Bookmark passage</button>
<button type="button" data-read aria-pressed="false">Mark passage read</button>
</div>
<details class="hdc-practice-details" data-reader-options><summary>Search, text size and more options</summary><div class="hdc-practice-controls">
<label>Find on this reading page <input type="search" data-reader-query placeholder="Original text or passage number"></label>
<label>Text size <select data-reader-size><option value="1">Comfortable</option><option value="1.25">Large</option><option value="1.5">Extra large</option></select></label>
<label>Line spacing <select data-reader-spacing><option value="1.8">Comfortable</option><option value="2.2">Spacious</option></select></label>
<button type="button" data-reader-share>Share passage link</button>
<button type="button" data-reader-cite>Copy passage citation</button>
<button type="button" data-reader-print>Print passage</button>
<span hidden data-feedback-context-entry><button type="button" data-context-correction="passage" aria-haspopup="dialog">Suggest a correction for this passage</button></span>
<button type="button" data-reader-clear>Clear this page's progress and reader history</button>
</div></details>
<p data-reader-progress role="status"></p>
<p><a href="#" data-reader-global-continue hidden>Continue last saved reading page</a></p>
<p><a href="#" data-reader-continue hidden>Continue saved passage on this page</a></p>
<p data-reader-empty hidden>No matching passage on this reading page.</p>'''
    if quiet_enabled:
        markup = markup.replace('</div>\n<details', '</div>\n' + QUIET_TEMPLATE + '\n<details', 1)
    if export_enabled:
        marker = '<button type="button" data-reader-print>Print passage</button>'
        markup = markup.replace(marker, '<button type="button" data-reader-copy-full>Copy passage with source</button>' + marker)
    return markup



@cache
def gita_recording():
    manifest = ROOT / "data" / "reader-audio" / "gita-chapter-1.json"
    if not manifest.exists():
        return None
    entry = json.loads(manifest.read_text(encoding="utf-8"))
    if not isinstance(entry, dict) or set(entry) != {"file", "title", "credit", "sourceUrl", "license", "licenseUrl", "sha256", "changes"}:
        raise ValueError("Gita Chapter 1 audio manifest is incomplete")
    if any(not isinstance(value, str) or not value.strip() for value in entry.values()):
        raise ValueError("Gita Chapter 1 audio metadata must be non-empty")
    source, license_url = urlsplit(entry["sourceUrl"]), urlsplit(entry["licenseUrl"])
    if (not re.fullmatch(r"[a-z0-9][a-z0-9._-]*\.(ogg|opus|mp3|m4a|flac)", entry["file"])
            or source.scheme != "https" or source.netloc != "commons.wikimedia.org"
            or license_url.scheme != "https" or license_url.netloc != "creativecommons.org"
            or (entry["license"], license_url.path) != ("CC BY-SA 4.0", "/licenses/by-sa/4.0/")
            or (license_url.query or license_url.fragment)
            or not re.fullmatch(r"[0-9a-f]{64}", entry["sha256"])):
        raise ValueError("Gita Chapter 1 audio metadata is invalid")
    media = ROOT / "docs" / "assets" / "reader-audio" / entry["file"]
    with media.open("rb") as recording:
        if hashlib.file_digest(recording, "sha256").hexdigest() != entry["sha256"]:
            raise ValueError("Gita Chapter 1 audio checksum mismatch")
    return entry


def recording_shelf_enabled():
    return additions_enabled() and os.getenv("HDC_ROUND2_PREVIEW") == "1" and gita_recording() is not None


def authentic_recording_inventory(book):
    """Describe existing, authorized human recordings, never device narration."""
    from hooks.reader_authentic_recordings import coverage_for_book
    enabled = additions_enabled() and os.getenv("HDC_ROUND2_PREVIEW") == "1"
    is_gita = book["id"] == "bhagavad-gita"
    return coverage_for_book(
        book, pages(book) if is_gita and enabled else [],
        gita_chapter_available=is_gita and enabled and recording_shelf_enabled(),
        gita_verses_available=is_gita and enabled,
        separate_witness_available=enabled,
    )


GITA_LOW_DATA_ASSET = "assets/reader-audio/gita-chapter-1-hebbar-low-data.mp3"


@cache
def gita_low_data_recording():
    original = gita_recording()
    path = ROOT / "data" / "reader-audio" / "gita-chapter-1-low-data.json"
    alternate = json.loads(path.read_text(encoding="utf-8"))
    if (not original or not isinstance(alternate, dict)
            or set(alternate) != {"file", "sha256", "derivedFromSha256", "changes"}
            or not all(isinstance(value, str) and value.strip() for value in alternate.values())
            or alternate["file"] != Path(GITA_LOW_DATA_ASSET).name
            or alternate["derivedFromSha256"] != original["sha256"]):
        raise ValueError("Gita Chapter 1 low-data audio must identify its verified original")
    asset = ROOT / "docs" / GITA_LOW_DATA_ASSET
    with asset.open("rb") as media:
        if hashlib.file_digest(media, "sha256").hexdigest() != alternate["sha256"]:
            raise ValueError("Gita Chapter 1 low-data audio checksum mismatch")
    original_bytes = (asset.parent / original["file"]).stat().st_size
    low_data_bytes = asset.stat().st_size
    if not 0 < low_data_bytes < original_bytes:
        raise ValueError("Gita Chapter 1 low-data audio must be smaller than its original")
    return alternate, original_bytes, low_data_bytes


def recording_formats(original_url, alternate_url):
    alternate, original_bytes, low_data_bytes = gita_low_data_recording()
    original_size = f"{original_bytes / 1_000_000:.2f} MB"
    low_data_size = f"{low_data_bytes / 1_000_000:.2f} MB"
    reduction = f"{1 - low_data_bytes / original_bytes:.0%} smaller"
    q = html.escape
    return f"""<div data-recording-formats hidden>
<div class="hdc-practice-controls"><label>Recording version <select data-recording-version>
<option value="{q(original_url)}">Original MP3 · {original_size}</option>
<option value="{q(alternate_url)}">Low-data MP3 · {low_data_size} ({reduction})</option>
</select></label></div>
<p>{q(alternate["changes"])}</p><p data-recording-format-status role="status"></p>
</div>
<noscript><p><a href="{q(alternate_url)}" target="_self">Open low-data MP3 · {low_data_size} ({reduction} than the {original_size} original)</a>.
{q(alternate["changes"])}</p></noscript>"""


def recording_shelf():
    recording = gita_recording()
    if not recording:
        raise ValueError("The recording shelf requires a verified recording")
    q = html.escape
    media = "../../assets/reader-audio/" + recording["file"]
    formats = recording_formats(media, "../../" + GITA_LOW_DATA_ASSET)
    return f"""
<section class="hdc-practice hdc-recording-shelf" aria-labelledby="recording-shelf-start" markdown="0">
<h1 id="recording-shelf-start">Licensed Recording Shelf</h1>
<p>Listen to human recitation with its source and license beside the player. Playback starts only when you press Play. An internet connection may be needed.</p>
<article aria-labelledby="recording-gita-chapter-one">
<h2 id="recording-gita-chapter-one">Bhagavad Gita · Chapter 1</h2>
<p>Sanskrit recitation by {q(recording["credit"])}. This chapter recording is not synchronized verse by verse.</p>
{formats}
<audio controls preload="none" aria-label="Bhagavad Gita Chapter 1, Sanskrit recitation" data-recording-shelf-audio src="{q(media)}">
Your browser cannot play this recording. <a href="{q(media)}">Open the audio file</a>.
</audio>
<ul>
<li><a href="../../reader/bhagavad-gita/chapter-1/">Read Chapter 1 in Sacred Reader</a></li>
<li><a href="{q(recording["sourceUrl"])}">Original recording and credits</a></li>
<li><a href="{q(recording["licenseUrl"])}" rel="license">{q(recording["license"])}</a> · {q(recording["changes"])}</li>
</ul>
</article>
<p><a href="../">All site tools</a> · <a href="../recitation-studio/">Recitation Studio</a></p>
</section>
"""


def listen_panel(book, page, relative):
    if book["id"] not in {"bhagavad-gita", "hanuman-chalisa"}:
        return ""
    repeat = ""
    recite = ""
    queue = ""
    if os.getenv("HDC_ROUND2_PREVIEW") == "1":
        repeat = """<p data-listen-repeat-option hidden><label for="hdc-listen-repeat">
<input id="hdc-listen-repeat" type="checkbox" data-listen-repeat aria-describedby="hdc-listen-repeat-help"> Repeat this passage</label>
<span id="hdc-listen-repeat-help">Device read-aloud only. Press Pause to stop.</span></p>"""
        recite = """<div data-listen-recite-controls hidden>
<p><label for="hdc-listen-recite"><input type="checkbox" id="hdc-listen-recite" data-listen-recite aria-describedby="hdc-listen-recite-help"> Recite along</label></p>
<p id="hdc-listen-recite-help">Device read-aloud pauses for you after each passage. No microphone or recording is used.</p>
<button type="button" data-listen-recite-next hidden>Play next passage</button>
</div>"""
        chapters = [chapter["number"] for chapter in book.get("chapters", [])]
        if book["id"] == "bhagavad-gita" and len(chapters) > 1:
            options = "".join(f'<option value="{number}">Chapter {number}</option>' for number in chapters)
            queue = f"""<details class="hdc-practice-details" id="reader-chapter-queue" data-listen-queue
 data-chapter="{page["chapter"]["number"]}" data-chapter-base="{html.escape(relative("reader/bhagavad-gita"))}" hidden>
<summary>Audio chapter queue</summary>
<p>Plan a sequence for device read-aloud in this browser. Open a chapter and press Play when you are ready.</p>
<div class="hdc-practice-controls">
<label>Chapter to queue <select data-queue-select>{options}</select></label>
<button type="button" data-queue-add>Add chapter</button>
</div>
<ol data-queue-items></ol>
<p><a class="abp-btn" data-queue-next hidden>Open next queued chapter</a></p>
<p data-queue-status role="status"></p>
</details>"""
    device = """<details class="hdc-practice-details" data-listen-device hidden><summary>Device read-aloud</summary>
<p>Spoken by an installed voice, not a traditional chant. Only a voice matching the text language is used.</p>
<div class="hdc-practice-controls">
<label>Start from <select data-listen-start><option value="selected">Selected passage</option><option value="saved" disabled>Last listened passage</option><option value="first">Start of this reading page</option></select></label>
<label>Text <select data-listen-text><option value="original">Original text</option><option value="reviewed" disabled>Reviewed translation, when shown</option></select></label>
<label>Speed <select data-listen-speed><option value="0.75">Slower</option><option value="1" selected>Normal</option><option value="1.25">Faster</option></select></label>
</div>
<div class="hdc-practice-controls">
<button type="button" data-listen-prev>Previous passage</button>
<button type="button" data-listen-play>Play</button>
<button type="button" data-listen-next>Next passage</button>
</div>
<p data-listen-progress></p><p data-listen-status role="status" aria-live="polite"></p>
<p>Pausing keeps your passage. Play starts that passage again.</p>
""" + repeat + recite + queue + "</details>"
    esc = html.escape
    audio = ""
    recording = gita_recording() if book["id"] == "bhagavad-gita" and page["chapter"]["number"] == 1 and page["part"] == 1 else None
    if recording:
        media = relative("assets/reader-audio") + recording["file"]
        formats = (recording_formats(media, relative("assets/reader-audio") + Path(GITA_LOW_DATA_ASSET).name)
                   if recording_shelf_enabled() else "")
        audio = f"""<details class="hdc-practice-details" data-listen-human><summary>Human recitation</summary>
<p>A separate human recording of Chapter 1. Playback is not synchronized to this edition’s individual passages.</p>
{formats}
<audio controls preload="none" data-listen-audio aria-label="Chapter 1 human recitation" src="{esc(media)}">
Your browser cannot play this audio. <a href="{esc(media)}">Open the audio file</a>.</audio>
<div class="hdc-practice-controls" data-listen-human-options hidden>
<label>Recording speed <select data-listen-human-speed><option value="0.75">Slower</option><option value="1" selected>Normal</option><option value="1.25">Faster</option></select></label>
<button type="button" data-listen-human-resume hidden>Resume recording</button>
</div>
<p data-listen-human-status role="status" aria-live="polite"></p>
<p><a href="{esc(recording["sourceUrl"])}">{esc(recording["title"])}</a> · {esc(recording["credit"])}
· <a href="{esc(recording["licenseUrl"])}" rel="license">{esc(recording["license"])}</a>. {esc(recording["changes"])}</p>
</details>"""
    timer = ""
    focus_controls = ""
    if os.getenv("HDC_ROUND2_PREVIEW") == "1":
        focus_controls = """<div data-listen-focus-controls hidden>
<button type="button" data-listen-focus aria-pressed="false" aria-describedby="hdc-listen-focus-help">Listen-only view</button>
<p id="hdc-listen-focus-help">Temporarily hide the reading area. Switch back any time. Play starts only when you choose it.</p>
<p data-listen-focus-status role="status" aria-live="polite"></p>
</div>"""
        timer = """<div data-listen-timer hidden>
<div class="hdc-practice-controls">
<label for="hdc-reader-sleep-minutes">Sleep timer</label>
<select id="hdc-reader-sleep-minutes" data-listen-timer-minutes>
<option value="5">5 minutes</option><option value="15">15 minutes</option><option value="30">30 minutes</option>
<option value="chapter">End of this chapter</option>
</select>
<button type="button" data-listen-timer-start>Start sleep timer</button>
<button type="button" data-listen-timer-cancel disabled>Cancel timer</button>
</div>
<p data-listen-timer-status role="status" aria-live="polite"></p>
</div>"""
    hidden = "" if audio else " hidden"
    return f"""<details class="hdc-practice-details hdc-reader-listen" data-reader-listen{hidden}>
<summary id="reader-listen-shortcut-target">Listen</summary>
<p>Choose how to listen. Audio begins only when you press Play.</p>
{focus_controls}
{timer}
{audio}
{device}
<noscript>Device read-aloud requires JavaScript. You can continue with the written text.</noscript>
</details>"""


def passage_markup(book, text, reference, language, css, opening=False):
    """Keep source markup separate from the default reading script."""
    esc = html.escape
    attr = ' data-reader-opening' if opening else ''

    def paragraph(content, lang, style, attributes=""):
        lines = "<br>".join(esc(line) for line in content.split("\n"))
        if book["id"] in HISTORICAL_ENGLISH:
            # Only source-witness asterisk pairs encode typographic emphasis.
            lines = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", lines)
        if lang == "sa-Deva":
            from hooks.reader_iast import EDITORIAL
            lines = lines.replace(EDITORIAL, f'<span lang="und-Latn">{EDITORIAL}</span>')
        return f'<p class="{style} notranslate" lang="{esc(lang)}" translate="no"{attributes}>{lines}</p>'

    if book["id"] == "atharvaveda-paippalada" and reference == "atharvaveda-paippalada-20-51-9":
        return paragraph(text, "en", css, attr + ' data-reader-source-note')
    if not projected_sanskrit(book) or language != "sa-Latn":
        return paragraph(text, language, css, attr)
    from hooks.reader_iast import project
    rendered, reason = project(text, reference)
    if rendered is None:
        return (paragraph(text, language, css, attr) +
                f'<p class="hdc-reader-credit" data-reader-script-hold>Source IAST retained for this passage. {esc(reason)}</p>')
    return (
        paragraph(rendered, "sa-Deva", css, attr)
        + '<details class="hdc-practice-details" data-reader-transliteration><summary>Source text in IAST</summary>'
        + paragraph(text, language, css)
        + '</details>'
    )


def isha_historical_context(pack, passage_id, dynamic=False):
    """Identify the named historical rendering without inventing literal equivalence."""
    if (not pack or pack.get("book") != "isha-upanishad"
            or pack.get("language") != "en"
            or pack.get("edition", {}).get("kind") != "historical-commentarial-rendering"):
        return ""
    unit = pack["translations"].get(passage_id)
    if not unit:
        return ""
    esc = html.escape
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English rendering" hidden' if dynamic else ''
    review = esc(pack["review"]["evidence"])
    note = unit.get("editionNote")
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'M. Hiriyanna, 1911 · historical commentarial rendering · printed p. {int(unit["printedPage"])} · '
            f'<a href="{review}">Source and editorial review</a>.</p>'
            + (f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(note)}</p>' if note else '')
            + '</div>')


def gita_historical_context(pack, passage_id, dynamic=False):
    """Identify the separately reviewed Besant cohort without changing 2.47."""
    if not pack or pack.get("book") != "bhagavad-gita" or pack.get("language") != "en":
        return ""
    unit = pack.get("translations", {}).get(passage_id, {})
    cohort = pack.get("reviewCohorts", {}).get(unit.get("reviewId"))
    if not cohort:
        return ""
    esc = html.escape
    pages = "–".join(str(p) for p in unit["printedPages"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English translation" hidden' if dynamic else ''
    note = unit.get("editionNote")
    review = esc(cohort["review"]["evidence"])
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'Annie Besant, 1922 · historical English translation · printed p. {pages} · '
            f'<a href="{review}">Source and editorial review</a>.</p>'
            + (f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(note)}</p>' if note else '')
            + '</div>')


def kena_historical_context(pack, passage_id, dynamic=False):
    if (not pack or pack.get("book") != "kena-upanishad"
            or pack.get("language") != "en"
            or pack.get("edition", {}).get("kind") != "historical-english-translation"):
        return ""
    unit = pack["translations"].get(passage_id)
    if not unit:
        return ""
    esc = html.escape
    pages = "–".join(str(p) for p in unit["printedPages"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English rendering" hidden' if dynamic else ''
    review = esc(pack["review"]["evidence"])
    note = unit.get("editionNote")
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'Max Müller, 1879 · historical English translation · printed p. {pages} · '
            f'<a href="{review}">Source and editorial review</a>.</p>'
            + (f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(note)}</p>' if note else '')
            + '</div>')


def shvet_historical_context(pack, passage_id, dynamic=False):
    if not pack or pack.get("book") != "shvetashvatara-upanishad" or pack.get("language") != "en":
        return ""
    unit = pack.get("translations", {}).get(passage_id)
    if not unit:
        return ""
    esc = html.escape
    pages = "–".join(str(p) for p in dict.fromkeys(unit["printedPages"]))
    review = pack.get("reviewCohorts", {}).get(unit.get("reviewId"), {}).get("review", pack["review"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English translation" hidden' if dynamic else ''
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'Max Müller, 1884 · historical English translation · printed p. {pages} · '
            f'<a href="{esc(review["evidence"])}">Source and editorial review</a>.</p>'
            f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(unit["editionNote"])}</p></div>')


def mundaka_historical_context(pack, passage_id, dynamic=False):
    if (not pack or pack.get("book") != "mundaka-upanishad"
            or pack.get("language") != "en"
            or pack.get("edition", {}).get("kind") != "historical-english-translation"):
        return ""
    unit = pack["translations"].get(passage_id)
    if not unit:
        return ""
    esc = html.escape
    pages = "–".join(str(p) for p in unit["printedPages"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English rendering" hidden' if dynamic else ''
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'Max Müller, 1884 · historical English translation · printed p. {pages} · '
            f'<a href="{esc(pack["review"]["evidence"])}">Source and editorial review</a>.</p>'
            f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(unit["editionNote"])}</p></div>')


def katha_historical_context(pack, passage_id, dynamic=False):
    if (not pack or pack.get("book") != "katha-upanishad"
            or pack.get("language") != "en"
            or pack.get("edition", {}).get("kind") != "historical-english-translation"):
        return ""
    unit = pack["translations"].get(passage_id)
    if not unit:
        return ""
    esc = html.escape
    pages = "–".join(str(p) for p in unit["printedPages"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English rendering" hidden' if dynamic else ''
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'Max Müller, 1884 · historical English translation · printed p. {pages} · '
            f'<a href="{esc(pack["review"]["evidence"])}">Source and editorial review</a>.</p>'
            f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(unit["editionNote"])}</p></div>')


def prashna_historical_context(pack, passage_id, dynamic=False):
    if (not pack or pack.get("book") != "prashna-upanishad"
            or pack.get("language") != "en"
            or pack.get("edition", {}).get("kind") != "historical-english-translation"):
        return ""
    unit = pack["translations"].get(passage_id)
    if not unit:
        return ""
    esc = html.escape
    pages = "–".join(str(p) for p in unit["printedPages"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English rendering" hidden' if dynamic else ''
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'Max Müller, 1884 · historical English translation · printed p. {pages} · '
            f'<a href="{esc(pack["review"]["evidence"])}">Source and editorial review</a>.</p>'
            f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(unit["editionNote"])}</p></div>')


def taittiriya_historical_context(pack, passage_id, dynamic=False):
    if (not pack or pack.get("book") != "taittiriya-upanishad"
            or pack.get("language") != "en"
            or pack.get("edition", {}).get("kind") != "historical-english-translation"):
        return ""
    unit = pack["translations"].get(passage_id)
    if not unit:
        return ""
    esc = html.escape
    pages = "–".join(str(p) for p in unit["printedPages"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English rendering" hidden' if dynamic else ''
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'Max Müller, 1884 · historical English translation · printed p. {pages} · '
            f'<a href="{esc(pack["review"]["evidence"])}">Source and editorial review</a>.</p>'
            f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(unit["editionNote"])}</p></div>')


def aitareya_historical_context(pack, passage_id, dynamic=False):
    if (not pack or pack.get("book") != "aitareya-upanishad"
            or pack.get("language") != "en"
            or pack.get("edition", {}).get("kind") != "historical-english-translation"):
        return ""
    unit = pack["translations"].get(passage_id)
    if not unit:
        return ""
    esc = html.escape
    pages = "–".join(str(p) for p in unit["printedPages"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English rendering" hidden' if dynamic else ''
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'Max Müller, 1879 · historical English translation · printed p. {pages} · '
            f'<a href="{esc(pack["review"]["evidence"])}">Source and editorial review</a>.</p>'
            f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(unit["editionNote"])}</p></div>')


def yoga_historical_context(pack, passage_id, dynamic=False):
    if (not pack or pack.get("book") != "patanjali-yoga-sutras"
            or pack.get("language") != "en"
            or pack.get("edition", {}).get("kind") != "historical-english-translation"):
        return ""
    unit = pack["translations"].get(passage_id)
    if not unit:
        return ""
    esc = html.escape
    pages = "–".join(str(p) for p in unit["printedPages"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English rendering" hidden' if dynamic else ''
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'James Haughton Woods, 1914 · historical English translation · printed p. {pages} · '
            f'<a href="{esc(pack["review"]["evidence"])}">Source and editorial review</a>.</p>'
            f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(unit["editionNote"])}</p></div>')


def devi_historical_context(pack, passage_id, dynamic=False):
    if (not pack or pack.get("book") != "devi-mahatmya"
            or pack.get("language") != "en"
            or pack.get("edition", {}).get("kind") != "historical-english-translation"):
        return ""
    unit = pack["translations"].get(passage_id)
    if not unit:
        return ""
    esc = html.escape
    pages = "–".join(str(p) for p in unit["printedPages"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English rendering" hidden' if dynamic else ''
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'F. Eden Pargiter, 1904 · historical English translation · printed p. {pages} · '
            f'<a href="{esc(pack["review"]["evidence"])}">Source and editorial review</a>.</p>'
            f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(unit["editionNote"])}</p></div>')


def np_historical_context(pack, passage_id, dynamic=False):
    credits = {"narayana-upanishad": "K. Nārāyaṇasvāmi Aiyar, 1914",
               "paduka-panchaka": "Arthur Avalon, 1924",
               "brahma-sutra": "George Thibaut, 1890"}
    if (not pack or pack.get("book") not in credits or pack.get("language") != "en"
            or pack.get("edition", {}).get("kind") != "historical-english-translation"):
        return ""
    unit = pack["translations"].get(passage_id)
    if not unit:
        return ""
    credit = credits[pack["book"]]
    evidence = pack["review"]["evidence"]
    if pack["book"] == "brahma-sutra":
        from hooks.reader_translations import (BRAHMA_PRINT, BRAHMA_PARTII_PRINT, BRAHMA_PARTII_REVIEW_FOR,
                                               BRAHMA_PARTII_SOURCE_URL, BRAHMA_PARTI_SOURCE_URL,
                                               BRAHMA_PARTII_PDF_SHA256)
        if passage_id in BRAHMA_PARTII_PRINT:
            cohort = pack.get("reviewCohorts", {}).get(unit.get("reviewId"), {})
            if (unit.get("reviewId") != BRAHMA_PARTII_REVIEW_FOR[passage_id]
                    or cohort.get("edition", {}).get("year") != 1896
                    or cohort.get("edition", {}).get("translator") != "George Thibaut"
                    or cohort.get("edition", {}).get("sourceURL") != BRAHMA_PARTII_SOURCE_URL
                    or cohort.get("edition", {}).get("sourcePDFSha256") != BRAHMA_PARTII_PDF_SHA256
                    or cohort.get("review", {}).get("evidence") != BRAHMA_PARTII_SOURCE_URL):
                raise ValueError("Invalid historical Brahma Sutra Part II attribution")
            credit = "George Thibaut, 1896"
            evidence = cohort["review"]["evidence"]
        elif (passage_id not in BRAHMA_PRINT or "reviewId" in unit
              or evidence != BRAHMA_PARTI_SOURCE_URL):
            raise ValueError("Invalid historical Brahma Sutra Part I attribution")
    esc = html.escape
    pages = "–".join(str(p) for p in unit["printedPages"])
    attr = ' data-reader-translation-context="en" data-reader-translation-title="Historical English rendering" hidden' if dynamic else ''
    return (f'<div{attr}><p class="hdc-reader-credit" lang="en" translate="no">'
            f'{credit} · historical English translation · printed p. {pages} · '
            f'<a href="{esc(evidence)}">Source and edition notes</a>.</p>'
            f'<p class="hdc-reader-credit" lang="en" translate="no"><strong>Edition note:</strong> {esc(unit["editionNote"])}</p></div>')


def meaning_markup(meanings, passage_id):
    """Provide the same approved Hindi/English text when scripts are unavailable."""
    esc = html.escape
    parts = []
    for code, label in (("hi", "Hindi"), ("en", "English")):
        pack = meanings.get(code)
        unit = pack and pack["translations"].get(passage_id)
        if unit:
            review = pack["review"]
            historical = isha_historical_context(pack, passage_id) or gita_historical_context(pack, passage_id) or kena_historical_context(pack, passage_id) or shvet_historical_context(pack, passage_id) or mundaka_historical_context(pack, passage_id) or katha_historical_context(pack, passage_id) or prashna_historical_context(pack, passage_id) or taittiriya_historical_context(pack, passage_id) or aitareya_historical_context(pack, passage_id) or yoga_historical_context(pack, passage_id) or devi_historical_context(pack, passage_id) or np_historical_context(pack, passage_id)
            if historical:
                rendered = esc(unit["text"])
                if pack.get("book") in {"kena-upanishad", "shvetashvatara-upanishad"}:
                    rendered = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", rendered)
                parts.append(
                    '<details class="hdc-practice-details"><summary>Historical English rendering</summary>'
                    f'<p lang="en" translate="no">{rendered}</p>{historical}</details>'
                )
            else:
                parts.append(
                    f'<details class="hdc-practice-details"><summary>Reviewed {label} translation</summary>'
                    f'<p lang="{code}" translate="no">{esc(unit["text"])}</p>'
                    f'<p class="hdc-reader-credit">{esc(review["rightsNote"])} '
                    f'<a href="{esc(review["evidence"])}">Source and review</a></p></details>'
                )
    return "<noscript>" + "".join(parts) + "</noscript>" if parts else ""


def render(book, page, all_pages, meanings=None, *, page_index=None):
    esc = html.escape
    from hooks.reader_translations import digest
    relative = lambda path: posixpath.relpath(path, page["path"]) + "/"
    original_script = ' data-reader-roman-original' if roman_sanskrit(book) else ""
    if book["id"] in HISTORICAL_ENGLISH:
        original_script += ' data-reader-historical-english'
    meanings = meanings or {}
    chapter = page["chapter"]
    context_id = f'{book["id"]}-{chapter["number"]}'
    back_label = "Edition overview" if book["id"] == "hanuman-chalisa" else "Choose another chapter"
    export_markup = ""
    if verse_index_enabled():
        from hooks.reader_passage_export import credits
        from hooks.reader_glossary import panel as glossary
        export_markup = credits(book, page, relative)
    parallel_controls = (
        '<div class="hdc-reader-language" data-reader-parallel-controls hidden>'
        '<label>Reading language <select data-reader-parallel aria-describedby="reader-parallel-hint">'
        '<option value="original" selected>Original text only</option><option value="interface">Match site language</option>'
        '<option value="en">English</option><option value="hi" lang="hi">हिन्दी</option><option value="mr" lang="mr">मराठी</option>'
        '<option value="gu" lang="gu">ગુજરાતી</option><option value="bn" lang="bn">বাংলা</option>'
        '<option value="pa" lang="pa">ਪੰਜਾਬੀ</option><option value="te" lang="te">తెలుగు</option>'
        '<option value="kn" lang="kn">ಕನ್ನಡ</option><option value="ml" lang="ml">മലയാളം</option>'
        '<option value="ta" lang="ta">தமிழ்</option></select></label>'
        '<p id="reader-parallel-hint">The reading script stays visible. Choose a reviewed translation where available.</p>'
        '</div>'
    ) if verse_index_enabled() and book["language"] != "en" else ""
    listen = listen_panel(book, page, relative)
    shortcuts = ""
    if verse_index_enabled() and page["passages"]:
        first = esc(page["passages"][0]["id"])
        listen_link = ""
        if listen:
            hidden = ' hidden' if 'data-reader-listen hidden' in listen else ''
            listen_link = (f'<span data-reader-listen-shortcut{hidden}><a href="#reader-listen-shortcut-target" data-i18n="readerShortcutListen">'
                           'Jump to listening controls</a></span>')
        shortcuts = (
            '<nav data-reader-shortcuts aria-label="Reading shortcuts" data-i18n-aria="readerShortcuts"><p>'
            f'<a href="#{first}" data-i18n="readerShortcutFirst">Jump to first passage</a>{listen_link}'
            '<a href="#reader-edition-sources" data-i18n="readerShortcutSources">Jump to edition sources</a></p></nav>'
        )
    out = [f'# {page["title"]}\n', '<p><a href="' + relative("reader") + '">All books</a> · <a href="'+relative('reader/'+book['id'])+'">'+back_label+'</a></p>',
           ('<p>Historical English translation · Select a passage to bookmark or mark read.</p>' if book["language"] == "en" else
            '<p>Original text · Select a passage to bookmark or mark read.</p>'),
           f'<section class="hdc-practice hdc-reader" data-reader data-reader-book="{esc(book["id"])}"{original_script} aria-label="{"Historical English translation reader" if book["language"] == "en" else "Original-language book reader"}">', shortcuts]
    if book["id"] == "bhagavad-gita" and chapter["number"] == 1:
        from hooks.reader_study import PAGE as study_page
        link = relative(study_page.rstrip("/"))
        out.insert(3, f'<p class="hdc-reader-credit"><a href="{esc(link)}">English and Hindi study translations — provisional, not independently reviewed</a></p>')
    # Keep the first original passage in reading order before optional tools.
    reader_controls = controls(bool(export_markup), len(page["passages"]) > 1)
    if book["language"] == "en":
        reader_controls = reader_controls.replace("Original text or passage number", "English text or paragraph number").replace("the full original remains available", "the full translation remains available")
    chapter_tools = [listen, reader_controls, parallel_controls, export_markup,
                     offline_gita_link(book, page, relative),
                     ('<p data-reader-translation-status role="status" aria-live="polite">Historical English translation preserved. No aligned original or other translation is supplied.</p>'
                      if book["language"] == "en" else
                      '<p data-reader-translation-status role="status" aria-live="polite">Original text is preserved. When the selected interface language has a reviewed translation for this passage, it appears separately.</p>')]
    if projected_sanskrit(book):
        out.insert(3, '<p data-reader-script-note>Sanskrit is shown in Devanagari, rendered from the credited IAST edition. '
                   'Open “Source text in IAST” for the exact source spelling. Any held passages are labeled in place.</p>')
    if book["id"] == "atharvaveda-paippalada":
        out.insert(3, '<p data-reader-script-note>Original source IAST is retained with its Vedic accents and editorial marks. Source numbering is preserved. This research witness is distinct from the Śaunaka recension.</p>')
    if book["id"] == "adhyatma-ramayanam-kilippattu":
        out.insert(3, '<p data-reader-script-note>Original Malayalam. Displayed line ranges are section-local reading aids; the source’s own numbering is preserved in the text.</p>')
    if verse_index_enabled():
        ids = {passage["id"] for passage in page["passages"]}
        coverage = [f'{label}: {len(ids & pack["translations"].keys())} of {len(ids)} passages'
                    for code, label in (("hi", "Hindi"), ("en", "English"))
                    if (pack := meanings.get(code)) and ids & pack["translations"].keys()]
        if coverage:
            chapter_tools.append('<p data-reviewed-meaning-coverage>Reviewed meanings on this page · '
                       + ' · '.join(coverage) + '.</p>')
        elif original_script:
            chapter_tools.append('<p data-reviewed-meaning-coverage>No reviewed Hindi or English meanings are available on this page.</p>')
    if verse_index_enabled():
        from hooks.reader_speaker_view import panel as speaker_view
        chapter_tools.append(speaker_view(book, page))
        from hooks.reader_private_notes import annotations
        chapter_tools.append(annotations())
        if book["id"] == "bhagavad-gita" and page["chapter"]["number"] == 13:
            target = relative("reader/compare-gita-editions")
            chapter_tools.append(f'<p><a href="{esc(target)}">Compare chapter 13 edition numbering</a></p>')
    if page.get("sections"):
        out.append('<nav aria-label="Chalisa sections"><ul>' +
                   ''.join(f'<li><a href="#{esc(pid)}">{esc(label)}</a></li>' for pid,label in page["sections"].items()) + '</ul></nav>')
    if page["part"] == 1 and page["chapter"].get("openingNote"):
        out.append(passage_markup(book, chapter["openingNote"], context_id + "-openingNote",
                                  book["language"], "hdc-reader-credit", opening=True))
    for passage_index, passage in enumerate(page["passages"]):
        if passage["id"] in page.get("sections", {}):
            out.append(f'<h2 class="hdc-reader-section-title">{esc(page["sections"][passage["id"]])}</h2>')
        verse = passage_markup(book, passage["text"], passage["id"],
                               passage.get("language", book["language"]), "hdc-verse")
        terms = glossary(book, passage) if verse_index_enabled() else ""
        verse_recording = ""
        if os.getenv("HDC_ROUND2_PREVIEW") == "1":
            from hooks.reader_single_verse_audio import recording_control
            verse_recording = recording_control(book, passage, relative)
        translation_credit = ""
        if verse_index_enabled() and passage["id"] == "gita-2-47":
            review = relative("reader/review/gita-2-47")
            translation_credit = f'<p class="hdc-reader-credit"><a href="{esc(review)}">Annie Besant, 1922 · Source and review</a></p>'
        translation_credit += isha_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += gita_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += kena_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += shvet_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += mundaka_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += katha_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += prashna_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += taittiriya_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += aitareya_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += yoga_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += devi_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        translation_credit += np_historical_context(meanings.get("en"), passage["id"], dynamic=True)
        next_link = ""
        if verse_index_enabled() and passage_index + 1 < len(page["passages"]):
            next_id = esc(page["passages"][passage_index + 1]["id"])
            next_link = f' · <a href="#{next_id}">Next passage</a>'
        from hooks.reader_corpus_level10 import passage_credit
        source = passage_credit(book, passage)
        if book["id"] == "kaushitaki-upanishad":
            from hooks.reader_corpus_kaushitaki1861 import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "manache-shlok-1891":
            from hooks.reader_corpus_manache1891 import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "kaivalya-upanishad":
            from hooks.reader_corpus_level50 import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "narayana-upanishad":
            from hooks.reader_corpus_narayana import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "shvetashvatara-upanishad":
            from hooks.reader_corpus_shvetashvatara import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "paduka-panchaka":
            from hooks.reader_corpus_paduka1924 import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "kaushitaki-upanishad-cowell-1861":
            from hooks.reader_corpus_cowell1861 import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "shvetashvatara-upanishad-muller-1884":
            from hooks.reader_corpus_muller1884 import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "sanatsujatiya-telang-1882":
            from hooks.reader_corpus_telang1882 import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "maitri-upanishad-muller-1884":
            from hooks.reader_corpus_maitri1884 import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "kena-upanishad-muller-1879":
            from hooks.reader_corpus_kena1879 import passage_credit as print_credit
            source += print_credit(book, passage)
        elif book["id"] == "kaivalya-upanishad-aiyar-1914":
            from hooks.reader_corpus_aiyar1914 import passage_credit as print_credit
            source += print_credit(book, passage)
        if book["id"] == "atharvaveda-paippalada" and passage["id"] == "atharvaveda-paippalada-20-51-9":
            ref = "atharvaveda-paippalada-8-16-8"
            target = next(p["path"] for p in all_pages if any(v["id"] == ref for v in p["passages"]))
            source += f'<p class="hdc-reader-credit"><a href="{esc(relative(target.rstrip("/")))}#{ref}">Open the source-referenced passage PS 8.16.8</a></p>'
        out.append(f'<article id="{passage["id"]}" tabindex="-1" data-reader-passage data-reader-source-sha256="{digest(passage["text"])}"><h2>{esc(passage["label"])}</h2>{verse}<details class="hdc-practice-details" data-reader-translation hidden><summary>Reviewed translation</summary><p data-reader-translation-text></p>{translation_credit}</details><p><a href="#{passage["id"]}">Permanent passage link</a>{next_link}</p>{terms}{verse_recording}{source}</article>{meaning_markup(meanings, passage["id"])}')
        if passage_index == 0:
            out.extend(chapter_tools)
    if not page["passages"]:
        out.extend(chapter_tools)
    out.extend(['<details class="hdc-practice-details"><summary>My local reading history</summary><p>Only explicit read marking adds an entry. Up to 50 entries stay in this browser. Clearing this page’s progress also clears that history; other pages’ flags remain.</p><ol data-reader-history-items class="notranslate" translate="no"></ol></details>',
                '<p data-reader-status role="status" aria-live="polite"></p>',
                '<label data-reader-link hidden>Passage link (copy manually if needed)<input type="text" readonly></label><label data-reader-citation hidden>Passage citation (copy manually if needed)<textarea rows="3" readonly></textarea></label></section>'])
    if export_markup:
        # Keep the manual-copy field inside the reader, before its closing markup.
        label = "Historical translation passage" if book["language"] == "en" else "Original passage"
        out.insert(-1, f'<label data-reader-full-fallback hidden>{label} and edition source (copy manually)<textarea rows="6" readonly></textarea></label>')
    if os.getenv("HDC_ROUND2_PREVIEW") == "1" and book["id"] == "bhagavad-gita" and page["chapter"]["number"] == 2:
        src = relative("javascripts") + "single-verse-audio.js"
        out.append(f'<script defer src="{esc(src)}"></script>')
    index = all_pages.index(page) if page_index is None else page_index
    out.append('<nav aria-label="Book reading order"><ul>')
    for label, neighbour in [('Previous reading page', index - 1), ('Next reading page', index + 1)]:
        if 0 <= neighbour < len(all_pages):
            target = all_pages[neighbour]
            out.append(f'<li><a href="{relative(target["path"].rstrip("/"))}">{label}: {esc(target["title"])}</a></li>')
    out.append('</ul></nav>')
    asset = relative('assets/reader-books').rstrip('/') + '/'
    if chapter.get("closingNote") and page["passages"][-1] is chapter["passages"][-1]:
        out.append(passage_markup(book, chapter["closingNote"], context_id + "-closingNote",
                                  book["language"], "hdc-reader-credit"))
    if book["id"] == "kaivalya-upanishad-aiyar-1914":
        from hooks.reader_corpus_aiyar1914 import footnotes
        out.append(footnotes(book))
    if shortcuts:
        out.append('<h2 id="reader-edition-sources" tabindex="-1">Edition sources</h2>')
    credit = source_credit(book, relative)
    if credit:
        out.append(credit)
    if book['id']=='ramcharitmanas':
        out.append(f'<p class="hdc-reader-credit">Database credit: <a href="https://github.com/bhavykhatri/DharmicData">DharmicData contributors</a> · <a href="{asset}MANAS-ODBL.txt">ODbL 1.0</a> · <a href="{asset}ramcharitmanas.json">Database copy</a></p>')
    elif book['id']=='mahabharata':
        out.append(f'<p class="hdc-reader-credit"><a href="{chapter["sourceUrl"]}">The Sanskrit Library — Scharf / Ahlborn (2010)</a> · <a href="{asset}MAHABHARATA-LICENCE.txt">CC BY-NC-SA 3.0 and full credits</a> · SLP1 transcribed into Devanagari · <a href="{asset}mahabharata.json">Database copy</a></p>')
    elif book['id']=='valmiki-ramayana':
        out.append(f'<p class="hdc-reader-credit"><a href="https://sa.wikisource.org/w/index.php?oldid={chapter["sourceRevision"]}">Sanskrit Wikisource contributors — source revision {chapter["sourceRevision"]}</a> · <a href="{asset}VALMIKI-LICENCE.txt">CC BY-SA 4.0</a> · Formatting adapted · <a href="{asset}valmiki-ramayana.json">Database copy</a></p>')
    if book["id"] in UNNUMBERED_HISTORICAL_ENGLISH:
        out.append('<noscript>The historical English translation and reading-order links on this page work without JavaScript. Private progress controls require JavaScript.</noscript>')
    else:
        out.append('<noscript>The complete original text and reading-order links on this page work without JavaScript. Private progress controls require JavaScript.</noscript>')
    return '\n'.join(out)


def generated_pages(*, books=None, assets=None):
    """Render a validated build-local snapshot, or load and validate standalone."""
    if (books is None) != (assets is None):
        raise ValueError("Reader generation requires both books and assets, or neither")
    if books is None:
        from hooks.reader_translations import collect
        books = load_books()
        _, assets = collect(books)
    for book in books:
        root = f'assets/reader-translations/{book["id"]}/'
        meanings = {code: json.loads(assets[key]) for code in ("hi", "en")
                    if (key := root + code + ".json") in assets}
        yield 'reader/'+book['id']+'/index.md',book['title'],contents(book)
        book_pages = pages(book)
        for page_index, page in enumerate(book_pages):
            yield page['path'] + 'index.md', page['title'], render(book, page, book_pages, meanings, page_index=page_index)
