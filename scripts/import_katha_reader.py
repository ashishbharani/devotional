"""Deterministic GRETIL Katha Upanishad import; no translations or guessing."""
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

PIN = "ac31945118366350dfed03e90d6c605e8d9750a5677afc8ae36f9260d9769dc7"
COUNTS = [29,25,17,15,15,18]
LICENSE = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
raw = Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(raw).hexdigest() == PIN
root = ET.fromstring(raw)
assert root.find(".//{*}availability/{*}licence").get("target") == LICENSE
chapters = [dict(number=i, title=f"Vallī {i}", passages=[]) for i in range(1,7)]
prefix = []
last = 0
paired = 0
for item in root.find(".//{*}body"):
    tag = item.tag.rsplit("}",1)[-1]
    lines = [" ".join("".join(el.itertext()).split()) for el in item.findall("{*}l")] if tag == "lg" else [" ".join("".join(item.itertext()).split())]
    if tag == "p":
        assert not prefix
        if last:
            assert lines[0].startswith("// iti ")
            c = chapters[last-1]
            c["closingNote"] = c.get("closingNote","") + ("\n" if c.get("closingNote") else "") + lines[0]
        else:
            assert lines == ["kaṭhopaniṣat"]
        continue
    assert tag in ("l","lg") and all(lines)
    match = re.search(r"\s+KaU_(\d+)\.(\d+)\s*//\s*$", lines[-1])
    if not match:
        assert tag == "lg" and not prefix
        prefix = lines
        continue
    i,j = map(int, match.groups())
    rows = chapters[i-1]["passages"]
    assert j == len(rows)+1 and i in (last,last+1)
    last = i
    lines[-1] = lines[-1][:match.start()].strip()
    if prefix:
        assert tag == "l"
        paired += 1
    rows.append(dict(id=f"katha-{i}-{j}",label=f"Sanskrit passage {i}.{j}",text="\n".join(prefix+lines)))
    prefix=[]
assert not prefix and paired == 13
assert [len(ch["passages"]) for ch in chapters] == COUNTS
assert all(ch.get("closingNote") for ch in chapters)
payload=dict(schema=1,id="katha-upanishad",title="Katha Upanishad",language="sa-Latn",license="CC BY-NC-SA 4.0; Vienna University Student Team and GRETIL",chapters=chapters)
Path(sys.argv[2]).write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n", encoding="utf-8")
