"""Numbered historical English body of Müller’s 1884 Śvetāśvatara edition."""
from __future__ import annotations

import hashlib
import html
import json

SLUG = "shvetashvatara-upanishad-muller-1884"
TITLE = "Shvetashvatara Upanishad — Müller (1884)"
RIGHTS = "Public domain (historical English translation)"
LICENSE = "https://creativecommons.org/publicdomain/mark/1.0/"
URL = "https://archive.org/download/p2upanishads00mluoft/p2upanishads00mluoft.pdf"
SOURCE = SLUG + "-print-witness.json"
PDF_HASH = "b96554e30544f78284c602578a13380a28f04e69fbb608094504f71fcd379363"
SECOND = "40b26b38d69ebfcafc01f5438cb61e27761e0849b8992bf24a7af32deaf51ab1"
WITNESS_HASH = "2b84d1c2ee539a67872779521319755083bc80c9dd06cb8995171d55dc47842b"
BOOK_HASH = "04bc775ce656223d265c0bf439b6c572a2c932f1e58741f55cc913bfbbc44e3d"
CHAPTER_COUNTS = (16,17,21,22,14,23)


def require(ok, description):
    if not ok:
        raise ValueError("Müller 1884 exact translation: " + description)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def project(raw):
    require(sha(raw) == WITNESS_HASH, "exact print witness bytes")
    witness = json.loads(raw)
    require(witness["schema"] == 1 and witness["edition"] == SLUG
            and witness["sourceUrl"] == URL and witness["originalPdfSha256"] == PDF_HASH
            and witness["originalPdfPages"] == 452 and witness["secondPhysicalScanSha256"] == SECOND
            and witness["printedPages"] == list(range(231,268)), "same historical edition scan identity")
    require(witness["transcriptionReview"] == {"directlyReviewedNumberedPassages":113,
            "unresolvedLexicalClusters":0,"rootVisualSpotChecks":["1.1","1.2","1.3","6.23"],
            "independentScholarlyCertification":False,"ocrDifferenceClustersReviewed":118,
            "printEmphasisPairs":38}, "accurate verification scope")
    records = witness["records"]
    require(len(records)==113,"complete numbered translation extent")
    chapters, refs, pos, emphases, cross = [], {}, 0, 0, 0
    for chapter,count in enumerate(CHAPTER_COUNTS,1):
        passages=[]
        for number in range(1,count+1):
            row=records[pos];pos+=1
            pid=f"{SLUG}-{chapter}-{number}"
            printed=row["printedPages"];pdf=row["pdfPages"];text=row["text"]
            require(row["id"]==pid and (row["chapter"],row["number"])==(chapter,number)
                    and 231<=printed[0]<=printed[1]<=267 and pdf==[p+58 for p in printed]
                    and text.strip() and text.count("*")%2==0
                    and sha(text.encode())==row["textSha256"],"exact passage and primary printed locator")
            emphases += text.count("*")//2
            cross += printed[0]!=printed[1]
            passages.append({"id":pid,"label":f"Passage {chapter}.{number}","text":text})
            refs[pid]=(printed,pdf)
        chapters.append({"number":chapter,"title":f"Chapter {chapter}","passages":passages})
    require(emphases==38 and cross==19,"historical emphasis and cross-page scope")
    return {"schema":1,"id":SLUG,"title":TITLE,"language":"en","license":RIGHTS,"chapters":chapters},refs


def validate(book, edition, directory):
    expected, refs = project((directory/SOURCE).read_bytes())
    require(book == expected and sha((directory/(SLUG+".json")).read_bytes()) == BOOK_HASH,
            "exact complete numbered translation body")
    require(edition["sourceUrl"] == URL and edition["sourceFile"] == SOURCE
            and edition["sourceSha256"]==WITNESS_HASH and edition["originalPdfSha256"]==PDF_HASH
            and edition["sha256"]==BOOK_HASH and edition["license"]==RIGHTS
            and edition["licenseUrl"]==LICENSE and edition["displayScript"]=="source"
            and edition["printedPages"]==list(range(231,268)) and edition["numberedPassages"]==113
            and edition["ancillaryUnits"]==0 and not edition.get("supplementary"),
            "pinned historical source, public-domain rights and scope")
    book["mullerPrintPages"] = refs


def passage_credit(book, passage):
    ref=book.get("mullerPrintPages",{}).get(passage["id"])
    if not ref:return ""
    printed,pdf=ref
    links=[f'<a href="{html.escape(URL)}#page={q}">Müller 1884, printed p. {p}</a>'
           for p,q in dict.fromkeys(zip(printed,pdf))]
    return '<p class="hdc-reader-credit" data-reader-passage-source>'+" · ".join(links)+"</p>"
