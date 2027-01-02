"""Prove the opt-in editions without changing the inherited Reader baseline."""
import hashlib
import json
import os
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from hooks.reader_books import ADDITIONS, addition_metadata, additions_enabled, generated_pages, load_books, pages, hub

LEGACY = ["bhagavad-gita","ramcharitmanas","mahabharata","valmiki-ramayana"]
ADDED = {
 "hanuman-chalisa":[2,40,1],
 "ashtavakra-gita":[20,25,14,6,4,4,5,4,8,8,8,8,7,4,20,11,20,100,8,14],
 "patanjali-yoga-sutras":[51,55,55,34],
 "katha-upanishad":[29,25,17,15,15,18],
 "isha-upanishad":[18],
 "kena-upanishad":[9,5,12,9],
 "mundaka-upanishad":[9,13,10,11,10,11],
 "aitareya-upanishad":[4,5,14,6,4],
 "prashna-upanishad":[16,13,12,11,7,8],
 "taittiriya-upanishad":[23,13,15],
 "tiruppavai":[10,10,10],
 "manache-shlok":[25,25,25,25,25,25,25,25,5],
 "gunamala":[5,7,7,8,7,9],
 "yamuna-catuhshloki":[4],
 "yamuna-stotraratna":[64],
 "hatha-yoga-pradipika":[70,78,130,114],
 "devi-mahatmya":[78,70,44,38,79,20,26,61,39,27,51,38,17],
 "yajnavalkya-smriti":[369,307,335],
}
if additions_enabled() and os.getenv("HDC_ROUND1_PREVIEW") == "1":
    ADDED["brahma-sutra"] = [32,33,44,29,36,42,52,19,27,40,64,51,19,20,15,22]
ADDED["atharvaveda-paippalada"] = [483,485,278,302,355,237,211,230,304,165,148,198,65,84,227,1351,496,664,911,634]
ADDED["adhyatma-ramayanam-kilippattu"] = [178,328,213,233,151,540]
ADDED["kaivalya-upanishad"] = [26]
ADDED["narayana-upanishad"] = [9]
ADDED["shvetashvatara-upanishad"] = [21,19,23,24,16,27]
ADDED["paduka-panchaka"] = [7]
ADDED["kaushitaki-upanishad-cowell-1861"] = [7,15,8,19]
ADDED["shvetashvatara-upanishad-muller-1884"] = [16,17,21,22,14,23]
ADDED["sanatsujatiya-telang-1882"] = [3,12,13,7,5,9]
ADDED["maitri-upanishad-muller-1884"] = [4,6,5,6,2,38,11]
ADDED["kena-upanishad-muller-1879"] = [9,5,12,9]
ADDED["kaivalya-upanishad-aiyar-1914"] = [5]
ADDED["chandogya-upanishad"] = [104,82,95,79,89,69,51,64]
ADDED["manache-shlok-1891"] = [13]*15+[10]
ADDED["kaushitaki-upanishad"] = [7,15,8,20]
site = Path(os.environ.get("HDC_SITE_DIR", ROOT/"site"))
mode = sys.argv[1] if len(sys.argv)>1 else "source"
enabled = additions_enabled()
assert mode in {"disabled","source","enabled"}
if mode=="disabled":
    assert not enabled and [b["id"] for b in load_books()]==LEGACY
    assert not any(slug in hub() for slug in ADDED)
    print("PASS add-on flags off: legacy Reader intact; no addition links")
    raise SystemExit()
