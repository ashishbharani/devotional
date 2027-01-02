"""Pinned original-only Chandogya text, adapted Sanskrit Wikisource edition."""
import hashlib
import json
import re

SOURCE_SHA = "5a7a0c209e50d58d0c58d985ea065163a4557c7ef6cb258b34cdfd1a6aac2a31"
SOURCE_URL = "https://en.mouseia.org/texts/chandogya-upanishad"
EXPORT_URL = "https://en.mouseia.org/api/works/chandogya-upanishad/original.txt"
CREDIT = "Sanskrit Wikisource contributors; adapted digital edition by Mouseia (collected 26 October 2026)"
LICENSE = "CC BY-SA 4.0"
LICENSE_URL = "https://creativecommons.org/licenses/by-sa/4.0/"
WITNESS = "chandogya-upanishad-revisions.json"
REVISIONS = [226101, 409248, 311182, 369805, 334286, 223617, 223618, 223782, 403509]
REPAIR_REVISIONS = [402846]
SECTIONS = [13,24,19,17,24,16,26,15]
NUMBERED = [104,82,95,79,89,69,51,62]
NOTE = ("Complete original Sanskrit in the credited adapted digital edition: eight chapters, 154 sections, "
        "631 numbered passages and two separate unnumbered closing units. Positional labels and page divisions "
        "are added for reading; source text and inner spacing are preserved. The terminal markers in positions "
        "2.3.1 and 6.6.5 are retained as transmitted (4 and 6 respectively). The digital edition credits "
        "Sanskrit Wikisource contributors, including Sri Bhashya revision 402846, and Kashinath Shastri Agashe, "
        "Anandashrama Sanskrit Series 14 (1913) for repairs. This is a received adapted digital edition, "
        "not an independently collated critical or diplomatic print edition. No translation or recording included.")

def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()

def parse(source):
    if digest(source) != SOURCE_SHA:
        raise ValueError("Unrecognized Chandogya source export")
    chapters = [{"number": i, "title": f"Chapter {i}", "passages": []} for i in range(1,9)]
    sections, current, next_n = [], None, 0
    parts = source.split("\n\n")
    for block in parts[:-2]:
        head = re.fullmatch(r"### Section (\d+)\.(\d+)", block)
        if head:
            current = tuple(map(int,head.groups()))
            sections.append(current)
            next_n = 1
            continue
        m = re.fullmatch(r"\[(\d+)\.(\d+)\.(\d+)\] (.+)", block, re.S)
        if not m:
            raise ValueError("Unexpected source block")
        c,k,n = map(int,m.groups()[:3])
        if (c,k) != current or n != next_n:
            raise ValueError("Source order mismatch")
        text = m.group(4)
        chapters[c-1]["passages"].append({"id": f"chandogya-{c}-{k}-{n}", "label": f"{c}.{k}.{n}", "text": text})
        next_n += 1
    if sections != [(c,k) for c,count in enumerate(SECTIONS,1) for k in range(1,count+1)]:
        raise ValueError("Section coverage mismatch")
    if [len(c["passages"]) for c in chapters] != NUMBERED:
        raise ValueError("Numbered coverage mismatch")
    # Only export framing is removed. Preserve the invocation's trailing space.
    invocation, colophon = parts[-2:]
    if not invocation.startswith("ॐ ") or not colophon.endswith("\n") or not colophon.startswith("॥ इति "):
        raise ValueError("Missing closing source units")
    chapters[-1]["passages"] += [
        {"id":"chandogya-closing-invocation","label":"Closing invocation (unnumbered)","text":invocation},
        {"id":"chandogya-colophon","label":"Colophon (unnumbered)","text":colophon.removesuffix("\n")},
    ]
    return {"schema":1,"id":"chandogya-upanishad","title":"Chandogya Upanishad","language":"sa","license":LICENSE,"chapters":chapters}

def make_witness(source, book):
    return {"schema":1,"sourceUrl":SOURCE_URL,"exportUrl":EXPORT_URL,"credit":CREDIT,"license":LICENSE,
            "licenseUrl":LICENSE_URL,"sourceSha256":SOURCE_SHA,"sourceBytes":len(source.encode("utf-8")),
            "sourceRevisions":[f"https://sa.wikisource.org/w/index.php?oldid={i}" for i in REVISIONS],
            "repairRevisions":[f"https://sa.wikisource.org/w/index.php?oldid={i}" for i in REPAIR_REVISIONS],
            "note":NOTE,"sourceExport":source,
            "passageSha256":{u["id"]:digest(u["text"]) for c in book["chapters"] for u in c["passages"]}}

def validate(book, edition, additions):
    expected = {"languageLabel":"Original Sanskrit in Devanagari script","credit":CREDIT,"sourceUrl":SOURCE_URL,
                "sourceSha256":SOURCE_SHA,"license":LICENSE,"licenseUrl":LICENSE_URL,"note":NOTE,
                "download":"chandogya-upanishad.json","displayScript":"source","numberedPassages":631,"ancillaryUnits":2}
    if any(edition.get(k)!=v for k,v in expected.items()):
        raise ValueError("Chandogya source attribution or coverage metadata mismatch")
    raw = (additions/WITNESS).read_bytes()
    want = [{"role":"revisions","file":WITNESS,"sha256":hashlib.sha256(raw).hexdigest(),"bytes":len(raw)}]
    if edition.get("supplementary") != want:
        raise ValueError("Chandogya witness pin mismatch")
    witness = json.loads(raw)
    canonical = parse(witness["sourceExport"])
    if witness != make_witness(witness["sourceExport"],canonical) or book != canonical:
        raise ValueError("Chandogya source identity or passage text changed")
