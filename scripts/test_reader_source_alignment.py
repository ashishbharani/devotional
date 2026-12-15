"""Check the non-public Reader alignment pilot and the exact-source holds."""
import argparse
from collections import Counter
import csv
import hashlib
import json
import os
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from hooks.reader_books import load_books, pages
from hooks.reader_iast import HELD, project
from hooks.reader_translations import collect, digest
from scripts import import_hatha_yoga_pradipika as hatha
from scripts import import_yamuna_reader as yamuna

REVIEW = ROOT / "review" / "reader-source-alignment"
DATA = ROOT / "data"
FLAGS = ("HDC_READER_ADDITIONS", "HDC_CINEMATIC_REVIEW", "HDC_ROUND1_PREVIEW")
REVIEWED_ASSET = "assets/reader-translations/bhagavad-gita/en.json"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def scan_leaves(row, language):
    leaves = list(map(int, row[f"{language}_scan_leaves"].split(",")))
    assert leaves == list(range(leaves[0], leaves[-1] + 1))
    assert all(28 <= leaf <= 54 for leaf in leaves), row
    return leaves


def verify_alignment(gita, pilot):
    assert pilot["schema"] == "dhc-reader-meaning-pilot-v1"
    assert (pilot["book"], pilot["chapter"]) == ("bhagavad-gita", 2)
    assert (pilot["language"], pilot["kind"]) == ("en", "translation")
    assert pilot["status"] == "pending_independent_review"
    assert pilot["publicDisplay"] is False
    assert sha(DATA / "reader-books" / "bhagavad-gita.json") == pilot["readerBookSha256"]
    chapter, = [page for page in pages(gita) if page["chapter"]["number"] == 2]
    assert chapter["path"] == pilot["readerChapterPath"]
    with (REVIEW / pilot["alignment"]).open(encoding="utf-8", newline="") as source:
        rows = list(csv.DictReader(source, delimiter="\t"))
    assert len(rows) == len(chapter["passages"]) == 72
    assert Counter(row["english_status"] for row in rows) == {
        "alignment_only": 70, "existing_reviewed_control": 1, "pending_independent_review": 1,
    }
    assert [int(row["verse"]) for row in rows if row["sanskrit_comparison"] == "difference_flagged"] == [
        1, 3, 4, 5, 6, 7, 8, 9, 21, 26, 29, 31, 33, 34, 39, 41, 44, 46, 62, 63, 64, 71,
    ]
    assert sum(row["sanskrit_comparison"] == "normalized_match" for row in rows) == 50
    assert [int(row["verse"]) for row in rows if len(scan_leaves(row, "english")) > 1] == [
        11, 26, 35, 41, 45, 51, 56, 67,
    ]
    anchors = set()
    for number, (row, passage) in enumerate(zip(rows, chapter["passages"], strict=True), 1):
        assert row["verse"] == str(number)
        assert row["reader_id"] == passage["id"] == f"gita-2-{number}"
        assert row["reader_verse_sha256"] == digest(passage["text"]), row
        assert scan_leaves(row, "sanskrit")[0] <= scan_leaves(row, "english")[-1]
        anchor = row["transcription_anchor"]
        assert re.fullmatch(r"mw[A-Za-z0-9_-]+", anchor) and anchor not in anchors, row
        anchors.add(anchor)

    control, candidate_row = rows[46:48]
    assert control["english_status"] == "existing_reviewed_control"
    assert candidate_row["english_status"] == pilot["status"]
    assert set(pilot["candidates"]) == {candidate_row["reader_id"]} == {"gita-2-48"}
    candidate = pilot["candidates"]["gita-2-48"]
    assert scan_leaves(candidate_row, "sanskrit") == [45]
    assert scan_leaves(candidate_row, "english") == [candidate["scanLeaf"]] == [46]
    assert candidate["printedPage"] == 36
    assert digest(candidate["text"]) == "a68745c2c911b7e1bd9fc2531b7abbde79245f61f9bea898c48cd0ae66d1f72f"


def verify_sources(source_dir, pilot):
    assert sha(source_dir / "besant.djvu") == pilot["edition"]["facsimileSha256"]
    hatha_book = hatha.parse((source_dir / "hatha.xml").read_bytes())
    assert hatha.encode(hatha_book) == (DATA / "reader-additions" / f"{hatha.SLUG}.json").read_bytes()
    slug, stotra_bytes, metadata = yamuna.import_edition(yamuna.SPECS[1], source_dir / "stotra.xml")
    assert stotra_bytes == (DATA / "reader-additions" / f"{slug}.json").read_bytes()
    assert metadata["licenseUrl"].encode() in (source_dir / "stotra.xml").read_bytes()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="Directory with the three pinned source files")
    args = parser.parse_args()
    pilot = json.loads((REVIEW / "gita-chapter-2-en-pilot.json").read_bytes())

    for flag in FLAGS:
        os.environ.pop(flag, None)
    assert collect(load_books())[1] == {}

    os.environ.update(dict.fromkeys(FLAGS, "1"))
    books = {book["id"]: book for book in load_books()}
    _, assets = collect(list(books.values()))
    assert set(assets) == {REVIEWED_ASSET}
    reviewed = json.loads(assets[REVIEWED_ASSET])
    assert reviewed["status"] == "reviewed" and set(reviewed["translations"]) == {"gita-2-47"}
    reviewed_file = DATA / "reader-translations-round1" / "bhagavad-gita" / "en.json"
    assert sha(reviewed_file) == "b6b653654ec123f7ce75de0896a257312f5a641f66bdb7924765997afb2fa5d9"

    holds = {
        "hatha-yoga-pradipika": ("hatha-yoga-2-68", "yogīndrāṇī\u0300am"),
        "yamuna-stotraratna": ("yamuna-stotraratna-10", "sarvajantâüḥ"),
    }
    assert {passage_id for passage_id, _ in holds.values()} == set(HELD)
    for book, (passage_id, held_reading) in holds.items():
        passage, = [passage for chapter in books[book]["chapters"]
                    for passage in chapter["passages"] if passage["id"] == passage_id]
        assert held_reading in passage["text"]
        assert digest(passage["text"]) == HELD[passage_id][0]
        projection, reason = project(passage["text"], passage_id)
        assert projection is None and reason

    verify_alignment(books["bhagavad-gita"], pilot)
    if args.source_dir:
        verify_sources(args.source_dir, pilot)
        print("PASS pinned scan SHA-256 and exact reimports of both GRETIL editions")
    print("PASS 72 alignments, 22 Sanskrit transcription flags, two holds, unchanged 2.47, and one unpublished English candidate")


if __name__ == "__main__":
    main()