assert enabled
books = load_books()
assert [b["id"] for b in books] == LEGACY+list(ADDED)
meta=addition_metadata()
native_docs = json.loads((site/"search/search_index.json").read_text())["docs"] if mode=="enabled" else []
assert not any(any(doc["location"].startswith("reader/"+slug+"/chapter-") for slug in ADDED) for doc in native_docs)
all_pages = list(generated_pages())
assert len([body for path,_,body in all_pages if not any(path.startswith("reader/"+slug+"/") for slug in ADDED)])==2709
anchors=set()
for book in books[4:]:
    slug=book["id"]; edition=meta[slug]
    assert [len(ch["passages"]) for ch in book["chapters"]] == ADDED[slug]
    assert hashlib.sha256((ADDITIONS/(slug+".json")).read_bytes()).hexdigest()==edition["sha256"]
    if mode == "enabled":
        manifest = "edition-sources-round1.json" if slug=="brahma-sutra" else "edition-sources-level10.json" if slug in {"atharvaveda-paippalada","adhyatma-ramayanam-kilippattu"} else "edition-sources.json"
        if slug in {"kaivalya-upanishad","narayana-upanishad","shvetashvatara-upanishad","paduka-panchaka","kaushitaki-upanishad-cowell-1861","shvetashvatara-upanishad-muller-1884","sanatsujatiya-telang-1882","maitri-upanishad-muller-1884","kena-upanishad-muller-1879","kaivalya-upanishad-aiyar-1914","chandogya-upanishad","manache-shlok-1891","kaushitaki-upanishad"}: manifest="edition-sources-level50.json"
        for name in [slug+".json",manifest,"HANUMAN-MIT.txt", *(item["file"] for item in edition.get("supplementary", []))]:
            assert (site/"assets/reader-books"/name).read_bytes()==(ADDITIONS/name).read_bytes()
    for path,_,body in all_pages:
        if not path.startswith("reader/"+slug+"/"):
            continue
        assert edition["sourceUrl"] in body and edition["license"] in body and "Edition and reuse" in body
        if mode=="enabled":
            rendered=(site/path.replace("index.md","index.html")).read_text()
            assert edition["sourceUrl"] in rendered and "Edition and reuse" in rendered
    if slug in {"isha-upanishad","kena-upanishad","mundaka-upanishad","aitareya-upanishad"}:
        assert book["language"]=="sa" and edition["license"]=="CC BY-SA 4.0"
        assert any(ch.get("openingNote") for ch in book["chapters"])
        from hooks.reader_books import render
        book_pages=pages(book)
        for page in book_pages:
            body=render(book,page,book_pages)
            assert ("data-reader-opening" in body)==bool(page["part"]==1 and page["chapter"].get("openingNote"))
    for page in pages(book):
        path=page["path"]
        if mode=="enabled":
            rendered=(site/path/"index.html").read_text()
        for verse in page["passages"]:
            anchor=path+"#"+verse["id"]
            assert anchor not in anchors
            anchors.add(anchor)
            if mode=="enabled":
                assert ('id="'+verse["id"]+'"') in rendered
                assert hashlib.sha256(verse["text"].encode()).hexdigest() in rendered
assert len(anchors) == (3805 if "brahma-sutra" in ADDED else 3260) + 7828 + 1643 + 26 + 9 + 130 + 7 + 49 + 113 + 49 + 72 + 35 + 5 + 633 + 205 + 50
if mode == "enabled":
    import re
    from html.parser import HTMLParser
    # Check real generated labels without changing any book data or route.
    reader_html = (site/"reader/index.html").read_text()
    cards = dict(re.findall(r'<article data-reader-edition="([^"]+)"[^>]*>.*?<p>(.*?)</p>', reader_html, re.S))
    assert list(cards) == [book["id"] for book in books]
    for book in books:
        count = len(book["chapters"])
        label = ("43 passages" if book["id"] == "hanuman-chalisa" else
                 f"{count} reading chapter{'' if count == 1 else 's'}")
        assert cards[book["id"]].startswith(label + " · ")
    index_html = (site/"reader/verse-index/index.html").read_text()
    assert "Closing doha · 1 passage</summary>" in index_html
    assert "Closing doha · 1 passages</summary>" not in index_html
    library = (site/"library/index.html").read_text()
    assert 'aria-label="Read here: Narayana Upanishad"' in library
    assert "https://www.wisdomlib.org/hinduism/book/narayana-upanishad" in library
    assert "Read the 1917 original in Sacred Reader" in library
    assert "Read the 1924 original in Sacred Reader" in library
    assert "https://www.wisdomlib.org/hinduism/book/paduka-panchaka-the-five-fold-footstool" in library
    assert "https://gretil.sub.uni-goettingen.de/gretil/corpustei/transformations/html/sa_zvetAzvataropaniSad.htm" in library
    # Original numbered entry ranges are stable; visible title counts need
    # to match the cards after migration, including the full round1 profile.
    shelf_groups = re.split(r'<h2 class="abp-shelf" id="(library-shelf-[0-9]+)">(.*?)</h2>', library, flags=re.S)
    assert len(shelf_groups) == 31
    for number, heading, group in zip(shelf_groups[1::3], shelf_groups[2::3], shelf_groups[3::3]):
        if int(number.rsplit("-", 1)[1]) >= 7:
            count = group.count('<div class="abp-book">')
            assert heading.endswith(f" · {count} {'title' if count == 1 else 'titles'}")
            assert " · Original entries " in heading
            assert f'<a href="#{number}">{heading}</a>' in library
    assert library.count('<div class="abp-book">') == (52 if "brahma-sutra" in ADDED else 53)
    class ExternalResources(HTMLParser):
        def __init__(self, text):
            super().__init__(); self.depth=0; self.links=[]; self.feed(text)
        def handle_starttag(self, tag, attrs):
            a=dict(attrs)
            if tag=="details" and (self.depth or "data-reader-library-resources" in a): self.depth+=1
            if self.depth and tag=="a" and "data-book-action" in a: self.links.append(a)
        def handle_endtag(self, tag):
            if self.depth and tag=="details": self.depth-=1
    resources=ExternalResources((site/"reader/index.html").read_text())
    assert len(resources.links)==(36 if "brahma-sutra" in ADDED else 32)
    malayalam=[link for link in resources.links if "Adhyatma Ramayanam Kilippattu" in link.get("aria-label","")]
    assert {link["data-book-action"] for link in malayalam}=={"open","find_english","find_hindi","listen"}
    chandogya_links=[link for link in resources.links if "Chandogya Upanishad" in link.get("aria-label","")]
    assert {link["data-book-action"] for link in chandogya_links}=={"english","find_text","find_hindi","listen"}
    assert len(chandogya_links)==4 and library.count("data-library-moved-title")== (28 if "brahma-sutra" in ADDED else 27)
    kaivalya=[link for link in resources.links if "Kaivalya Upanishad" in link.get("aria-label","")]
    assert {link["data-book-action"] for link in kaivalya}=={"open","english","find_hindi","listen"}

