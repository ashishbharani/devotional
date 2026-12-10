"""Check the work detail fixture and all original links in the row renderer."""
import hashlib
import json
import sys
from html import unescape
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hooks import generate
from test_protected_catalogue_links import BASE_COUNT, BASE_PAIRS_SHA256, PAGE_ROW

URL = "https://www.youtube.com/results?search_query=Test%2B+work&sp=X"


def fixture():
    base = dict(title="Fixture work", url=URL, language="Hindi", form="Aarti",
                singer="-", purposes="Reflection", best_time="", jyotisha="—",
                affliction="—", _catalogue_v15=True)
    cat = dict(num=1, title="Fixture category", dir="categories/fixture")
    works = [dict(base, cwid="fixture-1", source_v15={"page": 180}),
             dict(base, cwid="fixture-2", title="Second work")]
    group = dict(name="Fixture section", slug="fixture", count=len(works),
                 forms=[dict(name="Aarti", anchor="aarti", works=works)])
    generate.split_parts(cat, group)
    return generate.page_group(cat, group, group["parts"][0])


def main():
    markup = fixture()
    assert markup.count("data-source-page=") == 1
    assert "Source: v15 publication, page 180." in markup
    assert "No v15 page recorded" in markup
    assert "YouTube search results, not a verified recording." in markup
    assert "data-work-correction" in markup
    assert [unescape(url) for _, url in PAGE_ROW.findall(markup)] == [URL, URL]
    assert "singer is-empty" in markup and "Reflection" in markup
    assert "jyo is-empty" in markup and "aff is-empty" in markup
    assert ">-</td>" in markup, "preserve the original display string in research tables"
    assert "is-empty" not in generate.cell("Mourning – dawn", "time", "Best Time")
    assert "is-empty" not in generate.cell("—", "lang", "Language")
    assert "data-source-page" not in generate.work_evidence({"source_v15": {"page": True}, "_catalogue_v15": True})
    assert "not a verified recording" not in generate.work_evidence({"url": "https://example.org/results?test"})
    data = generate.load()
    rows = []
    for cat in data["categories"]:
        for group in cat["merged"]:
            for part in group["parts"]:
                pairs = PAGE_ROW.findall(generate.page_group(cat, group, part))
                source = {w["cwid"]: w for f in part["forms"] for w in f["works"] if w.get("_catalogue_v15")}
                rows.extend((cwid, unescape(url)) for cwid, url in pairs if cwid in source)
    assert len(rows) == len(dict(rows)) == BASE_COUNT
    fingerprint = hashlib.sha256(json.dumps(sorted(rows), ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
    assert fingerprint == BASE_PAIRS_SHA256, "rendered original row links differ from protected baseline"
    print(f"PASS full row renderer: {len(rows):,} original ID/URL pairs and evidence guard")


if __name__ == "__main__":
    if "--fixture" in sys.argv:
        print(fixture())
    else:
        main()
