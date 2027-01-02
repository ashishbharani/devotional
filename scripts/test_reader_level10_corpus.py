"""Bounded source-only validation; full site/browser gates run separately."""
from pathlib import Path
import hashlib, html, json, os, re, sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1", HDC_CINEMATIC_REVIEW="1", HDC_ROUND1_PREVIEW="1")
from hooks.reader_books import load_books, pages, render, saved_passage_index, addition_assets, contents
from hooks.reader_corpus_level10 import PA, ML, SPECS, validate, supplement
from hooks.reader_translations import review_inventory
current=load_books()
assert len(current)==38 and [b["id"] for b in current[-4:]]==["kaivalya-upanishad-aiyar-1914","chandogya-upanishad","manache-shlok-1891","kaushitaki-upanishad"]
all_with_kena=current[:-4]
assert len(all_with_kena)==34 and all_with_kena[-1]["id"]=="kena-upanishad-muller-1879"
books_current=all_with_kena[:-1]
assert len(books_current)==33 and books_current[-1]["id"]=="maitri-upanishad-muller-1884"
books_all=books_current[:-1]
assert len(books_all)==32 and books_all[-1]["id"]=="sanatsujatiya-telang-1882" and [b["id"] for b in books_all[-7:-1]]==["kaivalya-upanishad","narayana-upanishad","shvetashvatara-upanishad","paduka-panchaka","kaushitaki-upanishad-cowell-1861","shvetashvatara-upanishad-muller-1884"]
books=books_all[:-7]
assert len(books)==25 and [b["id"] for b in books[-2:]]==[PA,ML]
saved=saved_passage_index(books)
old=saved_passage_index(books[:-2])
assert saved["routes"][:len(old["routes"])]==old["routes"]
assert all(saved["passages"][k]==v for k,v in old["passages"].items())
assert len(saved["passages"])-len(old["passages"])==9471
inventory=review_inventory(all_with_kena)["books"]
assert all(not v["reviewedPassages"] for slug in (PA,ML) for v in inventory[slug]["languages"].values())
for book in books[-2:]:
 slug=book["id"]
 bp=pages(book)
 assert len(bp)==(325 if slug==PA else 70)
 assert sum(len(p["passages"]) for p in bp)==(7828 if slug==PA else 1643)
 assert all("edition-sources-level10.json" in contents(book) for _ in [None])
 seen=set(); max_bytes=0
 for page in bp:
  body=render(book,page,bp)
  max_bytes=max(max_bytes,len(body.encode()))
  assert "data-reader-transliteration" not in body and 'lang="sa-Deva"' not in body
  assert "Edition and reuse" in body and "edition-sources-level10.json" in body
  assert SPECS[slug][1] in body
  for p in page["passages"]:
   assert p["id"] not in seen and f'id="{p["id"]}"' in body
   assert hashlib.sha256(p["text"].encode()).hexdigest() in body
   assert "<br>".join(html.escape(x) for x in p["text"].split("\n")) in body
   seen.add(p["id"])
  if slug==ML:
   assert body.count('data-reader-passage-source')==len(page["passages"])
   assert body.count('lang="ml" translate="no"')==len(page["passages"])
  elif any(p["id"]==PA+"-20-51-9" for p in page["passages"]):
   assert 'lang="en" translate="no" data-reader-source-note' in body
   assert "#"+PA+"-8-16-8" in body
  else:
   assert body.count('lang="sa-Latn" translate="no"')==len(page["passages"])
 print(f"PASS {slug}: {len(bp)} rendered pages, {len(seen)} exact original anchors, maximum generated body {max_bytes} bytes")
# Tampering cannot silently pass the publication gate.
directory=ROOT/"data/reader-additions"
for book in books[-2:]:
 bad=dict(book["edition"]);bad["supplementary"]=[dict(bad["supplementary"][0],sha256="0"*64)]
 try:supplement(book["id"],bad,directory)
 except ValueError:pass
 else:raise AssertionError("Bad supplementary digest was accepted")
asset_names={p.name for p in addition_assets()}
assert {"edition-sources-level10.json", *(s[1] for s in SPECS.values())}.issubset(asset_names)
print("PASS 25 editions; 9,471 new source groups; all inherited saved routes/IDs retained; no reviewed translations claimed; tamper gate")
