"""Page-located historical English prose from Telang's 1882 Sanatsugatiya."""
from __future__ import annotations
import hashlib
import html
import json
SLUG = "sanatsujatiya-telang-1882"
TITLE = "Sanatsujatiya — Telang (1882)"
RIGHTS = "Public domain (historical English translation)"
LICENSE = "https://creativecommons.org/publicdomain/mark/1.0/"
URL = "https://www.rarebooksocietyofindia.org/book_archive/196174216674_10154419998761675.pdf"
SECOND_URL = "https://upload.wikimedia.org/wikipedia/commons/e/e5/The_sacred_books_of_the_East_%28IA_1922707.0008.001.umich.edu%29.pdf"
PDF_HASH = "c82e29c67d1002508f52d4af242d36d472ec88c9f5778554cb902c6011b67c24"
SECOND_HASH = "725337c31ccc1b1ef949d8af8f8386b615abf77d102c0219a743ce8784e9f4d2"
SOURCE = SLUG + "-print-witness.json"
WITNESS_HASH = "5e0891399629208b8c619b8d2dd9c1d1983c7abcc6189383dbd1a23ad3d77cdc"
BOOK_HASH = "ba152b5a137d5333a95688ec3a1a4f2e12bdaf589bc55aa55cd0ed16dca1f79e"
CHAPTER_RANGES = ((149,151),(151,162),(162,174),(174,180),(181,185),(186,194))
CHAPTER_STARTS = [r[0] for r in CHAPTER_RANGES]

def require(ok, description):
    if not ok:
        raise ValueError("Telang 1882 exact translation: " + description)

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def project(raw):
    require(sha(raw) == WITNESS_HASH, "exact print witness bytes")
    witness = json.loads(raw)
    require(witness["schema"]==1 and witness["edition"]==SLUG and witness["sourceUrl"]==URL
            and witness["originalPdfSha256"]==PDF_HASH and witness["originalPdfPages"]==508
            and witness["secondPhysicalScanUrl"]==SECOND_URL and witness["secondPhysicalScanSha256"]==SECOND_HASH
            and witness["secondPhysicalScanPages"]==509
            and witness["printedPages"]==list(range(149,195))
            and witness["chapterStartPrintedPages"]==CHAPTER_STARTS, "historical print identity and extent")
    require(witness["translationBodyOnly"] is True and witness["printedVerseNumbering"] is False
            and witness["readingSegments"]==49 and witness["printedProseBlocks"]==108,
            "unnumbered complete prose body and reading-only segmentation")
    require(witness["review"] == {"directlyReviewedPrintedPages":46, "directPrimaryPages":list(range(149,172)),
            "directIndependentPages":list(range(172,195)), "primarySourceCorrections":27,
            "independentSourceCorrections":19,"independentOCRDifferenceClustersReviewed":100,
            "unresolvedLexicalClusters":0,"independentScholarlyCertification":False,
            "historicalEmphasisPairs":122,"sourceWitnessRecoveredAfterExecutorReset":True},
            "accurate direct review and restoration scope")
    records = witness["records"]
    require(len(records)==49,"complete reading segment inventory")
    chapters, refs, pos, emphasis, blocks = [], {}, 0, 0, 0
    for chapter, (start,end) in enumerate(CHAPTER_RANGES,1):
        passages=[]
        for pg in range(start,end+1):
            row=records[pos];pos+=1
            pid=f"{SLUG}-c{chapter}-p{pg}"
            printed=[166,167] if pg==167 else [171,172] if pg==171 else [pg,pg]
            label=f"Printed p. {pg}" if printed[0]==printed[1] else f"Printed pp. {printed[0]}–{printed[1]}"
            text=row["text"]
            require(row["id"]==pid and row["chapter"]==chapter and row["pageSegment"]==pg
                    and row["label"]==label and row["printedPages"]==printed
                    and row["pdfPages"]==[p+16 for p in printed]
                    and isinstance(row["printedProseBlocks"],int) and row["printedProseBlocks"]>=1
                    and row["printedProseBlocks"]==len(text.split("\n\n"))
                    and text.strip() and text.count("*")%2==0
                    and sha(text.encode())==row["textSha256"],
                    "stable page-based IDs, typography, and exact page locators")
            emphasis+=text.count("*")//2;blocks+=row["printedProseBlocks"]
            passages.append({"id":pid,"label":label,"text":text})
            refs[pid]=(printed,row["pdfPages"])
        chapters.append({"number":chapter,"title":f"Chapter {chapter}","passages":passages})
    require(pos==49 and emphasis==122 and blocks==108,"complete body and historical emphasis")
    return {"schema":1,"id":SLUG,"title":TITLE,"language":"en","license":RIGHTS,"chapters":chapters}, refs

def validate(book, edition, directory):
    expected,refs=project((directory/SOURCE).read_bytes())
    require(book==expected and sha((directory/(SLUG+".json")).read_bytes())==BOOK_HASH,
            "exact complete unnumbered prose body")
    require(edition["sourceUrl"]==URL and edition["sourceFile"]==SOURCE
            and edition["sourceSha256"]==WITNESS_HASH and edition["originalPdfSha256"]==PDF_HASH
            and edition["sha256"]==BOOK_HASH and edition["license"]==RIGHTS
            and edition["licenseUrl"]==LICENSE and edition["displayScript"]=="source"
            and edition["printedPages"]==list(range(149,195)) and edition["readingSegments"]==49
            and edition["numberedPassages"]==0 and edition["ancillaryUnits"]==0 and not edition.get("supplementary"),
            "source rights and scope: no invented source numbering")
    book["telangPrintPages"]=refs

def passage_credit(book,passage):
    ref=book.get("telangPrintPages",{}).get(passage["id"])
    if not ref:return ""
    printed,pdf=ref
    links=[f'<a href="{html.escape(URL)}#page={q}">Telang 1882, printed p. {p}</a>'
           for p,q in dict.fromkeys(zip(printed,pdf))]
    return '<p class="hdc-reader-credit" data-reader-passage-source>'+" · ".join(links)+"</p>"
