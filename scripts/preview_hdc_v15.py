"""Build a local, limited v15 preview without replacing the site catalogue."""
from __future__ import annotations

import argparse
from collections import Counter
import csv
import hashlib
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
import unicodedata

from mkdocs.commands.build import build
from mkdocs.config import load_config

from reconcile_hdc_v15 import ROOT, dump, effective_catalogue, generate, norm, read_staging, reconcile, row_ref, video_id


CATEGORY = 43
METADATA = ("singer", "purposes", "best_time", "jyotisha", "affliction")


def present(value):
    return bool(value.strip(" —–-")) and norm(value) not in {
        "not verified", "not independently verified", "unknown", "not applicable",
    }


def loose_key(value):
    # This key only excludes potential duplicates. It is never used to merge
    # works, rename a source row, or assert a transliteration.
    return "".join(c for c in unicodedata.normalize("NFKD", value.casefold()) if c.isalnum())


def listening_key(row):
    if recording := video_id(row):
        return "video", recording
    url = urlsplit(row["url"])
    if url.hostname in {"youtube.com", "www.youtube.com", "m.youtube.com"} and url.path == "/results":
        query = parse_qs(url.query).get("search_query", [""])[0]
        if query:
            return "query", loose_key(query)
    return "url", row["url"]


def source_reference(row):
    return {"page": row["page"], "number": row["number"], "box": row["box"]}


def preview_candidate(raw, old, new, source):
    matched, possible, _, conflicts = reconcile(old, new)
    by_position = {(r["page"], tuple(r["box"])): r for r in new}
    old_by_id = {r["cwid"]: r for r in old}
    patch = {}
    for item in matched:
        record = item["old"]
        ref = item["source"]
        row = by_position[(ref["page"], tuple(ref["box"]))]
        current = old_by_id[record["cwid"]]
        if any(current[key] != row[key] for key in ("title", "url", "language", "form", "section", "group")):
            continue
        fields = {key: row[key] for key in METADATA if not present(current[key]) and present(row[key])}
        if fields:
            patch[record["cwid"]] = fields | {"source_v15": source_reference(row)}

    for category in raw["categories"]:
        for group in category["groups"]:
            for form in group["forms"]:
                for work in form["works"]:
                    cwid = generate.canonical_work_id(category["num"], group["name"], form["name"], work)
                    if cwid in patch:
                        # The fallback uses mutable data, so freeze the
                        # historical identifier before filling metadata.
                        work["cwid"] = cwid
                        work.update(patch[cwid])

    if any(category["num"] == CATEGORY for category in raw["categories"]):
        raise ValueError("preview needs a baseline before category 43 was published")
    category_rows = [r for r in new if r["category"] == CATEGORY]
    categories = source["categories"]
    if len(category_rows) != categories[str(CATEGORY)]["works"]:
        raise ValueError("category 43 does not reconcile with its printed source count")
    candidate_positions = {(r["page"], tuple(r["box"])) for r in possible if r["category"] == CATEGORY}
    conflicts_by_position = {
        (item["source"]["page"], tuple(item["source"]["box"])): item["historical"]
        for item in conflicts if item["source"]["category"] == CATEGORY
    }
    if candidate_positions.intersection(conflicts_by_position):
        raise ValueError("a source occurrence was both selected and held")

    historic_titles = {loose_key(r["title"]) for r in old}
    title_counts = Counter(loose_key(r["title"]) for r in new)
    historic_links = {listening_key(r) for r in old}
    link_counts = Counter(listening_key(r) for r in new)
    groups = {}
    included, held = [], []
    for row in category_rows:
        position = row["page"], tuple(row["box"])
        title_key = loose_key(row["title"])
        link_key = listening_key(row)
        if position not in candidate_positions:
            held.append({"source": row_ref(row), "reason": "possible historical or edition overlap",
                         "historical": conflicts_by_position.get(position, [])})
            continue
        if title_key in historic_titles or title_counts[title_key] != 1 or link_key in historic_links or link_counts[link_key] != 1:
            held.append({"source": row_ref(row), "reason": "normalized title or listening link overlap"})
            continue
        group = groups.setdefault(row["group"], {"name": row["group"], "subtitle": "", "page": row["page"], "forms": {}})
        form = group["forms"].setdefault(row["section"], {"name": row["section"], "works": []})
        work = {key: row[key] for key in ("title", "url", "page", "language", "form", *METADATA)}
        work.update(tier="", source_v15=source_reference(row))
        identity = json.dumps([CATEGORY, norm(row["group"]), norm(row["section"]), norm(row["title"]),
                               norm(row["language"])], ensure_ascii=False, separators=(",", ":"))
        work["cwid"] = "HDL2-CWID-" + hashlib.sha256(identity.encode("utf-8")).hexdigest()[:20].upper()
        form["works"].append(work)
        included.append({"cwid": work["cwid"], "source": row_ref(row)})

    if not included:
        raise ValueError("no category 43 preview rows passed the overlap screen")
    category_meta = categories[str(CATEGORY)]
    converted = [{**group, "forms": list(group["forms"].values())} for group in groups.values()]
    raw["categories"].append({
        "num": CATEGORY, "title": category_meta["title"], "color": category_meta["color"],
        "works_stated": len(included), "sections_stated": len(converted), "groups": converted,
    })
    return raw, patch, included, held


