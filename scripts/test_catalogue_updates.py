"""Test changelog provenance, date validation and stable work links."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hooks.catalogue_country import validate_worldwide, worldwide_id
from hooks.catalogue_updates import render_updates

example = {
    "id": "synthetic-update", "category": 1, "group": "Example", "form": "Aarti",
    "title": "A & B <demo>", "language": "Hindi", "source": "https://example.org/archive?a=1&b=2",
    "source_title": "Primary archive", "source_date": "2021-01-03",
    "evidence": "Documents the practice, not the work’s place of composition.",
    "countries": [{"code": "TT", "relation": "documented-practice"}],
    "verified_on": "2026-12-03", "published_on": "2026-12-15",
}
doc = lambda *records: {"schema": 1, "records": list(records)}
assert "No published additions yet" in render_updates({"categories": []}, True)
assert validate_worldwide(doc(example))[1] == [example]
for updates in ({"published_on": "2026-11-28"}, {"verified_on": "2026-02-30"},
                {"verified_on": None}):
    try:
        validate_worldwide(doc(dict(example, **updates)))
    except ValueError:
        pass
    else:
        raise AssertionError("Invalid publication dates were accepted.")
undated = {k: v for k, v in example.items() if k not in {"published_on", "verified_on"}}
undated.update(id="undated-example", title="Earlier example", countries=[])
assert validate_worldwide(doc(undated))[1] == [undated]
try:
    validate_worldwide(doc(dict(undated, verified_on="2026-11-01")))
except ValueError:
    pass
else:
    raise AssertionError("An incomplete verification pair was accepted.")

works = [{"cwid": worldwide_id(row["id"]), "_worldwide": row} for row in [undated, example]]
data = {"categories": [{"merged": [{"parts": [{
    "url": "categories/example/group/part-7/", "forms": [{"works": [{"title": "Unchanged baseline"}, *works]}]
}]}]}]}
page = render_updates(data, True)
assert page.index("December 2026</h2>") < page.index("Earlier additions without a recorded batch date")
assert "Unchanged baseline" not in page
assert 'href="../categories/example/group/part-7/#work-' + worldwide_id("synthetic-update") + '"' in page
assert "#work-" not in render_updates(data, False)
assert "Trinidad and Tobago (documented practice)" in page
assert "Country association: Not verified" in page
assert 'datetime="2026-12-03">3 December 2026</time>' in page
assert 'datetime="2021-01-03">3 January 2021</time>' in page
assert 'datetime="2026-12-15">15 December 2026</time>' in page
assert "A &amp; B &lt;demo&gt;" in page and "archive?a=1&amp;b=2" in page
print("PASS: published overlay-only changelog, dated grouping, exact stable links, escaped evidence, unchanged baseline.")
