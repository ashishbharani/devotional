"""Test fictional Reader translation fixtures in a temporary folder only.

No synthetic translation or reviewer record may enter production assets.
"""
from __future__ import annotations

from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from hooks.reader_books import load_books, render, pages
from hooks import reader_translations as tr
from hooks.reader_public_presentation import public_translation_payload, public_source_markdown, PUBLIC_SOURCE_LINES

books=load_books()
book=books[0]
passage=book["chapters"][0]["passages"][0]
manifest=json.loads((tr.ROOT/"data/reader-books/manifest.json").read_text(encoding="utf-8"))
outputsha=manifest["outputs"][book["id"]+".json"]
draft={
    "schema":1, "book":book["id"], "language":"hi",
    "sourceSha256":outputsha, "status":"reviewed",
    "review":{
        "reviewer":"SYNTHETIC TEST REVIEWER",
        "reviewedOn":"2026-11-05",
        "evidence":"https://example.test/test-review-only",
        "rightsNote":"Synthetic fixture; not for release."
    },
    "translations":{
        passage["id"]:{
            "sourceSha256":tr.digest(passage["text"]),
            "text":"यह केवल एक परीक्षण हेतु काल्पनिक हिंदी अनुवाद है।"
        }
    },
}
with TemporaryDirectory() as temporary:
    root=Path(temporary)
    location=root/book["id"]
    location.mkdir()
    p=location/"hi.json"
    with patch.object(tr,"DATA",root):
        index,assets=tr.collect(books)
        assert not assets and not index["books"][book["id"]]["languages"]
        p.write_text(json.dumps(draft,ensure_ascii=False),encoding="utf-8")
        index,assets=tr.collect(books)
        entry=index["books"][book["id"]]["languages"]["hi"]
        assert entry["reviewedPassages"]==1
        assert entry["totalPassages"]==701
        assert entry["sourceSha256"]==outputsha
        assert entry["path"] in assets
        public = json.loads(public_translation_payload(assets[entry["path"]]))
        assert set(public) == {"schema", "book", "language", "status", "sourceSha256", "translations", "editionSources"}
        assert public["translations"][passage["id"]]["text"] == draft["translations"][passage["id"]]["text"]
        assert public["translations"][passage["id"]]["sourcePage"] == draft["review"]["evidence"]
        assert "SYNTHETIC TEST REVIEWER" not in json.dumps(public) and "reviewedOn" not in public
        inventory=tr.review_inventory(books)
        assert inventory["books"][book["id"]]["languages"]["hi"]["missingPassages"]==700
        assert inventory["books"][book["id"]]["languages"]["mr"]["missingPassages"]==701
        assert inventory["books"][book["id"]]["languages"]["en"]["missingPassages"]==701
        # English must be accepted and audited as a translation, just like Hindi.
        english=deepcopy(draft)
        english["language"]="en"
        english["translations"][passage["id"]]["text"]="Synthetic English test translation."
        english_path=location/"en.json"
        english_path.write_text(json.dumps(english),encoding="utf-8")
        english_index,english_assets=tr.collect(books)
        assert english_index["books"][book["id"]]["languages"]["en"]["reviewedPassages"]==1
        assert "assets/reader-translations/"+book["id"]+"/en.json" in english_assets
        assert tr.review_inventory(books)["books"][book["id"]]["languages"]["en"]["missingPassages"]==700
        english_path.unlink()
        assert "data-reader-source-sha256" in render(book,pages(book)[0],pages(book))
        assert 'translate="no"' in render(book,pages(book)[0],pages(book))
        cases={
            "wrong-book":lambda x:x.update(book="invalid"),
            "stale-source":lambda x:x.update(sourceSha256="0"*64),
            "unreviewed":lambda x:x.update(status="draft"),
            "missing-reviewer":lambda x:x["review"].update(reviewer=""),
            "invalid-review":lambda x:x["review"].update(evidence="http://example.test/unsafe"),
            "wrong-id":lambda x:x.update(translations={"unknown-id":next(iter(x["translations"].values()))}),
            "wrong-source":lambda x:next(iter(x["translations"].values())).update(sourceSha256="f"*64),
            "unchanged":lambda x:next(iter(x["translations"].values())).update(text=passage["text"]),
            "empty":lambda x:x.update(translations={}),
        }
        for name,damage in cases.items():
            broken=deepcopy(draft)
            damage(broken)
            p.write_text(json.dumps(broken,ensure_ascii=False),encoding="utf-8")
            try:tr.collect(books)
            except ValueError:pass
            else:raise AssertionError("Wrongly accepted "+name)
print("PASS sourced book passages, protection and ten-language absence/strict rejection fixtures")

# Actual validated production source stays intact; only public payloads are
# projected, preserving the exact translated text and source hash per passage.
_, source_assets = tr.collect(books)
for path, original in source_assets.items():
    full = json.loads(original)
    public = json.loads(public_translation_payload(original))
    assert set(public["translations"]) == set(full["translations"]), path
    for pid, expected in full["translations"].items():
        actual = public["translations"][pid]
        assert actual["text"] == expected["text"] and actual["sourceSha256"] == expected["sourceSha256"], (path, pid)
        for field in ("editionNote", "printedPage", "printedPages", "sourceLeaves", "historicalTypography", "historicalPrintedSegments"):
            assert actual.get(field) == expected.get(field), (path, pid, field)
        assert "reviewId" not in actual
        assert actual["sourcePage"] in public["editionSources"]
    assert not {"review", "reviewCohorts", "heldPassages"} & set(public)
    assert all(not {"reviewDraftSha256", "ownerApprovedDossierSha256s", "reviewedChapterCoverage"} & set(edition)
               for edition in public["editionSources"].values())
# Every source information page keeps the original repository content, heading
# anchors and canonical URLs; only the exact presentation lines are replaced.
import re
for path in PUBLIC_SOURCE_LINES:
    original = (tr.ROOT / "docs" / path).read_text(encoding="utf-8")
    public = public_source_markdown(path, original)
    assert "**Review:**" in original and "**Review:**" not in public, path
    assert re.findall(r"\]\(([^)]+)\)", original) == re.findall(r"\]\(([^)]+)\)", public), path
    assert re.findall(r"^#+ .*", original, re.M) == re.findall(r"^#+ .*", public, re.M), path
print("PASS public Reader delivery projection, source URL and heading preservation")