extra={b["id"]:b for b in books[4:]}
from hooks.reader_corpus_chandogya import validate as validate_chandogya, WITNESS
from hooks.reader_books import saved_passage_index, source_credit
import copy
chandogya=extra["chandogya-upanishad"]
chandogya_raw=json.loads((ADDITIONS/"chandogya-upanishad.json").read_bytes())
chandogya_edition=meta["chandogya-upanishad"]
validate_chandogya(chandogya_raw,chandogya_edition,ADDITIONS)
assert [b["id"] for b in books[-3:]]==["chandogya-upanishad","manache-shlok-1891","kaushitaki-upanishad"]
old_saved=saved_passage_index(books[:-3]);new_saved=saved_passage_index(books[:-2])
assert new_saved["routes"][:len(old_saved["routes"])]==old_saved["routes"]
assert all(new_saved["passages"][k]==v for k,v in old_saved["passages"].items())
assert (len(new_saved["routes"])-len(old_saved["routes"]),len(new_saved["passages"])-len(old_saved["passages"]))==(30,633)
assert chandogya["language"]=="sa" and chandogya_edition["numberedPassages"]==631 and chandogya_edition["ancillaryUnits"]==2
if "brahma-sutra" in ADDED:
    from hooks.reader_translations import review_inventory
    inventory=review_inventory(books)
    assert sum(row["languages"].get("en",{}).get("reviewedPassages",0) for row in inventory["books"].values())==1566
    new_languages=inventory["books"]["chandogya-upanishad"]["languages"]
    assert len(new_languages)==10 and all(row=={"reviewedPassages":0,"missingPassages":633} for row in new_languages.values())
assert [u["id"] for u in chandogya["chapters"][-1]["passages"][-2:]]==["chandogya-closing-invocation","chandogya-colophon"]
chandogya_units={u["id"]:u["text"] for c in chandogya["chapters"] for u in c["passages"]}
assert all(k in chandogya_units for k in ["chandogya-3-15-5","chandogya-4-7-1","chandogya-4-7-2"])
assert chandogya_units["chandogya-2-3-1"].endswith("॥ ४ ॥") and chandogya_units["chandogya-6-6-5"].endswith("॥ ६ ॥")
credit=source_credit(chandogya,lambda path: "../../"+path)
assert all(x in credit for x in (chandogya_edition["sourceUrl"],chandogya_edition["licenseUrl"],WITNESS,"edition-sources-level50.json"))
bad_cases=[]
for field,value in (("language","sa-Latn"),("title","Wrong")):
    bad=copy.deepcopy(chandogya_raw);bad[field]=value;bad_cases.append((bad,chandogya_edition))
