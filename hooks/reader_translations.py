"""Opt-in, source-pinned Reader translation assets; never alter sacred originals.

Only dedicated, reviewed passage packs are published. Their presence does not
certify completeness or establish that reviewer credentials were independently
verified; release still requires human evidence and owner approval.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from datetime import date
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "reader-translations"
CODES = ("en", "hi", "mr", "gu", "bn", "pa", "te", "kn", "ml", "ta")


def digest(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def strict_json(text):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError("Duplicate reviewed Reader JSON key: " + key)
            result[key] = value
        return result
    return json.loads(text, object_pairs_hook=unique)


GITA_COHORT = ROOT / "data" / "reader-translations-round1" / "bhagavad-gita" / "cohorts" / "chapter-2-en.json"
GITA_COHORT_SHA256 = "644ea8cce95d3b1bd4f9039e33fa7aea543f3cfaeb3251bb9ab1538c551aa546"
GITA_COHORT_ID = "besant-1922-chapter-2"
GITA_CH3_COHORT = GITA_COHORT.with_name("chapter-3-en.json")
GITA_CH3_SHA256 = "65d19365d14cde8dd6b74095463054528bdc4ce4f1bad86536a3d1aa77a05aeb"
GITA_CH3_ID = "besant-1922-chapter-3"
GITA_CH3_HELD = {19, 20, 39}
GITA_CH4_COHORT = GITA_COHORT.with_name("chapter-4-en.json")
GITA_CH4_SHA256 = "e9dbe2e3efdb6ae34c1e3591a8504cf063b159eae2b17d0edcf5c5e88867feee"
GITA_CH4_ID = "besant-1922-chapter-4"
GITA_CH4_HELD = {19, 22, 29, 39}
GITA_CH4_NOTES = {1, 3, 6, 7, 8, 10, 13, 16, 18, 21, 23, 24, 25, 28, 31, 32, 34, 35, 38, 41, 42}
KENA_PARALLEL_SHA256 = "29573f3b376bf40e0fb5324cfe322c8cabcb3fe1a7afeadd5f3863bb7b14b12c"
KENA_HELD = ['kena-2-1', 'kena-3-1', 'kena-3-2', 'kena-4-2', 'kena-4-4', 'kena-4-5', 'kena-4-9']
KENA_NOTES = ['kena-1-1', 'kena-1-2', 'kena-1-6', 'kena-1-7', 'kena-1-8', 'kena-2-2', 'kena-2-4', 'kena-2-5', 'kena-3-11', 'kena-3-12', 'kena-3-3', 'kena-3-4', 'kena-3-7', 'kena-3-8', 'kena-4-6', 'kena-4-7', 'kena-4-8']
GITA_CH3_NOTES = {2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 15, 16, 17, 18, 23, 24, 25, 26, 27, 28, 30, 33, 35, 37, 38, 40, 42, 43}
GITA_HELD = {3, 26, 33, 41, 64}
GITA_VARIANTS = {1, 4, 5, 6, 7, 8, 9, 21, 29, 31, 34, 39, 44, 46, 62, 63, 71}


SHVET_PACK = ROOT / "data" / "reader-translations-round1" / "shvetashvatara-upanishad" / "en.json"
SHVET_PACK_SHA256 = "61d95faa8ca9cb85d719de22ca4747d84e444391b3338658f2c91df740742bd5"
SHVET_HELD = {2, 9, 14, 16}

def validate_shvet_historical(document, books, path):
    if path != SHVET_PACK or hashlib.sha256(path.read_bytes()).hexdigest() != SHVET_PACK_SHA256:
        raise ValueError("Unapproved Śvetāśvatara translation pack")
    corpus = ROOT / "data" / "reader-additions"
    sources = {
        "shvetashvatara-upanishad.json": "3edb71dc0f8d58f5cb7979b1dc786a07f53944d931088fdcbf0be672b2847bd2",
        "shvetashvatara-upanishad-muller-1884.json": "04bc775ce656223d265c0bf439b6c572a2c932f1e58741f55cc913bfbbc44e3d",
        "shvetashvatara-upanishad-muller-1884-print-witness.json": "2b84d1c2ee539a67872779521319755083bc80c9dd06cb8995171d55dc47842b",
        "shvetashvatara-upanishad-print-witness.json": "db9fe8e9b324ade1f89951bf08d7b77bacee9a90ba114bc2682cd9d3e94bff71",
    }
    for filename, expected in sources.items():
        if hashlib.sha256((corpus / filename).read_bytes()).hexdigest() != expected:
            raise ValueError("Changed Śvetāśvatara source witness: " + filename)
    numbered = {f"shvetashvatara-upanishad-1917-1-{n}" for n in range(1,17) if n not in SHVET_HELD}
    units = document["translations"]
    if set(units) != numbered or document["edition"]["sourceBookSha256"] != sources["shvetashvatara-upanishad-muller-1884.json"]:
        raise ValueError("Invalid Śvetāśvatara approved mapping set")
    historical = books["shvetashvatara-upanishad-muller-1884"]
    english = {p["id"]: p["text"] for c in historical["chapters"] for p in c["passages"]}
    witness = strict_json((corpus / "shvetashvatara-upanishad-muller-1884-print-witness.json").read_text())
    records = {r["id"]:r for r in witness["records"]}
    for pid, unit in units.items():
        eid = f"shvetashvatara-upanishad-muller-1884-1-{pid.rsplit('-',1)[1]}"
        rec = records[eid]
        if (unit["historicalPassageId"] != eid or unit["text"] != english[eid]
                or digest(unit["text"]) != rec["textSha256"] or unit["historicalTextSha256"] != rec["textSha256"]
                or unit["printedPages"] != rec["printedPages"] or unit["sourceLeaves"] != rec["pdfPages"]
                or not unit.get("editionNote")):
            raise ValueError("Invalid Śvetāśvatara historical unit: " + pid)


def collect(books: list[dict]) -> tuple[dict, dict]:
    """Validate *all* candidate approved assets before returning published data."""
    book_by_id = {book["id"]: book for book in books}
    original_hashes = json.loads(
        (ROOT / "data" / "reader-books" / "manifest.json").read_text(encoding="utf-8")
    )["outputs"]
    assets = {}
    index = {"schema": 1, "books": {}}
    for book in books:
        index["books"][book["id"]] = {"languages": {}}
    paths = sorted(DATA.glob("*/*.json"))
    from hooks.reader_books import verse_index_enabled
    if verse_index_enabled():
        paths.extend(sorted((ROOT / "data" / "reader-translations-round1").glob("*/*.json")))
        if SHVET_PACK not in paths:
            raise ValueError("Approved Śvetāśvatara Chapter 1 pack missing")
    if verse_index_enabled():
        if not GITA_COHORT.is_file():
            raise ValueError("Approved Gita Chapter 2 cohort missing")
        paths.append(GITA_COHORT)
        if not GITA_CH3_COHORT.is_file():
            raise ValueError("Approved Gita Chapter 3 cohort missing")
        paths.append(GITA_CH3_COHORT)
        if not GITA_CH4_COHORT.is_file():
            raise ValueError("Approved Gita Chapter 4 cohort missing")
        paths.append(GITA_CH4_COHORT)
    for path in paths:
        is_gita_cohort = path == GITA_COHORT
        is_gita_ch3 = path == GITA_CH3_COHORT
        is_gita_ch4 = path == GITA_CH4_COHORT
        book_id, code = ("bhagavad-gita", "en") if is_gita_cohort or is_gita_ch3 or is_gita_ch4 else (path.parent.name, path.stem)
        if book_id not in book_by_id or code not in CODES:
            raise ValueError("Unexpected reviewed Reader translation pack: " + path.as_posix())
        raw = path.read_bytes()
        if is_gita_cohort and hashlib.sha256(raw).hexdigest() != GITA_COHORT_SHA256:
            raise ValueError("Approved Gita cohort bytes changed")
        if is_gita_ch3 and hashlib.sha256(raw).hexdigest() != GITA_CH3_SHA256:
            raise ValueError("Approved Gita Chapter 3 cohort bytes changed")
        if is_gita_ch4 and hashlib.sha256(raw).hexdigest() != GITA_CH4_SHA256:
            raise ValueError("Approved Gita Chapter 4 cohort bytes changed")
        document = strict_json(raw.decode("utf-8"))
        original_file = book_id + ".json"
        source_hash = original_hashes.get(original_file) or book_by_id[book_id].get("edition", {}).get("sha256")
        if (document.get("schema") != 1 or document.get("book") != book_id
                or document.get("language") != code
                or not source_hash or document.get("sourceSha256") != source_hash
                or document.get("status") != "reviewed"):
            raise ValueError("Unreviewed/stale/invalid Reader pack: " + str(path))
        review = document.get("review")
        if not isinstance(review, dict) or not all(
            isinstance(review.get(key), str) and review[key].strip()
            for key in ("reviewer", "reviewedOn", "evidence", "rightsNote")
        ):
            raise ValueError("Missing independent-review evidence metadata: " + str(path))
        try:
            date.fromisoformat(review["reviewedOn"])
        except ValueError as exc:
            raise ValueError("Invalid reviewer date: " + str(path)) from exc
        url = urlsplit(review["evidence"])
        if url.scheme != "https" or not url.netloc:
            raise ValueError("Review evidence needs an HTTPS reference: " + str(path))
        passages = {item["id"]: item["text"]
                    for chapter in book_by_id[book_id]["chapters"]
                    for item in chapter["passages"]}
        units = document.get("translations")
        if not isinstance(units, dict) or not units:
            raise ValueError("An empty book pack is not a reviewed translation: " + str(path))
        for passage_id, unit in units.items():
            if passage_id not in passages or not isinstance(unit, dict):
                raise ValueError("Unknown passage ID/invalid unit: " + passage_id)
            text = unit.get("text")
            if (not isinstance(text, str) or not text.strip()
                    or text.strip() == passages[passage_id].strip()
                    or unit.get("sourceSha256") != digest(passages[passage_id])):
                raise ValueError("Missing, unchanged or wrong-source translation: " + passage_id)
        if book_id == "kena-upanishad" and code == "en":
            if hashlib.sha256(raw).hexdigest() != KENA_PARALLEL_SHA256:
                raise ValueError("Approved Kena parallel pack bytes changed")
            historical = book_by_id.get("kena-upanishad-muller-1879")
            if not historical or set(units) != set(passages) - set(KENA_HELD) or len(units) != 28:
                raise ValueError("Kena parallel edition coverage changed")
            historic_units = {item["id"]: item["text"] for ch in historical["chapters"] for item in ch["passages"]}
            witness_path = ROOT / "data/reader-additions/kena-upanishad-muller-1879-print-witness.json"
            witness_raw = witness_path.read_bytes()
            witness = strict_json(witness_raw.decode("utf-8"))
            edition = document.get("edition", {})
            if (edition.get("kind") != "historical-english-translation"
                    or edition.get("translator") != "Max Müller" or edition.get("year") != 1879
                    or edition.get("sourcePDFSha256") != witness["originalPdfSha256"]
                    or edition.get("historicalBookSha256") != hashlib.sha256((ROOT / "data/reader-additions/kena-upanishad-muller-1879.json").read_bytes()).hexdigest()
                    or edition.get("printWitnessSha256") != hashlib.sha256(witness_raw).hexdigest()):
                raise ValueError("Kena donor edition or print witness changed")
            for pid, unit in units.items():
                chapter, n = pid.split("-")[1:]
                hid = f"kena-upanishad-muller-1879-p{chapter}-{n}"
                pages = unit.get("printedPages")
                if (hid != unit.get("historicalPassageId") or hid not in historic_units
                        or unit["text"] != historic_units[hid] or unit.get("historicalTextSha256") != digest(historic_units[hid])
                        or unit.get("sourceLeaves") != witness["passageReferences"][hid]["pdfPages"]
                        or pages != [leaf-114 for leaf in unit["sourceLeaves"]]
                        or (pid in KENA_NOTES) != bool(unit.get("editionNote"))):
                    raise ValueError("Kena donor text, page locator or edition note changed: " + pid)
        if book_id == "isha-upanishad" and code == "en":
            edition = document.get("edition")
            if (not isinstance(edition, dict)
                    or edition.get("kind") != "historical-commentarial-rendering"
                    or edition.get("translator") != "M. Hiriyanna"
                    or edition.get("year") != 1911
                    or set(units) != set(passages)):
                raise ValueError("Isha historical edition credit or complete passage coverage missing")
            required_notes = {"isha-1-1", "isha-1-9", "isha-1-10", "isha-1-11", "isha-1-14"}
            for pid, unit in units.items():
                if (type(unit.get("printedPage")) is not int or not 4 <= unit["printedPage"] <= 29
                        or (pid in required_notes and (not isinstance(unit.get("editionNote"), str)
                                                       or not unit["editionNote"].strip()))):
                    raise ValueError("Isha historical page locator or edition note missing: " + pid)
        if book_id == "shvetashvatara-upanishad" and code == "en":
            validate_shvet_historical(document, book_by_id, path)
        key = f"assets/reader-translations/{book_id}/{code}.json"
        if is_gita_cohort:
            expected = {f"gita-2-{n}" for n in range(1, 73) if n not in GITA_HELD | {47}}
            if (key not in assets or set(units) != expected
                    or document.get("reviewId") != GITA_COHORT_ID
                    or document.get("edition", {}).get("sourcePDFSha256") != "349e50683a5b5cb8a111352eea34c7bfa71e4b18ee361584bbbd5a7a47f1113f"):
                raise ValueError("Invalid approved Gita cohort coverage or provenance")
            base = strict_json(assets[key])
            if set(base["translations"]) & set(units) or set(base["translations"]) != {"gita-2-47"}:
                raise ValueError("Overlapping or changed original Gita review cohort")
            for pid, unit in units.items():
                n = int(pid.rsplit("-", 1)[1])
                pages, leaves = unit.get("printedPages"), unit.get("sourceLeaves")
                if (not isinstance(pages, list) or not pages or not all(type(p) is int and 18 <= p <= 44 for p in pages)
                        or leaves != [p + 10 for p in pages] or unit.get("reviewId") != GITA_COHORT_ID
                        or unit.get("concordance") != ("edition-variant" if n in GITA_VARIANTS else "normalized-match")
                        or ((n in GITA_VARIANTS) != bool(unit.get("editionNote")))):
                    raise ValueError("Gita edition metadata missing: " + pid)
            base["reviewCohorts"] = {GITA_COHORT_ID: {"review": review, "edition": document["edition"]}}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif is_gita_ch3:
            expected = {f"gita-3-{n}" for n in range(1, 44) if n not in GITA_CH3_HELD}
            if (key not in assets or set(units) != expected
                    or document.get("reviewId") != GITA_CH3_ID
                    or document.get("edition", {}).get("sourcePDFSha256") != "349e50683a5b5cb8a111352eea34c7bfa71e4b18ee361584bbbd5a7a47f1113f"):
                raise ValueError("Invalid approved Gita Chapter 3 coverage or provenance")
            base = strict_json(assets[key])
            prev = {f"gita-2-{n}" for n in range(1, 73) if n not in GITA_HELD}
            if set(base["translations"]) != prev or set(base["translations"]) & set(units):
                raise ValueError("Overlapping or changed prior Gita review cohort")
            for pid, unit in units.items():
                n = int(pid.rsplit("-", 1)[1])
                pages, leaves = unit.get("printedPages"), unit.get("sourceLeaves")
                if (not isinstance(pages, list) or not pages
                        or not all(type(p) is int and 46 <= p <= 60 for p in pages)
                        or leaves != [p + 10 for p in pages]
                        or unit.get("reviewId") != GITA_CH3_ID
                        or ((n in GITA_CH3_NOTES) != bool(unit.get("editionNote")))):
                    raise ValueError("Gita Chapter 3 edition metadata missing: " + pid)
            base["reviewCohorts"][GITA_CH3_ID] = {"review": review, "edition": document["edition"]}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif is_gita_ch4:
            expected = {f"gita-4-{n}" for n in range(1, 43) if n not in GITA_CH4_HELD}
            if (key not in assets or set(units) != expected
                    or document.get("reviewId") != GITA_CH4_ID
                    or document.get("edition", {}).get("sourcePDFSha256") != "349e50683a5b5cb8a111352eea34c7bfa71e4b18ee361584bbbd5a7a47f1113f"):
                raise ValueError("Invalid approved Gita Chapter 4 coverage or provenance")
            base = strict_json(assets[key])
            prev = {f"gita-2-{n}" for n in range(1, 73) if n not in GITA_HELD}
            prev |= {f"gita-3-{n}" for n in range(1, 44) if n not in GITA_CH3_HELD}
            if set(base["translations"]) != prev or set(base["translations"]) & set(units):
                raise ValueError("Overlapping or changed prior Gita review cohort")
            for pid, unit in units.items():
                n = int(pid.rsplit("-", 1)[1])
                pages, leaves = unit.get("printedPages"), unit.get("sourceLeaves")
                if (not isinstance(pages, list) or not pages
                        or not all(type(p) is int and 61 <= p <= 75 for p in pages)
                        or leaves != [p + 10 for p in pages]
                        or unit.get("reviewId") != GITA_CH4_ID
                        or ((n in GITA_CH4_NOTES) != bool(unit.get("editionNote")))):
                    raise ValueError("Gita Chapter 4 edition metadata missing: " + pid)
            base["reviewCohorts"][GITA_CH4_ID] = {"review": review, "edition": document["edition"]}
            base["translations"].update(units)
            document = base
            units = base["translations"]
        elif key in assets:
            raise ValueError("Duplicate reviewed Reader pack: " + key)
        # Parse/validate before emitting UTF-8, preserving all original source keys.
        assets[key] = json.dumps(document, ensure_ascii=False, separators=(",", ":"))
        index["books"][book_id]["languages"][code] = {
            "path": key,
            "reviewedPassages": len(units),
            "totalPassages": len(passages),
            "sourceSha256": source_hash,
        }
    return index, assets


def review_inventory(books: list[dict]) -> dict:
    index, _ = collect(books)
    result = {"schema": 1, "status": "incomplete", "books": {}}
    for book in books:
        total = sum(len(c["passages"]) for c in book["chapters"])
        result["books"][book["id"]] = {
            "sourcePassages": total,
            "languages": {
                code: {
                    "reviewedPassages": index["books"][book["id"]]["languages"].get(code, {}).get("reviewedPassages", 0),
                    "missingPassages": total - index["books"][book["id"]]["languages"].get(code, {}).get("reviewedPassages", 0),
                } for code in CODES
            }
        }
    return result
