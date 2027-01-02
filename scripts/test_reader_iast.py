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
        if book["languages"]["en"]["reviewedPassages"]} == {"bhagavad-gita": 582, "isha-upanishad": 18, "kena-upanishad": 28, "shvetashvatara-upanishad": 68, "mundaka-upanishad": 44, "katha-upanishad": 79, "prashna-upanishad": 35, "taittiriya-upanishad": 36, "aitareya-upanishad": 21, "patanjali-yoga-sutras": 165, "devi-mahatmya": 287, "narayana-upanishad": 1, "paduka-panchaka": 5, "brahma-sutra": 197}
assert sum(book["languages"]["en"]["reviewedPassages"] for book in inventory.values()) == 1566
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


# Brahma Sutra: ninety-five owner-approved translation headings from the actual 1890
# historical edition. Test the entire canonical corpus; do not renumber holds.
import copy
import json
from unittest.mock import patch
from hooks import reader_translations as rt
from scripts.check_public_boundary import metadata_findings
brahma = next(b for b in books if b["id"] == "brahma-sutra")
brahma_source = rt.ROOT / "data/reader-additions/brahma-sutra.json"
brahma_raw = brahma_source.read_bytes()
brahma_passages = {p["id"]: p["text"] for c in brahma["chapters"] for p in c["passages"]}
assert len(brahma_passages) == 545
assert hashlib.sha256(brahma_raw).hexdigest() == rt.BRAHMA_SOURCE_SHA256
brahma_pack = json.loads(rt.BRAHMA_PACK.read_bytes())
brahma_units = brahma_pack["translations"]
brahma_selected = {f"brahma-sutra-1-2-{n}" for n in (2, 4, 5, 6, 10, 12, 17, 24, 30, 31)} | {f"brahma-sutra-1-1-{n}" for n in (1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, *range(13, 33))} | {f"brahma-sutra-1-3-{n}" for n in (1, 2, 4, 5, 8, 9, 13, 16, 17, 19, 28, 29, 41, 42, 43, 44)} | {f"brahma-sutra-1-4-{n}" for n in (2, 4, 6, 7, 8, 9, 12, 13, 17, 18, 20, 23, 24, 28, 29)} | {f"brahma-sutra-2-1-{n}" for n in (1, 3, 5, 6, 7, 8, 9, 10, 13, 16, 17, 19, 20, 23, 24, 25, 26, 27, 29, 30, 31, 33, 36)} | {f"brahma-sutra-2-2-{n}" for n in (6, 7, 9, 12, 13, 14, 15, 16, 19, 20, 21, 22, 24, 25, 26, 27, 28, 30, 33, 34, 38, 40, 42)} | {f"brahma-sutra-2-3-{n}" for n in (4, 7, 8, 9, 10, 15, 18, 19, 24, 25, 26, 31, 32, 33, 35, 36, 37, 38, 39, 43, 44, 46, 47, 48, 50, 51)}
brahma_selected |= {f"brahma-sutra-2-4-{n}" for n in (1, 3, 5, 6, 7, 8, 10, 11, 12, 14, 15, 17, 18)}
brahma_selected |= {f"brahma-sutra-3-1-{n}" for n in (1, 2, 3, 4, 6, 10, 11, 14, 15, 16, 17, 18, 22, 23, 26, 27)}
brahma_selected |= {f"brahma-sutra-3-2-{n}" for n in (3, 8, 9, 11, 12, 13, 14, 16, 17, 18)}
brahma_selected |= {f"brahma-sutra-3-2-{n}" for n in (21, 22, 23, 25, 29, 31, 32, 33, 34, 35, 36, 37, 38, 40)}
brahma_print_offsets = {"brahma-sutra-1-2-17": "1-2-16", "brahma-sutra-1-2-24": "1-2-23",
                        "brahma-sutra-1-2-30": "1-2-29", "brahma-sutra-1-2-31": "1-2-30",
                        "brahma-sutra-1-1-10": "1-1-9", "brahma-sutra-1-1-11": "1-1-10", "brahma-sutra-1-1-12": "1-1-11"}
