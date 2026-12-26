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
GITA_HELD = {3, 26, 33, 41, 64}
GITA_VARIANTS = {1, 4, 5, 6, 7, 8, 9, 21, 29, 31, 34, 39, 44, 46, 62, 63, 71}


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
    if verse_index_enabled():
        if not GITA_COHORT.is_file():
            raise ValueError("Approved Gita Chapter 2 cohort missing")
        paths.append(GITA_COHORT)
    for path in paths:
        is_gita_cohort = path == GITA_COHORT
        book_id, code = ("bhagavad-gita", "en") if is_gita_cohort else (path.parent.name, path.stem)
        if book_id not in book_by_id or code not in CODES:
            raise ValueError("Unexpected reviewed Reader translation pack: " + path.as_posix())
        raw = path.read_bytes()
        if is_gita_cohort and hashlib.sha256(raw).hexdigest() != GITA_COHORT_SHA256:
            raise ValueError("Approved Gita cohort bytes changed")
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
