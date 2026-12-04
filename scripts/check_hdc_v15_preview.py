"""Verify the generated local v15 preview against the production baseline."""
from __future__ import annotations

import argparse
from collections import defaultdict
import json
from pathlib import Path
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


def verify(preview, audit, baseline_site):
    manifest = read(preview / "preview-summary.json")
    if manifest["strict_build"] != "passed":
        raise ValueError("run the preview's strict build before testing HTML")
    # Normalize parent traversals before reading the longest generated routes
    # on Windows, so the path passed to the filesystem stays under its limit.
    site = preview.resolve() / "site"
    old_routes = read(audit / "route-baseline.json")
    additions = read(preview / "category-43-included.json")
    old = compact_rows(read(baseline_site / "assets/works-index.json"))
    compact = read(site / "assets/works-index.json")
    new = compact_rows(compact)
    universal = read(site / "assets/universal-search.json")
    assert len(new) == len(old) + len(additions) == manifest["works"]
    assert universal["coverage"]["categories"] == manifest["categories"]
    assert universal["coverage"]["works"] == len(new)
    assert new.keys() - old.keys() == {r["cwid"] for r in additions}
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
    for cwid in new.keys() - old.keys():
        title, url, link, tier, _, _ = new[cwid]
        assert title and url and not tier and link.startswith("categories/43-")
        page, _ = link.split("#", 1)
        page_targets[page].add("work-" + cwid)

    for page in old_routes["categories"]:
        assert (site / page / "index.html").is_file(), page
    for page, anchors in page_targets.items():
        rendered = (site / page / "index.html").read_text(encoding="utf-8")
        missing = anchors - set(re.findall(r'\bid="([^"]+)"', rendered))
        assert not missing, (page, sorted(missing)[:10])

    master = (site / "master-index/index.html").read_text(encoding="utf-8")
    assert f'{manifest["categories"]} categories' in master
    assert "astra, shastra &amp; divyastra" in master.casefold()
    status = {"historical_index_entries_verified": len(old),
              "historical_category_routes_verified": len(old_routes["categories"]),
              "historical_section_anchors_verified": len(old_routes["section_urls"]),
              "total_html_locations_checked": len(page_targets),
              "new_category_entries_verified": len(additions)}
    dump(preview / "built-site-checks.json", status)
    print(json.dumps(status, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview", required=True, type=Path)
    parser.add_argument("--audit", required=True, type=Path)
    parser.add_argument("--baseline-site", required=True, type=Path)
    args = parser.parse_args()
    verify(args.preview, args.audit, args.baseline_site)


if __name__ == "__main__":
    main()