brahma_print_offsets.update({f"brahma-sutra-1-1-{n}": f"1-1-{n-1}" for n in range(13,33)})
brahma_print_offsets.update({f"brahma-sutra-1-3-{n}": f"1-3-{n+1}" for n in (4, 5, 8, 9, 13, 16, 17, 19, 28, 29)})
brahma_print_offsets.update({f"brahma-sutra-1-3-{n}": f"1-3-{n-1}" for n in (41, 42, 43, 44)})
brahma_print_offsets.update({f"brahma-sutra-1-4-{n}": f"1-4-{n-1}" for n in (28, 29)})
brahma_print_offsets.update({f"brahma-sutra-2-1-{n}": f"2-1-{n-1}" for n in (13, 16, 17)})
brahma_print_offsets["brahma-sutra-2-1-36"] = "2-1-37"
brahma_print_offsets.update({
    "brahma-sutra-2-2-6": "2-2-8",
    "brahma-sutra-2-2-7": "2-2-9",
    "brahma-sutra-2-2-9": "2-2-10",
    "brahma-sutra-2-2-12": "2-2-13",
    "brahma-sutra-2-2-13": "2-2-14",
    "brahma-sutra-2-2-14": "2-2-15",
    "brahma-sutra-2-2-15": "2-2-16",
    "brahma-sutra-2-2-16": "2-2-17",
    "brahma-sutra-2-2-19": "2-2-20",
    "brahma-sutra-2-2-20": "2-2-21",
    "brahma-sutra-2-2-21": "2-2-22",
    "brahma-sutra-2-2-22": "2-2-23",
    "brahma-sutra-2-2-24": "2-2-25",
    "brahma-sutra-2-2-25": "2-2-26",
    "brahma-sutra-2-2-26": "2-2-27",
    "brahma-sutra-2-2-27": "2-2-28",
    "brahma-sutra-2-2-28": "2-2-29",
    "brahma-sutra-2-2-30": "2-2-32",
    "brahma-sutra-2-2-33": "2-2-35",
    "brahma-sutra-2-2-34": "2-2-36",
    "brahma-sutra-2-2-38": "2-2-41",
    "brahma-sutra-2-2-40": "2-2-43",
    "brahma-sutra-2-2-42": "2-2-45"
})
brahma_print_offsets.update({
    "brahma-sutra-2-3-4": "2-3-5",
    "brahma-sutra-2-3-7": "2-3-7",
    "brahma-sutra-2-3-8": "2-3-8",
    "brahma-sutra-2-3-9": "2-3-9",
    "brahma-sutra-2-3-10": "2-3-10",
    "brahma-sutra-2-3-15": "2-3-14",
    "brahma-sutra-2-3-18": "2-3-17",
    "brahma-sutra-2-3-19": "2-3-18",
    "brahma-sutra-2-3-24": "2-3-23",
    "brahma-sutra-2-3-25": "2-3-24",
    "brahma-sutra-2-3-26": "2-3-25",
    "brahma-sutra-2-3-31": "2-3-31",
    "brahma-sutra-2-3-32": "2-3-32",
    "brahma-sutra-2-3-33": "2-3-33",
    "brahma-sutra-2-3-35": "2-3-36",
    "brahma-sutra-2-3-36": "2-3-37",
    "brahma-sutra-2-3-37": "2-3-38",
    "brahma-sutra-2-3-38": "2-3-39",
    "brahma-sutra-2-3-39": "2-3-40",
    "brahma-sutra-2-3-43": "2-3-44",
    "brahma-sutra-2-3-44": "2-3-45",
    "brahma-sutra-2-3-46": "2-3-47",
    "brahma-sutra-2-3-47": "2-3-48",
    "brahma-sutra-2-3-48": "2-3-49",
    "brahma-sutra-2-3-50": "2-3-51",
    "brahma-sutra-2-3-51": "2-3-52",
})
brahma_print_offsets.update({
    "brahma-sutra-2-4-1": "2-4-1",
    "brahma-sutra-2-4-3": "2-4-4",
    "brahma-sutra-2-4-5": "2-4-6",
    "brahma-sutra-2-4-6": "2-4-7",
    "brahma-sutra-2-4-7": "2-4-8",
    "brahma-sutra-2-4-8": "2-4-9",
    "brahma-sutra-2-4-10": "2-4-11",
    "brahma-sutra-2-4-11": "2-4-12",
    "brahma-sutra-2-4-12": "2-4-13",
    "brahma-sutra-2-4-14": "2-4-16",
    "brahma-sutra-2-4-15": "2-4-17",
    "brahma-sutra-2-4-17": "2-4-20",
    "brahma-sutra-2-4-18": "2-4-21",
})
brahma_print_offsets.update({f"brahma-sutra-3-2-{n}": f"3-2-{n+1}" for n in (21, 22, 23, 25, 29, 31, 32, 33, 34, 35, 36, 37, 38, 40)})
assert len({unit["historicalPassageId"] for unit in brahma_units.values()}) == 197
part2_id = "thibaut-1896-part-ii-2-3"
part2_url = "https://archive.org/download/in.ernet.dli.2015.22559/2015.22559.The-Vedanta-sutras--Part-2.pdf"
part2_fourth_id = "thibaut-1896-part-ii-2-4"
part2_third_adhyaya_id = "thibaut-1896-part-ii-3-1"
part2_rest_id = "thibaut-1896-part-ii-3-1-rest"
part2_second_pada_id = "thibaut-1896-part-ii-3-2-first"
part2_second_pada_rest_id = "thibaut-1896-part-ii-3-2-rest"
rest_cohort = brahma_pack["reviewCohorts"][part2_rest_id]
assert rest_cohort["edition"]["year"] == 1896 and rest_cohort["edition"]["sourcePDFSha256"] == "31b1cb13bac9de89f18845a574428c1a8847c4fccf27c6a0b483ef56b93223b5"
assert rest_cohort["review"]["evidence"] == part2_url == rest_cohort["edition"]["sourceURL"]
assert [rest_cohort["edition"][k] for k in ("numberedPassages", "reviewedPassages", "heldNumberedPassages")] == [12, 7, 5]
assert set(brahma_pack["reviewCohorts"]) == {part2_id, part2_fourth_id, part2_third_adhyaya_id, part2_rest_id, part2_second_pada_id, part2_second_pada_rest_id}
second_pada_cohort = brahma_pack["reviewCohorts"][part2_second_pada_id]
assert second_pada_cohort["edition"]["year"] == 1896 and second_pada_cohort["edition"]["sourcePDFSha256"] == "31b1cb13bac9de89f18845a574428c1a8847c4fccf27c6a0b483ef56b93223b5"
assert second_pada_cohort["review"]["evidence"] == part2_url == second_pada_cohort["edition"]["sourceURL"]
assert [second_pada_cohort["edition"][k] for k in ("numberedPassages", "reviewedPassages", "heldNumberedPassages")] == [20, 10, 10]
second_pada_rest_cohort = brahma_pack["reviewCohorts"][part2_second_pada_rest_id]
assert second_pada_rest_cohort["edition"]["year"] == 1896 and second_pada_rest_cohort["edition"]["sourcePDFSha256"] == "31b1cb13bac9de89f18845a574428c1a8847c4fccf27c6a0b483ef56b93223b5"
assert second_pada_rest_cohort["review"]["evidence"] == part2_url == second_pada_rest_cohort["edition"]["sourceURL"]
assert [second_pada_rest_cohort["edition"][k] for k in ("numberedPassages", "reviewedPassages", "heldNumberedPassages")] == [20, 14, 6]
new_cohort = brahma_pack["reviewCohorts"][part2_third_adhyaya_id]
assert new_cohort["edition"]["year"] == 1896 and new_cohort["edition"]["sourcePDFSha256"] == "31b1cb13bac9de89f18845a574428c1a8847c4fccf27c6a0b483ef56b93223b5"
assert new_cohort["review"]["evidence"] == part2_url == new_cohort["edition"]["sourceURL"]
part2_fourth_cohort = brahma_pack["reviewCohorts"][part2_fourth_id]
assert part2_fourth_cohort["edition"]["year"] == 1896 and part2_fourth_cohort["edition"]["sourcePDFSha256"] == "31b1cb13bac9de89f18845a574428c1a8847c4fccf27c6a0b483ef56b93223b5"
assert part2_fourth_cohort["review"]["evidence"] == part2_url == part2_fourth_cohort["edition"]["sourceURL"]
part2_cohort = brahma_pack["reviewCohorts"][part2_id]
assert part2_cohort["edition"]["year"] == 1896 and part2_cohort["edition"]["sourcePDFSha256"] == "31b1cb13bac9de89f18845a574428c1a8847c4fccf27c6a0b483ef56b93223b5"
assert part2_url == part2_cohort["review"]["evidence"] == part2_cohort["edition"]["sourceURL"]
assert brahma_pack["edition"]["year"] == 1890 and brahma_pack["review"]["evidence"] == "https://archive.org/download/india.history.resource.90109/90109.pdf"
for canonical_id in brahma_selected:
    print_id = brahma_print_offsets.get(canonical_id, canonical_id.removeprefix("brahma-sutra-"))
    is_part2 = canonical_id.startswith(("brahma-sutra-2-3-", "brahma-sutra-2-4-", "brahma-sutra-3-1-", "brahma-sutra-3-2-"))
    unit = brahma_units[canonical_id]
    assert unit["historicalPassageId"] == f"brahma-sutra-thibaut-{1896 if is_part2 else 1890}-" + print_id
    if is_part2:
        assert unit["reviewId"] == (part2_second_pada_rest_id if canonical_id.startswith("brahma-sutra-3-2-") and int(canonical_id.rsplit("-", 1)[1]) >= 21 else part2_second_pada_id if canonical_id.startswith("brahma-sutra-3-2-") else part2_rest_id if canonical_id.startswith("brahma-sutra-3-1-") and int(canonical_id.rsplit("-", 1)[1]) >= 16 else part2_third_adhyaya_id if canonical_id.startswith("brahma-sutra-3-1-") else part2_fourth_id if canonical_id.startswith("brahma-sutra-2-4-") else part2_id)
        assert unit["sourceLeaves"] == [page + 11 for page in unit["printedPages"]]
        assert unit["sourceURL"] == part2_url + "#page=" + str(unit["sourceLeaves"][0])
    else:
        assert "reviewId" not in unit
        assert unit["sourceLeaves"] == [page + 130 for page in unit["printedPages"]]
        assert unit["sourceURL"] == brahma_pack["review"]["evidence"] + "#page=" + str(unit["sourceLeaves"][0])
for canonical_id in brahma_print_offsets:
    assert canonical_id.replace("brahma-sutra-", "").replace("-", ".") in brahma_units[canonical_id]["editionNote"]
    assert brahma_print_offsets[canonical_id].replace("-", ".") in brahma_units[canonical_id]["editionNote"]