for change in (lambda units:units.pop(),lambda units:units[1].update(id=units[0]["id"]),lambda units:units[0].update(text=units[0]["text"]+" ")):
    bad=copy.deepcopy(chandogya_raw);change(bad["chapters"][0]["passages"]);bad_cases.append((bad,chandogya_edition))
for offset in (-1,-2):
    bad=copy.deepcopy(chandogya_raw);bad["chapters"][-1]["passages"].pop(offset);bad_cases.append((bad,chandogya_edition))
for field,value in (("credit",""),("licenseUrl","https://example.com"),("note",""),("sourceUrl","https://example.com"),("supplementary",[])):
    bad=copy.deepcopy(chandogya_edition);bad[field]=value;bad_cases.append((chandogya_raw,bad))
for bad_book,bad_edition in bad_cases:
    try:
        validate_chandogya(bad_book,bad_edition,ADDITIONS)
    except ValueError:
        continue
    raise AssertionError("Chandogya tamper accepted")
print("PASS Chandogya 633 original units / 30 routes, precise preserved IDs, mandatory CC BY-SA credit and 12 negative cases")

from hooks.reader_corpus_manache1891 import validate as validate_manache1891, WITNESS as MANACHE_WITNESS
historic=extra["manache-shlok-1891"]
historic_raw=json.loads((ADDITIONS/"manache-shlok-1891.json").read_bytes())
historic_edition=meta["manache-shlok-1891"]
validate_manache1891(historic_raw,historic_edition,ADDITIONS)
assert historic["language"]=="mr" and len(historic["chapters"])==16
old_index=saved_passage_index(books[:-2]);new_index=saved_passage_index(books[:-1])
assert new_index["routes"][:len(old_index["routes"])]==old_index["routes"]
assert all(new_index["passages"][k]==v for k,v in old_index["passages"].items())
assert (len(new_index["routes"])-len(old_index["routes"]),len(new_index["passages"])-len(old_index["passages"]))==(16,205)
assert len([p for c in extra["manache-shlok"]["chapters"] for p in c["passages"]])==205
assert new_index["passages"]["manache-205"]==old_index["passages"]["manache-205"]
assert historic_raw["chapters"][-1]["passages"][0]["id"]=="manache-shlok-1891-196"
assert "सर्वें" in historic_raw["chapters"][-1]["passages"][0]["text"]
assert "सर्वें" in historic_edition["note"] and "सर्व" in historic_edition["note"]
assert historic_raw["chapters"][-1]["passages"][-1]["id"]=="manache-shlok-1891-205"
assert historic_raw["chapters"][-1]["passages"][-1]["text"].endswith("जय जय रघुवीर समर्थ ॥")
assert all(x in source_credit(historic,lambda path:"../../"+path) for x in (MANACHE_WITNESS,historic_edition["sourceUrl"],historic_edition["licenseUrl"],"edition-sources-level50.json"))
if "brahma-sutra" in ADDED:
    assert len(inventory["books"]["manache-shlok-1891"]["languages"])==10
    assert all(row=={"reviewedPassages":0,"missingPassages":205} for row in inventory["books"]["manache-shlok-1891"]["languages"].values())
for field,value in (("language","sa"),("title","Wrong")):
    bad=copy.deepcopy(historic_raw);bad[field]=value
    try:validate_manache1891(bad,historic_edition,ADDITIONS)
    except ValueError:pass
    else:raise AssertionError("Marathi edition mutation accepted")
for mutate in (lambda d:d["chapters"][0]["passages"].pop(),lambda d:d["chapters"][0]["passages"][0].update(text="invented passage"),lambda d:d["chapters"][-1]["passages"][0].update(text="unrecorded reading"),lambda d:d["chapters"][1]["passages"][0].update(id="manache-shlok-1891-1")):
    bad=copy.deepcopy(historic_raw);mutate(bad)
    try:validate_manache1891(bad,historic_edition,ADDITIONS)
    except ValueError:pass
    else:raise AssertionError("Marathi source mutation accepted")
for field,value in (("licenseUrl","https://example.com"),("note",""),("supplementary",[]),("sourceUrl","https://example.com"),("sourceSha256","0"*64)):
    bad=copy.deepcopy(historic_edition);bad[field]=value
    try:validate_manache1891(copy.deepcopy(historic_raw),bad,ADDITIONS)
    except ValueError:pass
    else:raise AssertionError("Marathi edition metadata mutation accepted")
