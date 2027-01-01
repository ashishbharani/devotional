"""Source-pinned partial Woods historical Yoga Sūtras, no original changes."""
import collections, copy, hashlib, html, json, os, re, sys
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1",HDC_CINEMATIC_REVIEW="1",HDC_ROUND1_PREVIEW="1")
from hooks.reader_books import load_books, pages, render
from hooks import reader_translations as rt
from hooks.reader_authentic_recordings import coverage_for_book
from scripts.check_public_boundary import metadata_findings
books=load_books(); assert len(books)==35
original=ROOT/"data/reader-additions/patanjali-yoga-sutras.json"
raw_original=original.read_bytes()
assert hashlib.sha256(raw_original).hexdigest()==rt.YOGA_SOURCE_SHA256
book=next(b for b in books if b["id"]=="patanjali-yoga-sutras")
passages={p["id"]:p["text"] for c in book["chapters"] for p in c["passages"]}
assert len(passages)==195 and book["license"]=="CC BY-NC-SA 4.0; Philipp A. Maas and GRETIL"
raw=rt.YOGA_PACK.read_bytes(); pack=json.loads(raw); units=pack["translations"]
assert hashlib.sha256(raw).hexdigest()==rt.YOGA_PACK_SHA256
assert len(units)==165 and len(rt.YOGA_HELD)==30 and set(units)==set(passages)-rt.YOGA_HELD
assert collections.Counter(int(k.split("-")[1]) for k in units)=={1:42,2:50,3:49,4:24}
assert pack["edition"]["heldAncillaryUnits"]==34
assert pack["review"]["reviewer"]=="Repository owner (explicit content-scope approval in Codex chat)"
assert "complete-mastery" in units["yoga-2-55"]["text"] and "Typographic ambiguity" in units["yoga-2-55"]["editionNote"]
assert not metadata_findings(pack)
index,assets=rt.collect(books);key="assets/reader-translations/patanjali-yoga-sutras/en.json"
assert json.loads(assets[key])==pack
assert index["books"][book["id"]]["languages"]["en"]["reviewedPassages"]==165
assert sum(x["languages"].get("en",{}).get("reviewedPassages",0) for x in index["books"].values())==1526
assert coverage_for_book(book,pages(book))["state"]=="unavailable"
pg=pages(book);body="".join(render(book,p,pg,{"en":pack}) for p in pg)
assert body.count("James Haughton Woods, 1914 · historical English translation")==330
assert body.count("<strong>Edition note:</strong>")==330
assert body.count('data-reader-translation-context="en"')==165
for pid,source_text in passages.items():
 article=re.search(r'<article id="'+re.escape(pid)+r'".*?</article>',body,re.S).group()
 assert rt.digest(source_text) in article
 if pid in units:
  u=units[pid];assert u["sourceSha256"]==rt.digest(source_text) and u["historicalTextSha256"]==rt.digest(u["text"])
  fallback=re.search(re.escape(article)+r"(<noscript>.*?</noscript>)",body,re.S).group(1)
  assert html.escape(u["text"]) in fallback and html.escape(u["editionNote"]) in fallback and html.escape(u["editionNote"]) in article
  assert 'data-reader-translation-context="en"' in article
 else:
  assert 'data-reader-translation-context="en"' not in article and "James Haughton Woods, 1914" not in article
assert "not a certification" in (ROOT/"docs/reader/editions/yoga-sutras-english/index.md").read_text()
assert "reader/editions/yoga-sutras-english/index.md" in (ROOT/"hooks/generate.py").read_text()
read_bytes=Path.read_bytes
for label in ("hold","ancillary","text","hash","locator","note","rights","audio","missing"):
 altered=copy.deepcopy(pack);u=altered["translations"]["yoga-1-1"]
 if label=="hold":altered["translations"][sorted(rt.YOGA_HELD)[0]]=u
 elif label=="ancillary":altered["translations"]["yoga-1-editorial-group"]=u
 elif label=="text":u["text"]+=" altered"
 elif label=="hash":u["historicalTextSha256"]="0"*64
 elif label=="locator":u["sourceLeaves"]=[1]
 elif label=="note":u["editionNote"]="altered"
 elif label=="rights":altered["review"]["rightsNote"]="Unverified rights"
 elif label=="audio":u["audio"]="https://example.invalid/"
 else:altered["translations"].pop("yoga-1-1")
 with patch.object(Path,"read_bytes",lambda self:json.dumps(altered).encode() if self==rt.YOGA_PACK else read_bytes(self)):
  try:rt.collect(books)
  except ValueError:pass
  else:raise AssertionError(label)
with patch.object(Path,"read_bytes",lambda self:b"altered" if self==original else read_bytes(self)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("changed original accepted")
glob=Path.glob
with patch.object(Path,"glob",lambda self,pat:(p for p in glob(self,pat) if p!=rt.YOGA_PACK)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("missing approved pack accepted")
with patch.dict(os.environ,{"HDC_ROUND1_PREVIEW":"0"}):
 assert key not in rt.collect(load_books())[1]
assert original.read_bytes()==raw_original
print("PASS Yoga: 165 exact approved correspondences, 30 original-only holds, 34 editorial groups excluded, explicit edition note, 2.55 ambiguity, 11 tamper cases, both render modes, no audio, disabled gate and 1526 aggregate.")