brahma_held = {f"brahma-sutra-1-2-{n}" for n in (1, 3, 7, 8, 9, 11, 13, 14, 15, 16)} | {"brahma-sutra-1-1-9"} | {f"brahma-sutra-1-3-{n}" for n in (3, 6, 7, 10, 11, 12, 14, 15, 18, 20, 21, 22, 23, 24, 25, 26, 27, 30, *range(31, 41))} | {f"brahma-sutra-1-4-{n}" for n in (1, 3, 5, 10, 11, 14, 15, 16, 19, 21, 22, 25, 26, 27)} | {f"brahma-sutra-2-1-{n}" for n in (2, 4, 11, 12, 14, 15, 18, 21, 22, 28, 32, 34, 35)} | {f"brahma-sutra-2-2-{n}" for n in (1, 2, 3, 4, 5, 8, 10, 11, 17, 18, 23, 29, 31, 32, 35, 36, 37, 39, 41)} | {f"brahma-sutra-2-3-{n}" for n in (1, 2, 3, 5, 6, 11, 12, 13, 14, 16, 17, 20, 21, 22, 23, 27, 28, 29, 30, 34, 40, 41, 42, 45, 49, 52)}
brahma_held |= {f"brahma-sutra-2-4-{n}" for n in (2, 4, 9, 13, 16, 19)}
brahma_held |= {f"brahma-sutra-3-1-{n}" for n in (5, 7, 8, 9, 12, 13, 19, 20, 21, 24, 25)}
brahma_held |= {f"brahma-sutra-3-2-{n}" for n in (1, 2, 4, 5, 6, 7, 10, 15, 19, 20)}
brahma_held |= {f"brahma-sutra-3-2-{n}" for n in (24, 26, 27, 28, 30, 39)}
assert set(brahma_units) == brahma_selected and set(brahma_pack["heldPassages"]) == brahma_held
assert len(set(brahma_passages) - brahma_selected - brahma_held) == 204
assert {pid: u["printedPages"] for pid, u in brahma_units.items() if len(u["printedPages"]) > 1} == {"brahma-sutra-1-1-14": [66,67], "brahma-sutra-1-1-16": [67,68], "brahma-sutra-1-4-4": [245,246], "brahma-sutra-1-4-8": [252,253], "brahma-sutra-1-4-18": [272,273], "brahma-sutra-2-1-8": [309,310], "brahma-sutra-3-1-22": [126,127], "brahma-sutra-3-2-12": [153,154], "brahma-sutra-3-2-21": [166,167]}
assert not metadata_findings(brahma_pack)
assert all("audio" not in u for u in brahma_units.values())
assert brahma_passages["brahma-sutra-1-1-9"] == "pratijñāvirodhāt"
assert brahma_passages["brahma-sutra-1-1-10"] == "svāpyayāt"
assert brahma_passages["brahma-sutra-1-2-16"] == "ata eva ca sa brahma"
assert brahma_passages["brahma-sutra-1-2-17"] == "śrutopaniṣatkagatyabhidhānāc ca"
assert brahma_passages["brahma-sutra-1-3-3"] == "nānumānam atacchabdāt prāṇabhṛc ca"
assert brahma_passages["brahma-sutra-1-3-4"] == "bhedavyapadeśāt"
assert brahma_passages["brahma-sutra-2-1-11"] == "tarkāpratiṣṭhānād api"
assert brahma_passages["brahma-sutra-2-1-12"] == "anyathānumeyam iti ced evam apy anirmokṣaprasaṅgaḥ"
assert brahma_passages["brahma-sutra-2-1-18"] == "asadvyapadeśān neti cen na dharmāntareṇa vākyaśeṣādyukteḥ śabdāntarāc ca"
assert brahma_passages["brahma-sutra-2-1-10"] == brahma_passages["brahma-sutra-2-1-29"]
assert brahma_units["brahma-sutra-2-1-10"]["text"] != brahma_units["brahma-sutra-2-1-29"]["text"]
assert brahma_passages["brahma-sutra-2-2-1"] == "racanānupapatteś ca nānumānaṃ pravṛtteś ca"
assert "independently numbered printed headings 1 and 2" in brahma_pack["heldPassages"]["brahma-sutra-2-2-1"]
assert "different antecedent" in brahma_pack["heldPassages"]["brahma-sutra-2-2-8"]
assert brahma_passages["brahma-sutra-2-2-15"] == brahma_passages["brahma-sutra-2-2-22"]
assert brahma_units["brahma-sutra-2-2-15"]["text"] != brahma_units["brahma-sutra-2-2-22"]["text"]
assert not {"brahma-sutra-thibaut-1890-2-2-31", "brahma-sutra-thibaut-1890-2-2-38"} & {u["historicalPassageId"] for u in brahma_units.values()}
assert "cause; while" in brahma_units["brahma-sutra-2-2-20"]["text"]
brahma_index, brahma_assets = rt.collect(books)
brahma_key = "assets/reader-translations/brahma-sutra/en.json"
assert json.loads(brahma_assets[brahma_key]) == brahma_pack
assert brahma_index["books"]["brahma-sutra"]["languages"]["en"]["reviewedPassages"] == 197
assert brahma_index["books"]["brahma-sutra"]["languages"]["en"]["totalPassages"] == 545
brahma_pages = pages(brahma)
brahma_body = "".join(render(brahma, page, brahma_pages, {"en": brahma_pack}) for page in brahma_pages)
assert brahma_body.count('data-reader-translation-context="en"') == 197
assert brahma_body.count("George Thibaut, 1890 · historical English translation") == 236
assert brahma_body.count("George Thibaut, 1896 · historical English translation") == 158
assert brahma_body.count("<strong>Edition note:</strong>") == 394
articles = {m[1]: m[0] for m in re.finditer(r'<article id="([^"]+)".*?</article>', brahma_body, re.S)}
assert set(articles) == set(brahma_passages)
for pid, source_text in brahma_passages.items():
    article = articles[pid]
    assert rt.digest(source_text) in article and f'href="#{pid}"' in article
    if pid in brahma_units:
        unit = brahma_units[pid]
        assert unit["sourceSha256"] == rt.digest(source_text)
        assert unit["historicalTextSha256"] == rt.digest(unit["text"])
        assert 'data-reader-translation-context="en"' in article
        fallback = re.search(re.escape(article) + r"(<noscript>.*?</noscript>)", brahma_body, re.S).group(1)
        assert html.escape(unit["text"]) in fallback and html.escape(unit["editionNote"]) in fallback
        assert html.escape(unit["editionNote"]) in article
        part2 = pid.startswith(("brahma-sutra-2-3-", "brahma-sutra-2-4-", "brahma-sutra-3-1-", "brahma-sutra-3-2-"))
        credit = f"George Thibaut, {1896 if part2 else 1890} · historical English translation"
        wrong_credit = f"George Thibaut, {1890 if part2 else 1896}"
        evidence = html.escape(part2_url if part2 else brahma_pack["review"]["evidence"])
        for markup in (article, fallback):
            assert credit in markup and wrong_credit not in markup
            assert f'href="{evidence}">Source and edition notes</a>' in markup
    else:
        assert 'data-reader-translation-context="en"' not in article
        assert "George Thibaut, 1890" not in article and "George Thibaut, 1896" not in article
read_bytes = Path.read_bytes
for label in ("held", "outside", "text", "source-hash", "page", "note", "rights", "audio", "missing", "locator", "hold-reason", "historical-id-offset", "historical-id-duplicate"):
    altered = copy.deepcopy(brahma_pack)
    unit = altered["translations"]["brahma-sutra-1-2-2"]
    if label == "held":
        altered["translations"]["brahma-sutra-1-2-16"] = unit
    elif label == "outside":
        altered["translations"]["brahma-sutra-1-2-18"] = unit
    elif label == "text":
        unit["text"] += " changed"
    elif label == "source-hash":
        unit["sourceSha256"] = "0" * 64
    elif label == "page":
        unit["printedPages"] = [110]
    elif label == "note":
        unit["editionNote"] = "changed"
    elif label == "rights":
        altered["review"]["rightsNote"] = "unverified"
    elif label == "audio":
        unit["audio"] = "https://example.invalid/"
    elif label == "missing":
        altered["translations"].pop("brahma-sutra-1-2-2")
    elif label == "locator":
        unit["sourceLeaves"] = [1]
    elif label == "historical-id-offset":
        altered["translations"]["brahma-sutra-1-2-17"]["historicalPassageId"] = "brahma-sutra-thibaut-1890-1-2-17"
    elif label == "historical-id-duplicate":
        altered["translations"]["brahma-sutra-1-2-24"]["historicalPassageId"] = "brahma-sutra-thibaut-1890-1-2-16"
    else:
        altered["heldPassages"].pop("brahma-sutra-1-2-16")
    with patch.object(Path, "read_bytes", lambda self: json.dumps(altered).encode() if self == rt.BRAHMA_PACK else read_bytes(self)):
        try:
            rt.validate_brahma_historical(altered, rt.BRAHMA_PACK, brahma_passages, brahma)
        except ValueError:
            pass
        else:
            raise AssertionError(label)
# Demonstrate that even a freshly pinned malformed pack cannot silently
# re-index the printed edition or assign the same print heading twice.
for canonical_id, wrong_id in (("brahma-sutra-1-2-17", "1-2-17"), ("brahma-sutra-1-2-24", "1-2-16"), ("brahma-sutra-1-1-10", "1-1-10"), ("brahma-sutra-1-1-11", "1-1-9")):
    altered = copy.deepcopy(brahma_pack)
    altered["translations"][canonical_id]["historicalPassageId"] = "brahma-sutra-thibaut-1890-" + wrong_id
    altered_raw = json.dumps(altered).encode()
    with patch.object(rt, "BRAHMA_PACK_SHA256", hashlib.sha256(altered_raw).hexdigest()):
        with patch.object(Path, "read_bytes", lambda self: altered_raw if self == rt.BRAHMA_PACK else read_bytes(self)):
            try:
                rt.validate_brahma_historical(altered, rt.BRAHMA_PACK, brahma_passages, brahma)
            except ValueError:
                pass
            else:
                raise AssertionError("changed historical print mapping accepted: " + canonical_id)