print("PASS separate 1891 Marathi historical edition: 205 source verses, 16 routes, original IDs preserved, documented variant, no new audio or translation, 11 negative cases")
from hooks.reader_corpus_kaushitaki1861 import validate as validate_kaushitaki, WITNESS as KAUSHITAKI_WITNESS, VARIANTS, passage_credit as kaushitaki_credit
kaushitaki=extra["kaushitaki-upanishad"]
kaushitaki_raw=json.loads((ADDITIONS/"kaushitaki-upanishad.json").read_bytes())
kaushitaki_edition=meta["kaushitaki-upanishad"]
validate_kaushitaki(kaushitaki_raw,kaushitaki_edition,ADDITIONS)
assert kaushitaki["language"]=="sa" and [len(c["passages"]) for c in kaushitaki["chapters"]]==[7,15,8,20]
assert all(c["closingNote"].endswith("॥") for c in kaushitaki["chapters"])
old_index=saved_passage_index(books[:-1]);new_index=saved_passage_index(books)
assert new_index["routes"][:len(old_index["routes"])]==old_index["routes"]
assert all(new_index["passages"][k]==v for k,v in old_index["passages"].items())
assert (len(new_index["routes"])-len(old_index["routes"]),len(new_index["passages"])-len(old_index["passages"]))==(4,50)
assert len([p for c in extra["kaushitaki-upanishad-cowell-1861"]["chapters"] for p in c["passages"]])==49
for (c,n),reading in VARIANTS.items():
    v=kaushitaki["chapters"][c-1]["passages"][n-1]
    assert reading in v["text"] and reading in kaushitaki_credit(kaushitaki,v)
    assert "in.ernet.dli.2015.487077" in kaushitaki_credit(kaushitaki,v)
assert all(x in source_credit(kaushitaki,lambda path:"../../"+path) for x in (KAUSHITAKI_WITNESS,kaushitaki_edition["sourceUrl"],kaushitaki_edition["licenseUrl"],"edition-sources-level50.json"))
if "brahma-sutra" in ADDED:
    assert len(inventory["books"]["kaushitaki-upanishad"]["languages"])==10
    assert all(row=={"reviewedPassages":0,"missingPassages":50} for row in inventory["books"]["kaushitaki-upanishad"]["languages"].values())
if mode=="enabled":
    assert '<h3>Kaushitaki Upanishad</h3>' not in library
    assert library.count('aria-label="Read Kaushitaki Upanishad in Sacred Reader"')==1
    assert 'href="../reader/kaushitaki-upanishad-cowell-1861/"' in library
    assert {link["data-book-action"] for link in resources.links if "Kaushitaki Upanishad" in link.get("aria-label","")}=={"english","find_hindi","find_text","listen"}
for mutate in (
    lambda d:d.update(language="en"),
    lambda d:d.update(title="Wrong"),
    lambda d:d["chapters"][0]["passages"].pop(),
    lambda d:d["chapters"][1]["passages"][3].update(text="altered"),
    lambda d:d["chapters"][3].update(closingNote="altered"),
    lambda d:d["chapters"][1]["passages"][0].update(id="kaushitaki-upanishad-1861-1-1"),
):
    bad=copy.deepcopy(kaushitaki_raw); mutate(bad)
    try:validate_kaushitaki(bad,kaushitaki_edition,ADDITIONS)
    except ValueError:pass
    else:raise AssertionError("Kaushitaki text mutation accepted")
for field,value in (("licenseUrl","https://example.invalid/"),("note",""),("supplementary",[]),("sourceUrl","https://example.invalid/"),("sourceSha256","0"*64),("numberedPassages",49)):
    bad=copy.deepcopy(kaushitaki_edition);bad[field]=value
    try:validate_kaushitaki(copy.deepcopy(kaushitaki_raw),bad,ADDITIONS)
    except ValueError:pass
    else:raise AssertionError("Kaushitaki metadata mutation accepted")
print("PASS Kaushitaki original: 50 source passages, 4 routes, 4 colophons, English 49 retained, 3 documented variants, 12 negative mutations")
from hooks.reader_books import embedded_sections
sections=embedded_sections(books)
assert [(s["start"],s["end"]) for s in sections]==[
    ("valmiki-ramayana/chapter-339/","valmiki-ramayana/chapter-406/"),
    ("mahabharata/chapter-1649/","mahabharata/chapter-1667/"),
    ("mahabharata/chapter-704/","mahabharata/chapter-708/")]
