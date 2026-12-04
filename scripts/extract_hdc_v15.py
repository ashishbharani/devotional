"""Extract the v15 catalogue into a local, resumable staging directory."""
from __future__ import annotations

import argparse
from bisect import bisect_right
from collections import Counter
from dataclasses import dataclass
from hashlib import file_digest
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

import pymupdf


ROOT = Path(__file__).resolve().parents[1]
VERSION = 2
FLAGS = pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES
CATEGORY = re.compile(r"CATEGORY\s+(\d+)\s*-\s*(.+)")
SECTION = re.compile(r"SECTION\s*-\s*(.+)")
CONTINUED = re.compile(r"\s*[-–—]\s*CONTINUED$", re.I)
STATS = re.compile(r"([\d,]+) works\s*\|\s*([\d,]+) sections")
ROW_NUMBER = re.compile(r"[1-9][0-9]*(?:\.\s*[0-9]+|[A-Za-z])?")
HEADERS = ("#", "Works", "Language", "Form", "Preferred Singer / Recitation",
           "Traditional Purposes", "Best Time", "Jyotisha", "Horoscope Affliction")
HEADER_VARIANTS = {"Language": {"Languages"},
                   "Preferred Singer / Recitation": {"referred Singer / Recitation"}}
FIELDS = ("number", "title", "language", "form", "singer", "purposes",
          "best_time", "jyotisha", "affliction")
# v15 paints Form over the former Form/Tier footprint. Coordinates use
# the actual combined cell, not the historical divider under the overlay.
GRIDS = {
    (75.5, 244.5): (21.5, 75.5, 244.5, 298.5, 389.5, 510.5, 630.5, 694.5, 750.5, 819.5),
    (43.0, 230.0): (22.0, 43.0, 230.0, 289.0, 371.0, 492.0, 596.0, 654.0, 720.0, 820.0),
}


@dataclass(frozen=True)
class Line:
    text: str
    x0: float
    y0: float
    x1: float
    y1: float
    bold: bool
    color: int

    @property
    def x(self):
        return (self.x0 + self.x1) / 2

    @property
    def y(self):
        return (self.y0 + self.y1) / 2


def page_lines(page):
    found = {}
    for block in page.get_text("dict", flags=FLAGS)["blocks"]:
        for line in block.get("lines", ()):
            spans = line["spans"]
            value = " ".join("".join(s["text"] for s in spans).split())
            if value:
                box = tuple(round(v, 2) for v in line["bbox"])
                found[(value, box)] = Line(value, *box, all(s["flags"] & 16 for s in spans), spans[0]["color"])
    return list(found.values())


def distinct_lines(lines):
    """Discard duplicate paint layers at the same position, keeping line breaks."""
    clean = []
    for line in sorted(lines, key=lambda item: (item.y, item.x0)):
        if not any(old.text == line.text and abs(old.y - line.y) < 4
                   and abs(old.x - line.x) < 3 for old in clean):
            clean.append(line)
    return clean


def cell_text(lines):
    return " ".join(line.text for line in distinct_lines(lines))


def top_labels(lines, pattern, lower, upper):
    return {match.groups() for line in lines if lower <= line.y <= upper
            and (match := pattern.fullmatch(line.text))}


