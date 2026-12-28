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
assert index["books"]["bhagavad-gita"]["languages"]["en"]["reviewedPassages"] == 582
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
assert hashlib.sha256(original_pack_path.read_bytes()).hexdigest() == "312c3a241ae4a8b73be8eba5b035c6e5741a3633f726e89335e61e20e8ad89b5"
old_pack = json.loads(original_pack_path.read_text())
assert hashlib.sha256(rt.GITA_COHORT.read_bytes()).hexdigest() == rt.GITA_COHORT_SHA256
cohort = json.loads(rt.GITA_COHORT.read_text())
gi, ga = collect(books)
merged = json.loads(ga["assets/reader-translations/bhagavad-gita/en.json"])
assert merged["review"] == old_pack["review"]
assert merged["translations"]["gita-2-47"] == old_pack["translations"]["gita-2-47"]
assert len(merged["translations"]) == 582 and len(cohort["translations"]) == 66
assert all(merged["translations"][pid] == unit for pid, unit in cohort["translations"].items())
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
assert body.count("Annie Besant, 1922 · Edition and source") == 1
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
print("PASS Gita: prior 67 reviewed passages preserved, 66 separate provenance, 17 variant notes, five holds, unchanged old pack, negative fixtures and disabled gate")

ch3 = json.loads(rt.GITA_CH3_COHORT.read_text())
assert hashlib.sha256(rt.GITA_CH3_COHORT.read_bytes()).hexdigest() == rt.GITA_CH3_SHA256
assert len(ch3["translations"]) == 40 and sum(bool(u.get("editionNote")) for u in ch3["translations"].values()) == 28
assert merged["reviewCohorts"][rt.GITA_CH3_ID] == {"review": ch3["review"], "edition": ch3["edition"]}
assert all(merged["translations"][pid] == unit for pid, unit in ch3["translations"].items())
assert not {f"gita-3-{n}" for n in rt.GITA_CH3_HELD} & merged["translations"].keys()
page3 = next(p for p in gp if any(v["id"] == "gita-3-1" for v in p["passages"]))
body3 = render(gita,page3,gp,{"en":merged})
assert body3.count("Annie Besant, 1922 · historical English translation") == 80
assert body3.count("<strong>Edition note:</strong>") == 56
for pid, unit in ch3["translations"].items():
 assert html.escape(unit["text"]) in body3
assert ch3["review"]["evidence"] in body3
assert "not a certification" in (ROOT/"docs/reader/editions/gita-chapter-3-english/index.md").read_text()
with TemporaryDirectory() as directory:
 path=Path(directory)/"ch3.json"
 for mutation in ("changed-text", "held", "wrong-source", "missing-note", "wrong-page"):
  bad=deepcopy(ch3)
  if mutation == "changed-text": bad["translations"]["gita-3-1"]["text"] += " altered"
  if mutation == "held": bad["translations"]["gita-3-19"] = bad["translations"]["gita-3-1"]
  if mutation == "wrong-source": bad["translations"]["gita-3-1"]["sourceSha256"] = "0"*64
  if mutation == "missing-note": bad["translations"]["gita-3-2"].pop("editionNote")
  if mutation == "wrong-page": bad["translations"]["gita-3-1"]["printedPages"] = [45]
  path.write_text(json.dumps(bad,ensure_ascii=False))
  with patch.object(rt,"GITA_CH3_COHORT",path):
   try:
    collect(books)
    raise AssertionError("Changed Chapter 3 cohort accepted")
   except ValueError: pass
  if mutation != "changed-text":
   with patch.object(rt,"GITA_CH3_COHORT",path),patch.object(rt,"GITA_CH3_SHA256",hashlib.sha256(path.read_bytes()).hexdigest()):
    try:
     collect(books)
     raise AssertionError("Structurally invalid Chapter 3 cohort accepted")
    except ValueError: pass
print("PASS Gita Chapter 3: 40 exact candidate texts, 28 edition notes, three holds, negative fixtures")

