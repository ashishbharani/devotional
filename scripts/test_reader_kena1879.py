"""Exact historical Kena source, print extents, no alignment or recording inference."""
import copy, hashlib, html, json, os, re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1", HDC_CINEMATIC_REVIEW="1", HDC_ROUND1_PREVIEW="1")
from hooks.reader_corpus_kena1879 import SLUG, SOURCE, URL, RIGHTS, BOOK_HASH, WITNESS_HASH, validate, passage_credit
from hooks.reader_books import load_books, pages, render, contents, hub, saved_passage_index, addition_assets
from hooks.reader_translations import review_inventory
from hooks.reader_authentic_recordings import coverage_for_book
from hooks.reader_source_explorer import explorer
from hooks import generate

books = load_books()
assert len(books) == 34 and books[-1]["id"] == SLUG
book=books[-1]; directory=ROOT/"data/reader-additions"
expected=json.loads((directory/(SLUG+".json")).read_bytes())
witness=json.loads((directory/SOURCE).read_bytes())
assert hashlib.sha256((directory/(SLUG+".json")).read_bytes()).hexdigest()==BOOK_HASH
assert hashlib.sha256((directory/SOURCE).read_bytes()).hexdigest()==WITNESS_HASH
old=saved_passage_index(books[:-1]);new=saved_passage_index(books)
assert new["routes"][:len(old["routes"])]==old["routes"] and all(new["passages"][k]==v for k,v in old["passages"].items())
assert (len(new["routes"])-len(old["routes"]),len(new["passages"])-len(old["passages"]))==(4,35)
assert [len(p["passages"]) for p in pages(book)]==[9,5,12,9]
assert coverage_for_book(book,pages(book))["state"]=="unavailable"
assert not any(v["reviewedPassages"] for v in review_inventory(books)["books"][SLUG]["languages"].values())
assert "35 numbered English translation passages" in contents(book) and "hypothetical" in contents(book)
assert "not a Sanskrit original or a parallel translation" in contents(book)
assert "kena-upanishad/" in contents(book)
assert f'id="source-{SLUG}"' in explorer() and URL in explorer()
assert f'data-reader-edition="{SLUG}"' in hub() and "35 numbered passages; not aligned to Sanskrit" in hub()
for page in pages(book):
 body=render(book,page,pages(book))
 assert "Historical English translation reader" in body and 'lang="en" translate="no"' in body
 assert "data-reader-historical-english" in body and "data-reader-parallel-controls" not in body and "data-reader-listen" not in body
 assert body.count("data-reader-passage-source")==len(page["passages"])
 assert "Download book" not in body and " download>" not in body
 for passage in page["passages"]:
  assert f'id="{passage["id"]}"' in body and hashlib.sha256(passage["text"].encode()).hexdigest() in body
  text=re.sub(r"\*([^*]+)\*",r"<em>\1</em>","<br>".join(html.escape(line) for line in passage["text"].split("\n")))
  assert text in body
  for p in witness["passageReferences"][passage["id"]]["pdfPages"]: assert f"#page={p}" in passage_credit(book,passage)
generate.PRACTICE_PREVIEW=True
library=generate.page_library(json.loads((ROOT/"data/collection.json").read_text()))
assert library.count('data-library-moved-title')==26 and library.count('<div class="abp-book">')==54
assert library.count('href="../reader/'+SLUG+'/"')==1
moved=[r.split('</div>')[0] for r in library.split('<div data-library-moved-title>')[1:] if 'Read Kena Upanishad in Sacred Reader' in r.split('</div>')[0]]
assert len(moved)==1 and 'href="../reader/kena-upanishad/"' in moved[0] and 'href="../reader/'+SLUG+'/"' in moved[0]
assert "data-library-related-reader" in moved[0] and "Separate historical edition" in moved[0]
assert directory/(SLUG+".json") in set(addition_assets())
for mutate in ("wrong-source","wrong-rights","invented-extent","missing-unit","changed-text","changed-label","wrong-digest","wrong-citation"):
 a=copy.deepcopy(expected);e=copy.deepcopy(book["edition"])
 if mutate=="wrong-source":e["sourceUrl"]="https://example.invalid/"
 elif mutate=="wrong-rights":e["license"]="Unknown"
 elif mutate=="invented-extent":e["numberedPassages"]=36
 elif mutate=="missing-unit":a["chapters"][-1]["passages"].pop()
 elif mutate=="changed-text":a["chapters"][0]["passages"][0]["text"]+=" altered"
 elif mutate=="changed-label":a["chapters"][0]["passages"][0]["label"]="Verse 1"
 elif mutate=="wrong-digest":e["sourceSha256"]="0"*64
 else:e["printedPages"]=list(range(147,153))
 try:validate(a,e,directory)
 except ValueError:pass
 else:raise AssertionError(mutate)
print("PASS Kena 1879 distinct historical English: 35 numbered passages, four chapters, pp147–153, 12 note pointers, five emphasis spans, preserved old routes, no alignment/recording/download UI, eight tamper rejection cases.")
