"""Count v15 catalogue Works annotations independently of extracted text cells."""
from __future__ import annotations

import argparse
from collections import Counter
from hashlib import file_digest
import json
from pathlib import Path

import pymupdf

from extract_hdc_v15 import GRIDS, ROOT, write_json


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--staging", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(ROOT):
        parser.error("write the annotation audit outside the repository")
    meta = json.loads((args.staging / "source.json").read_text(encoding="utf-8"))
    with args.input.open("rb") as source:
        if file_digest(source, "sha256").hexdigest() != meta["sha256"]:
            parser.error("the PDF does not match the staging checkpoint")
    page_numbers = []
    starts = {}
    for file in sorted(args.staging.glob("pages-*.json")):
        for page in json.loads(file.read_text(encoding="utf-8")):
            page_numbers.append(page["page"])
            if page.get("category"):
                starts.setdefault(page["category"], page["page"])
    expected = list(range(meta["catalogue_start"], meta["page_count"] + 1))
    if page_numbers != expected or set(starts) != {int(key) for key in meta["categories"]}:
        parser.error("the staging checkpoint must cover every catalogue page and category")
    if list(starts.values()) != sorted(starts.values()) or min(starts.values()) != expected[0]:
        parser.error("could not establish the start of each category")
    categories = {start: category for category, start in starts.items()}
    counts, unexpected = Counter(), []
    total_links = 0
    with pymupdf.open(args.input) as doc:
        for number in expected:
            if number in categories:
                category = categories[number]
            links = [link for link in doc[number - 1].get_links() if link.get("uri")]
            total_links += len(links)
            boxes = {tuple(round(value, 2) for value in link["from"]) for link in links}
            other = sorted(box for box in boxes if (box[0], box[2]) not in GRIDS)
            if other:
                unexpected.append({"page": number, "rectangles": other})
            counts[category] += len(boxes) - len(other)
    report = {
        "pdf_sha256": meta["sha256"], "raw_uri_annotations": total_links,
        "distinct_recognized_row_rectangles": sum(counts.values()), "unexpected": unexpected,
        "by_category": {
            category: {"rectangles": count, "index": meta["categories"][str(category)]["works"],
                       "difference": count - meta["categories"][str(category)]["works"],
                       "first_page": starts[category]}
            for category, count in counts.items()
        },
    }
    write_json(args.output, report)
    print(f"{report['distinct_recognized_row_rectangles']:,} distinct recognized Works link rectangles")


if __name__ == "__main__":
    main()
