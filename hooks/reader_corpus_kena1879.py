"""Exact separately credited 1879 historical English Kena edition."""
from __future__ import annotations
import hashlib
import html
import json

SLUG = "kena-upanishad-muller-1879"
TITLE = "Kena Upanishad — Müller (1879)"
RIGHTS = "Public domain (historical English translation)"
LICENSE = "https://creativecommons.org/publicdomain/mark/1.0/"
URL = "https://archive.org/download/upanishads01mluoft/upanishads01mluoft.pdf"
SECOND_URL = "https://archive.org/download/upanishads01ml/upanishads01ml.pdf"
SOURCE = SLUG + "-print-witness.json"
PDF_HASH = "d974a0d787de9c7193fd7ec81282c2e7442ae7c2703e7131687c3b255c72b9b9"
SECOND_HASH = "93ea52e870ede16f6787939995a6686263232fddd5d8349fc773ef8b88f2e0b5"
WITNESS_HASH = "08b773b4157463ad3b112b83152bf37a84a1dc2da001ee485b84c55635604569"
BOOK_HASH = "e1bf80d8a9909ab939d645c3aeea59c9aa3a59daab0bcf66586e2e2813219147"
CHAPTER_COUNTS = (9, 5, 12, 9)
CHAPTER_TITLES = ("First Khanda", "Second Khanda", "Third Khanda", "Fourth Khanda")


def require(ok, description):
    if not ok:
        raise ValueError("Kena Müller 1879 historical English: " + description)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def validate(book, edition, directory):
    raw = (directory / SOURCE).read_bytes()
    require(sha(raw) == WITNESS_HASH, "exact primary print witness")
    w = json.loads(raw)
    require(w["schema"] == 1 and w["edition"] == SLUG
            and w["sourceUrl"] == URL and w["secondPhysicalScanUrl"] == SECOND_URL
            and w["originalPdfSha256"] == PDF_HASH and w["secondPhysicalScanSha256"] == SECOND_HASH
            and w["originalPdfPages"] == 448 and w["secondPhysicalScanPages"] == 468
            and w["printedPages"] == list(range(147, 154)) and w["primaryPdfPages"] == list(range(261, 268))
            and w["chapterCounts"] == list(CHAPTER_COUNTS) and w["chapterStartPrintedPages"] == [147, 148, 149, 151],
            "complete primary folios and separate selected second witness")
    require(w["review"] == {"primaryDirectPrintedPages": list(range(147, 154)),
             "secondWitnessSelectedTypographyPrintedPages": [150, 153], "primaryFootnotePointers": 12,
             "primaryBlankAfter": 268, "nextTextPdfPage": 269, "unresolvedLexicalClusters": 0,
             "unresolvedTypographyClusters": 0, "independentScholarlyCertification": False}
            and len(w["sourceNotePointers"]) == 12 and len(w["primaryPageRenderSha256"]) == 7
            and w["historicalEmphasisPairs"] == 5
            and w["semanticAdaptations"] == {"IV.7": "Brâhmî Upanishad", "IV.9": "yea, in the world of heaven"},
            "print notes and honest review scope")
    require(edition["sourceUrl"] == URL and edition["sourceFile"] == SOURCE
            and edition["sourceSha256"] == WITNESS_HASH and edition["originalPdfSha256"] == PDF_HASH
            and edition["secondPhysicalScanSha256"] == SECOND_HASH and edition["sha256"] == BOOK_HASH
            and edition["license"] == RIGHTS and edition["licenseUrl"] == LICENSE
            and edition["displayScript"] == "source" and edition["printedPages"] == list(range(147, 154))
            and edition["numberedPassages"] == 35 and edition["ancillaryUnits"] == 0
            and edition["chapterCounts"] == list(CHAPTER_COUNTS) and not edition.get("supplementary")
            and "hypothetical" in edition["note"] and "not a Sanskrit original" in edition["note"],
            "distinct historical edition, no invented alignment or audio")
    expected = (directory / (SLUG + ".json")).read_bytes()
    require(sha(expected) == BOOK_HASH and book == json.loads(expected)
            and book["schema"] == 1 and book["id"] == SLUG and book["title"] == TITLE
            and book["language"] == "en" and book["license"] == RIGHTS
            and [len(ch["passages"]) for ch in book["chapters"]] == list(CHAPTER_COUNTS), "exact reading body")
    refs = w["passageReferences"]
    seen, extent, emphasis = set(), set(), 0
    for ch, count in enumerate(CHAPTER_COUNTS, 1):
        chapter = book["chapters"][ch - 1]
        require(chapter["number"] == ch and chapter["title"] == CHAPTER_TITLES[ch - 1], "printed chapter sequence")
        for n in range(1, count + 1):
            passage = chapter["passages"][n - 1]; pid = f"{SLUG}-p{ch}-{n}"
            require(passage["id"] == pid and passage["label"] == str(n), "stable numbered identifier")
            ref = refs[pid]; printed = ref["printedPages"]
            require(ref["chapter"] == ch and ref["number"] == n and printed
                    and 147 <= printed[0] <= printed[-1] <= 153
                    and printed == list(range(printed[0], printed[-1] + 1))
                    and ref["pdfPages"] == [p + 114 for p in printed]
                    and ref["textSha256"] == sha(passage["text"].encode())
                    and passage["text"].strip() and passage["text"].count("*") % 2 == 0, "exact locator and reading")
            seen.add(pid); extent.update(printed); emphasis += passage["text"].count("*") // 2
    require(seen == set(refs) and len(seen) == 35 and extent == set(range(147, 154)) and emphasis == 5,
            "all numbered passages, folios and emphasis")
    book["kenaPrintPages"] = refs


def passage_credit(book, passage):
    ref = book.get("kenaPrintPages", {}).get(passage["id"])
    if not ref:
        return ""
    links = [f'<a href="{html.escape(URL)}#page={q}">Müller 1879, printed p. {p}</a>'
             for p, q in zip(ref["printedPages"], ref["pdfPages"])]
    return '<p class="hdc-reader-credit" data-reader-passage-source>' + " · ".join(links) + '</p>'
