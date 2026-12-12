"""Import two pinned, explicitly licensed GRETIL devotional Sanskrit witnesses."""
import hashlib
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

NS = "{http://www.tei-c.org/ns/1.0}"
ID = "{http://www.w3.org/XML/1998/namespace}id"
LIC = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
SPECS = [
    ("yamuna-catuhshloki", "Yāmuna’s Catuḥślokī", "YCs_", 4, "sa_yAmuna-catuHzlokI.xml",
     "bdb8ee2b300de0cab4248da40284bf2f58fd1fa3508259ede7aad6beb16464a7", "Four verses in praise of Śrī"),
    ("yamuna-stotraratna", "Yāmuna’s Stotraratna", "YStr_", 64, "sa_yAmuna-stotraratna.xml",
     "3f8c95fe4e077bc6c7f900b1ae2efdfa1de9c0cfd57bc7d05a1561b03a461fc0", "Devotional verses"),
]

def digest(data):
    return hashlib.sha256(data).hexdigest()

def encode(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()

def import_edition(spec, source):
    slug, title, prefix, count, name, pinned, heading = spec
    raw = source.read_bytes()
    if digest(raw) != pinned:
        raise ValueError(f"Unexpected source bytes for {slug}")
    root = ET.fromstring(raw)
    body = root.find(f"{NS}text/{NS}body")
    groups = body.findall(NS + "lg")
    if [g.get(ID) for g in groups] != [f"{prefix}{i}" for i in range(1, count + 1)]:
        raise ValueError(f"Unexpected verse sequence for {slug}")
    passages = []
    for number, g in enumerate(groups, 1):
        parts = g.findall(NS + "l")
        if len(parts) != len(g) or len(parts) != 2:
            raise ValueError(f"Unexpected lines in {slug} {number}")
        lines = ["".join(p.itertext()).strip() for p in parts]
        if not all(lines) or not lines[-1].endswith("||"):
            raise ValueError(f"Incomplete stanza in {slug} {number}")
        passages.append({"id": f"{slug}-{number}", "label": f"Sanskrit verse {number}", "text": "\n".join(lines)})
    encoded = encode({"schema": 1, "id": slug, "title": title, "language": "sa-Latn",
                      "license": "CC BY-NC-SA 4.0; Sadanori Ishitobi and GRETIL",
                      "chapters": [{"number": 1, "title": heading, "passages": passages}]})
    meta = {"languageLabel": "Sanskrit in Roman script (IAST)",
            "credit": "Sadanori Ishitobi (data entry and contribution), GRETIL / University of Göttingen",
            "sourceUrl": "https://gretil.sub.uni-goettingen.de/gretil/corpustei/" + name,
            "sourceSha256": pinned, "license": "CC BY-NC-SA 4.0", "licenseUrl": LIC,
            "note": f"Complete {count}-verse original Sanskrit text of the GRETIL witness. Duplicate analytical notes are excluded. Reading labels and format adapted; no translation or audio.",
            "download": slug + ".json", "sha256": digest(encoded)}
    return slug, encoded, meta

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: import_yamuna_reader.py CATUHSHLOKI.xml STOTRARATNA.xml")
    validated = [import_edition(spec, Path(path)) for spec, path in zip(SPECS, sys.argv[1:])]
    directory = Path(__file__).resolve().parents[1] / "data" / "reader-additions"
    manifest = directory / "edition-sources.json"
    record = json.loads(manifest.read_bytes())
    for slug, encoded, meta in validated:
        (directory / meta["download"]).write_bytes(encoded)
        record["editions"][slug] = meta
    record["checkedOn"] = "2026-12-13"
    manifest.write_bytes(encode(record))
