"""Exact, separately credited 1884 historical English Maitrâyana edition."""
from __future__ import annotations
import hashlib
import html
import json
import re

SLUG = "maitri-upanishad-muller-1884"
TITLE = "Maitri Upanishad — Müller (1884)"
RIGHTS = "Public domain (historical English translation)"
LICENSE = "https://creativecommons.org/publicdomain/mark/1.0/"
URL = "https://archive.org/download/p2upanishads00mluoft/p2upanishads00mluoft.pdf"
SECOND_URL = "https://archive.org/download/upanishads02ml/upanishads02ml.pdf"
SOURCE = SLUG + "-print-witness.json"
PDF_HASH = "b96554e30544f78284c602578a13380a28f04e69fbb608094504f71fcd379363"
SECOND_HASH = "40b26b38d69ebfcafc01f5438cb61e27761e0849b8992bf24a7af32deaf51ab1"
WITNESS_HASH = "b1812a5d69e71981d9b43c53acf736e0dd862e4b24875842aac369655d3abfc8"
BOOK_HASH = "de88e5e5ad49457e764a482ab06fc3ec3370e3f9456125d1bb8a81486306d1b4"
CHAPTER_COUNTS = (4, 6, 5, 6, 2, 38, 11)


def require(ok, description):
    if not ok:
        raise ValueError("Maitri Müller 1884 historical English: " + description)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def validate(book, edition, directory):
    raw = (directory / SOURCE).read_bytes()
    require(sha(raw) == WITNESS_HASH, "exact print witness")
    witness = json.loads(raw)
    require(witness["schema"] == 1 and witness["edition"] == SLUG
            and witness["sourceUrl"] == URL and witness["secondPhysicalScanUrl"] == SECOND_URL
            and witness["originalPdfSha256"] == PDF_HASH and witness["secondPhysicalScanSha256"] == SECOND_HASH
            and witness["originalPdfPages"] == witness["secondPhysicalScanPages"] == 452
            and witness["printedPages"] == list(range(287, 347))
            and witness["chapterStartPrintedPages"] == [287, 290, 295, 299, 303, 305, 338]
            and witness["chapterCounts"] == list(CHAPTER_COUNTS), "complete physical edition extent")
    require(witness["review"] == {"directPrimaryPages": list(range(287, 317)),
            "directIndependentPages": list(range(317, 347)), "unresolvedLexicalClusters": 0,
            "correctionGroups": 49, "correctionOccurrences": 50,
            "independentScholarlyCertification": False, "sourceWitnessRecoveredAfterExecutorReset": True},
            "direct visual review scope")
    require(edition["sourceUrl"] == URL and edition["sourceFile"] == SOURCE
            and edition["sourceSha256"] == WITNESS_HASH and edition["originalPdfSha256"] == PDF_HASH
            and edition["secondPhysicalScanSha256"] == SECOND_HASH and edition["sha256"] == BOOK_HASH
            and edition["license"] == RIGHTS and edition["licenseUrl"] == LICENSE
            and edition["displayScript"] == "source" and edition["printedPages"] == list(range(287,347))
            and edition["numberedPassages"] == 72 and edition["ancillaryUnits"] == 0
            and edition["chapterCounts"] == list(CHAPTER_COUNTS) and not edition.get("supplementary"),
            "distinct historical source metadata; no invented alignment or recording")
    expected = json.loads((directory / (SLUG + ".json")).read_bytes())
    require(sha((directory / (SLUG + ".json")).read_bytes()) == BOOK_HASH and book == expected
            and book["schema"] == 1 and book["id"] == SLUG and book["title"] == TITLE
            and book["language"] == "en" and book["license"] == RIGHTS
            and [len(ch["passages"]) for ch in book["chapters"]] == list(CHAPTER_COUNTS),
            "exact public-domain historical English reading body")
    refs = witness["passageReferences"]
    seen, extent, nested, emphasis = set(), set(), {}, 0
    for ch, count in enumerate(CHAPTER_COUNTS, 1):
        chapter = book["chapters"][ch - 1]
        require(chapter["number"] == ch and chapter["title"] == f"Prapâthaka {ch}", "printed chapter numbering")
        for number in range(1, count + 1):
            passage = chapter["passages"][number - 1]
            pid = f"{SLUG}-p{ch}-{number}"
            require(passage["id"] == pid and passage["label"] == str(number), "stable source passage identifier")
            ref = refs[pid]; printed = ref["printedPages"]
            require(ref["chapter"] == ch and ref["number"] == number and printed
                    and 287 <= printed[0] <= printed[-1] <= 346
                    and printed == list(range(printed[0], printed[-1] + 1))
                    and ref["pdfPages"] == [n + 58 for n in printed]
                    and ref["textSha256"] == sha(passage["text"].encode())
                    and passage["text"].strip() and passage["text"].count("*") % 2 == 0,
                    "exact printed location and text")
            seen.add(pid); extent.update(printed); emphasis += passage["text"].count("*") // 2
            sub = [int(n) for n in re.findall(r"(?m)^\((\d+)\)", passage["text"])]
            if sub:
                nested[f"{ch}.{number}"] = sub
    require(seen == set(refs) and len(seen) == 72 and extent == set(range(287, 347))
            and emphasis == witness["historicalEmphasisPairs"] == 245
            and nested == witness["nestedNumbering"] == {"6.34": list(range(1, 12)),
                  "7.9": list(range(1, 4)), "7.11": list(range(1, 9))}, "complete body, nested numbering and historical typography")
    book["maitriPrintPages"] = refs


def passage_credit(book, passage):
    ref = book.get("maitriPrintPages", {}).get(passage["id"])
    if not ref:
        return ""
    links = [f'<a href="{html.escape(URL)}#page={q}">Müller 1884, printed p. {p}</a>'
             for p, q in zip(ref["printedPages"], ref["pdfPages"])]
    return '<p class="hdc-reader-credit" data-reader-passage-source>' + " · ".join(links) + '</p>'
