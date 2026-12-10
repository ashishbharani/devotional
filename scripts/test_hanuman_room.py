"""Exercise the work overview against the immutable source and Ask generator."""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hooks import generate

ID = "HDL2-CWID-25F980F2BD34A2107382"
SEARCH = "https://www.youtube.com/results?search_query=Hanuman+Chalisa"
CATALOGUE = "categories/01-deities-sub-deities-and-divine-forms/hanuman/"


def fixtures():
    data = generate.load()
    generate.PRACTICE_PREVIEW = True  # Same route mode as approved production.
    ask = generate.page_ask_library(data)
    overview = generate.page_hanuman_chalisa(data)
    group = next(g for g in data["categories"][0]["merged"] if g["name"] == "HANUMAN")
    part = next(p for p in group["parts"] if p["url"] == CATALOGUE)
    catalogue = generate.page_group(data["categories"][0], group, part)
    row = re.search(rf'<tr data-work-id="{ID}".*?</tr>', catalogue, re.S)
    assert row and f'id="work-{ID}"' in row.group() and f'href="{SEARCH}"' in row.group()
    assert f'href="../../{CATALOGUE}#work-{ID}"' in overview
    assert f'href="{SEARCH}"' in overview and "v15 publication, page 1150" in overview
    assert "No full text or verified Hindi translation" in overview and "Awadhi" in overview
    assert not any(word in overview for word in ("<audio", "<iframe", "<script", "works-index", "universal-search"))
    generate.PRACTICE_PREVIEW = False
    default_group = generate.page_group(data["categories"][0], group, part)
    assert f'id="work-{ID}"' in default_group  # Exact row works in both build modes.
    return {"ask": ask, "overview": overview, "catalogue": "<table>" + row.group() + "</table>"}


if __name__ == "__main__":
    evidence = fixtures()
    if "--fixture" in sys.argv:
        print(json.dumps(evidence, ensure_ascii=False))
    else:
        print("PASS exact work anchor in both modes, source page 1150, Awadhi and protected search URL")
