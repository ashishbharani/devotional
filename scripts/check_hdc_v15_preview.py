"""Verify a rendered v15 catalogue against the production baseline."""
from __future__ import annotations

import argparse
from collections import defaultdict
import json
from pathlib import Path
import os
import re
from urllib.parse import quote_plus

from reconcile_hdc_v15 import dump, generate


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def compact_rows(index):
    result = {}
    for row in index["works"]:
        if row[6] in result:
            raise ValueError(f"duplicate work ID in generated index: {row[6]}")
        url = generate.YT + quote_plus(row[0]) if row[1] == 0 else row[1]
        result[row[6]] = (row[0], url, index["places"][row[5]][0], row[4],
                          index["langs"][row[2]], index["forms"][row[3]])
    return result


def verify(site, expected_works, expected_categories, added_ids, output, audit, baseline_site):
    site = site.resolve()
    old_routes = read(audit / "route-baseline.json")
    old = compact_rows(read(baseline_site / "assets/works-index.json"))
    compact = read(site / "assets/works-index.json")
    new = compact_rows(compact)
    universal = read(site / "assets/universal-search.json")
    assert len(new) == len(old) + len(added_ids) == expected_works
    assert universal["coverage"]["categories"] == expected_categories
    assert universal["coverage"]["works"] == len(new)
    assert new.keys() - old.keys() == added_ids
    for cwid, row in old.items():
        assert new.get(cwid) == row, f"historical title, link, location or Tier changed: {cwid}"

    page_targets = defaultdict(set)
    for cwid, link in old_routes["work_locations"].items():
        assert cwid in old
        page, anchor = link.split("#", 1)
        page_targets[page].add(anchor)
    assert len(old_routes["work_locations"]) == len(old)
    for link in old_routes["section_urls"]:
        page, anchor = link.split("#", 1)
        page_targets[page].add(anchor)
    for cwid in added_ids:
        title, url, link, tier, _, _ = new[cwid]
        assert title and url and not tier and link.startswith("categories/")
        page, _ = link.split("#", 1)
        page_targets[page].add("work-" + cwid)

    for page in old_routes["categories"]:
        assert (site / page / "index.html").is_file(), page
    for page, anchors in page_targets.items():
        target = site / page / "index.html"
        if os.name == "nt" and len(str(target)) >= 248:
            target = Path("\\\\?\\" + str(target))
        rendered = target.read_text(encoding="utf-8")
        missing = anchors - set(re.findall(r'\bid="([^"]+)"', rendered))
        assert not missing, (page, sorted(missing)[:10])

    master = (site / "master-index/index.html").read_text(encoding="utf-8")
    assert f"{expected_categories} categories" in master
    assert "astra, shastra &amp; divyastra" in master.casefold()
    status = {"historical_index_entries_verified": len(old),
              "historical_category_routes_verified": len(old_routes["categories"]),
              "historical_section_anchors_verified": len(old_routes["section_urls"]),
              "total_html_locations_checked": len(page_targets),
              "new_entries_verified": len(added_ids)}
    dump(output / "built-site-checks.json", status)
    print(json.dumps(status, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    kind = parser.add_mutually_exclusive_group(required=True)
    kind.add_argument("--preview", type=Path)
    kind.add_argument("--edition", type=Path, help="all-category generation audit directory")
    parser.add_argument("--site", type=Path, default=Path("site"), help="strict-built site for --edition")
    parser.add_argument("--audit", required=True, type=Path)
    parser.add_argument("--baseline-site", required=True, type=Path)
    args = parser.parse_args()
    if args.preview:
        manifest = read(args.preview / "preview-summary.json")
        if manifest["strict_build"] != "passed":
            parser.error("run the preview's strict build before testing HTML")
        added = {r["cwid"] for r in read(args.preview / "category-43-included.json")}
        verify(args.preview / "site", manifest["works"], manifest["categories"], added,
               args.preview, args.audit, args.baseline_site)
    else:
        manifest = read(args.edition / "edition-summary.json")
        added = set(read(args.edition / "additions.json"))
        verify(args.site, manifest["work_count"], manifest["category_count"], added,
               args.edition, args.audit, args.baseline_site)


if __name__ == "__main__":
    main()