ch4 = json.loads(rt.GITA_CH4_COHORT.read_text())
assert hashlib.sha256(rt.GITA_CH4_COHORT.read_bytes()).hexdigest() == rt.GITA_CH4_SHA256
assert len(ch4["translations"]) == 38 and sum(bool(u.get("editionNote")) for u in ch4["translations"].values()) == 21
assert merged["reviewCohorts"][rt.GITA_CH4_ID] == {"review": ch4["review"], "edition": ch4["edition"]}
assert all(merged["translations"][pid] == unit for pid, unit in ch4["translations"].items())
assert not {f"gita-4-{n}" for n in rt.GITA_CH4_HELD} & merged["translations"].keys()
page4 = next(p for p in gp if any(v["id"] == "gita-4-1" for v in p["passages"]))
body4 = render(gita,page4,gp,{"en":merged})
assert body4.count("Annie Besant, 1922 · historical English translation") == 76
assert body4.count("<strong>Edition note:</strong>") == 42
for pid, unit in ch4["translations"].items():
 assert html.escape(unit["text"]) in body4
assert ch4["review"]["evidence"] in body4
assert "not a certification" in (ROOT/"docs/reader/editions/gita-chapter-4-english/index.md").read_text()
with TemporaryDirectory() as directory:
 path=Path(directory)/"ch4.json"
 for mutation in ("changed-text", "held", "wrong-source", "missing-note", "wrong-page", "overlap"):
  bad=deepcopy(ch4)
  if mutation == "changed-text": bad["translations"]["gita-4-1"]["text"] += " altered"
  if mutation == "held": bad["translations"]["gita-4-19"] = bad["translations"]["gita-4-1"]
  if mutation == "wrong-source": bad["translations"]["gita-4-1"]["sourceSha256"] = "0"*64
  if mutation == "missing-note": bad["translations"]["gita-4-1"].pop("editionNote")
  if mutation == "wrong-page": bad["translations"]["gita-4-1"]["printedPages"] = [60]
  if mutation == "overlap": bad["translations"]["gita-3-1"] = ch3["translations"]["gita-3-1"]
  path.write_text(json.dumps(bad,ensure_ascii=False))
  with patch.object(rt,"GITA_CH4_COHORT",path):
   try:
    collect(books)
    raise AssertionError("Changed Chapter 4 cohort accepted")
   except ValueError: pass
  if mutation != "changed-text":
   with patch.object(rt,"GITA_CH4_COHORT",path),patch.object(rt,"GITA_CH4_SHA256",hashlib.sha256(path.read_bytes()).hexdigest()):
    try:
     collect(books)
     raise AssertionError("Structurally invalid Chapter 4 cohort accepted")
    except ValueError: pass
print("PASS Gita Chapter 4: 38 candidate texts, 21 edition notes, four holds, negative fixtures")

for cohort_path, metadata in rt.GITA_LATER_COHORTS.items():
 ch, total, held, first, last, notes, pin, review_pin = metadata
 cp = json.loads(cohort_path.read_text())
 assert hashlib.sha256(cohort_path.read_bytes()).hexdigest() == pin
 assert len(cp["translations"]) == total-len(held)
 assert {int(pid.rsplit("-",1)[1]) for pid,u in cp["translations"].items() if u.get("editionNote")} == notes
 assert merged["reviewCohorts"][cp["reviewId"]] == {"review":cp["review"],"edition":cp["edition"]}
 assert all(merged["translations"][pid] == unit for pid,unit in cp["translations"].items())
 assert not {f"gita-{ch}-{n}" for n in held} & merged["translations"].keys()
 page_ch = next(p for p in gp if any(v["id"] == f"gita-{ch}-1" for v in p["passages"]))
 body_ch = render(gita,page_ch,gp,{"en":merged})
 assert body_ch.count("Annie Besant, 1922 · historical English translation") == 2*(total-len(held))
 assert body_ch.count("<strong>Edition note:</strong>") == 2*len(notes)
 for pid,unit in cp["translations"].items():
  assert html.escape(unit["text"]) in body_ch
 assert cp["review"]["evidence"] in body_ch
 assert "not a certification" in (ROOT/f"docs/reader/editions/gita-chapter-{ch}-english/index.md").read_text()
 first_id=next(iter(cp["translations"]))
 note_id=f"gita-{ch}-{min(notes)}"
 with TemporaryDirectory() as directory:
  test_path=Path(directory)/cohort_path.name
  for mutation in ("changed-text","held","wrong-source","missing-note","wrong-page","overlap","wrong-draft-pin"):
   bad=deepcopy(cp)
   if mutation=="changed-text": bad["translations"][first_id]["text"]+=" altered"
   if mutation=="held": bad["translations"][f"gita-{ch}-{min(held)}"]=bad["translations"][first_id]
   if mutation=="wrong-source": bad["translations"][first_id]["sourceSha256"]="0"*64
   if mutation=="missing-note": bad["translations"][note_id].pop("editionNote")
   if mutation=="wrong-page": bad["translations"][first_id]["printedPages"]=[first-1]
   if mutation=="overlap": bad["translations"]["gita-2-47"]=old_pack["translations"]["gita-2-47"]
   if mutation=="wrong-draft-pin": bad["edition"]["reviewDraftSha256"]="0"*64
   test_path.write_text(json.dumps(bad,ensure_ascii=False))
   test_map={test_path if p==cohort_path else p:v for p,v in rt.GITA_LATER_COHORTS.items()}
   with patch.object(rt,"GITA_LATER_COHORTS",test_map):
    try:
     collect(books)
     raise AssertionError(f"Changed Chapter {ch} cohort accepted")
    except ValueError: pass
   if mutation!="changed-text":
    modified=list(metadata);modified[6]=hashlib.sha256(test_path.read_bytes()).hexdigest()
    test_map[test_path]=tuple(modified)
    with patch.object(rt,"GITA_LATER_COHORTS",test_map):
     try:
      collect(books)
      raise AssertionError(f"Structurally invalid Chapter {ch} cohort accepted")
     except ValueError: pass
 print(f"PASS Gita Chapter {ch}: {len(cp['translations'])} exact units, {len(notes)} notes, {len(held)} holds and tamper fixtures")