for pid, field, bad in (("brahma-sutra-1-1-14", "printedPages", [66]), ("brahma-sutra-1-1-16", "sourceLeaves", [197]), ("brahma-sutra-1-1-25", "historicalPassageId", "brahma-sutra-thibaut-1890-1-1-25"),
                        ("brahma-sutra-1-1-26", "historicalPassageId", "brahma-sutra-thibaut-1890-1-1-26"),
                        ("brahma-sutra-1-1-27", "printedPages", [96]), ("brahma-sutra-1-1-29", "sourceLeaves", [228]),
                        ("brahma-sutra-1-1-31", "sourceSha256", "0" * 64), ("brahma-sutra-1-1-32", "text", "Changed"),
                        ("brahma-sutra-1-3-4", "historicalPassageId", "brahma-sutra-thibaut-1890-1-3-4"),
                        ("brahma-sutra-1-3-5", "printedPages", [160]), ("brahma-sutra-1-3-8", "sourceLeaves", [297]),
                        ("brahma-sutra-1-3-9", "historicalTextSha256", "0" * 64),
                        ("brahma-sutra-1-3-13", "historicalPassageId", "brahma-sutra-thibaut-1890-1-3-13"),
                        ("brahma-sutra-1-3-16", "printedPages", [181]), ("brahma-sutra-1-3-17", "sourceLeaves", [313]),
                        ("brahma-sutra-1-3-19", "historicalTextSha256", "0" * 64),
                        ("brahma-sutra-1-3-28", "historicalPassageId", "brahma-sutra-thibaut-1890-1-3-28"),
                        ("brahma-sutra-1-3-28", "printedPages", [210]), ("brahma-sutra-1-3-29", "sourceLeaves", [340]),
                        ("brahma-sutra-1-3-29", "historicalTextSha256", "0" * 64),
                        ("brahma-sutra-1-3-41", "historicalPassageId", "brahma-sutra-thibaut-1890-1-3-41"),
                        ("brahma-sutra-1-3-42", "printedPages", [233]), ("brahma-sutra-1-3-43", "sourceLeaves", [364]),
                        ("brahma-sutra-1-3-44", "historicalTextSha256", "0" * 64),
                        ("brahma-sutra-1-4-2", "historicalPassageId", "brahma-sutra-thibaut-1890-1-4-3"),
                        ("brahma-sutra-1-4-4", "printedPages", [245]), ("brahma-sutra-1-4-8", "sourceLeaves", [382]),
                        ("brahma-sutra-1-4-9", "historicalTextSha256", "0" * 64),
                        ("brahma-sutra-1-4-12", "sourceSha256", "0" * 64), ("brahma-sutra-1-4-13", "sourceURL", "https://example.invalid"),
                        ("brahma-sutra-1-4-17", "sourceSha256", "0" * 64), ("brahma-sutra-1-4-18", "printedPages", [272]),
                        ("brahma-sutra-1-4-18", "sourceLeaves", [402]), ("brahma-sutra-1-4-20", "historicalTextSha256", "0" * 64),
                        ("brahma-sutra-1-4-23", "sourceURL", "https://example.invalid"), ("brahma-sutra-1-4-24", "printedPages", [285]),
                        ("brahma-sutra-1-4-28", "historicalPassageId", "brahma-sutra-thibaut-1890-1-4-26"),
                        ("brahma-sutra-1-4-28", "historicalPassageId", "brahma-sutra-thibaut-1890-1-4-28"),
                        ("brahma-sutra-1-4-29", "historicalPassageId", "brahma-sutra-thibaut-1890-1-4-29"),
                        ("brahma-sutra-2-1-13", "historicalPassageId", "brahma-sutra-thibaut-1890-2-1-13"),
                        ("brahma-sutra-2-1-16", "historicalPassageId", "brahma-sutra-thibaut-1890-2-1-16"),
                        ("brahma-sutra-2-1-17", "historicalPassageId", "brahma-sutra-thibaut-1890-2-1-17"),
                        ("brahma-sutra-2-1-19", "historicalPassageId", "brahma-sutra-thibaut-1890-2-1-18"),
                        ("brahma-sutra-2-1-20", "historicalPassageId", "brahma-sutra-thibaut-1890-2-1-19"),
                        ("brahma-sutra-2-1-8", "printedPages", [309]),
                        ("brahma-sutra-2-1-8", "sourceLeaves", [439]),
                        ("brahma-sutra-2-1-10", "historicalTextSha256", "0" * 64),
                        ("brahma-sutra-2-1-1", "sourceSha256", "0" * 64),
                        ("brahma-sutra-2-1-5", "sourceURL", "https://example.invalid"),
                         ("brahma-sutra-2-1-36", "historicalPassageId", "brahma-sutra-thibaut-1890-2-1-35"),
                         ("brahma-sutra-2-1-36", "historicalPassageId", "brahma-sutra-thibaut-1890-2-1-36"),
                         ("brahma-sutra-2-1-36", "printedPages", [360]),
                         ("brahma-sutra-2-1-36", "sourceLeaves", [490]),
                         ("brahma-sutra-2-1-29", "historicalPassageId", "brahma-sutra-thibaut-1890-2-1-10"),
                         ("brahma-sutra-2-1-23", "historicalTextSha256", "0" * 64),
                         ("brahma-sutra-2-1-24", "sourceSha256", "0" * 64),
                         ("brahma-sutra-2-1-31", "sourceURL", "https://example.invalid")):
    altered = copy.deepcopy(brahma_pack)
    altered["translations"][pid][field] = bad
    altered_raw = json.dumps(altered).encode()
    with patch.object(rt, "BRAHMA_PACK_SHA256", hashlib.sha256(altered_raw).hexdigest()):
        with patch.object(Path, "read_bytes", lambda self: altered_raw if self == rt.BRAHMA_PACK else read_bytes(self)):
            try:
                rt.validate_brahma_historical(altered, rt.BRAHMA_PACK, brahma_passages, brahma)
            except ValueError:
                pass
            else:
                raise AssertionError("changed multi-page / offset / hash mapping accepted: " + pid)
# Combined printed headings must never be assigned to either individual canonical unit.
for numbers, printed in (((34, 35), 35), ((38, 39), 38)):
    for number in numbers:
        canonical_id = f"brahma-sutra-1-3-{number}"
        assert canonical_id in brahma_held and f"single printed 1.3.{printed}" in brahma_pack["heldPassages"][canonical_id]
        altered = copy.deepcopy(brahma_pack)
        unit = copy.deepcopy(altered["translations"]["brahma-sutra-1-3-41"])
        unit["historicalPassageId"] = f"brahma-sutra-thibaut-1890-1-3-{printed}"
        altered["translations"][canonical_id] = unit
        altered["heldPassages"].pop(canonical_id)
        altered_raw = json.dumps(altered).encode()
        with patch.object(rt, "BRAHMA_PACK_SHA256", hashlib.sha256(altered_raw).hexdigest()):
            with patch.object(Path, "read_bytes", lambda self: altered_raw if self == rt.BRAHMA_PACK else read_bytes(self)):
                try:
                    rt.validate_brahma_historical(altered, rt.BRAHMA_PACK, brahma_passages, brahma)
                except ValueError:
                    pass
                else:
                    raise AssertionError("combined historical heading split/duplicated: " + canonical_id)
# The six fourth-pada holds remain original-only even under a fresh pack hash.
for number in (1, 3, 5, 10, 11, 14):
    canonical_id = f"brahma-sutra-1-4-{number}"
    altered = copy.deepcopy(brahma_pack)
    unit = copy.deepcopy(altered["translations"]["brahma-sutra-1-4-2"])
    unit["historicalPassageId"] = f"brahma-sutra-thibaut-1890-1-4-{number}"
    altered["translations"][canonical_id] = unit
    altered["heldPassages"].pop(canonical_id)
    altered_raw = json.dumps(altered).encode()
    with patch.object(rt, "BRAHMA_PACK_SHA256", hashlib.sha256(altered_raw).hexdigest()):
        with patch.object(Path, "read_bytes", lambda self: altered_raw if self == rt.BRAHMA_PACK else read_bytes(self)):
            try:
                rt.validate_brahma_historical(altered, rt.BRAHMA_PACK, brahma_passages, brahma)
            except ValueError:
                pass
            else:
                raise AssertionError("unapproved fourth-pada heading accepted: " + canonical_id)
# Preserve the new six individual holds and the two canonical units in combined print 26.
for number in (15, 16, 19, 21, 22, 25, 26, 27):
    canonical_id = f"brahma-sutra-1-4-{number}"
    assert canonical_id in brahma_held
    if number in (26, 27):
        assert "single printed 1.4.26" in brahma_pack["heldPassages"][canonical_id]
    altered = copy.deepcopy(brahma_pack)
    unit = copy.deepcopy(altered["translations"]["brahma-sutra-1-4-28"])
    unit["historicalPassageId"] = f"brahma-sutra-thibaut-1890-1-4-{26 if number in (26, 27) else number}"
    altered["translations"][canonical_id] = unit
    altered["heldPassages"].pop(canonical_id)
    altered_raw = json.dumps(altered).encode()
    with patch.object(rt, "BRAHMA_PACK_SHA256", hashlib.sha256(altered_raw).hexdigest()):
        with patch.object(Path, "read_bytes", lambda self: altered_raw if self == rt.BRAHMA_PACK else read_bytes(self)):
            try:
                rt.validate_brahma_historical(altered, rt.BRAHMA_PACK, brahma_passages, brahma)
            except ValueError:
                pass
            else:
                raise AssertionError("new fourth-pada hold or combined print accepted: " + canonical_id)
# New second-adhyaya holds remain original-only. Canonical 11/12 share one print
# heading; canonical 18 spans two independently numbered print headings.
for number in (2, 4, 11, 12, 14, 15, 18, 21, 22, 28, 32, 34, 35):
    canonical_id = f"brahma-sutra-2-1-{number}"
    assert canonical_id in brahma_held
    if number in (11, 12):
        assert "single printed 2.1.11" in brahma_pack["heldPassages"][canonical_id]
    if number == 18:
        assert "two independently numbered printed headings 2.1.17" in brahma_pack["heldPassages"][canonical_id]
    if number == 35:
        assert "separately numbered independent headings" in brahma_pack["heldPassages"][canonical_id]
    altered = copy.deepcopy(brahma_pack)
    unit = copy.deepcopy(altered["translations"]["brahma-sutra-2-1-13"])
    unit["historicalPassageId"] = f"brahma-sutra-thibaut-1890-2-1-{11 if number in (11, 12) else 17 if number == 18 else number-1 if number in (14, 15) else number}"
    altered["translations"][canonical_id] = unit
    altered["heldPassages"].pop(canonical_id)
    altered_raw = json.dumps(altered).encode()
    with patch.object(rt, "BRAHMA_PACK_SHA256", hashlib.sha256(altered_raw).hexdigest()):
        with patch.object(Path, "read_bytes", lambda self: altered_raw if self == rt.BRAHMA_PACK else read_bytes(self)):
            try:
                rt.validate_brahma_historical(altered, rt.BRAHMA_PACK, brahma_passages, brahma)
            except ValueError:
                pass
            else:
                raise AssertionError("second-adhyaya hold, split or combined print accepted: " + canonical_id)
