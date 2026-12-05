"""Audit every legacy work and section anchor against the built release."""
from __future__ import annotations

import json
from pathlib import Path
import re
import sys


site = Path(sys.argv[1] if len(sys.argv) > 1 else "site").resolve()
edition = json.loads(Path("data/hdc-v15-edition.json").read_text(encoding="utf-8"))
legacy = json.loads(Path("data/hdc-v15-legacy.json").read_text(encoding="utf-8"))
works = json.loads((site / "assets/works-index.json").read_text(encoding="utf-8"))["works"]
active_ids = {work[6] for work in works}
assert len(works) == len(active_ids) == edition["source_rows"]
archives = {}
for shard in (site / "assets/legacy-work-refs").glob("*.json"):
    data = json.loads(shard.read_text(encoding="utf-8"))
    assert not archives.keys() & data.keys(), shard
    assert all(key[10].lower() == shard.stem for key in data), shard
    archives.update(data)

seen = set()
section_count = 0
for page, source in legacy["pages"].items():
    target = site / page / "index.html"
    if sys.platform == "win32" and len(str(target)) >= 248:
        target = Path("\\\\?\\" + str(target))
    html = target.read_text(encoding="utf-8")
    ids = re.findall(r'(?<![-\w])id="([^"]+)"', html)
    found = set(ids)
    missing = set()
    for anchor, _, rows in source["sections"]:
        section_count += 1
        if anchor not in found:
            missing.add(anchor)
        for key, title, _ in rows:
            assert key not in seen, key
            seen.add(key)
            work_anchor = "work-" + key
            if work_anchor not in found:
                missing.add(work_anchor)
            if key not in active_ids:
                assert archives.get(key) == [title, page + "#" + work_anchor], key
    assert not missing, (page, sorted(missing))
assert len(seen) == edition["historical_work_ids_preserved"]
assert set(archives) == seen - active_ids
assert len(archives) == edition["historical_ids_archived"]
assert len(seen & active_ids) == edition["historical_ids_matched"]
print(f"PASS {len(seen):,} historical work IDs and {section_count:,} historical section anchors on "
      f"{len(legacy['pages']):,} pages, including {len(archives):,} previous-edition routine references")
