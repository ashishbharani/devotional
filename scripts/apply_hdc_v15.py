"""Generate the branch catalogue from all reconciled HDC v15 sections."""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path

from preview_hdc_v15 import listening_key, loose_key, present, routes, source_reference, verify_locations
from reconcile_hdc_v15 import ROOT, dump, effective_catalogue, generate, norm, read_staging, reconcile, row_ref

BASELINE_SHA256 = "1566bba3c5156fb2aa046b03080187cad70d745ade752f89aa601dcf4d80fd8d"
SOURCE_SHA256 = "f4f150a168d6062383f3ff23ede1cf9457f525f2295a96670ae00c1bcdbf5713"
METADATA = ("singer", "purposes", "best_time", "jyotisha", "affliction")


def source_catalogue(staging, annotation_audit):
    source, rows, rejected = read_staging(staging)
    audit = json.loads(annotation_audit.read_text(encoding="utf-8"))
    counts = Counter(row["category"] for row in rows)
    if source["sha256"] != SOURCE_SHA256 or audit["pdf_sha256"] != SOURCE_SHA256:
        raise ValueError("unexpected PDF provenance")
    if rejected or audit["unexpected"] or len(rows) != 100_325:
        raise ValueError("incomplete extraction or unknown annotation geometry")
    if counts != Counter({int(k): v["rectangles"] for k, v in audit["by_category"].items()}):
        raise ValueError("extraction differs from independent annotation count")
    return source, rows


