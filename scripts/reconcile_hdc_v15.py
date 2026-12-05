"""Compare staged v15 rows against the website's effective catalogue."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from hashlib import file_digest
import json
from pathlib import Path
import re
import subprocess
import sys
import unicodedata
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from hooks import generate


SOURCE_FIELDS = ("title", "language", "form", "singer", "purposes", "best_time",
                 "jyotisha", "affliction", "url")
# Index comparisons preserve diacritics and Indic marks. The original strings
# stay in all reports; the normalized keys are never published as titles.
DASHES = str.maketrans("–—−’", "---'")


def norm(text):
    return " ".join(unicodedata.normalize("NFC", text).translate(DASHES).casefold().split())


def scoped(row):
    return row["category"], norm(row["group"]), norm(row["title"])


def qualified(row):
    return (*scoped(row), norm(row["language"]))


def occurrence(row):
    return row["page"], row["box"]


def video_id(row):
    """Use an actual recording ID as evidence, never a generated search URL."""
    url = urlsplit(row["url"])
    if url.hostname == "youtu.be":
        value = url.path.removeprefix("/")
    elif url.hostname in {"youtube.com", "www.youtube.com", "m.youtube.com"} and url.path == "/watch":
        value = parse_qs(url.query).get("v", [""])[0]
    else:
        return None
    return value if re.fullmatch(r"[A-Za-z0-9_-]{11}", value) else None


def edition_section(row):
    return (*qualified(row), norm(row["section"]))


def recorded_identity(row):
    return row["category"], norm(row["group"]), norm(row["language"]), video_id(row)


def effective_catalogue(baseline):
    generate._data = None
    generate.DATA_FILE = baseline / "data" / "collection.json"
    generate.CORRECTIONS_FILE = baseline / "data" / "corrections.csv"
    generate.ADDITIONS_FILE = baseline / "data" / "additions.csv"
    data = generate.load()
    rows = []
    for category in data["categories"]:
        for group in category["merged"]:
            for part in group["parts"]:
                for form, anchor in zip(part["forms"], generate.section_anchors(part)):
                    for work in form["works"]:
                        rows.append({
                            **work, "category": category["num"], "group": group["name"],
                            "section": form["name"], "section_url": part["url"] + "#" + anchor,
                            "work_url": part["url"] + "#work-" + work["cwid"],
                        })
    if len({row["cwid"] for row in rows}) != len(rows):
        raise ValueError("baseline canonical identifiers are not unique")
    return data, rows


def read_staging(staging):
    meta = json.loads((staging / "source.json").read_text(encoding="utf-8"))
    pages = []
    for batch in sorted(staging.glob("pages-*.json")):
        pages.extend(json.loads(batch.read_text(encoding="utf-8")))
    if [p["page"] for p in pages] != list(range(meta["catalogue_start"], meta["page_count"] + 1)):
        raise ValueError("staging does not cover the full catalogue")
    rows, rejected = [], []
    for page in pages:
        rows.extend({**row, "category": page["category"], "group": page["group"], "page": page["page"]}
                    for row in page["rows"])
        rejected.extend({"page": page["page"], **row} for row in page["rejected"])
    if len({(r["page"], tuple(r["box"])) for r in rows}) != len(rows):
        raise ValueError("duplicate staged row positions")
    return meta, rows, rejected


def index(rows, key):
    result = defaultdict(list)
    for row in rows:
        result[key(row)].append(row)
    return result


def identity(row):
    return {field: row[field] for field in ("cwid", "category", "group", "section", "title", "section_url", "work_url")}


def row_ref(row):
    return {field: row[field] for field in ("page", "number", "box", "category", "group", "section", "title")}


def reconcile(old, new):
    old_scope, new_scope = index(old, scoped), index(new, scoped)
    old_identity, new_identity = index(old, qualified), index(new, qualified)
    old_sections, new_sections = index(old, edition_section), index(new, edition_section)
    old_recordings = index((r for r in old if video_id(r)), recorded_identity)
    new_recordings = index((r for r in new if video_id(r)), recorded_identity)
    old_title = index(old, lambda row: norm(row["title"]))
    new_title = index(new, lambda row: norm(row["title"]))
    exact_source = index(new, lambda row: (qualified(row), *(norm(row[key]) for key in SOURCE_FIELDS)))
    matched, additions, conflicts = [], [], []
    seen = set()
    proposals = defaultdict(list)
    confirmed = {}
    for row in new:
        section_key = edition_section(row)
        key = qualified(row)
        recording = recorded_identity(row) if video_id(row) else None
        if len(old_identity[key]) == len(new_identity[key]) == 1:
            prior, evidence = old_identity[key][0], "unique scoped title and language"
        elif len(old_sections[section_key]) == len(new_sections[section_key]) == 1:
            prior, evidence = old_sections[section_key][0], "unique scoped title, language and section"
        elif recording and len(old_recordings[recording]) == len(new_recordings[recording]) == 1:
            prior, evidence = old_recordings[recording][0], "unique recording in same category, group and language"
        else:
            continue
        proposals[prior["cwid"]].append((row, prior, evidence))
    for proposed in proposals.values():
        if len(proposed) == 1:
            row, prior, evidence = proposed[0]
            confirmed[id(row)] = prior, evidence
    for row in new:
        key = qualified(row)
        scope = scoped(row)
        prior = old_identity[key]
        siblings = new_identity[key]
        if id(row) in confirmed:
            current, evidence = confirmed[id(row)]
            seen.add(current["cwid"])
            changes = {field: [current[field], row[field]] for field in (*SOURCE_FIELDS, "page", "section")
                       if current[field] != row[field]}
            matched.append({"old": identity(current), "source": row_ref(row), "changes": changes, "evidence": evidence})
            continue
        exact_title = old_title[norm(row["title"])]
        duplicate = len(exact_source[(key, *(norm(row[field]) for field in SOURCE_FIELDS))]) > 1
        recording = recorded_identity(row) if video_id(row) else None
        previous_recordings = old_recordings[recording] if recording else []
        if (prior or old_scope[scope] or len(siblings) > 1 or exact_title or previous_recordings
                or len(new_title[norm(row["title"])]) > 1):
            conflicts.append({
                "reason": "repeated scoped identity" if len(siblings) > 1 else "exact title needs identity review",
                "exact_source_duplicate": duplicate,
                "source": row_ref(row),
                "historical": [identity(r) for r in (prior or old_scope[scope] or exact_title or previous_recordings)],
                "same_scope_source_occurrences": [occurrence(r) for r in new_scope[scope]],
            })
        else:
            additions.append(row)
    missing = [identity(row) | {"page": row["page"]} for row in old if row["cwid"] not in seen]
    return matched, additions, missing, conflicts


def dump(path, data):
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    temp.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staging", type=Path, required=True)
    parser.add_argument("--baseline", type=Path, default=ROOT)
    parser.add_argument("--baseline-commit", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(ROOT):
        parser.error("store review data outside the repository")
    baseline = args.baseline.resolve()
    commit = subprocess.check_output(["git", "-C", str(baseline), "rev-parse", "HEAD"], text=True).strip()
    if commit != args.baseline_commit:
        parser.error(f"baseline checkout is at {commit}, not {args.baseline_commit}")
    dirty = subprocess.check_output(
        ["git", "-C", str(baseline), "status", "--porcelain", "--", "data", "hooks/generate.py"], text=True
    )
    if dirty:
        parser.error("baseline catalogue inputs or generation hook have uncommitted edits")
    data, old = effective_catalogue(baseline)
    meta, new, rejected = read_staging(args.staging)
    library = json.loads((args.staging / "library.json").read_text(encoding="utf-8"))
    old_books = [book for shelf in data["library"] for book in shelf["books"]]
    book_titles = index(old_books, lambda book: norm(book["title"]))
    matched, additions, missing, conflicts = reconcile(old, new)
    new_counts = Counter(row["category"] for row in new)
    summary = {
        "baseline_commit": args.baseline_commit, "pdf_sha256": meta["sha256"],
        "baseline_works": len(old), "baseline_categories": len(data["categories"]),
        "baseline_groups": sum(len(c["merged"]) for c in data["categories"]),
        "baseline_group_forms": sum(len(g["forms"]) for c in data["categories"] for g in c["merged"]),
        "baseline_catalogue_pages": sum(len(g["parts"]) for c in data["categories"] for g in c["merged"]) + len(data["categories"]),
        "baseline_section_anchors": len({row["section_url"] for row in old}),
        "single_scope_matches": len(matched), "unchanged_including_provenance": sum(not row["changes"] for row in matched),
        "match_evidence": Counter(row["evidence"] for row in matched),
        "metadata_changes": sum(bool(row["changes"].keys() - {"page", "section"}) for row in matched),
        "page_changes": sum("page" in row["changes"] for row in matched),
        "title_changes": sum("title" in row["changes"] for row in matched),
        "subsection_label_changes": sum("section" in row["changes"] for row in matched),
        "unmatched_historical_retained": len(missing), "potential_new_requires_verification": len(additions),
        "identity_conflicts": len(conflicts), "exact_duplicate_occurrences": sum(row["exact_source_duplicate"] for row in conflicts),
        "extraction_rejections": len(rejected), "staged_works": len(new),
        "library_baseline": len(old_books), "library_staged": len(library),
        "library_untitled": sum(not row["title"] for row in library),
        "library_exact_title_matches": sum(bool(book_titles[norm(book["title"])]) for book in library if book["title"]),
        "by_category": {k: {"accepted": new_counts[int(k)], "index": v["works"],
                             "variance": new_counts[int(k)] - v["works"], "index_page": v["page"],
                             "text_candidates": v["index_text"]} for k, v in meta["categories"].items()},
    }
    if len(old) != len(matched) + len(missing) or len(new) != len(matched) + len(additions) + len(conflicts):
        raise ValueError("reconciliation totals do not balance")
    summary["release_blockers"] = [
        label for label, present in (
            ("unresolved extraction rejections", rejected),
            ("unexplained category count variances", any(x["variance"] for x in summary["by_category"].values())),
            ("unresolved identity conflicts or possible title changes", conflicts or missing),
            ("new records require duplicate and publication review", additions),
        ) if present
    ]
    output = args.output
    output.mkdir(parents=True, exist_ok=True)
    dump(output / "reconciliation-summary.json", summary)
    dump(output / "cwid-mapping.json", [{**row["old"], "source": row["source"], "evidence": row["evidence"]} for row in matched])
    dump(output / "modified-works.json", [row for row in matched if row["changes"]])
    dump(output / "potential-new-works.json", additions)
    dump(output / "missing-works.json", missing)
    dump(output / "conflict-register.json", {"identity": conflicts, "extraction": rejected})
    dump(output / "library-comparison.json", [
        {"source": book, "existing_same_title": book_titles[norm(book["title"])]} for book in library
    ])
    dump(output / "route-baseline.json", {
        "categories": [c["url"] for c in data["categories"]],
        "section_urls": sorted({row["section_url"] for row in old}),
        "work_locations": {row["cwid"]: row["work_url"] for row in old},
    })
    hashes = {}
    for folder in ("docs", "theme", "hooks", "data", ".github"):
        for path in sorted((baseline / folder).rglob("*")):
            if path.is_file() and "__pycache__" not in path.parts:
                with path.open("rb") as stream:
                    hashes[path.relative_to(baseline).as_posix()] = file_digest(stream, "sha256").hexdigest()
    for filename in ("mkdocs.yml", "firestore.rules", "package.json", "pyproject.toml", "uv.lock", "pnpm-lock.yaml"):
        with (baseline / filename).open("rb") as stream:
            hashes[filename] = file_digest(stream, "sha256").hexdigest()
    dump(output / "baseline-hashes.json", hashes)
    print(json.dumps({k: v for k, v in summary.items() if k != "by_category"}, indent=2))


if __name__ == "__main__":
    main()
