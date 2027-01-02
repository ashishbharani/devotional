"""Exact 1891 Bombay Manobodh witness, separate from the existing Wikisource edition."""
from __future__ import annotations
import hashlib
import html
import json
import re

SLUG="manache-shlok-1891"
WITNESS=SLUG+"-print-witness.json"
URL="https://archive.org/details/in.ernet.dli.2015.366287"
RIGHTS="Public domain (historical Marathi text)"
LICENSE="https://creativecommons.org/publicdomain/mark/1.0/"
WITNESS_HASH="f085e58037b92fad245375f3808a437098c0f3e8a61d3677dafdbdad35024746"
BOOK_HASH="aeaacef5163f6d23fac24ab4f4c4c611e690531f7fefd83bb1fb819173f7effc"
TITLE="Manache Shlok (1891 Bombay edition)"

def require(value, message):
    if not value: raise ValueError("Manache Shlok 1891: "+message)

def project(raw):
    require(hashlib.sha256(raw).hexdigest()==WITNESS_HASH,"exact historical print witness")
    w=json.loads(raw)
    require(w["schema"]==1 and w["sourceUrl"]==URL and w["license"]==RIGHTS,"source identity")
    require(w["numberedVerses"]==list(range(1,206)) and w["printedPages"]==list(range(81,99)),"complete printed extent")
    require([p["leaf"] for p in w["pageWitnesses"]]==[1]+list(range(495,513)),"title and 18 source-page witnesses")
    require(all(p["url"]==f'https://iiif.archive.org/iiif/in.ernet.dli.2015.366287${p["leaf"]}/full/1400,/0/default.jpg' and re.fullmatch(r"[a-f0-9]{64}",p["sha256"]) for p in w["pageWitnesses"]),"exact original scan URLs and hashes")
    require(len(w["unitsExact"])==205,"205 original verses")
    refrains={r["afterPosition"]:r["text"] for r in w["refrains"]}
    require(list(refrains)==list(range(13,196,13))+[205] and w["openingRefrain"]=="जय जय रघुवीर समर्थ","printed refrain sequence")
    units=[];locations={}
    for n,row in enumerate(w["unitsExact"],1):
        require(row["number"]==n and len(row["lines"])==4 and row["leaves"] and all(495<=l<=512 for l in row["leaves"]) and row["printedPages"]==[l-414 for l in row["leaves"]],"stable source location")
        require(re.fullmatch("[०-९]+",row["printedNumber"]) and all(s.strip() and all(c.isspace() or c=="-" or "\u0900"<=c<="\u097f" for c in s) for s in row["lines"]),"printed text and numeral")
        expected=" ॥\n".join(row["lines"])+f' ॥ {row["printedNumber"]} ॥'
        if n in refrains:expected+="\n"+refrains[n]+" ॥"
        require(expected==row["text"] and hashlib.sha256(expected.encode()).hexdigest()==row["sha256"],"text and printed refrain hash")
        pid=f"{SLUG}-{n}"
        units.append({"id":pid,"label":f"Verse {n}","text":expected})
        locations[pid]=(row["printedPages"],row["leaves"],row.get("editionNote",""))
    require(w["unitsExact"][195]["editionNote"] and "सर्वें" in w["unitsExact"][195]["editionNote"] and "सर्व" in w["unitsExact"][195]["editionNote"],"documented source variant")
    chapters=[]
    for start in range(0,205,13):
        group=units[start:start+13]
        chapter={"number":len(chapters)+1,"title":f"Verses {start+1}–{start+len(group)}","passages":group}
        if start==0:chapter["openingNote"]=w["openingRefrain"]+" ॥"
        chapters.append(chapter)
    return {"schema":1,"id":SLUG,"title":TITLE,"language":"mr","license":RIGHTS,"chapters":chapters},locations

def validate(book, edition, directory):
    raw=(directory/WITNESS).read_bytes()
    expected,locations=project(raw)
    require(book==expected,"exact nonblended Marathi edition")
    require(edition["sourceUrl"]==URL and edition["sourceFile"]==WITNESS and edition["sourceSha256"]==WITNESS_HASH and edition["sha256"]==BOOK_HASH and edition["license"]==RIGHTS and edition["licenseUrl"]==LICENSE and edition["download"]==SLUG+".json" and edition["displayScript"]=="source" and edition["printedPages"]==list(range(81,99)) and edition["numberedPassages"]==205 and edition["ancillaryUnits"]==0,"edition identity and rights")
    require(edition["languageLabel"]=="Original Marathi in Devanagari script" and "1891" in edition["credit"] and "सर्वें" in edition["note"] and "सर्व" in edition["note"],"original edition credit and documented variant")
    require(edition["supplementary"]==[{"role":"print-witness","file":WITNESS,"bytes":len(raw),"sha256":WITNESS_HASH}],"exact supplementary witness")
    book["manache1891PrintPages"]=locations

def passage_credit(book, passage):
    ref=book.get("manache1891PrintPages",{}).get(passage["id"])
    if not ref:return ""
    pages,leaves,note=ref
    links=" · ".join(f'<a href="{html.escape(URL+f"/page/n{leaf}/mode/1up")}">1891 printed p. {page}</a>' for page,leaf in zip(pages,leaves))
    return f'<p class="hdc-reader-credit" data-reader-passage-source>{links}'+(" · "+html.escape(note) if note else "")+"</p>"
