"""Source-pinned partial historical Praśna readings; original remains unchanged."""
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
original=ROOT/"data/reader-additions/prashna-upanishad.json"
raw_original=original.read_bytes()
assert hashlib.sha256(raw_original).hexdigest()==rt.PRASHNA_SOURCE_SHA256
book=next(b for b in books if b["id"]=="prashna-upanishad")
passages={p["id"]:p["text"] for ch in book["chapters"] for p in ch["passages"]}
assert len(passages)==67 and book["license"]=="CC BY-NC-SA 4.0"
raw=rt.PRASHNA_PACK.read_bytes(); pack=json.loads(raw); units=pack["translations"]
assert hashlib.sha256(raw).hexdigest()==rt.PRASHNA_PACK_SHA256
expected={1: {2, 3, 4, 9, 14, 15, 16}, 2: {5, 7, 8, 10, 12, 13}, 3: {1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12}, 4: {2, 11, 6, 7}, 5: {2, 3, 7}, 6: {2, 3, 6, 7}}
assert set(units)=={f"prashna-{v}-{n}" for v,ns in expected.items() for n in ns}
assert len(rt.PRASHNA_HELD)==32 and len(rt.PRASHNA_ANCILLARY_HELD)==3
assert not set(units)&(set(rt.PRASHNA_HELD)|set(rt.PRASHNA_ANCILLARY_HELD))
assert "prashna-1-opening" not in passages and "prashna-historical-closing" not in passages
assert pack["review"]["reviewer"]=="Repository owner (explicit content-scope approval in Codex chat)"
assert not metadata_findings(pack)
index,assets=rt.collect(books);key="assets/reader-translations/prashna-upanishad/en.json"
assert json.loads(assets[key])==pack
assert index["books"]["prashna-upanishad"]["languages"]["en"]["reviewedPassages"]==35
assert sum(x["languages"].get("en",{}).get("reviewedPassages",0) for x in index["books"].values())==1464
assert coverage_for_book(book,pages(book))["state"]=="unavailable"
pg=pages(book);body="".join(render(book,p,pg,{"en":pack}) for p in pg)
assert body.count("Max Müller, 1884 · historical English translation")==70
assert body.count("<strong>Edition note:</strong>")==70
assert body.count('data-reader-translation-context="en"')==35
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
assert len([ch for ch in book["chapters"] if ch.get("openingNote")])==1
assert "not a certification" in (ROOT/"docs/reader/editions/prashna-english/index.md").read_text()
assert "reader/editions/prashna-english/index.md" in (ROOT/"hooks/generate.py").read_text()
assert "Atharvâṅgiras" in units["prashna-2-8"]["text"] and "Oṅkâra" in units["prashna-5-7"]["text"]
assert "prashna-6-8" not in units
read_bytes=Path.read_bytes
for label in ("hold","ancillary","extra-prayer","text","hash","locator","note","rights","audio","missing"):
 a=copy.deepcopy(pack);u=a["translations"]["prashna-1-2"]
 if label=="hold":a["translations"][rt.PRASHNA_HELD[0]]=u
 elif label=="ancillary":a["translations"]["prashna-1-opening"]=u
 elif label=="extra-prayer":a["translations"]["prashna-historical-closing"]=u
 elif label=="text":u["text"]+=" altered"
 elif label=="hash":u["historicalTextSha256"]="0"*64
 elif label=="locator":u["sourceLeaves"]=[1]
 elif label=="note":u["editionNote"]="altered"
 elif label=="rights":a["review"]["rightsNote"]="Unverified rights"
 elif label=="audio":u["audio"]="https://example.invalid/"
 else:a["translations"].pop("prashna-1-2")
 with patch.object(Path,"read_bytes",lambda self:json.dumps(a).encode() if self==rt.PRASHNA_PACK else read_bytes(self)):
  try:rt.collect(books)
  except ValueError:pass
  else:raise AssertionError(label)
with patch.object(Path,"read_bytes",lambda self:b"altered" if self==original else read_bytes(self)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("changed original accepted")
glob=Path.glob
with patch.object(Path,"glob",lambda self,pat:(p for p in glob(self,pat) if p!=rt.PRASHNA_PACK)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("missing approved pack accepted")
with patch.dict(os.environ,{"HDC_ROUND1_PREVIEW":"0"}):
 assert key not in rt.collect(load_books())[1]
assert original.read_bytes()==raw_original
print("PASS Praśna: 35 approved historical parallels, 32 holds and 3 ancillary units, corrected typography, 12 tamper cases, disabled gate, both render modes, 1464 reviewed English passages, 35 editions.")
