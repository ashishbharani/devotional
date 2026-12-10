"""Guard the owner's original YouTube results links, not the mutable discovery overlay."""
from __future__ import annotations

import hashlib
from html import unescape
import json
from pathlib import Path
import re
from urllib.parse import quote_plus

ROOT = Path(__file__).resolve().parent.parent
BASE_COUNT = 100325
BASE_PAIRS_SHA256 = "ddd0d82f23ff6885a00a38e698f1e040f9c60f310c8eec30bb014677c7566066"
YOUTUBE_SEARCH = "https://www.youtube.com/results?search_query="
PAGE_ROW = re.compile(r'<tr\b[^>]*\bdata-work-id="([^"]+)"[^>]*>.*?<th scope="row" class="w"><a href="([^"]+)"', re.S)


def main() -> None:
    source = json.loads((ROOT / "data" / "collection.json").read_text(encoding="utf-8"))
    pairs = sorted((w["cwid"], w["url"]) for c in source["categories"] for g in c["groups"]
                   for f in g["forms"] for w in f["works"])
    assert len(pairs) == len(dict(pairs)) == BASE_COUNT, "original catalogue identity count changed"
    assert all(url.startswith(YOUTUBE_SEARCH) for _, url in pairs), "baseline media links must remain YouTube searches"
    fingerprint = hashlib.sha256(json.dumps(pairs, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
    assert fingerprint == BASE_PAIRS_SHA256, "the original stable-ID to YouTube search mapping changed"

    original = dict(pairs)
    built = json.loads((ROOT / "site" / "assets" / "works-index.json").read_text(encoding="utf-8"))["works"]
    built_baseline = {row[6]: row[1] if row[1] else YOUTUBE_SEARCH + quote_plus(row[0])
                      for row in built if row[6] in original}
    assert len(built_baseline) == BASE_COUNT, "not all original links can be found in the deployed index"
    differences = [cwid for cwid, url in built_baseline.items() if url != original[cwid]]
    assert not differences, f"Find output changed original recording search links: {differences[:8]}"

    encountered = set()
    for page in (ROOT / "site" / "categories").rglob("index.html"):
        for cwid, encoded_href in PAGE_ROW.findall(page.read_text(encoding="utf-8")):
            if cwid in original:
                assert unescape(encoded_href) == original[cwid], f"work page changed recording link for {cwid}"
                encountered.add(cwid)
    assert len(encountered) == BASE_COUNT, "not all original links can be checked on generated work pages"

    for suppressed in ("contribution/index.html", "assets/pdfs/contribution.pdf", "assets/images/contribution-phonepe-qr.png"):
        assert not (ROOT / "site" / suppressed).exists(), f"disabled contribution asset deployed: {suppressed}"
    print(f"PASS all {BASE_COUNT:,} original search links match source, Find and work pages; disabled donation assets absent")


if __name__ == "__main__":
    main()
