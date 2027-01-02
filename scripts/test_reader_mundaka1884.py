"""Source-pinned partial historical Muṇḍaka renderings; never change the original."""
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
assert len(books)==37
original=ROOT/"data/reader-additions/mundaka-upanishad.json"
raw_original=original.read_bytes()
assert hashlib.sha256(raw_original).hexdigest()==rt.MUNDAKA_SOURCE_SHA256
book=next(b for b in books if b["id"]=="mundaka-upanishad")
passages={p["id"]:p["text"] for ch in book["chapters"] for p in ch["passages"]}
assert len(passages)==64
raw=rt.MUNDAKA_PACK.read_bytes(); pack=json.loads(raw);units=pack["translations"]
assert hashlib.sha256(raw).hexdigest()==rt.MUNDAKA_PACK_SHA256
expected={
"1-1":{1,3,4,5,6,7},"1-2":{1,3,5,6,7,8,10,11,12,13},"2-1":{1,2,5,8,9,10},
"2-2":{1,2,3,5,6,7,8,10,11},"3-1":{1,2,6,9,10},"3-2":{2,5,6,7,8,9,10,11}}
assert set(units)=={f"mundaka-{s}-{n}" for s,ns in expected.items() for n in ns}
assert len(rt.MUNDAKA_HELD)==20 and len(rt.MUNDAKA_ANCILLARY_HELD)==12
assert not set(units)&(set(rt.MUNDAKA_HELD)|set(rt.MUNDAKA_ANCILLARY_HELD))
assert pack["review"]["reviewer"]=="Repository owner (explicit content-scope approval in Codex chat)"
assert not metadata_findings(pack)
index,assets=rt.collect(books);key="assets/reader-translations/mundaka-upanishad/en.json"
assert json.loads(assets[key])==pack
assert index["books"]["mundaka-upanishad"]["languages"]["en"]["reviewedPassages"]==44
assert sum(x["languages"].get("en",{}).get("reviewedPassages",0) for x in index["books"].values())==1566
assert coverage_for_book(book,pages(book))["state"]=="unavailable"
pg=pages(book); body="".join(render(book,p,pg,{"en":pack}) for p in pg)
assert body.count("Max Müller, 1884 · historical English translation")==88
assert body.count("<strong>Edition note:</strong>")==88
assert body.count('data-reader-translation-context="en"')==44
assert "Historical English rendering" in body
for pid, text in passages.items():
 article=re.search(r'<article id="'+re.escape(pid)+r'".*?</article>',body,re.S).group()
 assert rt.digest(text) in article
 assert "<br>".join(html.escape(s) for s in text.split("\n")) in article
 if pid in units:
  u=units[pid]
  assert u["sourceSha256"]==rt.digest(text) and u["historicalTextSha256"]==rt.digest(u["text"])
  assert html.escape(u["text"]) in body and html.escape(u["editionNote"]) in article
  assert 'data-reader-translation-context="en"' in article and "<noscript>" in body
 else:
  assert 'data-reader-translation-context="en"' not in article
  assert "Max Müller, 1884 · historical English translation" not in article
assert len([ch for ch in book["chapters"] if ch.get("openingNote") and ch.get("closingNote")])==6
assert "not a certification" in (ROOT/"docs/reader/editions/mundaka-english/index.md").read_text()
assert "reader/editions/mundaka-english/index.md" in (ROOT/"hooks/generate.py").read_text()
assert "not a website access restriction" in pack["review"]["rightsNote"]
# The exact file pin rejects any content modification, including a first hold,
# a source-locator alteration, a date or authorship change, a note change, a
# forged text hash, and a claim of new audio availability.
read_bytes=Path.read_bytes
for label in ("hold","ancillary","text","hash","locator","note","rights","audio","missing"):
 a=copy.deepcopy(pack);u=a["translations"]["mundaka-1-1-1"]
 if label=="hold":a["translations"][rt.MUNDAKA_HELD[0]]=u
 elif label=="ancillary":a["translations"][rt.MUNDAKA_ANCILLARY_HELD[0]]=u
 elif label=="text":u["text"]+=" altered"
 elif label=="hash":u["historicalTextSha256"]="0"*64
 elif label=="locator":u["sourceLeaves"]=[1]
 elif label=="note":u["editionNote"]="altered"
 elif label=="rights":a["review"]["rightsNote"]="Unverified rights"
 elif label=="audio":u["audio"]="https://example.invalid/"
 else:a["translations"].pop("mundaka-1-1-1")
 with patch.object(Path,"read_bytes",lambda self: json.dumps(a).encode() if self==rt.MUNDAKA_PACK else read_bytes(self)):
  try:rt.collect(books)
  except ValueError:pass
  else:raise AssertionError(label)
with patch.object(Path,"read_bytes",lambda self: b"altered" if self==original else read_bytes(self)):
 try:rt.collect(books)
 except ValueError:pass
 else:raise AssertionError("changed original accepted")
with patch.dict(os.environ,{"HDC_ROUND1_PREVIEW":"0"}):
 assert key not in rt.collect(load_books())[1]
assert original.read_bytes()==raw_original
print("PASS Muṇḍaka: exact 44 historical correspondences, 20 numbered and 12 ancillary holds, both render modes, no audio/credential claim, 10 tamper cases, disabled gate and 1566 aggregate reviewed English passages; 37 editions (one new original)")
