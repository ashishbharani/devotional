"""Exact normalized historical edition, original preservation, and failure gates."""
import copy, hashlib, html, json, os, sys
from pathlib import Path
from unittest.mock import patch
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1",HDC_CINEMATIC_REVIEW="1",HDC_ROUND1_PREVIEW="1")
from hooks.reader_corpus_aiyar1914 import SLUG, SOURCE, URL, BOOK_HASH, WITNESS_HASH, validate
from hooks.reader_books import load_books, pages, render, contents, hub, saved_passage_index, addition_assets
from hooks.reader_translations import review_inventory
from hooks.reader_authentic_recordings import coverage_for_book
from hooks.reader_source_explorer import explorer
from hooks import generate
current=load_books()
assert len(current)==38 and [b["id"] for b in current[-3:]]==["chandogya-upanishad","manache-shlok-1891","kaushitaki-upanishad"]
all_books=current[:-3]
assert len(all_books)==35 and all_books[-1]["id"]==SLUG
book=all_books[-1];directory=ROOT/"data/reader-additions"
raw=json.loads((directory/(SLUG+".json")).read_bytes())
w=json.loads((directory/SOURCE).read_bytes())
assert hashlib.sha256((directory/(SLUG+".json")).read_bytes()).hexdigest()==BOOK_HASH
assert hashlib.sha256((directory/SOURCE).read_bytes()).hexdigest()==WITNESS_HASH
old=saved_passage_index(all_books[:-1]);new=saved_passage_index(all_books)
assert new["routes"][:len(old["routes"])]==old["routes"] and all(new["passages"][k]==v for k,v in old["passages"].items())
assert len(new["routes"])-len(old["routes"])==1 and len(new["passages"])-len(old["passages"])==5
assert coverage_for_book(book,pages(book))["state"]=="unavailable"
assert not any(x["reviewedPassages"] for x in review_inventory(all_books)["books"][SLUG]["languages"].values())
assert "five unnumbered prose paragraphs" in contents(book) and "four provisional glyph readings" in contents(book)
assert "not a Sanskrit original or a parallel translation" in contents(book)
orig=next(b for b in all_books if b["id"]=="kaivalya-upanishad")
assert SLUG in contents(orig) and "No passage alignment is implied" in contents(orig)
assert f'id="source-{SLUG}"' in explorer() and URL in explorer()
assert f'data-reader-edition="{SLUG}"' in hub() and "5 prose paragraphs; not aligned to Sanskrit" in hub()
body=render(book,pages(book)[0],pages(book))
assert "Historical English translation reader" in body and 'lang="en" translate="no"' in body
assert "data-reader-historical-english" in body and "data-reader-parallel-controls" not in body and "data-reader-listen" not in body
assert body.count("data-reader-passage-source")==5 and "Historical translator’s notes" in body
assert "Download book" not in body and " download>" not in body
assert html.escape(w["closingFormula"]["text"]) in body and "Provisional typographic readings" in body
assert "historical English translation and reading-order links on this page work without JavaScript" in body
for unit in raw["chapters"][0]["passages"]:
 assert f'id="{unit["id"]}"' in body and html.escape(unit["text"]) in body
 for n in w["passageReferences"][unit["id"]]["pdfPages"]:assert f"#page={n}" in body
for note in w["footnotes"]:assert html.escape(note["text"]) in body
for hold in w["glyphHolds"]:assert html.escape(hold["reading"]) in body
generate.PRACTICE_PREVIEW=True
library=generate.page_library(json.loads((ROOT/"data/collection.json").read_text()))
assert library.count('href="../reader/'+SLUG+'/"')==1 and 'href="../reader/kaivalya-upanishad/"' in library
assert directory/(SLUG+".json") in set(addition_assets())
for mutation in ("source","rights","body","label","extent","closing","glyphClaim","digest","pages","footnoteCount"):
 a=copy.deepcopy(raw);e=copy.deepcopy(book["edition"])
 if mutation=="source":e["sourceUrl"]="https://example.invalid/"
 elif mutation=="rights":e["license"]="Unknown"
 elif mutation=="body":a["chapters"][0]["passages"][0]["text"]+=" changed"
 elif mutation=="label":a["chapters"][0]["passages"][0]["label"]="Verse 1"
 elif mutation=="extent":a["chapters"][0]["passages"].pop()
 elif mutation=="closing":a["chapters"][0]["closingNote"]="om"
 elif mutation=="glyphClaim":e["note"]="not a Sanskrit original"
 elif mutation=="digest":e["sourceSha256"]="0"*64
 elif mutation=="pages":e["printedPages"]=[31,32]
 else:e["historicalFootnotes"]=4
 try:validate(a,e,directory)
 except ValueError:pass
 else:raise AssertionError(mutation)
with patch.dict(os.environ,{"HDC_READER_ADDITIONS":"0"}):
 assert SLUG not in {b["id"] for b in load_books()}
 assert SLUG not in hub()
print("PASS Aiyar 1914 distinct edition: 5 source prose units, separate close and 3 notes, four glyph holds, original and 34 prior editions preserved, no alignment/audio/download, noJS, 10 tamper rejections and disabled gate.")
