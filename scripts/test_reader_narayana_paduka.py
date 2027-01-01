"""Exact Nārāyaṇa/Pādukā historical correspondences; no new originals/audio."""
import copy, hashlib, html, json, os, re, sys
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1",HDC_CINEMATIC_REVIEW="1",HDC_ROUND1_PREVIEW="1")
from hooks.reader_books import load_books,pages,render
from hooks import reader_translations as rt
from hooks.reader_authentic_recordings import coverage_for_book
from scripts.check_public_boundary import metadata_findings
books=load_books();assert len(books)==35
index,assets=rt.collect(books)
assert sum(x["languages"].get("en",{}).get("reviewedPassages",0) for x in index["books"].values())==1464
for bid,count,held_count in [("narayana-upanishad",1,8),("paduka-panchaka",5,2)]:
 spec=rt.NP_HISTORICAL[bid];path=ROOT/spec["path"];original=ROOT/spec["sourcePath"]
 raw=path.read_bytes();raw_original=original.read_bytes();pack=json.loads(raw);units=pack["translations"]
 book=next(b for b in books if b["id"]==bid)
 originals={p["id"]:p["text"] for c in book["chapters"] for p in c["passages"]}
 assert len(units)==count and len(pack["heldPassages"])==held_count
 assert hashlib.sha256(raw).hexdigest()==spec["packSha256"] and hashlib.sha256(raw_original).hexdigest()==spec["sourceSha256"]
 assert not metadata_findings(pack)
 key=f"assets/reader-translations/{bid}/en.json"
 assert json.loads(assets[key])==pack and index["books"][bid]["languages"]["en"]["reviewedPassages"]==count
 assert coverage_for_book(book,pages(book))["state"]=="unavailable"
 pg=pages(book);body="".join(render(book,p,pg,{"en":pack}) for p in pg)
 assert body.count('data-reader-translation-context="en"')==count
 assert body.count("<strong>Edition note:</strong>")==count*2
 for pid,source_text in originals.items():
  article=re.search(r'<article id="'+re.escape(pid)+r'".*?</article>',body,re.S).group()
  assert rt.digest(source_text) in article
  if pid in units:
   u=units[pid];assert u["sourceSha256"]==rt.digest(source_text) and u["historicalTextSha256"]==rt.digest(u["text"])
   fallback=re.search(re.escape(article)+r"(<noscript>.*?</noscript>)",body,re.S).group(1)
   assert html.escape(u["text"]) in fallback and html.escape(u["editionNote"]) in fallback and html.escape(u["editionNote"]) in article
   assert 'data-reader-translation-context="en"' in article
   assert "Source and edition notes" in article and "Source and edition notes" in fallback
  else:assert 'data-reader-translation-context="en"' not in article
 read_bytes=Path.read_bytes
 for label in ("hold","text","hash","locator","note","rights","audio","missing"):
  altered=copy.deepcopy(pack);k=next(iter(units));u=altered["translations"][k]
  if label=="hold":altered["translations"][next(iter(pack["heldPassages"]))]=u
  elif label=="text":u["text"]+=" altered"
  elif label=="hash":u["historicalTextSha256"]="0"*64
  elif label=="locator":u["printedPages"]=[1]
  elif label=="note":u["editionNote"]="altered"
  elif label=="rights":altered["review"]["rightsNote"]="Unverified rights"
  elif label=="audio":u["audio"]="https://example.invalid/"
  else:altered["translations"].pop(k)
  with patch.object(Path,"read_bytes",lambda self:json.dumps(altered).encode() if self==path else read_bytes(self)):
   try:rt.collect(books)
   except ValueError:pass
   else:raise AssertionError(label)
 with patch.object(Path,"read_bytes",lambda self:b"altered" if self==original else read_bytes(self)):
  try:rt.collect(books)
  except ValueError:pass
  else:raise AssertionError("changed original accepted")
 glob=Path.glob
 with patch.object(Path,"glob",lambda self,pat:(p for p in glob(self,pat) if p!=path)):
  try:rt.collect(books)
  except ValueError:pass
  else:raise AssertionError("missing historical pack accepted")
 with patch.dict(os.environ,{"HDC_ROUND1_PREVIEW":"0"}):assert key not in rt.collect(load_books())[1]
 assert original.read_bytes()==raw_original
edition_note=(ROOT/"docs/reader/editions/narayana-paduka-english/index.md").read_text()
assert "not a complete translation" in edition_note and "owner-approved" not in edition_note
assert "reader/editions/narayana-paduka-english/index.md" in (ROOT/"hooks/generate.py").read_text()
print("PASS Nārāyaṇa/Pādukā: 6 exact historical correspondences, 10 original-only holds, both render modes, no new audio, 20 tamper/absent cases and disabled gate; 1464 aggregate, 35 canonical editions.")