def generate_edition(raw, old, source, rows):
    matches, possible, missing, conflicts = reconcile(old, rows)
    staged = {(r["page"], tuple(r["box"])): r for r in rows}
    old_by_id = {r["cwid"]: r for r in old}
    changes = {}
    match_review = []
    for match in matches:
        ref = match["source"]
        row = staged[(ref["page"], tuple(ref["box"]))]
        cwid = match["old"]["cwid"]
        previous = old_by_id[cwid]
        # Existing public titles, placement, form filters, verified languages,
        # Tier and listening links continue to carry their historical values.
        # Require independent matching link/form evidence before refreshing
        # devotional metadata from the PDF.
        if any(norm(previous[k]) != norm(row[k]) for k in ("group", "section", "form", "language", "title")) \
                or listening_key(previous) != listening_key(row):
            match_review.append(match)
            continue
        fields = {k: row[k] for k in METADATA if present(row[k]) and previous[k] != row[k]}
        changes[cwid] = fields | {"source_v15": source_reference(row)}

    categories = {category["num"]: category for category in raw["categories"]}
    by_group = {}
    for category in raw["categories"]:
        for group in category["groups"]:
            by_group.setdefault((category["num"], norm(group["name"])), {})[group["name"]] = group
            for form in group["forms"]:
                for work in form["works"]:
                    cwid = generate.canonical_work_id(category["num"], group["name"], form["name"], work)
                    if cwid in changes:
                        work["cwid"] = cwid
                        work.update(changes[cwid])

    old_titles = {loose_key(row["title"]) for row in old}
    old_links = {listening_key(row) for row in old}
    title_counts = Counter(loose_key(row["title"]) for row in rows)
    link_counts = Counter(listening_key(row) for row in rows)
    added = {}
    held = []
    for row in possible:
        title = loose_key(row["title"])
        link = listening_key(row)
        group_key = (row["category"], norm(row["group"]))
        group_options = by_group.setdefault(group_key, {})
        if title in old_titles or title_counts[title] != 1 or link in old_links or link_counts[link] != 1:
            held.append({"source": row_ref(row), "reason": "normalized title or listening-link overlap"})
            continue
        if len(group_options) > 1 and row["group"] not in group_options:
            held.append({"source": row_ref(row), "reason": "multiple historical group spellings"})
            continue

        number = row["category"]
        if number not in categories:
            info = source["categories"][str(number)]
            category = {"num": number, "title": info["title"], "color": info["color"],
                        "works_stated": 0, "sections_stated": 0, "groups": []}
            categories[number] = category
            raw["categories"].append(category)
        category = categories[number]
        group = group_options.get(row["group"])
        if group is None and len(group_options) == 1:
            group = next(iter(group_options.values()))
        if group is None:
            group = {"name": row["group"], "subtitle": "", "page": row["page"], "forms": []}
            category["groups"].append(group)
            group_options[row["group"]] = group

        section = row["section"]
        options = [item for item in group["forms"] if norm(item["name"]) == norm(section)]
        exact = [item for item in options if item["name"] == section]
        if exact or len(options) == 1:
            form = (exact or options)[0]
        else:
            form = {"name": section, "works": []}
            group["forms"].append(form)
        identity = json.dumps([number, norm(row["group"]), norm(section), norm(row["title"]),
                               norm(row["language"])], ensure_ascii=False, separators=(",", ":"))
        cwid = "HDL2-CWID-" + hashlib.sha256(identity.encode("utf-8")).hexdigest()[:20].upper()
        if cwid in old_by_id or cwid in added:
            raise ValueError(f"cwid collision: {cwid}")
        work = {key: row[key] for key in ("title", "url", "page", "language", "form", *METADATA)}
        work.update(tier="", cwid=cwid, source_v15=source_reference(row), v15_addition=True)
        form["works"].append(work)
        added[cwid] = row_ref(row)

    for category in raw["categories"]:
        category["works_stated"] = sum(len(f["works"]) for g in category["groups"] for f in g["forms"])
        category["sections_stated"] = len({g["name"] for g in category["groups"] if any(f["works"] for f in g["forms"])})
    if len(rows) != len(changes) + len(match_review) + len(added) + len(held) + len(conflicts):
        raise ValueError("source row dispositions do not balance")
    return changes, match_review, added, held, missing, conflicts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staging", type=Path, required=True)
    parser.add_argument("--annotation-audit", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--apply", action="store_true", help="replace the catalogue on the local migration branch after validation")
    args = parser.parse_args()
    output = args.output.resolve()
    if output.is_relative_to(ROOT) or output.exists():
        parser.error("select a fresh audit location outside the repository")
    baseline_path = ROOT / "data/collection.json"
    baseline_bytes = baseline_path.read_bytes()
    if hashlib.sha256(baseline_bytes).hexdigest() != BASELINE_SHA256:
        parser.error("start from the verified original catalogue")
    if args.apply:
        import subprocess
        branch = subprocess.check_output(["git", "-C", str(ROOT), "branch", "--show-current"], text=True).strip()
        if branch != "data/hdc-v15-migration":
            parser.error("--apply only writes to the dedicated migration branch")
    if any(generate._read_csv(path) for path in (generate.CORRECTIONS_FILE, generate.ADDITIONS_FILE)):
        parser.error("active community edits require explicit reconciliation")
    source, rows = source_catalogue(args.staging, args.annotation_audit)
    baseline, old = effective_catalogue(ROOT)
    before = routes(baseline, old)
    raw = json.loads(baseline_bytes)
    changes, review, added, held, missing, conflicts = generate_edition(raw, old, source, rows)

    output.mkdir(parents=True)
    candidate = output / "collection.json"
    dump(candidate, raw)
    generate.DATA_FILE, generate._data = candidate, None
    if not candidate.is_file():
        raise ValueError("candidate file missing")
    data = generate.load()
    after = {"categories": {c["url"] for c in data["categories"]}, "sections": set(), "works": {}}
    for category in data["categories"]:
        for group in category["merged"]:
            for part in group["parts"]:
                for form, anchor in zip(part["forms"], generate.section_anchors(part)):
                    after["sections"].add(part["url"] + "#" + anchor)
                    for work in form["works"]:
                        work_id = work["cwid"]
                        if work_id in after["works"]:
                            raise ValueError(f"duplicate work ID: {work_id}")
                        after["works"][work_id] = part["url"] + "#work-" + work_id
    verify_locations(before, after)
    if after["works"].keys() - before["works"].keys() != added.keys():
        raise ValueError("candidate IDs do not reconcile")
    summary = {
        "pdf_sha256": SOURCE_SHA256, "baseline_sha256": BASELINE_SHA256,
        "candidate_sha256": hashlib.sha256(candidate.read_bytes()).hexdigest(),
        "source_rows": len(rows), "metadata_or_provenance_updated": len(changes),
        "historical_work_ids_preserved": len(old), "historical_section_routes_preserved": len(before["sections"]),
        "historical_category_routes_preserved": len(before["categories"]),
        "added": len(added), "work_count": len(after["works"]), "category_count": len(after["categories"]),
        "groups": sum(len(c["merged"]) for c in data["categories"]),
        "section_routes": len(after["sections"]),
        "catalogue_pages": len(after["categories"]) + sum(len(g["parts"]) for c in data["categories"] for g in c["merged"]),
        "source_rows_held": len(held) + len(conflicts) + len(review),
        "historical_rows_held_unchanged": len(missing),
        "verified_category_counts": {c["num"]: c["works_stated"] for c in data["categories"]},
        "staging_dispositions": {"updated": len(changes), "added": len(added),
                                 "identity_conflicts": len(conflicts), "weak_matches": len(review),
                                 "additional_overlap": len(held)},
        "release_status": "review required",
    }
    dump(output / "edition-summary.json", summary)
    dump(output / "updated.json", changes)
    dump(output / "additions.json", added)
    dump(output / "held.json", {"overlap": held, "identity": conflicts, "weak_matches": review})
    if args.apply:
        if baseline_path.read_bytes() != baseline_bytes:
            raise ValueError("the original catalogue changed during candidate generation")
        dump(baseline_path, raw)
        dump(ROOT / "data/hdc-v15-edition.json", summary)
    print(json.dumps(summary, indent=2), flush=True)


if __name__ == "__main__":
    main()