def extract_catalogue(page, lines, categories, sections):
    labels = top_labels(lines, CATEGORY, 24, 63)
    if len(labels) != 1:
        raise ValueError(f"ambiguous category banner: {sorted(labels)}")
    number, category = next(iter(labels))
    number = int(number)
    if number not in categories or category != categories[number]["title"]:
        raise ValueError(f"unrecognized category: {number} {category}")
    groups = {label[0] for label in top_labels(lines, SECTION, 67, 97)}
    raised = [line for line in lines if line.color == 0x983D1C]
    replacement_groups = {label[0] for label in top_labels(raised, SECTION, 97, 106)}
    if replacement_groups:
        groups = replacement_groups
    if not groups and any(line.text == "SECTION -" and 67 < line.y < 97 for line in lines):
        groups = {line.text for line in lines if line.bold and line.color == 0x692916
                  and 75 < line.y < 95}
    # The category sub-index links to the first page of each named section.
    # Prefer that navigation evidence when overpainted banners disagree.
    target_group = sections.get(page.number + 1)
    if target_group in groups:
        groups = {target_group}
    if len(groups) != 1:
        raise ValueError(f"ambiguous section banner: {sorted(groups)}")
    group = next(iter(groups))

    links = {}
    for link in page.get_links():
        url = link.get("uri")
        if not url:
            continue
        box = tuple(round(v, 2) for v in link["from"])
        links.setdefault(box, set()).add(url)
    if not links:
        raise ValueError("table page has no URI annotations")
    grids = {(box[0], box[2]) for box in links}
    if len(grids) != 1 or next(iter(grids)) not in GRIDS:
        raise ValueError(f"unrecognized Works cell coordinates: {sorted(grids)}")
    key = next(iter(grids))
    grid = GRIDS[key]
    headers = sorted({line.y for line in lines if line.text == "#" and (line.bold or line.color == 0x4F332B)
                      and grid[0] < line.x < grid[1] and 115 < line.y < 540})
    if not headers:
        raise ValueError("no table header found")
    for name, left, right in zip(HEADERS, grid, grid[1:]):
        labels = {name} | HEADER_VARIANTS.get(name, set())
        # On some repainted headers the label is up to 10 points outside
        # the original grid. The tolerance applies only to header recognition.
        if not any(line.text in labels and (line.bold or line.color == 0x4F332B) and left - 12 < line.x < right + 12
                   and any(abs(line.y - y) < 13 for y in headers) for line in lines):
            raise ValueError(f"missing visible table header: {name}")

    row_boxes = sorted(links, key=lambda box: (box[1], box[3]))
    if any(second[1] < first[3] - .05 for first, second in zip(row_boxes, row_boxes[1:])):
        raise ValueError("overlapping Works annotations")
    starts = [box[1] for box in row_boxes]
    cells = [[[] for _ in FIELDS] for _ in row_boxes]
    stray_numbers = []
    for line in lines:
        col = bisect_right(grid, line.x) - 1
        idx = bisect_right(starts, line.y) - 1
        if 0 <= col < len(FIELDS) and idx >= 0 and line.y < row_boxes[idx][3]:
            cells[idx][col].append(line)
        elif col == 0 and headers[0] < line.y < 541 and ROW_NUMBER.fullmatch(line.text):
            stray_numbers.append(line.text)

    result = {"category": number, "group": group, "grid": list(key), "rows": [], "rejected": []}
    if stray_numbers:
        result["rejected"].append({"reason": "numbered row without a Works annotation", "number": sorted(set(stray_numbers))})
    last_box = None
    form = None
    ambiguous_forms = set()
    for box, row in zip(row_boxes, cells):
        if last_box is None or box[1] - last_box[3] > 4:
            header = max((y for y in headers if y < box[1]), default=0)
            forms = [line for line in lines if (line.bold or line.color == 0x52291A) and abs(line.x - page.rect.width/2) < 30
                     and 5 < header - line.y < 35 and line.y > 98 and line.text not in HEADERS]
            if forms:
                nearest = max(line.y for line in forms)
                names = {CONTINUED.sub("", line.text).strip() for line in forms if nearest - line.y < 6}
                form = next(iter(names)) if len(names) == 1 else None
                ambiguous_forms = names if not form else set()
            else:
                form = None
                ambiguous_forms = set()
        last_box = box
        urls = links[box]
        work = dict(zip(FIELDS, map(cell_text, row)))
        number_overlay = [line for line in row[0] if line.color in {0x2E1F17, 0x42403B}]
        if number_overlay:
            work["number"] = cell_text(number_overlay)
        # Historical overpaint in the merged Form cell is normally obscured.
        # The v15 replacement uses the darker, distinct text color.
        overlay = [line for line in row[3] if line.color == 0x2D2925 and not line.bold]
        if overlay:
            work["form"] = cell_text(overlay)
        resolved_form = form
        if ambiguous_forms:
            first_label = work["form"].split(" / ", 1)[0].casefold()
            options = {name for name in ambiguous_forms if name.casefold() == first_label}
            if len(options) == 1:
                resolved_form = next(iter(options))
        reason = None
        if len(urls) != 1 or any(urlsplit(url).scheme not in ("http", "https") or not urlsplit(url).hostname for url in urls):
            reason = "ambiguous or unsupported listening URI"
        elif not ROW_NUMBER.fullmatch(work["number"]):
            reason = "missing or overlapping row number"
        elif not work["title"] or "\ufffd" in "".join(work.values()) or not resolved_form or not work["form"]:
            reason = "missing heading, title or form, or invalid text encoding"
        item = {"box": box, "section": resolved_form, **work, "urls": sorted(urls)}
        if reason:
            result["rejected"].append({"reason": reason, **item})
        else:
            item["url"] = item.pop("urls")[0]
            result["rows"].append(item)
    return result


