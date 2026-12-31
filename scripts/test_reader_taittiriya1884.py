"""Source-pinned partial historical Taittirīya readings; original remains unchanged."""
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
original=ROOT/"data/reader-additions/taittiriya-upanishad.json"
raw_original=original.read_bytes()
assert hashlib.sha256(raw_original).hexdigest()==rt.TAITTIRIYA_SOURCE_SHA256
book=next(b for b in books if b["id"]=="taittiriya-upanishad")
passages={p["id"]:p["text"] for ch in book["chapters"] for p in ch["passages"]}
assert len(passages)==51 and book["license"]=="CC BY-NC-SA 4.0"
raw=rt.TAITTIRIYA_PACK.read_bytes(); pack=json.loads(raw); units=pack["translations"]
assert hashlib.sha256(raw).hexdigest()==rt.TAITTIRIYA_PACK_SHA256
expected=['taittiriya-1-2-1', 'taittiriya-1-3-1', 'taittiriya-1-3-2', 'taittiriya-1-3-3', 'taittiriya-1-4-3', 'taittiriya-1-5-1', 'taittiriya-1-5-2', 'taittiriya-1-5-3', 'taittiriya-1-6-1', 'taittiriya-1-7-1', 'taittiriya-1-11-1', 'taittiriya-1-11-2', 'taittiriya-1-11-3', 'taittiriya-1-12-1', 'taittiriya-2-2-1', 'taittiriya-2-3-1', 'taittiriya-2-5-1', 'taittiriya-2-6-1', 'taittiriya-2-8-1', 'taittiriya-2-8-2', 'taittiriya-2-8-3', 'taittiriya-2-8-4', 'taittiriya-2-8-5', 'taittiriya-3-1-1', 'taittiriya-3-2-1', 'taittiriya-3-3-1', 'taittiriya-3-4-1', 'taittiriya-3-5-1', 'taittiriya-3-6-1', 'taittiriya-3-7-1', 'taittiriya-3-8-1', 'taittiriya-3-9-1', 'taittiriya-3-10-1', 'taittiriya-3-10-2', 'taittiriya-3-10-3', 'taittiriya-3-10-5']
assert set(units)==set(expected)
assert len(rt.TAITTIRIYA_HELD)==15 and len(rt.TAITTIRIYA_ANCILLARY_HELD)==4
assert not set(units)&(set(rt.TAITTIRIYA_HELD)|set(rt.TAITTIRIYA_ANCILLARY_HELD))
assert "taittiriya-2-opening" not in passages and "taittiriya-3-historical-closing" not in passages
assert pack["review"]["reviewer"]=="Repository owner (explicit content-scope approval in Codex chat)"
assert not metadata_findings(pack)
index,assets=rt.collect(books);key="assets/reader-translations/taittiriya-upanishad/en.json"
assert json.loads(assets[key])==pack
assert index["books"]["taittiriya-upanishad"]["languages"]["en"]["reviewedPassages"]==36
assert sum(x["languages"].get("en",{}).get("reviewedPassages",0) for x in index["books"].values())==1434
assert coverage_for_book(book,pages(book))["state"]=="unavailable"
pg=pages(book);body="".join(render(book,p,pg,{"en":pack}) for p in pg)
assert body.count("Max Müller, 1884 · historical English translation")==72
assert body.count("<strong>Edition note:</strong>")==72
assert body.count('data-reader-translation-context="en"')==36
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
assert len([ch for ch in book["chapters"] if ch.get("openingNote")])==2
assert "not a certification" in (ROOT/"docs/reader/editions/taittiriya-english/index.md").read_text()
assert "reader/editions/taittiriya-english/index.md" in (ROOT/"hooks/generate.py").read_text()
assert "Atharvâṅgiras" in units["taittiriya-2-3-1"]["text"]
assert units["taittiriya-3-1-1"]["historicalTextSha256"]=="23167ec7180daf6963264e2f11bdbd15457fe0f4ccd64e12ccf9284f2a7e9f0c"
assert units["taittiriya-2-8-2"]["text"].startswith("is ") and units["taittiriya-2-8-3"]["text"].startswith("and likewise")
assert "taittiriya-3-10-6" not in units
read_bytes=Path.read_bytes
for label in ("hold","ancillary","extra-prayer","text","hash","locator","note","rights","audio","missing"):
 a=copy.deepcopy(pack);u=a["translations"]["taittiriya-1-2-1"]
 if label=="hold":a["translations"][rt.TAITTIRIYA_HELD[0]]=u
 elif label=="ancillary":a["translations"]["taittiriya-2-opening"]=u
 elif label=="extra-prayer":a["translations"]["taittiriya-3-historical-closing"]=u
 elif label=="text":u["text"]+=" altered"
 elif label=="hash":u["historicalTextSha256"]="0"*64
 elif label=="locator":u["sourceLeaves"]=[1]
 elif label=="note":u["editionNote"]="altered"
 elif label=="rights":a["review"]["rightsNote"]="Unverified rights"
 elif label=="audio":u["audio"]="https://example.invalid/"
 else:a["translations"].pop("taittiriya-1-2-1")
 with patch.object(Path,"read_bytes",lambda self:json.dumps(a).encode() if self==rt.TAITTIRIYA_PACK else read_bytes(self)):
  try:rt.collect(books)
  except ValueError:pass
  else:raise AssertionError(label)
with patch.object(Path,"read_bytes",lambda self:b"altered" if self==original else read_bytes(self)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("changed original accepted")
glob=Path.glob
with patch.object(Path,"glob",lambda self,pat:(p for p in glob(self,pat) if p!=rt.TAITTIRIYA_PACK)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("missing approved pack accepted")
with patch.dict(os.environ,{"HDC_ROUND1_PREVIEW":"0"}):
 assert key not in rt.collect(load_books())[1]
assert original.read_bytes()==raw_original
print("PASS Taittirīya: 36 approved historical parallels, 15 holds and 4 ancillary units, corrected typography, 12 tamper cases, disabled gate, both render modes, 1434 reviewed English passages, 35 editions.")
