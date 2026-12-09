"""Source provenance and append-only publication boundary tests."""
from collections import OrderedDict
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import sys
import tempfile
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from hooks import catalogue_country as country
from hooks.generate import country_cell, load, split_parts, DATA_FILE, works_index

def rejects(op):
    try:
        op()
    except ValueError:
        return
    raise AssertionError("Invalid import was accepted")

def fixture(key, **updates):
    return {"id":key, "category":1, "group":"EXAMPLE", "form":"AARTI", "title":f"Fixture {key}",
            "language":"Hindi", "source":f"https://example.org/works/{key}", "source_title":"Test source",
            "source_date":"2026-12-09", "evidence":"Synthetic documented association for regression only.",
            "countries":[{"code":"SG", "relation":"tradition"},{"code":"MY","relation":"edition"}],
            "aliases":["परीक्षण"], **updates}

def document(*rows):
    return {"schema":1,"records":list(rows)}

original = {"cwid":"known-original", "title":"Original", "language":"Hindi", "_catalogue_v15":True}
forms = OrderedDict([("AARTI", [original])])
merged = OrderedDict([("EXAMPLE", {"name":"EXAMPLE", "forms":forms})])
one, two = fixture("world-first"), fixture("world-unknown", countries=[])
rows = country.validate_worldwide(document(one, two))
country.append_worldwide(merged, rows[1])
new, unknown = forms["AARTI"][1:]
assert country.codes(original) == ("IN",)
assert country.codes(new) == ("SG","MY")
assert country.codes(unknown) == () and country.codes({"tier":"T1"}) == ()
assert urlsplit(new["url"]).hostname == "www.youtube.com"
assert "https://example.org/works/world-first" in country_cell(new)
assert "Unverified" in country_cell(unknown) and "India" not in country_cell(unknown)
assert new["cwid"] != unknown["cwid"]
const_group = {"slug":"example","forms":[{"name":"AARTI","anchor":"aarti","works":[original, {"cwid":"known-v15","v15_addition":True},new]}]}
split_parts({"dir":"categories/example"},const_group)
assert [part["url"] for part in const_group["parts"]] == ["categories/example/example/","categories/example/example/part-2/","categories/example/example/part-3/"]
duplicate = fixture("world-second", title=one["title"], source=one["source"])
rejects(lambda: country.validate_worldwide(document(one, duplicate)))
rejects(lambda: country.validate_worldwide(document(one, deepcopy(one))))
rejects(lambda: country.validate_worldwide(document(fixture("bad-country", countries=[{"code":"ZZ","relation":"tradition"}]))))
rejects(lambda: country.validate_worldwide(document(fixture("bad-source", source="https://example.org@bad.com/x"))))
rejects(lambda: country.validate_worldwide(document(fixture("bad-alias", aliases=["same","SAME"]))))
rejects(lambda: country.validate_worldwide(document(fixture("bad-date", source_date="2026-02-30"))))
rejects(lambda: country.append_worldwide(merged,[fixture("bad-form",form="UNREVIEWED")]))
with tempfile.TemporaryDirectory() as d:
    p=Path(d)/"different.json";p.write_text("{}")
    rejects(lambda: country.source_edition(p))
assert hashlib.sha256(DATA_FILE.read_bytes()).hexdigest() == country.EDITION_SHA
data=load()
compact=json.loads(works_index(data))
overlay = json.loads((ROOT / "data" / "worldwide-works.json").read_text(encoding="utf-8"))["records"]
assert compact["countries"]["baseline"] == "IN" and compact["countries"]["labels"]["IN"] == "India"
assert sum(len(w)==7 for w in compact["works"]) == 100_325
assert len({w[6] for w in compact["works"]}) == 100_325 + len(overlay)
assert {w[6]:w[7] for w in compact["works"] if len(w)>7} == {
    country.worldwide_id(row["id"]):[tag["code"] for tag in row["countries"]] for row in overlay
}
assert sum(bool(w[4]) for w in compact["works"]) == 19_907
print("PASS verified 100,325-record digest, stable work IDs and 19,907 legacy tiers; India baseline, separate multi-country/unknown imports, duplicate and unsafe input rejection, unchanged historic pagination")
