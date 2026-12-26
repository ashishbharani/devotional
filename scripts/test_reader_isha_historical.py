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
assert index["books"]["bhagavad-gita"]["languages"]["en"]["reviewedPassages"] == 67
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

# Separately approved Gita historical cohort; preserve original bytes, old review and holds.
from hooks import reader_translations as rt
gita = next(b for b in books if b["id"] == "bhagavad-gita")
gita_source = ROOT / "data/reader-books/bhagavad-gita.json"
original_pack_path = ROOT / "data/reader-translations-round1/bhagavad-gita/en.json"
assert hashlib.sha256(original_pack_path.read_bytes()).hexdigest() == "b6b653654ec123f7ce75de0896a257312f5a641f66bdb7924765997afb2fa5d9"
old_pack = json.loads(original_pack_path.read_text())
assert hashlib.sha256(rt.GITA_COHORT.read_bytes()).hexdigest() == rt.GITA_COHORT_SHA256
cohort = json.loads(rt.GITA_COHORT.read_text())
gi, ga = collect(books)
merged = json.loads(ga["assets/reader-translations/bhagavad-gita/en.json"])
assert merged["review"] == old_pack["review"]
assert merged["translations"]["gita-2-47"] == old_pack["translations"]["gita-2-47"]
assert len(merged["translations"]) == 67 and len(cohort["translations"]) == 66
assert merged["reviewCohorts"][rt.GITA_COHORT_ID]["review"] == cohort["review"]
assert gi["books"]["bhagavad-gita"]["languages"]["en"]["totalPassages"] == 701
gpassages={v["id"]:v["text"] for ch in gita["chapters"] for v in ch["passages"]}
assert all(unit["sourceSha256"] == rt.digest(gpassages[pid]) for pid,unit in merged["translations"].items())
assert not {f"gita-2-{n}" for n in rt.GITA_HELD} & merged["translations"].keys()
assert sum(bool(u.get("editionNote")) for u in cohort["translations"].values()) == 17
gp = pages(gita)
page = next(p for p in gp if any(v["id"] == "gita-2-47" for v in p["passages"]))
body = render(gita,page,gp,{"en":merged})
assert body.count("Annie Besant, 1922 · historical English translation") == 132
assert body.count("<strong>Edition note:</strong>") == 34
assert body.count("Annie Besant, 1922 · Source and review") == 1
for pid, unit in cohort["translations"].items():
 assert html.escape(unit["text"]) in body
assert "not a certification" in (ROOT/"docs/reader/editions/gita-chapter-2-english/index.md").read_text()
try:
 rt.strict_json('{"translations":{"gita-2-1":{},"gita-2-1":{}}}')
 raise AssertionError("Duplicate translation keys accepted")
except ValueError:
 pass
with TemporaryDirectory() as directory:
 path=Path(directory)/"cohort.json"
 for mutation in ("changed-text", "overlap", "held", "wrong-source", "missing-note"):
  bad=deepcopy(cohort)
  if mutation=="changed-text":bad["translations"]["gita-2-1"]["text"]+=" altered"
  if mutation=="overlap":bad["translations"]["gita-2-47"]=old_pack["translations"]["gita-2-47"]
  if mutation=="held":bad["translations"]["gita-2-3"]=bad["translations"]["gita-2-2"]
  if mutation=="wrong-source":bad["translations"]["gita-2-2"]["sourceSha256"]="0"*64
  if mutation=="missing-note":bad["translations"]["gita-2-1"].pop("editionNote")
  path.write_text(json.dumps(bad,ensure_ascii=False))
  with patch.object(rt,"GITA_COHORT",path):
   try:
    collect(books)
    raise AssertionError("Changed approved Gita cohort accepted")
   except ValueError:pass
  if mutation!="changed-text":
   with patch.object(rt,"GITA_COHORT",path),patch.object(rt,"GITA_COHORT_SHA256",hashlib.sha256(path.read_bytes()).hexdigest()):
    try:
     collect(books)
     raise AssertionError("Structurally invalid Gita cohort accepted")
    except ValueError:pass
with patch.dict(os.environ,{"HDC_ROUND1_PREVIEW":"0"}):
 _, assets=collect(load_books())
 assert "assets/reader-translations/bhagavad-gita/en.json" not in assets
print("PASS Gita: 67 reviewed passages, 66 separate provenance, 17 variant notes, five holds, unchanged old pack, negative fixtures and disabled gate")