yajna=extra["yajnavalkya-smriti"]
assert meta[yajna["id"]]["sourceSha256"]=="70ae33e3215a7155116110f7f29834bd5b853bb59a78e0e7490e073643eb7a4f"
assert meta[yajna["id"]]["license"]=="CC BY-NC-SA 4.0"
assert [v["id"] for v in yajna["chapters"][0]["passages"]][308]=="yajnavalkya-1-308a"
assert [v["id"] for v in yajna["chapters"][2]["passages"]][283]=="yajnavalkya-3-2831"
assert "historical Dharmaśāstra text, not current law" in meta[yajna["id"]]["note"]
assert all(v["text"].endswith("//") for c in yajna["chapters"] for v in c["passages"])
for chapter in extra["taittiriya-upanishad"]["chapters"][1:]:
    assert chapter["openingNote"].endswith(("śāntiḥ /","śāntiḥ //"))
    assert len(chapter["openingNote"])<500 and "ākāśādikāryam" not in chapter["openingNote"]
assert all("ঘোষা" in ch["openingNote"] for ch in extra["gunamala"]["chapters"])
assert all(len(p["text"])>100 for ch in extra["gunamala"]["chapters"] for p in ch["passages"])
assert extra["manache-shlok"]["chapters"][3]["passages"][0]["text"].endswith("॥७६।")
for slug, offsets in {"yamuna-catuhshloki":[4], "yamuna-stotraratna":[25,25,14]}.items():
    work=extra[slug]
    assert [len(page["passages"]) for page in pages(work)]==offsets
    assert meta[slug]["license"]=="CC BY-NC-SA 4.0"
    assert work["language"]=="sa-Latn"
    for no, passage in enumerate(work["chapters"][0]["passages"],1):
        assert passage["id"]==f"{slug}-{no}" and len(passage["text"].splitlines())==2
hatha=extra["hatha-yoga-pradipika"]
assert len(pages(hatha))==18
assert all(ch.get("openingNote") and ch.get("closingNote") for ch in hatha["chapters"])
for ch in hatha["chapters"]:
    assert [p["id"] for p in ch["passages"]]==[f"hatha-yoga-{ch['number']}-{i}" for i in range(1,len(ch["passages"])+1)]
assert hatha["chapters"][1]["passages"][1]["text"]=="cale vāte calaṃ cittaṃ niścale niścalaṃ bhavet //\nyogī sthāṇutvam āpnoti tato vāyuṃ nirodhayet //"
assert pages(hatha)[-1]["path"]=="reader/hatha-yoga-pradipika/chapter-4/part-5/"
assert pages(hatha)[-1]["passages"][-1]["id"]=="hatha-yoga-4-114"
devi=extra["devi-mahatmya"]
assert all(ch.get("openingNote") and ch.get("closingNote") for ch in devi["chapters"])
for ch in devi["chapters"]:
    assert [p["id"] for p in ch["passages"]]==[f"devi-mahatmya-{ch['number']}-{i}" for i in range(1,len(ch["passages"])+1)]
assert devi["chapters"][9]["passages"][-1]["text"].splitlines()[-1].startswith("jajvaluścāgnayaḥ")
assert pages(devi)[-1]["path"]=="reader/devi-mahatmya/chapter-13/"
assert pages(devi)[-1]["passages"][-1]["id"]=="devi-mahatmya-13-17"
short=books[4];hanuman=pages(short)
assert len(hanuman)==1 and len(hanuman[0]["passages"])==43
assert [x["id"] for x in hanuman[0]["passages"][2:42]]==[f"chalisa-chaupai-{i}" for i in range(1,41)]
assert {t for t in hanuman[0]["sections"].values()}=={"Opening Dohas","Forty Chaupais","Closing Doha"}
katha=next(b for b in books if b["id"]=="katha-upanishad")
assert all(c.get("closingNote") for c in katha["chapters"])
assert "om ity etat" in katha["chapters"][1]["passages"][14]["text"]
if mode=="enabled":
    overview=(site/"works/hanuman-chalisa/index.html").read_text()
    assert "../../reader/hanuman-chalisa/chapter-1/" in overview
print(f"PASS {mode}: {len(anchors):,} edition-pinned anchors, 43 on one Chalisa page, {len(ADDED)-1} full additions, all four inherited books intact")
