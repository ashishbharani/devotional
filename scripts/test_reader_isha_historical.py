"""Verify the owner-reviewed, source-pinned Isha rendering and publication gate."""
import hashlib, html, json, os, sys
from pathlib import Path
from unittest.mock import patch
from tempfile import TemporaryDirectory
from copy import deepcopy
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1", HDC_CINEMATIC_REVIEW="1", HDC_ROUND1_PREVIEW="1")
from hooks.reader_books import load_books, pages, render
from hooks.reader_translations import collect, review_inventory
books = load_books()
book = next(b for b in books if b["id"] == "isha-upanishad")
source = ROOT / "data/reader-additions/isha-upanishad.json"
pack_path = ROOT / "data/reader-translations-round1/isha-upanishad/en.json"
pack = json.loads(pack_path.read_text())
assert pack["sourceSha256"] == hashlib.sha256(source.read_bytes()).hexdigest()
assert pack["review"]["reviewer"] == "Repository owner (explicit content-scope approval in Codex chat)"
assert pack["review"]["reviewedOn"] == "2026-12-25"
assert "not independent scholarly" in pack["review"]["rightsNote"]
assert pack["edition"]["kind"] == "historical-commentarial-rendering"
originals = {v["id"]: v for c in book["chapters"] for v in c["passages"]}
assert set(originals) == set(pack["translations"]) and len(originals) == 18
assert all(unit["sourceSha256"] == hashlib.sha256(originals[pid]["text"].encode()).hexdigest()
           for pid,unit in pack["translations"].items())
notes = {"isha-1-1","isha-1-9","isha-1-10","isha-1-11","isha-1-14"}
assert {k for k,v in pack["translations"].items() if v.get("editionNote")} == notes
index, assets = collect(books)
key = "assets/reader-translations/isha-upanishad/en.json"
assert json.loads(assets[key]) == pack
assert index["books"]["isha-upanishad"]["languages"]["en"]["reviewedPassages"] == 18
assert index["books"]["isha-upanishad"]["languages"]["en"]["totalPassages"] == 18
assert set(index["books"]["isha-upanishad"]["languages"]) == {"en"}
assert index["books"]["bhagavad-gita"]["languages"]["en"]["reviewedPassages"] == 1
bp=pages(book)
body='\n'.join(render(book,page,bp,{"en":pack}) for page in bp)
assert body.count('data-reader-translation-context="en"') == 18
assert body.count('M. Hiriyanna, 1911 · historical commentarial rendering') == 36
assert body.count('<strong>Edition note:</strong>') == 10
for pid,unit in pack["translations"].items():
 assert f'id="{pid}"' in body
 assert "<br>".join(html.escape(i) for i in originals[pid]["text"].split("\n")) in body
 assert html.escape(unit["text"]) in body   # noJS copy
review=(ROOT/"docs/reader/editions/isha-english/index.md").read_text()
assert all(f"#{pid}" in review for pid in originals)
assert pack["edition"]["translationScan"] in review and pack["edition"]["sanskritScan"] in review
# Missing/unknown language never gains coverage.
assert review_inventory(books)["books"]["isha-upanishad"]["languages"]["hi"]["reviewedPassages"] == 0
with patch.dict(os.environ,{"HDC_ROUND1_PREVIEW":"0"}):
 index,assets=collect(load_books())
 assert key not in assets
print("PASS 18 original and translation pins, 18 visible English source credits, five notes, noJS copies, Gita unchanged, disabled gate")