# Every new second-pada mapping must resist canonical renumbering and a
# repinned altered historical text/digest. Retain all 19 original-only holds.
def reject_second_pada_repin(altered, label):
    altered_raw = json.dumps(altered).encode()
    with patch.object(rt, "BRAHMA_PACK_SHA256", hashlib.sha256(altered_raw).hexdigest()):
        with patch.object(Path, "read_bytes", lambda self: altered_raw if self == rt.BRAHMA_PACK else read_bytes(self)):
            try:
                rt.validate_brahma_historical(altered, rt.BRAHMA_PACK, brahma_passages, brahma)
            except ValueError:
                return
    raise AssertionError("second-pada repinned mutation accepted: " + label)

for number in (6, 7, 9, 12, 13, 14, 15, 16, 19, 20, 21, 22, 24, 25, 26, 27, 28, 30, 33, 34, 38, 40, 42):
    canonical_id = f"brahma-sutra-2-2-{number}"
    altered = copy.deepcopy(brahma_pack)
    unit = altered["translations"][canonical_id]
    unit["historicalPassageId"] = f"brahma-sutra-thibaut-1890-2-2-{number}"
    reject_second_pada_repin(altered, canonical_id + " reindex")

    altered = copy.deepcopy(brahma_pack)
    unit = altered["translations"][canonical_id]
    unit["text"] += " changed"
    unit["historicalTextSha256"] = rt.digest(unit["text"])
    reject_second_pada_repin(altered, canonical_id + " changed text with fresh digest")

    altered = copy.deepcopy(brahma_pack)
    unit = altered["translations"][canonical_id]
    unit["printedPages"] = [unit["printedPages"][0] + 1]
    reject_second_pada_repin(altered, canonical_id + " changed page")

for canonical_number, extra_print in ((30, 31), (38, 38)):
    altered = copy.deepcopy(brahma_pack)
    altered["translations"][f"brahma-sutra-2-2-{canonical_number}"]["historicalPassageId"] = f"brahma-sutra-thibaut-1890-2-2-{extra_print}"
    reject_second_pada_repin(altered, f"unmapped print {extra_print}")

# Even a newly computed pack digest and historical-text digest cannot replace
# the visible original semicolon with the secondary transcription's colon.
altered = copy.deepcopy(brahma_pack)
unit = altered["translations"]["brahma-sutra-2-2-20"]
unit["text"] = unit["text"].replace("cause; while", "cause: while")
unit["historicalTextSha256"] = rt.digest(unit["text"])
reject_second_pada_repin(altered, "physical punctuation replaced with secondary")

for number in (1, 2, 3, 4, 5, 8, 10, 11, 17, 18, 23, 29, 31, 32, 35, 36, 37, 39, 41):
    canonical_id = f"brahma-sutra-2-2-{number}"
    assert canonical_id in brahma_held
    altered = copy.deepcopy(brahma_pack)
    unit = copy.deepcopy(altered["translations"]["brahma-sutra-2-2-6"])
    altered["translations"][canonical_id] = unit
    altered["heldPassages"].pop(canonical_id)
    reject_second_pada_repin(altered, canonical_id + " hold promotion")
# Mixed-volume exact negative gates; repinning the enclosing pack alone cannot
# silently relabel, reassign, relocate or edit either historical edition.
def reject_mixed_volume_repin(altered, label):
    altered_raw = json.dumps(altered).encode()
    with patch.object(rt, "BRAHMA_PACK_SHA256", hashlib.sha256(altered_raw).hexdigest()):
        with patch.object(Path, "read_bytes", lambda self: altered_raw if self == rt.BRAHMA_PACK else read_bytes(self)):
            try:
                rt.validate_brahma_historical(altered, rt.BRAHMA_PACK, brahma_passages, brahma)
            except ValueError:
                return
    raise AssertionError("mixed-volume repinned mutation accepted: " + label)

for number in (4, 7, 8, 9, 10, 15, 18, 19, 24, 25, 26, 31, 32, 33, 35, 36, 37, 38, 39, 43, 44, 46, 47, 48, 50, 51):
    pid = f"brahma-sutra-2-3-{number}"
    for field, wrong in (
        ("reviewId", "unapproved-cohort"),
        ("sourceURL", brahma_pack["review"]["evidence"] + "#page=" + str(brahma_units[pid]["printedPages"][0]+130)),
        ("sourceLeaves", [page+130 for page in brahma_units[pid]["printedPages"]]),
        ("historicalPassageId", brahma_units[pid]["historicalPassageId"].replace("1896", "1890")),
    ):
        altered = copy.deepcopy(brahma_pack)
        altered["translations"][pid][field] = wrong
        reject_mixed_volume_repin(altered, pid + " " + field)
    altered = copy.deepcopy(brahma_pack)
    unit = altered["translations"][pid]
    unit["text"] += " changed"
    unit["historicalTextSha256"] = rt.digest(unit["text"])
    reject_mixed_volume_repin(altered, pid + " changed text with fresh digest")

for number in (1, 2, 3, 5, 6, 11, 12, 13, 14, 16, 17, 20, 21, 22, 23, 27, 28, 29, 30, 34, 40, 41, 42, 45, 49, 52):
    pid = f"brahma-sutra-2-3-{number}"
    assert pid in brahma_held
    altered = copy.deepcopy(brahma_pack)
    altered["translations"][pid] = copy.deepcopy(brahma_units["brahma-sutra-2-3-4"])
    altered["heldPassages"].pop(pid)
    reject_mixed_volume_repin(altered, pid + " held promotion")

# Explicitly reject old unit cohort reassignment, cross-volume duplicated ID,
# altered prior text with recomputed digest, and prior hold modification.
for label in ("old-unit-cohort", "old-unit-text", "old-hold", "cross-volume-duplicate", "missing-cohort", "invented-cohort",
              "wrong-cohort-year", "wrong-cohort-evidence", "wrong-cohort-source", "wrong-cohort-pdf",
              "old-evidence", "old-source", "missing-new-unit-review", "extra-unit-edition", "renumbered-print"):
    altered = copy.deepcopy(brahma_pack)
    old = altered["translations"]["brahma-sutra-1-1-1"]
    new = altered["translations"]["brahma-sutra-2-3-4"]
    if label == "old-unit-cohort":
        old["reviewId"] = part2_id
    elif label == "old-unit-text":
        old["text"] += " changed"
        old["historicalTextSha256"] = rt.digest(old["text"])
    elif label == "old-hold":
        altered["heldPassages"]["brahma-sutra-1-1-9"] += " changed"
    elif label == "cross-volume-duplicate":
        new["historicalPassageId"] = old["historicalPassageId"]
    elif label == "missing-cohort":
        altered.pop("reviewCohorts")
    elif label == "invented-cohort":
        altered["reviewCohorts"]["invented"] = copy.deepcopy(part2_cohort)
    elif label == "wrong-cohort-year":
        altered["reviewCohorts"][part2_id]["edition"]["year"] = 1890
    elif label == "wrong-cohort-evidence":
        altered["reviewCohorts"][part2_id]["review"]["evidence"] = brahma_pack["review"]["evidence"]
    elif label == "wrong-cohort-source":
        altered["reviewCohorts"][part2_id]["edition"]["sourceURL"] = brahma_pack["review"]["evidence"]
    elif label == "wrong-cohort-pdf":
        altered["reviewCohorts"][part2_id]["edition"]["sourcePDFSha256"] = brahma_pack["edition"]["sourcePDFSha256"]
    elif label == "old-evidence":
        altered["review"]["evidence"] = part2_url
    elif label == "old-source":
        altered["edition"]["sourceURL"] = part2_url
    elif label == "missing-new-unit-review":
        new.pop("reviewId")
    elif label == "extra-unit-edition":
        new["edition"] = {"year": 1890}
    else:
        new["historicalPassageId"] = "brahma-sutra-thibaut-1896-2-3-4"
    reject_mixed_volume_repin(altered, label)

# Fourth-pāda exact owner-approved mapping and independent repinned guards.
for number in (1, 3, 5, 6, 7, 8, 10, 11, 12, 14, 15, 17, 18):
    pid = f"brahma-sutra-2-4-{number}"
    for field, wrong in (
        ("reviewId", part2_id),
        ("sourceURL", brahma_pack["review"]["evidence"] + "#page=1"),
        ("sourceLeaves", [p+130 for p in brahma_units[pid]["printedPages"]]),
        ("historicalPassageId", brahma_units[pid]["historicalPassageId"].replace("1896", "1890")),
        ("printedPages", [brahma_units[pid]["printedPages"][0]+1]),
    ):
        altered = copy.deepcopy(brahma_pack)
        altered["translations"][pid][field] = wrong
        reject_mixed_volume_repin(altered, pid + " " + field)
    altered = copy.deepcopy(brahma_pack)
    unit = altered["translations"][pid]
    unit["text"] += " changed"
    unit["historicalTextSha256"] = rt.digest(unit["text"])
    reject_mixed_volume_repin(altered, pid + " changed text with fresh digest")
