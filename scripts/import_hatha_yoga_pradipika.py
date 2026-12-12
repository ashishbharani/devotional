"""Import the complete pinned GRETIL Sanskrit Haṭhayogapradīpikā witness."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import re
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/reader-additions"
SLUG = "hatha-yoga-pradipika"
TITLE = "Hatha Yoga Pradipika"
URL = "https://gretil.sub.uni-goettingen.de/gretil/corpustei/sa_svAtmArAma-haThayogapradIpikA.xml"
PIN = "5f5b9701d980c2c105918c1c4249b466421cd5e923176faad5e38aa02323324d"
CREDIT = "Göttingen Register of Electronic Texts in Indian Languages (GRETIL), SUB Göttingen; data entry not named"
LICENSE = "CC BY-NC-SA 4.0"
LICENSE_URL = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
NUMBER = re.compile(r"\s+HYP_(\d)\.(\d+)\s+//\Z")
OPEN = ("haṭha-yoga-pradīpikā (1) prathamopadeśaḥ", "(2) dvitīyopadeśaḥ", "tṛtīyopadeśaḥ", "(4) caturthopadeśaḥ")
CLOSE = ("iti haṭha-pradīpikāyāṃ prathamopadeśaḥ /", "iti haṭha-pradīpikāyāṃ dvitīyopadeśaḥ /", "iti haṭha-pradīpikāyāṃ tṛtīyopadeśaḥ /", "iti haṭha-yoga-pradīpikāyāṃ samādhi-lakṣaṇaṃ nāma caturthopadeśaḥ /")

def norm(s):
    return " ".join(s.split())

def text(node):
    return norm("".join(node.itertext()))

def parse(raw):
    assert sha256(raw).hexdigest() == PIN, "Unreviewed TEI source"
    root = ET.fromstring(raw)
    assert [x.attrib.get("target") for x in root.findall(".//{*}licence")] == [LICENSE_URL]
    chapters, chapter, headings, half = [], None, [], None
    shapes = Counter()
    for el in root.find(".//{*}body"):
        tag = el.tag.rsplit("}", 1)[-1]
        value = text(el)
        if tag == "p" and value in OPEN:
            assert chapter is None and not headings and half is None
            num = len(chapters) + 1
            assert value == OPEN[num - 1]
            chapter = {"number": num, "title": f"Upadeśa {num}", "openingNote": value, "passages": []}
            chapters.append(chapter)
            continue
        assert chapter is not None
        if tag == "p" and value in CLOSE:
            assert not headings and half is None
            assert value == CLOSE[chapter["number"] - 1]
            chapter["closingNote"] = value
            chapter = None
            continue
        if tag == "p" and value in {"atha yama-niyamāḥ", "atha āsanam"}:
            headings.append(value)
            continue
        if tag == "p" and value == "iti nādānusandhānam":
            chapter["passages"][-1]["text"] += "\n" + value
            continue
        if tag == "l" and value.endswith(" // HYP_2."):
            assert chapter["number"] == 2 and half is None and len(chapter["passages"]) == 1
            half = value.removesuffix(" HYP_2.")
            continue
        m = NUMBER.search(value)
        assert m is not None, (tag, value)
        num, pos = map(int, m.groups())
        assert num == chapter["number"] and pos == len(chapter["passages"]) + 1, (num, pos)
        if tag == "p":
            groups = el.findall("{*}lg")
            assert len(groups) == 1 and norm(el.text or "").startswith("atha ")
            lines = [norm(el.text or ""), *(text(line) for line in groups[0].findall("{*}l"))]
        elif tag == "lg":
            lines = [text(line) for line in el.findall("{*}l")]
        else:
            assert tag == "l" and (num, pos) in {(1, 63), (2, 2)}
            lines = [value]
        assert lines and norm(" ".join(lines)) == value
        lines[-1], n_removed = NUMBER.subn("", lines[-1])
        assert n_removed == 1 and all(lines)
        if half is not None:
            assert (num, pos) == (2, 2)
            lines.insert(0, half)
            half = None
        verse = "\n".join(headings + lines)
        assert not re.search(r"\bHYP_", verse)
        chapter["passages"].append({"id": f"hatha-yoga-{num}-{pos}", "label": f"Sanskrit verse {num}.{pos}", "text": verse})
        shapes[tag] += 1
        headings = []
    assert chapter is None and not headings and half is None
    assert shapes == Counter({"lg": 385, "p": 5, "l": 2})
    assert [len(ch["passages"]) for ch in chapters] == [70, 78, 130, 114]
    return {"schema": 1, "id": SLUG, "title": TITLE, "language": "sa-Latn", "license": f"{LICENSE}; {CREDIT}", "chapters": chapters}

def encode(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()

def main():
    if len(sys.argv) != 2:
        raise SystemExit("Usage: import_hatha_yoga_pradipika.py PINNED_GRETIL_SOURCE.xml")
    raw = Path(sys.argv[1]).read_bytes()
    book = parse(raw)
    digest = sha256(encode(book)).hexdigest()
    assert digest == "17b9e750ad11cbe47d842eaa99ee950f977fcfe12ebb5d7544c11b56a9093637"
    sources = OUT / "edition-sources.json"
    record = json.loads(sources.read_text(encoding="utf-8"))
    record["checkedOn"] = "2026-12-13"
    record["editions"][SLUG] = {
        "languageLabel": "Original Sanskrit in Roman script (IAST)",
        "credit": CREDIT, "sourceUrl": URL, "sourceSha256": PIN,
        "license": LICENSE, "licenseUrl": LICENSE_URL,
        "note": "Original Sanskrit from the 31 July 2020 GRETIL TEI witness: 392 numbered verses in four upadeśas. Source headings and closing colophons retained; reading labels and format adapted. No modern translation or commentary included. Historical text, not medical guidance or exercise instruction.",
        "download": SLUG + ".json", "sha256": digest,
    }
    (OUT / (SLUG + ".json")).write_bytes(encode(book))
    sources.write_bytes(encode(record))
    print(f"392 verses; output SHA-256 {digest}")

if __name__ == "__main__":
    main()
