"""Install the source-complete v15 catalogue and its bookmark compatibility data."""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import subprocess

from apply_hdc_v15 import BASELINE_SHA256, SOURCE_SHA256
from reconcile_hdc_v15 import ROOT, dump, effective_catalogue, generate


def create_legacy(baseline):
    old, records = effective_catalogue(baseline)
    pages = {}
    for cat in old["categories"]:
        for group in cat["merged"]:
            for part in group["parts"]:
                pages[part["url"]] = {
                    "title": group["name"],
                    "sections": [
                        [anchor, form["name"], [
                            [work["cwid"], work["title"], work["url"]] for work in form["works"]
                        ]]
                        for form, anchor in zip(part["forms"], generate.section_anchors(part))
                    ],
                }
    return {"schema": 1, "work_count": len(records), "pages": pages}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", required=True, type=Path)
    parser.add_argument("--replacement", required=True, type=Path)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if hashlib.sha256((args.baseline / "data/collection.json").read_bytes()).hexdigest() != BASELINE_SHA256:
        parser.error("baseline does not match the former public catalogue")
    candidate = args.replacement / "collection.json"
    report = json.loads((args.replacement / "replacement-summary.json").read_text(encoding="utf-8"))
    raw = candidate.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != report["candidate_sha256"] or report["pdf_sha256"] != SOURCE_SHA256:
        parser.error("candidate bytes or PDF provenance differ from the review")
    data = json.loads(raw)
    ids = set()
    positions = set()
    for cat in data["categories"]:
        for group in cat["groups"]:
            for form in group["forms"]:
                for work in form["works"]:
                    ref = work["source_v15"]
                    position = (ref["page"], tuple(ref["box"]))
                    if position in positions or work["cwid"] in ids:
                        raise ValueError("repeated source position or work ID")
                    positions.add(position)
                    ids.add(work["cwid"])
    counts = Counter({
        str(cat["num"]): sum(len(f["works"]) for g in cat["groups"] for f in g["forms"])
        for cat in data["categories"]
    })
    if counts != Counter(report["source_counts_by_category"]) or len(positions) != 100_325:
        parser.error("replacement does not cover the complete v15 source")

    legacy = create_legacy(args.baseline)
    historical_ids = {
        work[0] for page in legacy["pages"].values()
        for _, _, works in page["sections"] for work in works
    }
    if len(historical_ids) != legacy["work_count"] or len(historical_ids & ids) != report["historical_ids_matched"]:
        raise ValueError("historical ID mapping differs from the reviewed replacement")
    manifest = {
        "pdf_sha256": SOURCE_SHA256, "baseline_sha256": BASELINE_SHA256,
        "candidate_sha256": digest, "source_rows": len(positions), "work_count": len(ids),
        "category_count": len(counts), "verified_category_counts": dict(counts),
        "groups": sum(len(cat["groups"]) for cat in data["categories"]),
        "historical_work_ids_preserved": len(historical_ids),
        "historical_ids_matched": len(ids & historical_ids),
        "historical_ids_archived": len(historical_ids - ids),
        "historical_pages": len(legacy["pages"]),
        "source_rows_held": 0, "old_rows_appended": 0,
        "release_status": "full v15 replacement with historical compatibility",
    }
    if args.apply:
        branch = subprocess.check_output(["git", "-C", str(ROOT), "branch", "--show-current"], text=True).strip()
        if branch != "data/hdc-v15-migration":
            parser.error("apply only on the dedicated migration branch")
        target = ROOT / "data/collection.json"
        saved = target.with_suffix(".json.tmp")
        saved.write_bytes(raw)
        saved.replace(target)
        dump(ROOT / "data/hdc-v15-legacy.json", legacy)
        dump(ROOT / "data/hdc-v15-edition.json", manifest)
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