for number in (2, 4, 9, 13, 16, 19):
    pid = f"brahma-sutra-2-4-{number}"
    altered = copy.deepcopy(brahma_pack)
    altered["translations"][pid] = copy.deepcopy(brahma_units["brahma-sutra-2-4-1"])
    altered["heldPassages"].pop(pid)
    reject_mixed_volume_repin(altered, pid + " held promotion")
for label in ("missing-fourth-cohort", "changed-fourth-cohort", "prior-third-hold", "fourth-hold"):
    altered = copy.deepcopy(brahma_pack)
    if label == "missing-fourth-cohort":
        altered["reviewCohorts"].pop(part2_fourth_id)
    elif label == "changed-fourth-cohort":
        altered["reviewCohorts"][part2_fourth_id]["edition"]["year"] = 1890
    elif label == "prior-third-hold":
        altered["heldPassages"]["brahma-sutra-2-3-52"] += " changed"
    else:
        altered["heldPassages"]["brahma-sutra-2-4-2"] += " changed"
    reject_mixed_volume_repin(altered, label)


# Exact third-adhyaya bounded review, including all six holds.
third_adhyaya_exact = {
    "brahma-sutra-3-1-1": (101, "b629ee2e0ebfe8443efc24d41f6df3f13298098901f4eaf453f3ff0078bcfb49"),
    "brahma-sutra-3-1-2": (104, "1b60b40e4e27126d307cc39deef6654934cb3ed638af9bcfe32a5133c334dd31"),
    "brahma-sutra-3-1-3": (105, "d2972cd3a4528b7a77c0b6544e581b97a1fdec02b6e294d7e59cace6ff14d0a0"),
    "brahma-sutra-3-1-4": (105, "668589caaaedd87ac773cd571a648419a8f7feabd9c2366d671a7e98052b40e9"),
    "brahma-sutra-3-1-6": (108, "5fa931fbbf791a24cb46ce0b7dbe077cd4355e491f943252c43056c9acfdc8f8"),
    "brahma-sutra-3-1-10": (120, "48201adea0fb889c2bebbb200db13347d584cd7209f888cb029746caea6d1042"),
    "brahma-sutra-3-1-11": (121, "c3099cbedfebc3f8f8b8a3ce64dac36b10134da207d502f43df57089214ad8de"),
    "brahma-sutra-3-1-14": (123, "b65e55aad06c32de8bc124497a6c84c2c3fac6cdecdfbdb784ea207b68a063e6"),
    "brahma-sutra-3-1-15": (123, "ea8aa4a77e867a71f5adaab4d844d17d675c31f7cfc8e29d93ad173f5c900341"),
}
for pid, (page, digest) in third_adhyaya_exact.items():
    assert brahma_units[pid]["printedPages"] == [page]
    assert rt.digest(brahma_units[pid]["text"]) == digest
    for field, wrong in (
        ("reviewId", part2_fourth_id),
        ("sourceURL", part2_url + "#page=1"),
        ("sourceLeaves", [page+130]),
        ("historicalPassageId", brahma_units[pid]["historicalPassageId"].replace("1896", "1890")),
        ("printedPages", [page+1]),
    ):
        altered = copy.deepcopy(brahma_pack)
        altered["translations"][pid][field] = wrong
        reject_mixed_volume_repin(altered, pid + " " + field)
    altered = copy.deepcopy(brahma_pack)
    unit = altered["translations"][pid]
    unit["text"] += " changed"
    unit["historicalTextSha256"] = rt.digest(unit["text"])
    reject_mixed_volume_repin(altered, pid + " repinned text")
for n in (5, 7, 8, 9, 12, 13):
    pid = f"brahma-sutra-3-1-{n}"
    altered = copy.deepcopy(brahma_pack)
    altered["translations"][pid] = copy.deepcopy(brahma_units["brahma-sutra-3-1-1"])
    altered["heldPassages"].pop(pid)
    reject_mixed_volume_repin(altered, pid + " held promotion")
    altered = copy.deepcopy(brahma_pack)
    altered["heldPassages"][pid] += " changed"
    reject_mixed_volume_repin(altered, pid + " held reason")
for mode in ("missing", "changed"):
    altered = copy.deepcopy(brahma_pack)
    if mode == "missing":
        altered["reviewCohorts"].pop(part2_third_adhyaya_id)
    else:
        altered["reviewCohorts"][part2_third_adhyaya_id]["edition"]["year"] = 1890
    reject_mixed_volume_repin(altered, "third adhyaya cohort " + mode)

# Remaining 3.1 exact historical pages, independent text/source hashes and holds.
rest_exact = {
    "brahma-sutra-3-1-16": ([123], "3ddd5e927011741e4bb4a0a27ae52485c268b600c8561abb54782b1b78e7f7b6", "b947f6444e6d1c8f974fba5a7fba74d3406165966053d3c20af9b5005ac93269"),
    "brahma-sutra-3-1-17": ([123], "82e15f1a0be8050fbc29ba0659634003e0b1dabf4dec60486a6afc2af286e3c6", "1b46ddfe9521ea8f83c3ed40cf99008079cbcb20b5eb92f74859a72ecf672e4a"),
    "brahma-sutra-3-1-18": ([125], "ec906c3f5d6347c359e1d96af4e06670dfe0b0f8e9bfc4e4284f88f928e05391", "e8468785f37c6b40a6c288d918577be9f4ad420769b0e168fcc0dda020ac9cda"),
    "brahma-sutra-3-1-22": ([126, 127], "84f8a5e08c8a007cacee94743cfb332204dfac28bf5d627065b84e2291b4ab44", "d0840c75a381b4c40b97453a1e15f4df4f32c400bb608b51c1a7e7e75bd2d89c"),
    "brahma-sutra-3-1-23": ([128], "9916ef338848ca3ae61700ba253f6d1cb69b20e4ee3776f00d73a23feadda057", "6c1b4bf59c7b5d180acaef368c77358ba49695cf8461bc746909f84b228569f2"),
    "brahma-sutra-3-1-26": ([131], "99003321c44bec0bc5134821fb2db112b028295247ba5685468585bd7799bbe7", "5cf421f2dc8458dedc863ffc664b56dc75f024255ee94041359ef66157ebf16f"),
    "brahma-sutra-3-1-27": ([132], "640fb1ac062bd8e09d5ba9b08a75ee0707c35deb2427ecaf9d48c97e1893bbe2", "db632122ee2d28a90d985b2f1ec5ee44929ef9d5ea01008c5d807fbd260df30a"),
}
for pid, (pages, text_hash, canonical_hash) in rest_exact.items():
    unit = brahma_units[pid]
    assert unit["printedPages"] == pages
    assert rt.digest(unit["text"]) == text_hash
    assert rt.digest(brahma_passages[pid]) == canonical_hash
    for field, wrong in (
        ("reviewId", part2_third_adhyaya_id),
        ("sourceURL", part2_url + "#page=1"),
        ("sourceLeaves", [page+130 for page in pages]),
        ("historicalPassageId", unit["historicalPassageId"].replace("1896", "1890")),
        ("printedPages", [page+1 for page in pages]),
    ):
        altered = copy.deepcopy(brahma_pack)
        altered["translations"][pid][field] = wrong
        reject_mixed_volume_repin(altered, pid + " " + field)
    altered = copy.deepcopy(brahma_pack)
    changed = altered["translations"][pid]
    changed["text"] += " changed"
    changed["historicalTextSha256"] = rt.digest(changed["text"])
    reject_mixed_volume_repin(altered, pid + " repinned text")
for field, wrong in (("printedPages", [126]), ("printedPages", [127]), ("printedPages", [127,126]), ("sourceLeaves", [137]), ("sourceLeaves", [138,137]), ("sourceURL", part2_url+"#page=138")):
    altered = copy.deepcopy(brahma_pack)
    altered["translations"]["brahma-sutra-3-1-22"][field] = wrong
    reject_mixed_volume_repin(altered, "two-page witness " + field)
for n in (19,20,21,24,25):
    pid = f"brahma-sutra-3-1-{n}"
    altered = copy.deepcopy(brahma_pack)
    altered["translations"][pid] = copy.deepcopy(brahma_units["brahma-sutra-3-1-16"])
    altered["heldPassages"].pop(pid)
    reject_mixed_volume_repin(altered, pid + " held promotion")
    altered = copy.deepcopy(brahma_pack)
    altered["heldPassages"][pid] += " changed"
    reject_mixed_volume_repin(altered, pid + " held reason")
for mode in ("missing", "changed"):
    altered = copy.deepcopy(brahma_pack)
    if mode == "missing":
        altered["reviewCohorts"].pop(part2_rest_id)
    else:
        altered["reviewCohorts"][part2_rest_id]["edition"]["year"] = 1890
    reject_mixed_volume_repin(altered, "remaining third adhyaya cohort " + mode)

