"""Build a source-complete v15 replacement candidate without changing live data."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import unicodedata

from apply_hdc_v15 import BASELINE_SHA256, METADATA, SOURCE_SHA256, source_catalogue
from preview_hdc_v15 import listening_key, present, routes, source_reference
from reconcile_hdc_v15 import ROOT, dump, effective_catalogue, generate, norm, row_ref, video_id


def title_key(text):
    """Fold Latin accents without stripping meaningful Indic marks."""
    result = []
    latin = False
    for char in unicodedata.normalize("NFD", norm(text)):
        if not unicodedata.combining(char):
            latin = unicodedata.name(char, "").startswith("LATIN ")
            result.append(char)
        elif not latin:
            result.append(char)
    return unicodedata.normalize("NFC", "".join(result))


def listen(row):
    return listening_key(row) if row.get("url") else None


def scoped(row):
    return row["category"], norm(row["group"])


def language(row):
    return norm(row["language"])


def section(row):
    return norm(row["section"])


def form(row):
    return norm(row["form"])


def match_editions(old, new):
    """Match evidence in descending strength. Ties remain for review."""
    old_available = set(range(len(old)))
    new_available = set(range(len(new)))
    pairs = {}

    rules = (
        ("same group, section, title, language and link",
         lambda r: (*scoped(r), section(r), norm(r["title"]), language(r), listen(r))),
        ("same group, title, language and link",
         lambda r: (*scoped(r), norm(r["title"]), language(r), listen(r))),
        ("same group, section, title and language",
         lambda r: (*scoped(r), section(r), norm(r["title"]), language(r))),
        ("same group, title and language",
         lambda r: (*scoped(r), norm(r["title"]), language(r))),
        ("same group, accent-folded title, language and link",
         lambda r: (*scoped(r), title_key(r["title"]), language(r), listen(r))),
        ("same group, section, compatible title and link",
         lambda r: (*scoped(r), section(r), title_key(r["title"]), listen(r))),
        ("same group, section, language and listening link",
         lambda r: (*scoped(r), section(r), language(r), listen(r)) if listen(r) else None),
        ("same group, form, language and listening link",
         lambda r: (*scoped(r), form(r), language(r), listen(r)) if listen(r) else None),
        ("same category, title, language and link",
         lambda r: (r["category"], title_key(r["title"]), language(r), listen(r))),
        ("same category, title, section and link",
         lambda r: (r["category"], title_key(r["title"]), section(r), listen(r))),
        ("same language, title and fixed recording",
         lambda r: (language(r), title_key(r["title"]), video_id(r)) if video_id(r) else None),
    )

    for evidence, key in rules:
        old_index, new_index = defaultdict(list), defaultdict(list)
        for rows, available, index in ((old, old_available, old_index), (new, new_available, new_index)):
            for i in sorted(available):
                value = key(rows[i])
                if value is not None:
                    index[value].append(i)
        for value, old_indices in old_index.items():
            new_indices = new_index.get(value, ())
            if len(old_indices) != 1 or len(new_indices) != 1:
                continue
            a, b = old_indices[0], new_indices[0]
            previous, current = old[a], new[b]
            if (language(previous) != language(current)
                    and present(previous["language"]) and present(current["language"])):
                continue
            # A generic playlist/search link can be shared by multiple works.
            # When relying on the link to bridge different titles, also demand
            # title overlap or a fixed recording.
            if evidence in {"same group, section, language and listening link",
                            "same group, form, language and listening link"}:
                old_title, new_title = title_key(previous["title"]), title_key(current["title"])
                shorter, longer = sorted((old_title, new_title), key=len)
                if shorter not in longer and not video_id(current):
                    continue
            pairs[b] = a, evidence
            old_available.remove(a)
            new_available.remove(b)
    return pairs, old_available


def build_replacement(baseline, source, old, rows):
    pairs, unmatched = match_editions(old, rows)
    categories, groups, forms = {}, {}, {}
    legacy_categories = {cat["num"]: cat for cat in baseline["categories"]}
    group_names = defaultdict(set)
    for previous in old:
        group_names[scoped(previous)].add(previous["group"])
    for key, matches in group_names.items():
        if len(matches) == 1:
            group_names[key] = next(iter(matches))
        else:
            group_names[key] = None

    historical_ids = {r["cwid"] for r in old}
    ids, matched_ids = set(), []
    for i, row in enumerate(rows):
        num = row["category"]
        if num not in categories:
            official = source["categories"][str(num)]
            prior = legacy_categories.get(num)
            categories[num] = {
                "num": num, "title": prior["title"] if prior else official["title"],
                "color": prior["color"] if prior else official["color"], "groups": [],
                "works_stated": 0, "sections_stated": 0,
            }
        cat = categories[num]
        name = group_names.get(scoped(row)) or row["group"]
        gkey = (num, name)
        if gkey not in groups:
            groups[gkey] = {"name": name, "subtitle": "", "page": row["page"], "forms": []}
            cat["groups"].append(groups[gkey])
        group = groups[gkey]
        fkey = (*gkey, row["section"])
        if fkey not in forms:
            forms[fkey] = {"name": row["section"], "works": []}
            group["forms"].append(forms[fkey])
        rec = {key: row[key] for key in ("title", "url", "page", "language", "form", *METADATA)}
        rec["source_v15"] = source_reference(row) | {
            "group": row["group"], "section": row["section"],
        }
        if i in pairs:
            index, evidence = pairs[i]
            historical = old[index]
            rec["cwid"], rec["tier"] = historical["cwid"], historical["tier"]
            matched_ids.append({"historical_cwid": rec["cwid"], "old_location": historical["work_url"],
                                "source": row_ref(row), "evidence": evidence})
        else:
            ref = f'{SOURCE_SHA256}:{row["page"]}:{row["box"]}'
            rec["cwid"] = "HDL2-CWID-" + hashlib.sha256(ref.encode("utf-8")).hexdigest()[:20].upper()
            if rec["cwid"] in historical_ids:
                raise ValueError("new ID collides with a historical ID")
            rec["tier"] = ""
        if rec["cwid"] in ids:
            raise ValueError(f'duplicate ID: {rec["cwid"]}')
        ids.add(rec["cwid"])
        forms[fkey]["works"].append(rec)
        cat["works_stated"] += 1
    for cat in categories.values():
        cat["sections_stated"] = len(cat["groups"])
    # Website-issued front matter and the external library stay subject to
    # their existing authorization and separate publication review.
    raw = {k: baseline[k] for k in ("title", "subject", "author", "front", "library")}
    raw["pages"] = source["page_count"]
    raw["categories"] = list(categories.values())
    if len(ids) != len(rows) or sum(c["works_stated"] for c in categories.values()) != len(rows):
        raise ValueError("generated catalogue dropped source rows")
    if len(matched_ids) + len(unmatched) != len(old):
        raise ValueError("historical work matching does not balance")
    return raw, matched_ids, [old[i] for i in sorted(unmatched)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staging", required=True, type=Path)
    parser.add_argument("--annotation-audit", required=True, type=Path)
    parser.add_argument("--baseline", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    output = args.output.resolve()
    if output.is_relative_to(ROOT) or output.exists():
        parser.error("choose a fresh staging directory outside the checkout")
    if hashlib.sha256((args.baseline / "data/collection.json").read_bytes()).hexdigest() != BASELINE_SHA256:
        parser.error("select the verified historical baseline, not the appended candidate")
    source, rows = source_catalogue(args.staging, args.annotation_audit)
    baseline, old = effective_catalogue(args.baseline)
    historical = routes(baseline, old)
    replacement, matched, unmatched = build_replacement(baseline, source, old, rows)
    output.mkdir(parents=True)
    candidate = output / "collection.json"
    dump(candidate, replacement)
    generate.DATA_FILE, generate._data = candidate, None
    built = generate.load()
    by_id = {}
    section_urls = set()
    for cat in built["categories"]:
        for group in cat["merged"]:
            for part in group["parts"]:
                for form_obj, anchor in zip(part["forms"], generate.section_anchors(part)):
                    section_urls.add(part["url"] + "#" + anchor)
                    for work in form_obj["works"]:
                        by_id[work["cwid"]] = part["url"] + "#work-" + work["cwid"]
    for row in matched:
        row["v15_location"] = by_id[row["historical_cwid"]]
    if len(by_id) != len(rows):
        raise ValueError("website generator did not retain all PDF rows")
    summary = {
        "mode": "source-complete replacement, local review only",
        "pdf_sha256": SOURCE_SHA256,
        "source_rows": len(rows), "work_count": len(by_id),
        "category_count": len(built["categories"]),
        "candidate_sha256": hashlib.sha256(candidate.read_bytes()).hexdigest(),
        "old_rows_appended": 0, "pdf_rows_omitted": 0,
        "historical_ids_matched": len(matched), "historical_ids_unresolved": len(unmatched),
        "historical_work_locations_unchanged": sum(row["old_location"] == row["v15_location"] for row in matched),
        "historical_work_locations_moved": sum(row["old_location"] != row["v15_location"] for row in matched),
        "historical_section_targets_present": len(historical["sections"] & section_urls),
        "historical_section_targets_missing": len(historical["sections"] - section_urls),
        "mapping_evidence": Counter(row["evidence"] for row in matched),
        "source_counts_by_category": {c["num"]: c["works_stated"] for c in built["categories"]},
    }
    dump(output / "replacement-summary.json", summary)
    dump(output / "historical-id-mapping.json", matched)
    dump(output / "historical-id-unresolved.json", unmatched)
    dump(output / "historical-sections-missing.json", sorted(historical["sections"] - section_urls))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
