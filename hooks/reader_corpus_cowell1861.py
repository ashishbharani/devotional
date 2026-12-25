"""Complete numbered English translation body of Cowell's 1861 historical print."""
from __future__ import annotations

import hashlib
import html
import json

SLUG = "kaushitaki-upanishad-cowell-1861"
TITLE = "Kaushitaki Upanishad — Cowell (1861)"
RIGHTS = "Public domain (historical English translation)"
LICENSE = "https://creativecommons.org/publicdomain/mark/1.0/"
URL = "https://upload.wikimedia.org/wikipedia/commons/1/18/Kaushitaki-brahmana-upanishad_%28IA_in.ernet.dli.2015.344865%29.pdf"
SOURCE = SLUG + "-print-witness.json"
PDF_HASH = "b5df11369b80e30b36788c930d6dccf2d47b179cfb01287b85565e70ed650482"
WITNESS_HASH = "d901be56083d827fe9175ff6a68da0e567857a1cf17a1da7901550e7b1af47c6"
BOOK_HASH = "e56b2bcdb21b18be56c106e4107a0d73e7eaa4e6254c79c27e42f17541ea2610"
CHAPTER_COUNTS = (7, 15, 8, 19)


def require(ok, description):
    if not ok:
        raise ValueError("Cowell 1861 exact translation: " + description)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def project(raw):
    require(sha(raw) == WITNESS_HASH, "exact print witness")
    witness = json.loads(raw)
    require(witness["schema"] == 1 and witness["edition"] == SLUG
            and witness["sourceUrl"] == URL and witness["originalPdfSha256"] == PDF_HASH
            and witness["sourceBytes"] == 8658915 and witness["sourcePdfPages"] == 208
            and witness["printedPages"] == list(range(145,173)), "historical scan identity")
    require(witness["transcriptionReview"] == {"firstVisualPass":49, "secondVisualPassSameReviewer":49,
            "unresolvedLexicalClusters":0, "independentScholarlyCertification":False},
            "accurate verification claim")
    records = witness["records"]
    require(len(records) == 49, "complete numbered English extent")
    chapters, refs = [], {}
    pos = 0
    for chapter,count in enumerate(CHAPTER_COUNTS,1):
        passages = []
        for paragraph in range(1,count+1):
            row = records[pos]
            pos += 1
            pid = f"{SLUG}-{chapter}-{paragraph}"
            printed = row["printedPages"]
            text = row["text"]
            require(row["id"] == pid and (row["chapter"],row["paragraph"]) == (chapter,paragraph)
                    and 145 <= printed[0] <= printed[1] <= 172
                    and row["pdfPages"] == [p+13 for p in printed]
                    and text.strip() and text.count("*") % 2 == 0
                    and sha(text.encode()) == row["textSha256"], "passage and historical page locator")
            passages.append({"id":pid,"label":f"Paragraph {chapter}.{paragraph}","text":text})
            refs[pid] = (printed,row["pdfPages"])
        chapters.append({"number":chapter,"title":f"Chapter {chapter}","passages":passages})
    return {"schema":1,"id":SLUG,"title":TITLE,"language":"en","license":RIGHTS,"chapters":chapters},refs


def validate(book, edition, directory):
    expected, refs = project((directory/SOURCE).read_bytes())
    require(book == expected and sha((directory/(SLUG+".json")).read_bytes()) == BOOK_HASH,
            "exact complete numbered translation body")
    require(edition["sourceUrl"] == URL and edition["sourceFile"] == SOURCE
            and edition["sourceSha256"] == WITNESS_HASH and edition["originalPdfSha256"] == PDF_HASH
            and edition["sha256"] == BOOK_HASH and edition["license"] == RIGHTS
            and edition["licenseUrl"] == LICENSE and edition["displayScript"] == "source"
            and edition["printedPages"] == list(range(145,173)) and edition["numberedPassages"] == 49
            and edition["ancillaryUnits"] == 0 and not edition.get("supplementary"),
            "source, public-domain rights and scope")
    book["cowellPrintPages"] = refs


def passage_credit(book, passage):
    ref = book.get("cowellPrintPages",{}).get(passage["id"])
    if not ref:
        return ""
    printed,pdf = ref
    links = [f'<a href="{html.escape(URL)}#page={q}">Cowell 1861, printed p. {p}</a>'
             for p,q in dict.fromkeys(zip(printed,pdf))]
    return '<p class="hdc-reader-credit" data-reader-passage-source>'+" · ".join(links)+"</p>"