# Explicitly owner-approved correction, from the exact scan's final printed imprint.
# Inverse transformations MUST reproduce the prior byte-level SHA pins; all earlier
# verse text, IDs, source hashes, review metadata other than month, and prior
# review/draft evidence pins therefore remain byte-for-byte intact.
prior_gita_packs = {'data/reader-translations-round1/bhagavad-gita/en.json': 'b6b653654ec123f7ce75de0896a257312f5a641f66bdb7924765997afb2fa5d9', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-10-en.json': '8549ab88da56932c8042c993577253b743398ee7064bc98ca4c1a4dcb838c629', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-11-en.json': 'b749b16260dbc81e04c1a32db043bc2986e2e6aad6cff27ffe704aadde0e1bd3', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-12-en.json': 'cab7c45880d14cf17640c18a4a10c68d592b7f33f850ceeff8b0ec21d1ddd674', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-13-en.json': 'd548ded5b81a64f1d1aa0cc860a1516fdda58038795f9ebc075044d31360504e', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-14-en.json': '88edbf648ee8f3fd754c34b638e99c158939db9bd59c6fc14a29c3cd4d6b2d2a', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-15-en.json': 'edc51d9e5dd6a334c7f1f09438bad2562cfcead28b76dc4c1f2c372456d9f89a', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-16-en.json': '5f293740a484d9b0a338efe05f43dea2a65acd601d5125eb0684c671fa1b001f', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-17-en.json': '582b4f9bce1eefdef6fb90cd59d40a1ab687f3d86672cee8a034cba71bf877a2', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-2-en.json': '644ea8cce95d3b1bd4f9039e33fa7aea543f3cfaeb3251bb9ab1538c551aa546', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-3-en.json': '65d19365d14cde8dd6b74095463054528bdc4ce4f1bad86536a3d1aa77a05aeb', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-4-en.json': 'e9dbe2e3efdb6ae34c1e3591a8504cf063b159eae2b17d0edcf5c5e88867feee', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-5-en.json': '51fcd84765ccc4133046e0e58a856273a3ef7c1956ccc52291358ac0926fe2bb', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-6-en.json': 'a87abcc7fc9a32893b3be14a66f8f42f24e06b97ee1ffd5598271270abfdb9ca', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-7-en.json': '50728f883c30ef3a81ef2e453e1f73c99d93dfd1161ec433ee8fbf0ddd3cd738', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-8-en.json': '0c86084d3576e24d0c4294e354e7360b79bba38baaea4bd6ecd115bbdd9164ea', 'data/reader-translations-round1/bhagavad-gita/cohorts/chapter-9-en.json': '0ed00b67740b5fd65d2986b3faf868f7fae986721b49e94d772624dee39b5a40'}
prior_gita_docs = {'docs/reader/editions/gita-chapter-10-english/index.md': 'e017c716f9d554ecbdf0f62da38b26ea9174617c0bd652656b8d0047b6ea78d4', 'docs/reader/editions/gita-chapter-11-english/index.md': 'cedd2272e5d60d91f37bd09880f63d50989d1016c7e3e9b63df4a1041f0468bc', 'docs/reader/editions/gita-chapter-12-english/index.md': 'e4df423d89bf3a1474480918c666be4b766f0387daa44e3d1b73873dfc9c2b42', 'docs/reader/editions/gita-chapter-13-english/index.md': '053f05172d70664c4be6101db8873d713a5f68a9b6c789d540107d5a004bc17b', 'docs/reader/editions/gita-chapter-14-english/index.md': 'a6d3cfe6c63f556a53b74fa706f68acd830ea71354bc187e9952d207476ed4b6', 'docs/reader/editions/gita-chapter-15-english/index.md': 'd9981429029f23ad807af4c64c34d6639859ad6fab10c2c3f6ce39ffc34064c4', 'docs/reader/editions/gita-chapter-16-english/index.md': 'adb2a2072bdb4d7ca036b17e672c9f57ec5c032d83d825e157ee9c70a768f633', 'docs/reader/editions/gita-chapter-17-english/index.md': '9d71c3f93a3ac6ec55d34eafd2e2eebd83f1aced222072a14e215e6c2928399e', 'docs/reader/editions/gita-chapter-2-english/index.md': '366eb968c955f6d021fa0c1918d8962e2776f92e30193ef14abd72ebdd2531ed', 'docs/reader/editions/gita-chapter-3-english/index.md': 'b7bb803efdb448e69b4cb7463775ec221bdcd17472f23525d7c41b58c45e5dd1', 'docs/reader/editions/gita-chapter-4-english/index.md': 'dec82b87a3a99ee590aa550a94cf9a2d3aaf085fada7ad6f3eae6eb7db9b075b', 'docs/reader/editions/gita-chapter-5-english/index.md': '325eb2420e65fc6656c84c747e01e3569f8b49ec8fe74fe3e6eca75f6358400c', 'docs/reader/editions/gita-chapter-6-english/index.md': 'c1ad70184739e32d957f57bfccba01f03e0fcfacbf96d441a886da46e3bdefcf', 'docs/reader/editions/gita-chapter-7-english/index.md': '258fbf4a5a83cffed590b6e5b3e6162546946af8a43c18f5d932b426c3f8f56b', 'docs/reader/editions/gita-chapter-8-english/index.md': 'b4a28dc353a219aef1009b182c361bd38b5cfd7f1488e8b29bae36e98f47d09f', 'docs/reader/editions/gita-chapter-9-english/index.md': 'd664edbb03d568bbf12d92044c61cf8150d685963a40fc7f4e39779ff224ffb5', 'docs/reader/review/gita-2-47/index.md': '4e13d34aa0fa262c2f8e6148480be9d1d03d84ef0bc8927ae811c39b3787e2a6'}
for rel, old_sha in prior_gita_packs.items():
    raw = (ROOT / rel).read_bytes()
    assert raw.count(b"November 1922") == 1 and b"October 1922" not in raw
    assert hashlib.sha256(raw.replace(b"November 1922", b"October 1922")).hexdigest() == old_sha
for rel, old_sha in prior_gita_docs.items():
    raw = (ROOT / rel).read_bytes()
    assert raw.count(b"November 1922 (final printed imprint, p. 264; PDF leaf 274)") == 1 and b"October 1922" not in raw
    assert hashlib.sha256(raw.replace(b"November 1922 (final printed imprint, p. 264; PDF leaf 274)", b"October 1922")).hexdigest() == old_sha
assert hashlib.sha256(gita_source.read_bytes()).hexdigest() == "7669258a869eba553dfbfac488ba3c948d7b5db071640d6155ac7c667958c686"
assert "November 1922" in merged["review"]["rightsNote"]
assert all("November 1922" in r["review"]["rightsNote"] for r in merged["reviewCohorts"].values())
assert len([pid for pid in merged["translations"] if pid.startswith("gita-18-")]) == 63
print("PASS exact Gita November 1922 imprint correction: 17 earlier packs and 17 source pages, prior bytes reversible, canonical unchanged")

# Chapter 1 historical text is independent of existing authentic audio.
# All actual recorded assets and manifest metadata remain byte-identical.
prior_audio = {'data/reader-audio/gita-chapter-1.json': '304b06ce19eac20520973761a001cc16b5295099bec95e515770e9baf6b03d8a', 'data/reader-audio/gita-chapter-1-low-data.json': '408ffc11a8c9e790ff77a1c892b00e6d010e06b1a920939a1a9a21bea0e9785f', 'docs/assets/reader-audio/gita-chapter-1-hebbar.mp3': '56fa484497a130697705c393d88906fbb8ff76e94d1ec21cb78d73ee540d988a', 'docs/assets/reader-audio/gita-chapter-1-hebbar-low-data.mp3': '0209bb8018f49a8b2a6159c52171d703ad501af6c5adddfdc2209ad5fda932e0', 'docs/assets/reader-audio/pronunciation/retroflex-tha.mp3': 'e40ce76488203f1d65c573e5c6cc9b50ad9affdda74ea3381b0fed0b77ae6157', 'docs/assets/reader-audio/pronunciation/dental-tha.mp3': '6675189508e82e9e4e7da0d570005b65ef9c5537deb338ed1c7f64c511189ef7', 'docs/assets/reader-audio/pronunciation/dental-ta.mp3': '821477894dd5ba8f9125eb14db08bdce95ec1b2207766dcef8ad993910d08a1f', 'docs/assets/reader-audio/pronunciation/retroflex-sha.mp3': 'f505bfc2735dcf94a4c879fc1287285f8eb153b5723a72107961c0d86debb20e', 'docs/assets/reader-audio/pronunciation/retroflex-ta.mp3': '3ca989527a6519659bc9edbcbb4d3d26385e035542ac40b2c112564f36a922a7', 'docs/assets/reader-audio/pronunciation/ganesha.mp3': '35a768c50c3144a092fd747614e9890fbbc060bebf1ef7b20c076c73d84dd66c', 'docs/assets/reader-audio/pronunciation/palatal-sha.mp3': '99f55da1f021d802598110a0551d7bdba60c72605293fc2c5e9237ebc038d4eb', 'docs/assets/reader-audio/susrota/isha-verse-3.source.json': '318aab695e586e504cf3724186d0d26e4e67636942768d162516f2b0e874f4c8', 'docs/assets/reader-audio/susrota/isha-verse-3.mp3': 'db45714dcc2beb3297535648ae050f5e02b46dbc9a00c09ddc4325674c7473f4', 'docs/assets/reader-audio/susrota/bhagavata-sample.source.json': '942d1b124228f929a32597a517f9d31008a7ea71e48412638cf8c56b5e7f92ad', 'docs/assets/reader-audio/susrota/bhagavata-sample.vtt': '01907552df4108a0f89e042eb134d5bc3249244d97b4a7ea8e6e3120d47d29e7', 'docs/assets/reader-audio/susrota/isha-verse-3.vtt': '9680db01f4b43b4524ad83bf6efc0f21968981022ee40179fd9df786c6da3ec9', 'docs/assets/reader-audio/susrota/bhagavata-sample.mp3': 'd0d26c60969044ba5e44ef8d780197a2f9969d4990d580232c8ef7ddb0bd00ce', 'docs/assets/reader-audio/gita-verse/ch2-48.mp3': '136d5c94832e286891ee87d60ea705a13ca310f1145423b4e24b9b08c57524f6', 'docs/assets/reader-audio/gita-verse/ch2-50.mp3': '05d5cc6985e1063b10dee2960e90699cf68045ace24fd320918af8d91ccf4440', 'docs/assets/reader-audio/gita-verse/ch2-49.mp3': 'c9b371c8c3cf0eec66040fbbec063935d4e95960970fb306750b668d80822ab7'}
for rel, pin in prior_audio.items():
    assert hashlib.sha256((ROOT / rel).read_bytes()).hexdigest() == pin, rel
assert len([pid for pid in merged["translations"] if pid.startswith("gita-1-")]) == 36
assert list(merged["reviewCohorts"])[0] == "besant-1922-chapter-1"
assert set(merged["reviewCohorts"]) == {f"besant-1922-chapter-{n}" for n in range(1, 19)}
from hooks.reader_books import authentic_recording_inventory
with patch.dict(os.environ,{"HDC_ROUND2_PREVIEW":"1"}):
    rec = authentic_recording_inventory(gita)
    assert rec["state"] == "partial" and rec["chapter"] is True and rec["chapter_count"] == 18
assert "no audio synchronization" in (ROOT/"docs/reader/editions/gita-chapter-1-english/index.md").read_text()
print("PASS Gita Chapter 1: exact prior authentic audio assets and metadata, no new alignment claim, all 18 cohorts")
