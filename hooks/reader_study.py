"""Owner-authorized provisional study edition, separate from reviewed Reader packs."""
from __future__ import annotations

import hashlib
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "data/reader-books/bhagavad-gita.json"
DRAFT = ROOT / "review/reader-translation-drafts/bhagavad-gita/chapter-1.json"
# The owner's publication authorization covers only this exact 47×2 snapshot.
# A changed draft or source requires a new explicit publication decision.
SOURCE_SHA = "7669258a869eba553dfbfac488ba3c948d7b5db071640d6155ac7c667958c686"
APPROVED_SHA = "171e1b7cb578cd69e3b6cd3f61dd32e497b0c57de978aa62134d131c2f1bd1dd"
PAGE = "reader/bhagavad-gita/chapter-1-study/"
TITLE = "Bhagavad Gita · Chapter 1 — Provisional Hindi and English study translations"
ORIGIN = "https://github.com/gita/gita/blob/c6fce39595445768876ddbb8d1268a9c935e1d2b"


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def approved_units():
    raw, original = DRAFT.read_bytes(), SOURCE.read_bytes()
    if digest(raw) != APPROVED_SHA or digest(original) != SOURCE_SHA:
        raise ValueError("Provisional Gita edition changed; obtain new publication approval")
    draft, book = json.loads(raw), json.loads(original)
    if (draft["status"] != "draft" or draft["book"] != "bhagavad-gita"
            or draft["chapter"] != 1 or draft["sourceSha256"] != SOURCE_SHA):
        raise ValueError("Unexpected provisional Gita edition identity")
    passage = next(c for c in book["chapters"] if c["number"] == 1)["passages"]
    units, notes = draft["passages"], draft["reviewNotes"]
    if (len(passage) != 47 or set(units) != {p["id"] for p in passage}
            or not set(notes) <= set(units)):
        raise ValueError("Unexpected provisional Gita passage coverage")
    for p in passage:
        unit = units[p["id"]]
        if (unit["sourceSha256"] != digest(p["text"].encode("utf-8"))
                or any(not isinstance(unit.get(code), str) or not unit[code].strip()
                       for code in ("en", "hi"))):
            raise ValueError("Provisional translation source passage mismatch")
        yield p, unit, notes.get(p["id"], "")


def page():
    esc = html.escape
    out = [
        f"# {TITLE}\n",
        '<p><a href="../chapter-1/">Return to the original Sanskrit Chapter 1</a> · '
        '<a href="../">All Bhagavad Gita chapters</a></p>',
        '<section class="hdc-practice hdc-reader" aria-label="Provisional study translations">',
        '<p><strong>Provisional study edition · Owner-approved for publication, not independently reviewed.</strong> '
        'These are original AI-assisted translations of the committed Sanskrit witness, not a modern publisher’s translation. '
        'They are offered for study and comparison, not as definitive or independently certified meanings. '
        'Read the original Sanskrit alongside them; variants and interpretive questions are noted below.</p>',
        '<p lang="hi" class="notranslate" translate="no"><strong>अध्ययन के लिए प्रारम्भिक अनुवाद। प्रकाशन के लिए स्वामी की स्वीकृति प्राप्त है; स्वतंत्र भाषिक या शास्त्रीय समीक्षा अभी शेष है।</strong> मूल संस्कृत पाठ साथ में दिया गया है।</p>',
        '<p>All 47 entries have both English and Hindi translations (94 in total). '
        'This is Chapter 1 only; it is not a completed translation of the book or a reviewed Reader edition.</p>',
        '<p class="hdc-reader-credit">Source: <a href="' + ORIGIN + '/data/verse.json">pinned Gita Sanskrit witness</a> · '
        '<a href="' + ORIGIN + '/LICENSE">source Unlicense</a> · '
        '<a href="../../../assets/reader-books/GITA-UNLICENSE.txt">local source licence</a>. '
        'The source witness and original draft remain unchanged. Edition date: 23 December 2026.</p>',
        '<nav aria-label="Study translation sections"><p><a href="#study-gita-1-1">First verse</a> · '
        '<a href="#study-gita-1-10">Interpretive note at 1.10</a> · '
        '<a href="#study-gita-1-47">Last verse</a></p></nav>',
    ]
    for p, unit, note in approved_units():
        pid = esc(p["id"])
        out.extend([
            f'<article id="study-{pid}"><h2>{esc(p["label"])}</h2>',
            f'<p><a href="../chapter-1/#{pid}">Original passage in Sacred Reader</a></p>',
            f'<p class="hdc-verse notranslate" lang="sa" translate="no">{esc(p["text"])}</p>',
            '<h3>English · provisional</h3>',
            f'<p lang="en" class="notranslate" translate="no" data-study-language="en">{esc(unit["en"])}</p>',
            '<h3 lang="hi">हिन्दी · प्रारम्भिक अनुवाद</h3>',
            f'<p lang="hi" class="notranslate" translate="no" data-study-language="hi">{esc(unit["hi"])}</p>',
        ])
        if note:
            out.append(f'<p class="hdc-reader-credit"><strong>Source or interpretive note:</strong> {esc(note)}</p>')
        out.append('</article>')
    out.append('</section><p><a href="../chapter-1/">Back to the original Sanskrit chapter</a></p>')
    return "\n\n".join(out)
