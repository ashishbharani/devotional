"""Exact historical Sanskrit root of Cowell's 1861 Calcutta print; no recension blending."""
from __future__ import annotations
import hashlib
import html
import json
import re

SLUG = "kaushitaki-upanishad"
TITLE = "Kaushitaki Upanishad"
WITNESS = SLUG + "-1861-print-witness.json"
URL = "https://archive.org/details/dli.bengal.10689.10032"
ALT = "https://archive.org/details/in.ernet.dli.2015.487077"
RIGHTS = "Public domain (historical Sanskrit text)"
LICENSE = "https://creativecommons.org/publicdomain/mark/1.0/"
WITNESS_HASH = "2e2eacb643d48a4ad3b38b298274c2b96e95abfa02c1c9da7bbeaba874c87642"
BOOK_HASH = "14b281f53e7b4ae5e030c6265759840cbc0f09711791d557e6f90991da7a7945"
COUNTS = (7, 15, 8, 20)
VARIANTS = {(2, 4): "वातादा", (2, 11): "मघवन्नृजीषिन्नितीन्द्र", (4, 20): "पर्यैतथो"}


def require(value, message):
    if not value:
        raise ValueError("Kaushitaki 1861 Sanskrit: " + message)


def project(raw):
    require(hashlib.sha256(raw).hexdigest() == WITNESS_HASH, "exact source bytes")
    witness = json.loads(raw)
    require(witness["schema"] == 1 and witness["sourceUrl"] == URL and
            witness["alternateSourceUrl"] == ALT and witness["license"] == RIGHTS,
            "source identities")
    require(witness["printedPages"] == list(range(3, 129)) and
            witness["alternateRecoveryPages"] == [30, 31] and witness["numberedPassages"] == 50,
            "complete main root extent")
    require(witness["primaryPdfSha256"] == "bcc578840f7fae75a559e37f1d857d8180056c72fb09dc8da4b08e8d62fb890f" and
            witness["alternatePdfSha256"] == "216c557bc29bff97c375014e7b150afd7048f404607d33f279298e8fd83c70f8",
            "two same-print scan hashes")
    units, colophons = witness["unitsExact"], witness["colophons"]
    require([(r["chapter"], r["number"]) for r in units] ==
            [(c, n) for c, count in enumerate(COUNTS, 1) for n in range(1, count+1)],
            "all fifty numbered root passages, in print order")
    require([(c["chapter"], c["printedPage"]) for c in colophons] == [(1,30),(2,72),(3,102),(4,128)], "four distinct colophons")
    require({p for row in units for p in row["printedPages"]} |
            {c["printedPage"] for c in colophons} == set(range(3,129)), "complete printed page locators")
    require({(r["chapter"], r["number"]) for r in units if r["editionNote"]} == set(VARIANTS), "three documented print variants")
    chapters = []
    locations = {}
    for chapter, count in enumerate(COUNTS, 1):
        passages = []
        for row in units:
            if row["chapter"] != chapter:
                continue
            position, text = row["number"], row["text"]
            require(row["printedPages"] == sorted(set(row["printedPages"])) and
                    all(3 <= p <= 127 for p in row["printedPages"]), "ordered source locators")
            require(re.fullmatch("[०-९]+", row["printedNumber"]) and
                    text.endswith("॥ " + row["printedNumber"] + " ॥") and
                    all(c.isspace() or "\u0900" <= c <= "\u097f" or c in "-" for c in text) and
                    hashlib.sha256(text.encode()).hexdigest() == row["sha256"], "exact original passage and printed numeral")
            if (chapter, position) in VARIANTS:
                v = VARIANTS[chapter, position]
                require(v in text and v in row["editionNote"], "documented literal historical reading")
            pid = f"{SLUG}-1861-{chapter}-{position}"
            passages.append({"id":pid, "label":f"Passage {chapter}.{position}", "text":text})
            locations[pid] = (row["printedPages"], row["editionNote"])
        require(len(passages) == count, "chapter passage count")
        chapters.append({"number":chapter,"title":f"Chapter {chapter}","passages":passages,
                         "closingNote":colophons[chapter-1]["text"]})
    return {"schema":1,"id":SLUG,"title":TITLE,"language":"sa","license":RIGHTS,"chapters":chapters}, locations


def validate(book, edition, directory):
    raw = (directory / WITNESS).read_bytes()
    expected, locations = project(raw)
    require(book == expected, "exact original Sanskrit projection, including chapter colophons")
    require(edition["sourceUrl"] == URL and edition["sourceFile"] == WITNESS and
            edition["sourceSha256"] == WITNESS_HASH and edition["sha256"] == BOOK_HASH and
            edition["license"] == RIGHTS and edition["licenseUrl"] == LICENSE and
            edition["download"] == SLUG+".json" and edition["displayScript"] == "source" and
            edition["printedPages"] == list(range(3,129)) and edition["numberedPassages"] == 50 and
            edition["ancillaryUnits"] == 0, "edition identity, rights and exact coverage")
    require(edition["languageLabel"] == "Original Sanskrit in Devanagari script (1861 Calcutta edition)" and
            "Calcutta, 1861" in edition["credit"] and all(v in edition["note"] for v in VARIANTS.values()),
            "credit, scope and print variants")
    require(edition["supplementary"] == [{"role":"print-witness","file":WITNESS,"bytes":len(raw),"sha256":WITNESS_HASH}],
            "exact supplementary witness")
    book["kaushitaki1861PrintPages"] = locations


def passage_credit(book, passage):
    ref = book.get("kaushitaki1861PrintPages", {}).get(passage["id"])
    if not ref:
        return ""
    pages, note = ref
    label = "1861 printed p. " if len(pages) == 1 else "1861 printed pp. "
    label += ", ".join(map(str, pages))
    return (f'<p class="hdc-reader-credit" data-reader-passage-source><a href="{html.escape(URL)}">{label}</a>'
            f' · <a href="{html.escape(ALT)}">Same-print alternate scan</a>'
            + (" · " + html.escape(note) if note else "") + "</p>")
