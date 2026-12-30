"""Audit every hosted IAST passage, its Devanagari view and preserved source."""
import hashlib
import html
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.update(HDC_READER_ADDITIONS="1", HDC_CINEMATIC_REVIEW="1", HDC_ROUND1_PREVIEW="1")

from hooks.reader_books import load_books, pages, render, roman_sanskrit, projected_sanskrit
from hooks.reader_iast import EDITORIAL, HELD, devanagari, project, reverse
from hooks.reader_translations import review_inventory


# Short independent Sanskrit witnesses cross-check the spelling of words;
# the projection preserves the hosted witness's spacing and punctuation.
fixtures = [
    # Sanskrit Vidya, Yogasūtra 1.1 and 1.3.
    ("atha yogānuśāsanam", "अथ योगानुशासनम्"),
    ("tadā draṣṭuḥ svarūpe 'vasthānam", "तदा द्रष्टुः स्वरूपे ऽवस्थानम्"),
    # Sanskrit Wikisource, Brahmasūtra first pāda and Kaṭha first vallī.
    ("athāto brahmajijñāsā", "अथातो ब्रह्मजिज्ञासा"),
    ("uśan ha vai vājaśravasaḥ", "उशन् ह वै वाजश्रवसः"),
    # Character-level fixtures exercise the rendering alphabet and separators.
    ("kḷptā ṛtaṃ ṝ ḹ ai au", "कॢप्ता ऋतं ॠ ॡ ऐ औ"),
    ("tat tvam asi", "तत् त्वम् असि"),
    ("namo'stu / oṃ //", "नमोऽस्तु / ओं //"),
    ("// " + EDITORIAL + " //", "// " + EDITORIAL + " //"),
]
for source, expected in fixtures:
    assert devanagari(source) == expected, (source, devanagari(source))
    assert reverse(expected) == source
for unsupported in ["svāmin âüḥ", "ṇī\u0300am", "<mark>"]:
    try:
        devanagari(unsupported)
    except ValueError:
        pass
    else:
        raise AssertionError("Unverified input was projected")

books = load_books()
inventory = review_inventory(books)["books"]
roman_books = [book for book in books if projected_sanskrit(book)]
assert len(roman_books) == 11
assert {b["id"]: sum(len(c["passages"]) for c in b["chapters"]) for b in roman_books}["yajnavalkya-smriti"] == 1011
converted = notes = 0
holds = set()
for book in roman_books:
    book_pages = pages(book)
    for page in book_pages:
        body = render(book, page, book_pages)
        units = {m[1]: m[0] for m in re.finditer(r'<article id="([^"]+)".*?</article>', body, re.S)}
        for passage in page["passages"]:
            pid, source = passage["id"], passage["text"]
            verse = units[pid]
            assert hashlib.sha256(source.encode()).hexdigest() in verse
            assert f'href="#{pid}"' in verse
            assert "<br>".join(html.escape(line) for line in source.split("\n")) in verse
            output, reason = project(source, pid)
            if output is None:
                assert reason and "data-reader-script-hold" in verse and 'lang="sa-Deva"' not in verse
                holds.add(pid)
            else:
                assert 'class="hdc-verse notranslate" lang="sa-Deva"' in verse
                assert 'data-reader-transliteration' in verse and 'lang="sa-Latn"' in verse
                assert reverse(output) == source
                converted += 1
        chapter = page["chapter"]
        if page["part"] == 1 and chapter.get("openingNote"):
            assert 'lang="sa-Deva" translate="no" data-reader-opening' in body
            notes += 1
        if chapter.get("closingNote") and page["passages"][-1] is chapter["passages"][-1]:
            assert devanagari(chapter["closingNote"]).split("\n")[0] in body
            notes += 1
assert holds == HELD.keys()
assert (converted, len(holds), notes) == (3332, 2, 43)
assert sum(book["languages"]["hi"]["reviewedPassages"] for book in inventory.values()) == 0
assert {slug: book["languages"]["en"]["reviewedPassages"] for slug, book in inventory.items()
        if book["languages"]["en"]["reviewedPassages"]} == {"bhagavad-gita": 582, "isha-upanishad": 18, "kena-upanishad": 28, "shvetashvatara-upanishad": 68, "mundaka-upanishad": 44, "katha-upanishad": 79, "prashna-upanishad": 35, "taittiriya-upanishad": 36, "aitareya-upanishad": 21, "patanjali-yoga-sutras": 165, "devi-mahatmya": 287, "narayana-upanishad": 1, "paduka-panchaka": 5}
assert sum(book["languages"]["en"]["reviewedPassages"] for book in inventory.values()) == 1369
historical_english_emphases = {}
for book in books:
    if not roman_sanskrit(book):
        book_pages = pages(book)
        for page in book_pages:
            body = render(book, page, book_pages)
            assert ('data-reader-script-note' in body) == (book['id'] == 'adhyatma-ramayanam-kilippattu')
            assert 'data-reader-transliteration' not in body
            for verse in page["passages"]:
                lang = verse.get("language", book["language"])
                original = "<br>".join(html.escape(line) for line in verse["text"].split("\n"))
                if book["id"] in {"kaushitaki-upanishad-cowell-1861", "shvetashvatara-upanishad-muller-1884", "sanatsujatiya-telang-1882", "maitri-upanishad-muller-1884", "kena-upanishad-muller-1879"}:
                    # Only the exact historical English transcription uses paired
                    # asterisks to represent printed emphasis. Require the
                    # complete escaped text with semantic markup, not raw marks.
                    assert lang == "en"
                    parts = original.split("*")
                    assert len(parts) % 2 == 1
                    historical_english_emphases[book["id"]] = historical_english_emphases.get(book["id"],0) + len(parts) // 2
                    original = "".join(f"<em>{part}</em>" if i % 2 else part
                                       for i, part in enumerate(parts))
                assert f'<p class="hdc-verse notranslate" lang="{lang}" translate="no">{original}</p>' in body
assert historical_english_emphases == {"kaushitaki-upanishad-cowell-1861":12, "shvetashvatara-upanishad-muller-1884":38, "sanatsujatiya-telang-1882":122, "maitri-upanishad-muller-1884":245, "kena-upanishad-muller-1879":5}
print("PASS 11 IAST witnesses: 3,332 round-tripped passages, two exact-source holds, 43 opening/closing notes, hashed anchors and unchanged other scripts")

# Independently validate newly approved historical Yoga parallels.
import runpy
runpy.run_path(str(Path(__file__).with_name("test_reader_yoga1914.py")), run_name="__main__")
runpy.run_path(str(Path(__file__).with_name("test_reader_devi1904.py")), run_name="__main__")
runpy.run_path(str(Path(__file__).with_name("test_reader_narayana_paduka.py")), run_name="__main__")
