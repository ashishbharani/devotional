"""Import exactly the dated, licensed Sansknet/GRETIL Sanskrit witness."""
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

PIN = "142d977c90208f6074bae962923a1a17c69242289b96833657559ba930bc1dea"
LICENSE = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
COUNTS = (32, 33, 44, 29, 36, 42, 52, 19, 27, 40, 64, 51, 19, 20, 15, 22)
MARKER = re.compile(r"(?P<text>.+?)[ \t]*\|[ \t]*BBs_(?P<a>[1-4]),(?P<p>[1-4])\.(?P<n>\d+)[ \t]*\|")
raw = Path(sys.argv[1]).read_bytes()
if hashlib.sha256(raw).hexdigest() != PIN:
    raise ValueError("Source hash differs from the edition reviewed here")
root = ET.fromstring(raw)
if root.find(".//{*}availability/{*}licence").get("target") != LICENSE:
    raise ValueError("Source license differs from the one reviewed here")
chapters = [
    {"number":(a-1)*4+p,"title":f"Adhyāya {a} · Pāda {p}",
     "group":f"Adhyāya {a}","passages":[]}
    for a in range(1,5) for p in range(1,5)
]
expected = [(i//4+1,i%4+1,n) for i,c in enumerate(COUNTS) for n in range(1,c+1)]
body = list(root.find(".//{*}body"))
if len(body) != len(expected):
    raise ValueError("Incomplete witness: expected 545 Sanskrit units")
for source_row, identity in zip(body, expected):
    if source_row.tag.split("}")[-1] != "l" or len(source_row):
        raise ValueError("Unexpected markup in Sanskrit unit")
    parsed = MARKER.fullmatch(source_row.text or "")
    if not parsed or tuple(int(parsed[x]) for x in ("a","p","n")) != identity:
        raise ValueError(f"Missing, reordered or malformed Sanskrit unit {identity!r}")
    a,p,n = identity
    chapters[(a-1)*4+p-1]["passages"].append({"id":f"brahma-sutra-{a}-{p}-{n}",
        "label":f"Brahma Sutra {a}.{p}.{n}","text":parsed["text"]})
payload = {"schema":1,"id":"brahma-sutra","title":"Brahma Sutra","language":"sa-Latn",
    "license":"CC BY-NC-SA 4.0; Sansknet Project and Göttingen Register of Electronic Texts in Indian Languages (GRETIL), SUB Göttingen",
    "chapters":chapters}
Path(sys.argv[2]).write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