# First 3.2 cohort: exact physical heading concordance, edition numbers, and holds.
second_pada_exact = {
    "brahma-sutra-3-2-3": ([134], "26da5a4fede1dab8d991d56c281c98be9fa8eb28d5941eff647b454e06e44c51", "7c22ec8441508c3525abfa9ff14e77085cf88bb45b98a3c92b18f83d344e3eeb"),
    "brahma-sutra-3-2-8": ([146], "af5e53868aec7071f08648bba3dde97e652d68d8133dbeb6bbfe8099b3a473a0", "ad5dc40ba2ebb991901a447aac80798bf94f9518fe4068b7227aa7ad842b41b8"),
    "brahma-sutra-3-2-9": ([147], "0e457c6091f8f23ac56e32e45aac38e893d779c854014d23862b670392e38902", "188d5093c2092e82e42368d4b5161f5e4265c01b45e13f2f76a4112ddee33eed"),
    "brahma-sutra-3-2-11": ([152], "06e0c5abd83524138c4ef9a4b1363796ccd25e0154659a9771d5f036f29b428e", "07ebeef6288737ac787b2b39416639f4f862b561f23be4eb2c7127925a33dbcf"),
    "brahma-sutra-3-2-12": ([153,154], "cff0d05bae2a7764288a022809c00fa2a284fd4cd4ce9256b25a34e44dd42475", "90ff7af56d108a576b17c2428357da329e18855f98e80ceabdee643c5a18e93a"),
    "brahma-sutra-3-2-13": ([154], "5f0458de27137d999c5262127b2fcbaf92f376841bae8fa833e855314eb343cc", "c74931c78b35b2412bfbc1caa63a9c3ae483dfa98abe694c1c8873a39cb5fe1c"),
    "brahma-sutra-3-2-14": ([155], "aaf9ae9b935443fd9ca5a12ba9483eabf7a45fbd719de69539a8fef7344e2c09", "0b32f3faf7adc2e7252dfd27ff46109ab5b3289683963c1a83a291263af3d132"),
    "brahma-sutra-3-2-16": ([156], "d4c51ad77e1c299a2c449d5cdb85cf49a03f0cb692a6e1fef983c98848710b8f", "114939d91229a69944eb4172f1589b3b6fcee9e527678bbb5798732da8c0da72"),
    "brahma-sutra-3-2-17": ([157], "d8ab9d94ebb2c30939a528933f31e6065208e4dff52bbbb48179ed189a6694a2", "267b3636d8132964dad0c9949ad51feedfad9522d49069a870f6fd855023085a"),
    "brahma-sutra-3-2-18": ([157], "1579acaba8000bb1cb5443e0636a99be840d9854fce2c1a9076f059991b1499d", "6985366501b2aeb9004bc1afd58cab7eefd9da4d09e25c3d944a61cc72afa073"),
}
for pid, (pages, text_hash, canonical_hash) in second_pada_exact.items():
    unit = brahma_units[pid]
    assert unit["reviewId"] == part2_second_pada_id
    assert unit["printedPages"] == pages
    assert unit["sourceLeaves"] == [p+11 for p in pages]
    assert rt.digest(unit["text"]) == text_hash
    assert rt.digest(brahma_passages[pid]) == canonical_hash
    for field, wrong in (
        ("reviewId", part2_rest_id),
        ("sourceURL", part2_url + "#page=1"),
        ("sourceLeaves", [page+130 for page in pages]),
        ("historicalPassageId", unit["historicalPassageId"].replace("1896", "1890")),
        ("printedPages", [page+1 for page in pages]),
    ):
        altered = copy.deepcopy(brahma_pack)
        altered["translations"][pid][field] = wrong
        reject_mixed_volume_repin(altered, pid + " " + field)
    altered = copy.deepcopy(brahma_pack)
    changed = altered["translations"][pid]
    changed["text"] += " changed"
    changed["historicalTextSha256"] = rt.digest(changed["text"])
    reject_mixed_volume_repin(altered, pid + " repinned text")
for field, wrong in (("printedPages", [153]), ("printedPages", [154]), ("printedPages", [154,153]), ("sourceLeaves", [164]), ("sourceLeaves", [165,164]), ("sourceURL", part2_url+"#page=165")):
    altered = copy.deepcopy(brahma_pack)
    altered["translations"]["brahma-sutra-3-2-12"][field] = wrong
    reject_mixed_volume_repin(altered, "3.2.12 two-page witness " + field)
for n in (1, 2, 4, 5, 6, 7, 10, 15, 19, 20):
    pid = f"brahma-sutra-3-2-{n}"
    assert pid in brahma_held and pid not in brahma_units
    altered = copy.deepcopy(brahma_pack)
    altered["translations"][pid] = copy.deepcopy(brahma_units["brahma-sutra-3-2-3"])
    altered["heldPassages"].pop(pid)
    reject_mixed_volume_repin(altered, pid + " held promotion")
    altered = copy.deepcopy(brahma_pack)
    altered["heldPassages"][pid] += " changed"
    reject_mixed_volume_repin(altered, pid + " held reason")
for canonical, printed in ((4, 5), (5, 6), (6, 4)):
    assert f"print 3.2.{printed}," in brahma_pack["heldPassages"][f"brahma-sutra-3-2-{canonical}"]
assert "print 3.2.20 and 3.2.21" in brahma_pack["heldPassages"]["brahma-sutra-3-2-20"]
assert not {f"brahma-sutra-thibaut-1896-3-2-{n}" for n in (4, 5, 6, 20, 21)} & {u["historicalPassageId"] for u in brahma_units.values()}
for mode in ("missing", "changed"):
    altered = copy.deepcopy(brahma_pack)
    if mode == "missing":
        altered["reviewCohorts"].pop(part2_second_pada_id)
    else:
        altered["reviewCohorts"][part2_second_pada_id]["edition"]["year"] = 1890
    reject_mixed_volume_repin(altered, "second pada cohort " + mode)

second_pada_rest_exact = {
    "brahma-sutra-3-2-21": ([166,167], "7d38699393630cbd08528b5f23a248f4acd409609be0003cf1a9cd112152491f", "fd59be0ec5dfeb9ea0fd10d268967b19041146916830ae38426be23e50147825"),
    "brahma-sutra-3-2-22": ([171], "111ce604adfb4dded49e89d407e937d0a2da6032a3105c8134fc82bbcc2dce87", "8cb310ad93889f81104b6ecc1713596224560adee6920bb97cb2fa2c7e5b5061"),
    "brahma-sutra-3-2-23": ([171], "943a7c07868488944a84e38ab8018e1d5e1e73dc307099d07452f0ce8ea362e3", "1b61694949b2f1d6e548e18b4ab3d4c36cf9fd848730db0b42f9b246b256ef28"),
    "brahma-sutra-3-2-25": ([173], "08145234e91f878cdb486ff386ff97a87d40dc81575a688bd2f14721ad1511ee", "32cd7b239805efeef48eb59dda0616a0dc3b2db41bdc8da10ac7ff1a578d8565"),
    "brahma-sutra-3-2-29": ([174], "f574b3d689343b1edd50d0607538fe61addb5e3e50d348a293bbdd29899f99c7", "83ca802513ac90bcad3924faab6111a13c0d3e1ccbcf233d81784d725019bac4"),
    "brahma-sutra-3-2-31": ([176], "9416c0b4bd465a2257dfba12266fb3721df5d2ef0ba8b4da2589e1d004d8f8f9", "a930c583845aa28921e7530e1d5c5441679b20c58936641004d67bdfa37db8e4"),
    "brahma-sutra-3-2-32": ([177], "0929469e31da106db47769cb1930e03d78fca9c231fb910e4ccd9260ca16ed16", "9d692d28e6241e48873fa4461ae1a65b00fdc8ef0fcdc3d7cc70be7e46932fc2"),
    "brahma-sutra-3-2-33": ([178], "be0bcf02052d3b8719f41adb9ab3577a6ea6d5c7af7b7846072420222cacc621", "4e812358edda8ecd33cc072070bdb76791d511f53945a4ce349d283a837ff688"),
    "brahma-sutra-3-2-34": ([179], "d5ba8e6d949ba29cedf726ad095c4e31ea4d099058f26732f6e93f52baa1edd4", "e4a0d440bb162a67602dbd3ab93885094a795df0836277c95f0bafa41c99c17d"),
    "brahma-sutra-3-2-35": ([179], "4e59691391a283a7823338c239a7478a8da2a45236100af8f5d767b604b915eb", "4da9306ff4e30da602e4759a3170abcd94477d98cf5f6ba372351925caf895af"),
    "brahma-sutra-3-2-36": ([180], "72723e70a17380b7736fa11d63cd44d29b8a11b11c90201809b122dd759bbdc9", "7197b961db46edc7d93d5956cea4bbc0e868e9a56045581322dea3f2cbc9b563"),
    "brahma-sutra-3-2-37": ([180], "9caa0243936686027a346678ab19a467b0069eb8068fa9ebcf67892057753023", "fc32f6a1401c037417951b683c22587876b9659c5cc7f8fdd9796cb0bd32e64f"),
    "brahma-sutra-3-2-38": ([181], "d97e019335aa3d0e78d6a87e0cdf641ad493363d1d583466947ece9490d52324", "781ed573a6de30a4cd2fb44bb1dd63097ff2119816b53604b6db95463d0f1c6b"),
    "brahma-sutra-3-2-40": ([182], "6ce643b921a6b02481d777fb5c9343191263a47799bf0b0a68b2643628f01874", "eed562eabba61caff7ca3daeaaff25869462e323f12e5f238996c341673b486e"),
}
for pid, (pages, text_hash, canonical_hash) in second_pada_rest_exact.items():
    unit = brahma_units[pid]
    assert unit["reviewId"] == part2_second_pada_rest_id
    assert unit["printedPages"] == pages
    assert unit["sourceLeaves"] == [p+11 for p in pages]
    assert rt.digest(unit["text"]) == text_hash
    assert rt.digest(brahma_passages[pid]) == canonical_hash
    printed = int(pid.rsplit("-", 1)[1]) + 1
    assert unit["historicalPassageId"] == f"brahma-sutra-thibaut-1896-3-2-{printed}"
    for field, wrong in (
        ("reviewId", part2_second_pada_id),
        ("sourceURL", part2_url + "#page=1"),
        ("sourceLeaves", [page+130 for page in pages]),
        ("historicalPassageId", unit["historicalPassageId"].replace("1896", "1890")),
        ("historicalPassageId", f"brahma-sutra-thibaut-1896-3-2-{printed-1}"),
        ("printedPages", [page+1 for page in pages]),
    ):
        altered = copy.deepcopy(brahma_pack)
        altered["translations"][pid][field] = wrong
        reject_mixed_volume_repin(altered, pid + " remaining second pada " + field)
    altered = copy.deepcopy(brahma_pack)
    changed = altered["translations"][pid]
    changed["text"] += " changed"
    changed["historicalTextSha256"] = rt.digest(changed["text"])
    reject_mixed_volume_repin(altered, pid + " remaining second pada repinned text")
