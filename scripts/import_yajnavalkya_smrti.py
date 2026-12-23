"""Reproduce the original-language Yajnavalkya Smriti from a pinned GRETIL TEI.
Usage: python scripts/import_yajnavalkya_smrti.py SOURCE_XML data/reader-additions
The exact TEI is downloaded separately, not at build time.
"""
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

PIN = "70ae33e3215a7155116110f7f29834bd5b853bb59a78e0e7490e073643eb7a4f"
LICENSE_URL = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
SLUG = "yajnavalkya-smriti"
SOURCE = "https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_yAjJavalkyasmRti.xml"
ID = "{http://www.w3.org/XML/1998/namespace}id"
EXPECTED = []
for chapter, end, special in [(1,368,"308A"),(2,307,None),(3,334,"2831")]:
    refs = [str(n) for n in range(1,end+1)]
    if special:
        index = 308 if chapter == 1 else 283
        refs.insert(index,special)
    EXPECTED.append(refs)

def local(e):
    return e.tag.rsplit("}",1)[-1]

def reading_text(e):
    """Use the source's corrected reading; omit editorial notes, retain supplied letters."""
    if local(e) == "note":
        return ""
    if local(e) == "choice":
        assert [local(x) for x in e] == ["corr","orig"]
        return reading_text(e[0])
    assert local(e) in {"l","seg","corr","supplied"}
    return (e.text or "") + "".join(reading_text(ch)+(ch.tail or "") for ch in e)

def convert(raw):
    assert hashlib.sha256(raw).hexdigest() == PIN
    root = ET.fromstring(raw)
    assert root.find(".//{*}availability/{*}licence").get("target") == LICENSE_URL
    assert root.find(".//{*}sourceDesc//{*}imprint/{*}date").get("when-iso") == "1949"
    body = root.find(".//{*}body")
    assert len(body)==3
    chapters=[]
    for number, (node, expected) in enumerate(zip(body,EXPECTED),1):
        assert node.get("n")==str(number)
        title=["Ācāra (Conduct)","Vyavahāra (Judicial procedure)","Prāyaścitta (Expiation)"][number-1]
        verses=[x for x in node if local(x)=="lg"]
        assert [v.get(ID) for v in verses]==[f"YajñS_{number}.{s}" for s in expected]
        passages=[]
        for verse,ref in zip(verses,expected):
            lines=[x for x in verse if local(x)=="l"]
            assert len(lines)==2 and all(local(x) in {"l","note","pb"} for x in verse)
            assert [x.get("n") for line in lines for x in line if local(x)=="seg"]==["a","b","c","d"]
            text="\n".join(" ".join(reading_text(line).split()) for line in lines)
            assert text.endswith("//")
            passages.append({"id":f"yajnavalkya-{number}-{ref.lower()}","label":f"Verse {number}.{ref}","text":text})
        chapters.append({"number":number,"title":title,"passages":passages})
    return {"schema":1,"id":SLUG,"title":"Yajnavalkya Smriti","language":"sa-Latn","license":"CC BY-NC-SA 4.0","chapters":chapters}

def main():
    source,dst=map(Path,sys.argv[1:])
    book=convert(source.read_bytes())
    payload=(json.dumps(book,ensure_ascii=False,indent=2)+"\n").encode()
    name=SLUG+".json"
    (dst/name).write_bytes(payload)
    manifest_path=dst/"edition-sources.json"
    manifest=json.loads(manifest_path.read_text())
    manifest["editions"][SLUG]={
        "languageLabel":"Sanskrit in Roman script (IAST)",
        "credit":"Muneo Tokunaga (input and contribution), Yasuke Ikari (proofreading), Reinhold Grünendahl and Maximilian Mehner (normalization), GRETIL / University of Göttingen",
        "sourceUrl":SOURCE,"sourceSha256":PIN,"license":"CC BY-NC-SA 4.0","licenseUrl":LICENSE_URL,
        "note":"Complete original root text of Narayan Ram Acharya’s 1949 Nirnayasagara Press Bombay edition as digitized by GRETIL (2020-01-23): 1,011 verse groups across three adhyāyas (369, 307, 335), including source identifiers 1.308A and 3.2831. Source sandhi-analysis and editorial notes are not reproduced; supplied letters and the source’s corrected reading are retained, and reading labels and format are adapted. This is a historical Dharmaśāstra text, not current law or legal advice. No commentary or translation is included.",
        "download":name,"sha256":hashlib.sha256(payload).hexdigest()
    }
    manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
    print("PASS",SLUG,[len(c["passages"]) for c in book["chapters"]],hashlib.sha256(payload).hexdigest())

if __name__=="__main__":
    main()
