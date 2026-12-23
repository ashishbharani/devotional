"""Validate the exact Adyar historical original, not a blended recension."""
from pathlib import Path
import hashlib, html, json, os, sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1",HDC_CINEMATIC_REVIEW="1",HDC_ROUND1_PREVIEW="1")
from hooks.reader_books import load_books,pages,render,contents,addition_assets,saved_passage_index
from hooks.reader_corpus_level50 import KA,PREFIX,WITNESS,SOURCE_URL,TEXT_HASH,WITNESS_HASH,RIGHTS,OPENING,validate
from hooks.reader_translations import review_inventory
books=load_books()
assert len(books)==26 and books[-1]["id"]==KA
book=books[-1]; old=saved_passage_index(books[:-1]); new=saved_passage_index(books)
assert new["routes"][:len(old["routes"])]==old["routes"]
assert all(new["passages"][k]==v for k,v in old["passages"].items())
assert len(new["passages"])-len(old["passages"])==26 and len(new["routes"])-len(old["routes"])==2
assert all(not v["reviewedPassages"] for v in review_inventory(books)["books"][KA]["languages"].values())
bp=pages(book)
assert [len(p["passages"]) for p in bp]==[25,1]
for page in bp:
    body=render(book,page,bp)
    assert "Edition and reuse" in body and "edition-sources-level50.json" in body and WITNESS in body
    assert "data-reader-transliteration" not in body
    assert ('data-reader-opening' in body)==(page["part"]==1)
    for p in page["passages"]:
        assert f'id="{p["id"]}"' in body
        assert '"hdc-verse notranslate" lang="sa" translate="no"' in body
        assert "<br>".join(html.escape(x) for x in p["text"].split("\n")) in body
        assert hashlib.sha256(p["text"].encode()).hexdigest() in body
        assert all(f'{SOURCE_URL}#page={pdf}' in body for _,pdf in book["printSources"][p["id"]])
seen=book["chapters"][0]["passages"]
assert seen[20]["label"].endswith("editorial locator; unnumbered in print)") and seen[22]["label"].endswith("editorial locator; unnumbered in print)")
assert seen[20]["text"].endswith("चित् सदाहम् ॥") and seen[22]["text"].endswith("न चाम्बरं च ॥")
assert "स वायुपूतो" not in seen[24]["text"] and "कैवल्यं फलमश्नुते" in seen[25]["text"]
assert book["chapters"][0]["openingNote"]==OPENING
assert book["license"]==RIGHTS
assert {WITNESS,"edition-sources-level50.json",KA+".json"}.issubset({x.name for x in addition_assets()})
# Reject any wrong metadata hash or changed passage even if the apparent number is preserved.
for mutation in ("digest","text"):
    import copy
    edition=copy.deepcopy(book["edition"]); altered=copy.deepcopy(book)
    if mutation=="digest":edition["supplementary"][0]["sha256"]="0"*64
    else:altered["chapters"][0]["passages"][0]["text"]+=" अ"
    try:validate(altered,edition,ROOT/"data/reader-additions")
    except ValueError:pass
    else:raise AssertionError("Tampered historical source passed")
print("PASS Kaivalya Adyar 26 original groups, 2 pages, all old saved IDs/route positions intact, explicit native language, precise source locators, unnumbered groups, variants, no reviewed translation claim, tamper rejection")
