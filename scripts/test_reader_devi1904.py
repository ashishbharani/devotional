"""Exact source-pinned Pargiter historical Devī Māhātmya excerpts."""
import copy, hashlib, html, json, os, re, sys
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1",HDC_CINEMATIC_REVIEW="1",HDC_ROUND1_PREVIEW="1")
from hooks.reader_books import load_books, pages, render
from hooks import reader_translations as rt
from scripts.check_public_boundary import metadata_findings
books=load_books(); assert len(books)==35
original=ROOT/"data/reader-additions/devi-mahatmya.json";raw_original=original.read_bytes()
assert hashlib.sha256(raw_original).hexdigest()==rt.DEVI_SOURCE_SHA256
book=next(b for b in books if b["id"]=="devi-mahatmya")
passages={p["id"]:p["text"] for c in book["chapters"] for p in c["passages"]}
assert len(passages)==588 and len(rt.DEVI_SCOPE)==588 and len(rt.DEVI_HELD)==301
raw=rt.DEVI_PACK.read_bytes();pack=json.loads(raw);units=pack["translations"]
assert hashlib.sha256(raw).hexdigest()==rt.DEVI_PACK_SHA256
assert set(units)==rt.DEVI_SELECTED and set(pack["heldPassages"])==rt.DEVI_HELD
assert not (set(units) & (set(passages)-rt.DEVI_SCOPE))
assert not any("audio" in unit for unit in units.values())
assert not metadata_findings(pack)
assert "sourcePDFSha256" not in pack["edition"]
idx,assets=rt.collect(books);key="assets/reader-translations/devi-mahatmya/en.json"
assert json.loads(assets[key])==pack
assert idx["books"][book["id"]]["languages"]["en"]["reviewedPassages"]==287
assert sum(x["languages"].get("en",{}).get("reviewedPassages",0) for x in idx["books"].values())==1441
assert idx["books"]["patanjali-yoga-sutras"]["languages"]["en"]["reviewedPassages"]==165
pg=pages(book);body="".join(render(book,p,pg,{"en":pack}) for p in pg)
assert body.count("F. Eden Pargiter, 1904 · historical English translation")==574
assert body.count("<strong>Edition note:</strong>")==574
assert body.count('data-reader-translation-context="en"')==287
for pid,text in passages.items():
 article=re.search(r'<article id="'+re.escape(pid)+r'".*?</article>',body,re.S).group()
 assert rt.digest(text) in article
 if pid in units:
  u=units[pid];assert u["sourceSha256"]==rt.digest(text) and u["historicalTextSha256"]==rt.digest(u["text"])
  fallback=re.search(re.escape(article)+r"(<noscript>.*?</noscript>)",body,re.S).group(1)
  assert html.escape(u["text"]) in fallback and html.escape(u["editionNote"]) in fallback and html.escape(u["editionNote"]) in article
  assert 'data-reader-translation-context="en"' in article
 else:
  assert 'data-reader-translation-context="en"' not in article and "F. Eden Pargiter, 1904" not in article
assert "No independent scholarly certification" in (ROOT/"docs/reader/editions/devi-mahatmya-pargiter-1904-english/index.md").read_text()
assert "reader/editions/devi-mahatmya-pargiter-1904-english/index.md" in (ROOT/"hooks/generate.py").read_text()
read_bytes=Path.read_bytes
for label in ("hold","outside","text","hash","locator","note","rights","audio","missing","hold-reason","fake-pdf"):
 altered=copy.deepcopy(pack);u=altered["translations"]["devi-mahatmya-1-3"]
 if label=="hold":altered["translations"][sorted(rt.DEVI_HELD)[0]]=u
 elif label=="outside":altered["translations"]["devi-mahatmya-14-1"]=u
 elif label=="text":u["text"]+=" altered"
 elif label=="hash":u["historicalTextSha256"]="0"*64
 elif label=="locator":u["printedPages"]=[1]
 elif label=="note":u["editionNote"]="altered"
 elif label=="rights":altered["review"]["rightsNote"]="Unverified rights"
 elif label=="audio":u["audio"]="https://example.invalid/"
 elif label=="hold-reason":altered["heldPassages"].pop(sorted(rt.DEVI_HELD)[0])
 elif label=="fake-pdf":altered["edition"]["sourcePDFSha256"]="0"*64
 else:altered["translations"].pop("devi-mahatmya-1-3")
 with patch.object(Path,"read_bytes",lambda self:json.dumps(altered).encode() if self==rt.DEVI_PACK else read_bytes(self)):
  try:rt.collect(books)
  except ValueError:pass
  else:raise AssertionError(label)
with patch.object(Path,"read_bytes",lambda self:b"altered" if self==original else read_bytes(self)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("changed original accepted")
glob=Path.glob
with patch.object(Path,"glob",lambda self,pat:(p for p in glob(self,pat) if p!=rt.DEVI_PACK)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("missing approved pack accepted")
with patch.dict(os.environ,{"HDC_ROUND1_PREVIEW":"0"}):
 assert key not in rt.collect(load_books())[1]
assert original.read_bytes()==raw_original
print("PASS Devī Māhātmya: 287 exact approved historical correspondences, 301 holds, zero outside scope, both render modes, no added audio, 13 tamper/missing cases, disabled gate and 1441 aggregate.")
