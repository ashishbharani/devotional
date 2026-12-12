"""Import the complete Devīmāhātmya excerpt of the pinned GRETIL Mārkaṇḍeyapurāṇa."""
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

OUT = Path(__file__).resolve().parents[1] / "data" / "reader-additions"
SLUG = "devi-mahatmya"
SOURCE = "https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_mArkaNDeyapurANa1-93.xml"
PIN = "7f2db461e724c675317130c653258a4b277e647e938b946b40687decd535111e"
LICENSE = "CC BY-NC-SA 4.0"
LICENSE_URL = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
CREDIT = "Sansknet Project (contribution), Reinhold Grünendahl and Maximilian Mehner (normalization and encoding), GRETIL / University of Göttingen"
COUNTS = [78, 70, 44, 38, 79, 20, 26, 61, 39, 27, 51, 38, 17]
NUMBER = re.compile(r"MarkP_(\d+)\s*\.\s*(\d+)")
TAIL = re.compile(r"\s+MarkP_(\d+)\s*\.\s*(\d+)\s+//\Z")

def squish(s):
    return " ".join(s.split())

def text(node):
    return squish("".join(node.itertext()))

def tag(node):
    return node.tag.rsplit("}", 1)[-1]

def parse(raw):
    if sha256(raw).hexdigest() != PIN:
        raise ValueError("Use the exact reviewed GRETIL source")
    root = ET.fromstring(raw)
    assert [r.get("target") for r in root.findall(".//{*}licence")] == [LICENSE_URL]
    selected = []
    for div in root.findall(".//{*}body/{*}div"):
        ids = NUMBER.findall(text(div))
        if ids and 81 <= int(ids[0][0]) <= 93:
            selected.append((int(ids[0][0]), div))
    assert [n for n, _ in selected] == list(range(81, 94))
    chapters = []
    non_numbered = 0
    for source_no, div in selected:
        ordinal = source_no - 80
        parts = list(div)
        opening = text(parts[0])
        closing = text(parts[-1])
        assert tag(parts[0]) == tag(parts[-1]) == "p"
        assert opening.rstrip("/ ").endswith(str(source_no)) and closing.startswith("iti ")
        chapter = {"number": ordinal, "title": f"Chapter {ordinal} (source {source_no})",
                   "openingNote": opening, "closingNote": closing, "passages": []}
        pending = []
        ordered_source_lines = [opening]
        for node in parts[1:-1]:
            one = text(node)
            end = TAIL.search(one)
            if not end:
                assert tag(node) == "p" and one and not NUMBER.search(one)
                pending.append(one)
                ordered_source_lines.append(one)
                non_numbered += 1
                continue
            chapter_no, pos = map(int, end.groups())
            assert chapter_no == source_no and pos == len(chapter["passages"])+1
            if tag(node) == "l":
                assert (source_no, pos) == (92, 19)
                lines = [one]
            else:
                assert tag(node) == "lg" or (tag(node) == "p" and (source_no, pos) == (82, 65))
                assert all(tag(piece) == "l" for piece in node)
                lines = [line for line in [squish(node.text or ""), *[text(piece) for piece in node]] if line]
                assert squish(" ".join(lines)) == one
            lines[-1], removed = TAIL.subn("", lines[-1])
            assert removed == 1 and all(lines)
            ordered_source_lines.append(one[:end.start()])
            chapter["passages"].append({"id": f"devi-mahatmya-{ordinal}-{pos}",
                "label": f"Sanskrit passage {ordinal}.{pos}", "text": "\n".join(pending+lines)})
            pending = []
        if pending:
            assert source_no == 90 and len(pending) == 1 and pending[0].startswith("jajvaluścāgnayaḥ")
            chapter["passages"][-1]["text"] += "\n"+pending[0]

        assert len(chapter["passages"]) == COUNTS[ordinal-1]
        rendered = [opening, *[row["text"] for row in chapter["passages"]], closing]
        # Verify that even unnumbered material is retained in source order.
        assert squish(" ".join(rendered)) == squish(" ".join(ordered_source_lines+[closing]))
        chapters.append(chapter)
    assert non_numbered == 63, non_numbered
    assert sum(len(c["passages"]) for c in chapters) == 588
    return {"schema": 1, "id": SLUG, "title": "Devi Mahatmya", "language": "sa-Latn",
            "license": f"{LICENSE}; {CREDIT}", "chapters": chapters}

def encode(value):
    return (json.dumps(value, ensure_ascii=False, indent=2)+"\n").encode()

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: import_devi_mahatmya.py PINNED_GRETIL_SOURCE.xml")
    data = encode(parse(Path(sys.argv[1]).read_bytes()))
    manifest = OUT / "edition-sources.json"
    record = json.loads(manifest.read_bytes())
    record["checkedOn"] = "2026-12-13"
    record["editions"][SLUG] = {
        "languageLabel": "Original Sanskrit in Roman script (IAST)", "credit": CREDIT,
        "sourceUrl": SOURCE, "sourceSha256": PIN, "license": LICENSE, "licenseUrl": LICENSE_URL,
        "note": "All thirteen chapters of the Devīmāhātmya in this Mārkaṇḍeyapurāṇa witness (source chapters 81–93). This witness has 588 numbered units; its divisions are not a count of the traditional 700 recitation units. Source speakers, unnumbered text and colophons retained. Reading labels and presentation adapted. No ancillary ritual texts, translation or commentary.",
        "download": SLUG+".json", "sha256": sha256(data).hexdigest(),
    }
    (OUT / (SLUG+".json")).write_bytes(data)
    manifest.write_bytes(encode(record))
    print("All 13 chapters and 588 numbered units preserved", sha256(data).hexdigest())