def routes(catalogue, rows):
    return {
        "categories": {item["url"] for item in catalogue["categories"]},
        "sections": {row["section_url"] for row in rows},
        "works": {row["cwid"]: row["work_url"] for row in rows},
    }


def verify_locations(before, after):
    for label in ("categories", "sections"):
        if before[label] - after[label]:
            raise ValueError(f"historical {label} missing")
    for work_id, url in before["works"].items():
        if after["works"].get(work_id) != url:
            raise ValueError(f"historical work moved or missing: {work_id}")


def write_held_review(path, held):
    with path.open("w", encoding="utf-8-sig", newline="") as target:
        writer = csv.writer(target)
        writer.writerow(["PDF page", "Printed row", "Group", "Title", "Why held", "Possible historical matches"])
        for item in held:
            row = item["source"]
            refs = "; ".join(f'{r["title"]} (category {r["category"]}, {r["group"]})'
                             for r in item.get("historical", []))
            values = [str(row["page"]), row["number"], row["group"], row["title"], item["reason"], refs]
            writer.writerow(["'" + value if value.lstrip().startswith(("=", "+", "-", "@")) else value
                             for value in values])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staging", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--build", action="store_true")
    args = parser.parse_args()
    output = args.output.resolve()
    if output.is_relative_to(ROOT) or output.exists():
        parser.error("select a new preview directory outside the repository")
    source, new, rejected = read_staging(args.staging)
    if rejected or len(new) != 100_325:
        parser.error("the checked v15 extraction must include all 100,325 audited rows")
    baseline, old = effective_catalogue(ROOT)
    before = routes(baseline, old)
    raw = json.loads((ROOT / "data/collection.json").read_text(encoding="utf-8"))
    if sum(len(f["works"]) for c in raw["categories"] for g in c["groups"] for f in g["forms"]) != len(old):
        parser.error("raw and effective counts differ; inspect CSV edits before previewing")
    if generate._read_csv(generate.CORRECTIONS_FILE) or generate._read_csv(generate.ADDITIONS_FILE):
        parser.error("this preview requires separate review of active community edits")
    raw, changes, included, held = preview_candidate(raw, old, new, source)
    output.mkdir(parents=True)
    path = output / "collection.json"
    dump(path, raw)

    # Use the real hook, with exactly the same paths and pagination rules.
    generate.DATA_FILE = path
    generate._data = None
    candidate = generate.load()
    after = {"categories": {c["url"] for c in candidate["categories"]}, "sections": set(), "works": {}}
    old_tiers = {r["cwid"]: r["tier"] for r in old}
    for category in candidate["categories"]:
        for group in category["merged"]:
            for part in group["parts"]:
                for form, anchor in zip(part["forms"], generate.section_anchors(part)):
                    after["sections"].add(part["url"] + "#" + anchor)
                    for work in form["works"]:
                        cwid = work["cwid"]
                        if cwid in after["works"]:
                            raise ValueError(f"duplicate preview identifier: {cwid}")
                        if work["tier"] != old_tiers.get(cwid, ""):
                            raise ValueError(f"preview unexpectedly changed Tier: {cwid}")
                        after["works"][cwid] = part["url"] + "#work-" + cwid
    verify_locations(before, after)
    if len(after["works"]) != len(before["works"]) + len(included):
        raise ValueError("preview count does not reconcile")

    dump(output / "metadata-updates.json", changes)
    dump(output / "category-43-included.json", included)
    dump(output / "category-43-held.json", held)
    write_held_review(output / "category-43-review.csv", held)
    summary = {
        "source_sha256": source["sha256"], "scope": "local partial preview",
        "works": len(after["works"]), "categories": len(after["categories"]),
        "historical_work_locations_verified": len(before["works"]),
        "historical_sections_verified": len(before["sections"]),
        "historical_category_routes_verified": len(before["categories"]),
        "historical_metadata_filled": len(changes),
        "metadata_fields_filled": Counter(k for entry in changes.values() for k in entry if k in METADATA),
        "category_43_included": len(included), "category_43_held": len(held),
        "strict_build": "not run",
    }
    dump(output / "preview-summary.json", summary)
    print(json.dumps(summary, indent=2), flush=True)
    if args.build:
        config = load_config(config_file=str(ROOT / "mkdocs.yml"), strict=True,
                             site_dir=str(output / "site"), site_url="http://127.0.0.1:8000/devotional/")
        config.plugins["hooks/generate.py"].DATA_FILE = path
        build(config)
        summary["strict_build"] = "passed"
        dump(output / "preview-summary.json", summary)


if __name__ == "__main__":
    main()
