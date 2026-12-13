"""Verify the two published chapter crosswalks from an exact reference HTML copy.

Usage: python scripts/verify_gita_edition_crosswalk.py /path/to/bhgce__u.htm
The reference is used for validation only; never copy its text into the site.
"""
from __future__ import annotations

import difflib
import hashlib
from html import unescape
import json
from pathlib import Path
import re
import sys
import unicodedata
from collections import defaultdict

ROOT = Path(__file__).resolve().parents[1]
GITA = ROOT / "data/reader-books/bhagavad-gita.json"
REFERENCE_SHA = "f797fb6d64009cebb11e1cf75041b3bf0a2e6735da331dc473342a8bebcdec25"
READER_SHA = "7669258a869eba553dfbfac488ba3c948d7b5db071640d6155ac7c667958c686"
C = dict(zip("क ख ग घ ङ च छ ज झ ञ ट ठ ड ढ ण त थ द ध न प फ ब भ म य र ल व श ष स ह".split(),
             "k kh g gh ṅ c ch j jh ñ ṭ ṭh ḍ ḍh ṇ t th d dh n p ph b bh m y r l v ś ṣ s h".split()))
V = dict(zip("अ आ इ ई उ ऊ ऋ ॠ ऌ ए ऐ ओ औ".split(), "a ā i ī u ū ṛ ṝ ḷ e ai o au".split()))
M = dict(zip("ा ि ी ु ू ृ ॄ ॢ े ै ो ौ".split(), "ā i ī u ū ṛ ṝ ḷ e ai o au".split()))
OTHER = {"ं": "ṃ", "ँ": "ṃ", "ः": "ḥ"}
PURE = set(M) | {"्"}


def normalized(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFC", text).replace("ṁ", "ṃ") if c.isalpha())


def roman(text: str) -> str:
    result = []
    for i, c in enumerate(text):
        if c in C:
            result.append(C[c] + ("" if text[i+1:i+2] in PURE else "a"))
        else:
            result.append(V.get(c, M.get(c, OTHER.get(c, ""))))
    return normalized("".join(result))


def main() -> None:
    rdata = Path(sys.argv[1]).read_bytes()
    assert hashlib.sha256(rdata).hexdigest() == REFERENCE_SHA, "Reference snapshot changed; re-review before publishing"
    got = GITA.read_bytes()
    assert hashlib.sha256(got).hexdigest() == READER_SHA, "Reader edition changed; re-review before publishing"
    read = json.loads(got)
    ref = defaultdict(dict)
    for line in rdata.decode("utf-8").splitlines():
        m = re.match(r"^(.+?)\s+Bhg_(02|13)\.(\d+)([ac]) \[=MBh_", line)
        if m:
            text, c, n, part = m.groups()
            halves = ref[int(c), int(n)]
            assert part not in halves
            halves[part] = normalized(unescape(text))
    page = (ROOT / "docs/reader/compare-gita-editions/index.md").read_text()
    for ch, count, shift in [(13, 35, 1), (2, 72, 0)]:
        edges = {v: halves["a"] + halves["c"] for (c, v), halves in ref.items() if c == ch}
        assert sorted(edges) == list(range(1, count-shift+1))
        numbered = read["chapters"][ch-1]["passages"]
        assert len(numbered) == count
        chapter = page.split(f'id="chapter-{ch}-numbers">', 1)[1].split("</details>", 1)[0]
        links = re.findall(rf'chapter-{ch}/#gita-{ch}-(\d+)"', chapter)
        assert links == list(map(str, range(1, count+1)))
        codes = re.findall(rf"\(Bhg_{ch:02}\.(\d{{3}})\)", chapter)
        assert codes == [f"{v:03d}" for v in edges]
        page_rows=re.findall(r"<dt>(.*?)</dt>\s*<dd>(.*?)</dd>",chapter)
        for i, row in enumerate(numbered, 1):
            assert row["id"] == f"gita-{ch}-{i}"
            text=roman("".join(s for s in row["text"].splitlines() if not s.strip().endswith("उवाच")))
            ranking = sorted(((difflib.SequenceMatcher(None, text, reftext, autojunk=False).ratio(), v)
                              for v, reftext in edges.items()), reverse=True)
            wanted = i-shift
            rendered_ref = page_rows[i-1][1]
            if wanted == 0:
                assert ranking[0][0] < .60
                assert "not present at the opening" in rendered_ref and "Bhg_" not in rendered_ref
            else:
                assert f"Bhg_{ch:02}.{wanted:03d}" in rendered_ref
                score, identified = ranking[0]
                assert identified == wanted and score > .90 and score-ranking[1][0] > .20, (ch, i, ranking[:2])
        print(f"PASS chapter {ch}: {count} Reader anchors, {count-shift} distinct reference matches")


if __name__ == "__main__":
    main()