def inspect_prefix(doc):
    categories = {}
    section_pages = {}
    library = []
    start = None
    for page in doc:
        lines = page_lines(page)
        pn = page.number + 1
        if top_labels(lines, CATEGORY, 24, 63) and any(line.text == "Works" for line in lines):
            start = pn
            break
        if any(line.text == "INTEGRATED MASTER INDEX" for line in lines):
            stats = [line for line in lines if STATS.fullmatch(line.text) and line.x > 680]
            for number in [line for line in lines if 56 < line.x0 < 63 and line.text.isdecimal()]:
                labels = [line for line in lines if 87 < line.x0 < 91 and abs(line.y - number.y) < 6]
                counts = [line.text for line in stats if abs(line.y - number.y) < 11]
                if len(labels) != 1 or not counts or int(number.text) in categories:
                    raise ValueError(f"invalid master index entry on page {pn}: {number.text}")
                value = STATS.fullmatch(counts[-1])
                categories[int(number.text)] = {
                    "title": labels[0].text, "page": pn, "color": f"#{labels[0].color:06x}",
                    "index_text": list(dict.fromkeys(counts)),
                    "works": int(value[1].replace(",", "")), "sections": int(value[2].replace(",", "")),
                }
        if any("SUB-INDEX" in line.text and line.text.startswith("CATEGORY") for line in lines):
            for link in page.get_links():
                box = link["from"]
                if link["kind"] != pymupdf.LINK_GOTO or not 95 < box.y0 < 510:
                    continue
                label = cell_text(line for line in lines if box.x0 < line.x < box.x1
                                  and box.y0 < line.y < box.y1 and not line.text.startswith("PAGE "))
                if label:
                    section_pages[link["page"] + 1] = label
        if any(line.text == "HINDU SCRIPTURES & BOOKS LIBRARY" and line.y < 55 for line in lines):
            for center in (130, 325, 520, 715):
                for offset in (0, 235):
                    title = cell_text(line for line in lines if abs(line.x - center) < 34
                                      and 182 + offset < line.y < 215 + offset)
                    links = []
                    for link in page.get_links():
                        box = link["from"]
                        if link.get("uri") and abs((box.x0 + box.x1)/2 - center) < 43 and 214 + offset < box.y0 < 260 + offset:
                            label = cell_text(line for line in lines if box.x0 < line.x < box.x1
                                              and box.y0 < line.y < box.y1)
                            links.append({"label": label, "url": link["uri"]})
                    if title or links:
                        library.append({"page": pn, "title": title, "links": links})
    if not start or sorted(categories) != list(range(1, 44)):
        raise ValueError("v15 catalogue and all 43 master index entries were not found")
    return start, categories, section_pages, library


def write_json(path, data):
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temp.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True, help="Staging directory outside the repository")
    parser.add_argument("--batch-size", type=int, default=250)
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--retry-rejected", action="store_true", help="Recheck only pages with issues in an existing checkpoint")
    parser.add_argument("--dry-run", action="store_true", help="Inspect document, index and library without writing")
    args = parser.parse_args()
    output = args.output.resolve()
    if args.retry_rejected and not args.resume:
        parser.error("--retry-rejected needs --resume")
    if output.is_relative_to(ROOT) or args.batch_size < 1:
        parser.error("use a staging directory outside the repository and a positive batch size")
    with args.input.open("rb") as source:
        digest = file_digest(source, "sha256").hexdigest()
    with pymupdf.open(args.input) as doc:
        if doc.is_repaired or doc.needs_pass:
            parser.error("PDF required repair or is encrypted")
        start, categories, sections, library = inspect_prefix(doc)
        meta = {"version": VERSION, "sha256": digest, "page_count": len(doc),
                "metadata": doc.metadata, "catalogue_start": start, "categories": categories,
                "library_cards": len(library), "section_index_targets": len(sections)}
        print(json.dumps({k: v for k, v in meta.items() if k != "categories"}), flush=True)
        if args.dry_run:
            return
        output.mkdir(parents=True, exist_ok=True)
        manifest = output / "source.json"
        if manifest.exists():
            previous = json.loads(manifest.read_text(encoding="utf-8"))
            if not args.resume or (previous["sha256"], previous["version"], previous["batch_size"]) != (digest, VERSION, args.batch_size):
                parser.error("checkpoint exists. Resume with the same source, version and batch size, or use a new directory")
        meta["batch_size"] = args.batch_size
        write_json(manifest, meta)
        write_json(output / "library.json", library)
        counts = Counter()
        rejects = Counter()
        for first in range(start, len(doc) + 1, args.batch_size):
            last = min(first + args.batch_size - 1, len(doc))
            batch = output / f"pages-{first:05d}-{last:05d}.json"
            cached = {}
            if args.resume and batch.exists():
                pages = json.loads(batch.read_text(encoding="utf-8"))
                if [p["page"] for p in pages] != list(range(first, last + 1)):
                    raise ValueError(f"invalid page checkpoint: {batch}")
                cached = {p["page"]: p for p in pages if not args.retry_rejected or not p["rejected"]}
            if len(cached) != last - first + 1:
                pages = []
                for pn in range(first, last + 1):
                    if pn in cached:
                        pages.append(cached[pn])
                        continue
                    page = doc[pn - 1]
                    try:
                        item = extract_catalogue(page, page_lines(page), categories, sections)
                    except ValueError as error:
                        count = len({tuple(link["from"]) for link in page.get_links() if link.get("uri")})
                        item = {"rows": [], "rejected": [{"reason": str(error), "annotated_cells": count}]}
                    pages.append({"page": pn, **item})
                write_json(batch, pages)
            for page in pages:
                if page["rows"]:
                    counts[page["category"]] += len(page["rows"])
                for rejected in page["rejected"]:
                    rejects[rejected["reason"]] += 1
            print(f"Pages {first}–{last}: cumulative {sum(counts.values())} rows, {sum(rejects.values())} issues", flush=True)
        write_json(output / "extraction-summary.json", {
            "accepted": sum(counts.values()), "rejected": sum(rejects.values()), "issues": rejects,
            "categories": {k: {"extracted": counts[k], "index": v["works"],
                               "difference": counts[k] - v["works"]} for k, v in categories.items()},
        })


if __name__ == "__main__":
    main()
