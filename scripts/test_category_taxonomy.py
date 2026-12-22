"""Validate exact canonical category labels and their limited derived alias scope."""
import json
import tempfile
import shutil
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from scripts.search_index import build_search
from scripts.check_i18n import audit_catalogue

source = json.loads((ROOT / "data/collection.json").read_text())["categories"]
dictionary_path = ROOT / "docs/assets/i18n.json"
dictionary = json.loads(dictionary_path.read_text())
assert [c["num"] for c in source] == list(range(1, len(source) + 1))
target = set(dictionary["localeNames"]) - {"en"}
assert set(dictionary["categoryNames"]) == target
report, errors = audit_catalogue(dictionary_path)
assert not errors, errors
# Isolate current build_search's alias generator from expensive work-level
# association generation. Canonical category IDs/titles remain exact; fixture
# routes and empty works/registry are synthetic.
with tempfile.TemporaryDirectory() as temp:
    directory = Path(temp)
    (directory / "data").mkdir()
    (directory / "docs/assets").mkdir(parents=True)
    shutil.copyfile(dictionary_path, directory / "docs/assets/i18n.json")
    registry = directory / "data/search-registry.json"
    registry.write_text(json.dumps({"entities": [], "research_limit": "category scope fixture"}))
    categories = [{"num": c["num"], "title": c["title"], "url": f"categories/{c['num']}/", "merged": []} for c in source]
    result = build_search({"categories": categories}, {"works": []}, registry)
    nodes = {item["id"]: item for item in result["nodes"]}
    assert len(nodes) == len(source)
    assert len(result["aliases"]) == len(source) * (len(target) + 1)
    seen = set()
    for alias in result["aliases"]:
        node = nodes[alias["node"]]
        number, lang = node["category"], alias["language"]
        expected = source[number - 1]["title"] if lang == "en" else dictionary["categoryNames"][lang][number - 1]
        assert alias["text"] == expected
        assert alias["status"] == "catalogue" and alias["scope"] == "collection category only"
        assert not ({"entity", "work"} & alias.keys())
        assert alias["canonical"] == source[number - 1]["title"]
        assert (number, lang) not in seen
        seen.add((number, lang))
    assert len(seen) == len(source) * (len(target) + 1)
print(f"PASS {len(source)} canonical categories, {len(target)*len(source)} target-language labels and {len(seen)} derived category-only aliases; no sacred/work identity claims")