for field, wrong in (("printedPages", [166]), ("printedPages", [167]), ("printedPages", [167,166]), ("sourceLeaves", [177]), ("sourceLeaves", [178,177]), ("sourceURL", part2_url+"#page=178")):
    altered = copy.deepcopy(brahma_pack)
    altered["translations"]["brahma-sutra-3-2-21"][field] = wrong
    reject_mixed_volume_repin(altered, "3.2.21 two-page witness " + field)
for n in (24, 26, 27, 28, 30, 39):
    pid = f"brahma-sutra-3-2-{n}"
    assert pid in brahma_held and pid not in brahma_units
    assert f"print 3.2.{n+1}," in brahma_pack["heldPassages"][pid]
    altered = copy.deepcopy(brahma_pack)
    altered["translations"][pid] = copy.deepcopy(brahma_units["brahma-sutra-3-2-21"])
    altered["heldPassages"].pop(pid)
    reject_mixed_volume_repin(altered, pid + " remaining second pada held promotion")
    altered = copy.deepcopy(brahma_pack)
    altered["heldPassages"][pid] += " changed"
    reject_mixed_volume_repin(altered, pid + " remaining second pada held reason")
assert "held canonical 3.2.24" in brahma_pack["heldPassages"]["brahma-sutra-3-2-28"]
assert "unaffected candidate" in brahma_pack["heldPassages"]["brahma-sutra-3-2-28"]
for mode in ("missing", "changed"):
    altered = copy.deepcopy(brahma_pack)
    if mode == "missing":
        altered["reviewCohorts"].pop(part2_second_pada_rest_id)
    else:
        altered["reviewCohorts"][part2_second_pada_rest_id]["edition"]["year"] = 1890
    reject_mixed_volume_repin(altered, "remaining second pada cohort " + mode)

# Rendering independently refuses a missing/wrong Part II cohort and old
# reassignment rather than falling back to a misleading Part I credit.
from hooks.reader_books import np_historical_context
for dynamic in (False, True):
    for pid, label in (("brahma-sutra-2-3-4", "missing-new-review"), ("brahma-sutra-2-3-4", "wrong-year"), ("brahma-sutra-2-3-4", "wrong-source"), ("brahma-sutra-1-1-1", "old-reassignment"), ("brahma-sutra-2-4-1", "wrong-fourth-review"), ("brahma-sutra-3-1-1", "wrong-third-adhyaya-review")):
        altered = copy.deepcopy(brahma_pack)
        if label == "missing-new-review":
            altered["translations"][pid].pop("reviewId")
        elif label == "wrong-year":
            altered["reviewCohorts"][part2_id]["edition"]["year"] = 1890
        elif label == "wrong-source":
            altered["reviewCohorts"][part2_id]["edition"]["sourceURL"] = brahma_pack["review"]["evidence"]
        elif label in ("wrong-fourth-review", "wrong-third-adhyaya-review"):
            altered["translations"][pid]["reviewId"] = part2_id
        else:
            altered["translations"][pid]["reviewId"] = part2_id
        try:
            np_historical_context(altered, pid, dynamic=dynamic)
        except ValueError:
            pass
        else:
            raise AssertionError("mislabeled historical volume render accepted: " + label)
for dynamic in (False, True):
    for mode in ("wrong-review", "missing-cohort", "wrong-year", "wrong-source"):
        altered = copy.deepcopy(brahma_pack)
        pid = "brahma-sutra-3-1-22"
        cohort = altered["reviewCohorts"][part2_rest_id]
        if mode == "wrong-review":
            altered["translations"][pid]["reviewId"] = part2_third_adhyaya_id
        elif mode == "missing-cohort":
            altered["reviewCohorts"].pop(part2_rest_id)
        elif mode == "wrong-year":
            cohort["edition"]["year"] = 1890
        else:
            cohort["edition"]["sourceURL"] = "https://example.invalid"
        try:
            np_historical_context(altered, pid, dynamic=dynamic)
        except ValueError:
            pass
        else:
            raise AssertionError("mislabeled remaining Part II attribution accepted: " + mode)
for dynamic in (False, True):
    for mode in ("wrong-review", "missing-cohort", "wrong-year", "wrong-source"):
        altered = copy.deepcopy(brahma_pack)
        pid = "brahma-sutra-3-2-12"
        cohort = altered["reviewCohorts"][part2_second_pada_id]
        if mode == "wrong-review":
            altered["translations"][pid]["reviewId"] = part2_rest_id
        elif mode == "missing-cohort":
            altered["reviewCohorts"].pop(part2_second_pada_id)
        elif mode == "wrong-year":
            cohort["edition"]["year"] = 1890
        else:
            cohort["edition"]["sourceURL"] = "https://example.invalid"
        try:
            np_historical_context(altered, pid, dynamic=dynamic)
        except ValueError:
            pass
        else:
            raise AssertionError("mislabeled 3.2 Part II attribution accepted: " + mode)
for dynamic in (False, True):
    for mode in ("wrong-review", "missing-cohort", "wrong-year", "wrong-source"):
        altered = copy.deepcopy(brahma_pack)
        pid = "brahma-sutra-3-2-21"
        cohort = altered["reviewCohorts"][part2_second_pada_rest_id]
        if mode == "wrong-review":
            altered["translations"][pid]["reviewId"] = part2_second_pada_id
        elif mode == "missing-cohort":
            altered["reviewCohorts"].pop(part2_second_pada_rest_id)
        elif mode == "wrong-year":
            cohort["edition"]["year"] = 1890
        else:
            cohort["edition"]["sourceURL"] = "https://example.invalid"
        try:
            np_historical_context(altered, pid, dynamic=dynamic)
        except ValueError:
            pass
        else:
            raise AssertionError("mislabeled remaining 3.2 Part II attribution accepted: " + mode)
with patch.object(Path, "read_bytes", lambda self: b"changed" if self == brahma_source else read_bytes(self)):
    try:
        rt.validate_brahma_historical(brahma_pack, rt.BRAHMA_PACK, brahma_passages, brahma)
    except ValueError:
        pass
    else:
        raise AssertionError("changed Brahma Sutra original accepted")
glob = Path.glob
with patch.object(Path, "glob", lambda self, pat: (p for p in glob(self, pat) if p != rt.BRAHMA_PACK)):
    try:
        rt.collect(books)
    except ValueError:
        pass
    else:
        raise AssertionError("missing approved Brahma Sutra pack accepted")
with patch.dict(os.environ, {"HDC_ROUND1_PREVIEW": "0"}):
    assert brahma_key not in rt.collect(load_books())[1]
assert brahma_source.read_bytes() == brahma_raw
print("PASS Brahma Sutra: 545 exact canonical IDs, 197 historical headings across two separately pinned volumes, 144 held units, 204 outside scope, preserved 1.1.9/10 and 1.2.16/17 and 1.3.3/4 split with explicit print mapping, both render modes, 15 tamper/missing cases, sixty-one independently tested print-mapping, locator and text/source hash rejections plus four combined-heading, fourteen fourth-pāda and thirteen first-pāda and nineteen second-pāda hold promotion rejections, 72 second-pāda repinned mapping/text/page/punctuation rejections, 171 mixed-volume repinned source/identity/text/hold/edition rejections, 88 fourth-pāda repinned rejections, 68 third-adhyaya repinned rejections, 60 remaining third-adhyaya repinned rejections, 88 second-pāda repinned rejections, 118 remaining second-pāda repinned rejections, thirty-six attribution-render rejections and disabled gate; 1566 reviewed English passages.")
