"""Source-pinned partial historical Kaṭha readings; original remains unchanged."""
import copy, hashlib, html, json, os, re, sys
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1",HDC_CINEMATIC_REVIEW="1",HDC_ROUND1_PREVIEW="1")
from hooks.reader_books import load_books, pages, render
from hooks import reader_translations as rt
from hooks.reader_authentic_recordings import coverage_for_book
from scripts.check_public_boundary import metadata_findings
books=load_books()
assert len(books)==35
original=ROOT/"data/reader-additions/katha-upanishad.json"
raw_original=original.read_bytes()
assert hashlib.sha256(raw_original).hexdigest()==rt.KATHA_SOURCE_SHA256
book=next(b for b in books if b["id"]=="katha-upanishad")
passages={p["id"]:p["text"] for ch in book["chapters"] for p in ch["passages"]}
assert len(passages)==119 and book["license"]=="CC BY-NC-SA 4.0; Vienna University Student Team and GRETIL"
raw=rt.KATHA_PACK.read_bytes(); pack=json.loads(raw); units=pack["translations"]
assert hashlib.sha256(raw).hexdigest()==rt.KATHA_PACK_SHA256
expected={
1:{1,2,3,4,6,7,9,10,11,12,13,20,21,22,23,25,26,29},
2:{1,2,5,6,7,11,12,15,16,17,18,19,21,22,24},
3:{3,4,5,6,7,8,9,10,12,15,16},
4:{1,2,4,5,8,9,10,11,13,14,15},
5:{1,2,3,4,5,6,9,10,11,12,15},
6:{1,3,5,6,7,8,10,11,12,15,16,17,18}}
assert set(units)=={f"katha-{v}-{n}" for v,ns in expected.items() for n in ns}
assert len(rt.KATHA_HELD)==40 and len(rt.KATHA_ANCILLARY_HELD)==7
assert not set(units)&(set(rt.KATHA_HELD)|set(rt.KATHA_ANCILLARY_HELD))
assert "katha-6-19" not in passages
assert pack["review"]["reviewer"]=="Repository owner (explicit content-scope approval in Codex chat)"
assert not metadata_findings(pack)
index,assets=rt.collect(books);key="assets/reader-translations/katha-upanishad/en.json"
assert json.loads(assets[key])==pack
assert index["books"]["katha-upanishad"]["languages"]["en"]["reviewedPassages"]==79
assert sum(x["languages"].get("en",{}).get("reviewedPassages",0) for x in index["books"].values())==1535
assert coverage_for_book(book,pages(book))["state"]=="unavailable"
pg=pages(book);body="".join(render(book,p,pg,{"en":pack}) for p in pg)
assert body.count("Max Müller, 1884 · historical English translation")==158
assert body.count("<strong>Edition note:</strong>")==158
assert body.count('data-reader-translation-context="en"')==79
assert "Historical English rendering" in body
for pid,text in passages.items():
 article=re.search(r'<article id="'+re.escape(pid)+r'".*?</article>',body,re.S).group()
 assert rt.digest(text) in article
 assert "<br>".join(html.escape(s) for s in text.split("\n")) in article
 if pid in units:
  u=units[pid]
  assert u["sourceSha256"]==rt.digest(text) and u["historicalTextSha256"]==rt.digest(u["text"])
  fallback=re.search(re.escape(article)+r"(<noscript>.*?</noscript>)",body,re.S).group(1)
  assert html.escape(u["text"]) in fallback and html.escape(u["editionNote"]) in fallback and html.escape(u["editionNote"]) in article
  assert 'data-reader-translation-context="en"' in article and "<noscript>" in body
 else:
  assert 'data-reader-translation-context="en"' not in article
  assert "Max Müller, 1884 · historical English translation" not in article
assert len([ch for ch in book["chapters"] if ch.get("closingNote")])==6
assert "not a certification" in (ROOT/"docs/reader/editions/katha-english/index.md").read_text()
assert "reader/editions/katha-english/index.md" in (ROOT/"hooks/generate.py").read_text()
assert "May He protect us both!" not in body
read_bytes=Path.read_bytes
for label in ("hold","ancillary","extra-prayer","text","hash","locator","note","rights","audio","missing"):
 a=copy.deepcopy(pack);u=a["translations"]["katha-1-1"]
 if label=="hold":a["translations"][rt.KATHA_HELD[0]]=u
 elif label=="ancillary":a["translations"]["katha-1-closing"]=u
 elif label=="extra-prayer":a["translations"]["katha-6-19"]=u
 elif label=="text":u["text"]+=" altered"
 elif label=="hash":u["historicalTextSha256"]="0"*64
 elif label=="locator":u["sourceLeaves"]=[1]
 elif label=="note":u["editionNote"]="altered"
 elif label=="rights":a["review"]["rightsNote"]="Unverified rights"
 elif label=="audio":u["audio"]="https://example.invalid/"
 else:a["translations"].pop("katha-1-1")
 with patch.object(Path,"read_bytes",lambda self:json.dumps(a).encode() if self==rt.KATHA_PACK else read_bytes(self)):
  try:rt.collect(books)
  except ValueError:pass
  else:raise AssertionError(label)
with patch.object(Path,"read_bytes",lambda self:b"altered" if self==original else read_bytes(self)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("changed original accepted")
glob=Path.glob
with patch.object(Path,"glob",lambda self,pat:(p for p in glob(self,pat) if p!=rt.KATHA_PACK)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("missing approved pack accepted")
with patch.dict(os.environ,{"HDC_ROUND1_PREVIEW":"0"}):
 assert key not in rt.collect(load_books())[1]
assert original.read_bytes()==raw_original
print("PASS Kaṭha: 79 exact approved historical parallels, 40 numbered holds, 6 original closings, no new 6.19, 3 editorial directions held, both render modes, no audio or scholarly certification, 12 tamper cases and disabled gate; 1535 reviewed English passages, 35 editions.")
