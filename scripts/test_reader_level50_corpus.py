"""Validate the exact Adyar historical original, not a blended recension."""
from pathlib import Path
import hashlib, html, json, os, sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1",HDC_CINEMATIC_REVIEW="1",HDC_ROUND1_PREVIEW="1")
from hooks.reader_books import load_books,pages,render,contents,addition_assets,saved_passage_index
from hooks.reader_corpus_level50 import KA,PREFIX,WITNESS,SOURCE_URL,TEXT_HASH,WITNESS_HASH,RIGHTS,OPENING,validate
from hooks.reader_translations import review_inventory
all_with_kena=load_books()
assert len(all_with_kena)==34 and all_with_kena[-1]["id"]=="kena-upanishad-muller-1879"
all_current_with_maitri=all_with_kena[:-1]
assert len(all_current_with_maitri)==33 and all_current_with_maitri[-1]["id"]=="maitri-upanishad-muller-1884"
all_current_with_telang=all_current_with_maitri[:-1]
assert len(all_current_with_telang)==32 and all_current_with_telang[-1]["id"]=="sanatsujatiya-telang-1882"
all_current_with_muller=all_current_with_telang[:-1]
assert len(all_current_with_muller)==31 and all_current_with_muller[-1]["id"]=="shvetashvatara-upanishad-muller-1884"
all_loaded_books=all_current_with_muller[:-1]
assert len(all_loaded_books)==30 and all_loaded_books[-1]["id"]=="kaushitaki-upanishad-cowell-1861"
all_current_books=all_loaded_books[:-1]
assert len(all_current_books)==29 and all_current_books[-1]["id"]=="paduka-panchaka"
complete_books=all_current_books[:-1]
assert len(complete_books)==28 and complete_books[-1]["id"]=="shvetashvatara-upanishad"
all_books=complete_books[:-1]
assert len(all_books)==27 and all_books[-1]["id"]=="narayana-upanishad"
books=all_books[:-1]
assert len(books)==26 and books[-1]["id"]==KA
book=books[-1]; old=saved_passage_index(books[:-1]); new=saved_passage_index(books)
assert new["routes"][:len(old["routes"])]==old["routes"]
assert all(new["passages"][k]==v for k,v in old["passages"].items())
assert len(new["passages"])-len(old["passages"])==26 and len(new["routes"])-len(old["routes"])==2
assert all(not v["reviewedPassages"] for v in review_inventory(all_with_kena)["books"][KA]["languages"].values())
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

# Exact CC0 Narayana source, all five numbered and four ancillary units.
from hooks.reader_corpus_narayana import SLUG, SOURCE, SHA, project, validate as validate_narayana
from hooks import reader_authentic_recordings as authentic
import copy
book=all_books[-1]; old=saved_passage_index(books); new=saved_passage_index(all_books)
assert new["routes"][:len(old["routes"])]==old["routes"]
assert all(new["passages"][k]==v for k,v in old["passages"].items())
assert len(new["passages"])-len(old["passages"])==9 and len(new["routes"])-len(old["routes"])==1
raw=(ROOT/"data/reader-additions"/SOURCE).read_bytes(); assert hashlib.sha256(raw).hexdigest()==SHA
expected, print_pages=project(raw); assert expected=={k:book[k] for k in expected}
assert [len(p["passages"]) for p in pages(book)]==[9]
assert len(set(p["id"] for p in book["chapters"][0]["passages"]))==9
assert book["edition"]["numberedPassages"]==5 and book["edition"]["ancillaryUnits"]==4
assert all(not v["reviewedPassages"] for v in review_inventory(all_with_kena)["books"][SLUG]["languages"].values())
assert authentic.coverage_for_book(book, pages(book))["state"]=="unavailable"
body=render(book,pages(book)[0],pages(book)); assert body.count('data-reader-passage-source')==9 and body.count('data-reader-passage ')==9
assert "CC0 1.0 Universal" in body and "edition-sources-level50.json" in body and "1948 printed source witness" in body
for passage in expected["chapters"][0]["passages"]:
    assert hashlib.sha256(passage["text"].encode()).hexdigest() in body
    assert "<br>".join(html.escape(x) for x in passage["text"].split("\n")) in body
    assert all(f'/iishaadi-vinshottropnissdh/{n+15}/' in body for n in print_pages[passage["id"]])
for mutation in ("digest","text","extent"):
    edition=copy.deepcopy(book["edition"]); altered=copy.deepcopy(expected)
    if mutation=="digest":edition["sourceSha256"]="0"*64
    elif mutation=="text":altered["chapters"][0]["passages"][2]["text"]+=" अ"
    else:altered["chapters"][0]["passages"].pop()
    try:validate_narayana(altered,edition,ROOT/"data/reader-additions")
    except ValueError:pass
    else:raise AssertionError("Tampered Narayana source passed")
print("PASS Narayana exact five numbered + four separately labelled original units, source CC0, 151–152 proofing links, inherited IDs/routes, no translation/audio claim and tamper rejection")

# Exact print-based complete original Śvetāśvatara, added without changing previous books.
from hooks.reader_corpus_shvetashvatara import SLUG as SHVETA, SOURCE as SHVETA_SOURCE, SHA as SHVETA_SHA, project as project_shveta, validate as validate_shveta, URL as SHVETA_URL
book=complete_books[-1]; old=saved_passage_index(all_books); new=saved_passage_index(complete_books)
assert new['routes'][:len(old['routes'])]==old['routes']
assert len(new['routes'])-len(old['routes'])==7
assert all(new['passages'][k]==v for k,v in old['passages'].items())
assert len(new['passages'])-len(old['passages'])==130
raw=(ROOT/'data/reader-additions'/SHVETA_SOURCE).read_bytes(); assert hashlib.sha256(raw).hexdigest()==SHVETA_SHA
expected,print_pages=project_shveta(raw); assert expected=={k:book[k] for k in expected}
assert [len(ch['passages']) for ch in book['chapters']]==[21,19,23,24,16,27]
assert [len(p['passages']) for p in pages(book)]==[21,19,23,24,16,25,2]
assert book['edition']['numberedPassages']==113 and book['edition']['ancillaryUnits']==17
assert {k:v['reviewedPassages'] for k,v in review_inventory(all_with_kena)['books'][SHVETA]['languages'].items() if v['reviewedPassages']} == {'en':12}
assert authentic.coverage_for_book(book,pages(book))['state']=='unavailable'
for page in pages(book):
    body=render(book,page,pages(book))
    assert body.count('data-reader-passage-source')==len(page['passages'])
    assert body.count('data-reader-passage ')==len(page['passages'])
    assert 'CC0 1.0 Universal' in body and 'edition-sources-level50.json' in body and '1917 printed source' in body
    assert 'data-reader-transliteration' not in body
    for verse in page['passages']:
        assert f'id="{verse["id"]}"' in body
        assert hashlib.sha256(verse['text'].encode()).hexdigest() in body
        assert '<br>'.join(html.escape(x) for x in verse['text'].split('\n')) in body
        assert all(f'{SHVETA_URL}/page/n{p+13}/mode/1up' in body for p in print_pages[verse['id']])
for mutation in ('digest','text','extent','rights'):
    edition=copy.deepcopy(book['edition']); altered=copy.deepcopy(expected)
    if mutation=='digest':edition['sourceSha256']='0'*64
    elif mutation=='text':altered['chapters'][0]['passages'][4]['text']+=' अ'
    elif mutation=='extent':altered['chapters'][-1]['passages'].pop()
    else:edition['licenseUrl']='https://creativecommons.org/licenses/by/4.0/'
    try:validate_shveta(altered,edition,ROOT/'data/reader-additions')
    except ValueError:pass
    else:raise AssertionError('Tampered Shvetashvatara source passed')
print('PASS Shvetashvatara exact 1917 113 numbered + 17 ancillary units, 7 chapter/part routes, five source page bridges, inherited routes/IDs, twelve owner-approved historical parallels, no audio claim, tamper rejection')

from hooks.reader_corpus_paduka1924 import SLUG as PADUKA, SOURCE as PADUKA_SOURCE, WITNESS_HASH as PADUKA_HASH, PAGES as PADUKA_PAGES, LEAVES as PADUKA_LEAVES, URL as PADUKA_URL, project as project_paduka, validate as validate_paduka
book=all_current_books[-1]; raw=(ROOT/'data/reader-additions'/PADUKA_SOURCE).read_bytes(); assert hashlib.sha256(raw).hexdigest()==PADUKA_HASH
expected,locators=project_paduka(raw); assert expected=={k:book[k] for k in expected}
old=saved_passage_index(complete_books); new=saved_passage_index(all_current_books)
assert new['routes']==old['routes']+[['reader/paduka-panchaka/chapter-1/','Paduka Panchaka']]
assert all(new['passages'][k]==v for k,v in old['passages'].items()) and len(new['passages'])-len(old['passages'])==7
assert not any(v['reviewedPassages'] for v in review_inventory(all_with_kena)['books'][PADUKA]['languages'].values())
assert authentic.coverage_for_book(book,pages(book))['state']=='unavailable'
assert len(pages(book))==1 and len(pages(book)[0]['passages'])==7
body=render(book,pages(book)[0],pages(book)); assert body.count('data-reader-passage-source')==7 and body.count('data-reader-passage ')==7
assert '1924 printed source' in body and 'pagination inferred' in body and 'edition-sources-level50.json' in body
for passage,p,l in zip(pages(book)[0]['passages'],PADUKA_PAGES,PADUKA_LEAVES):
    assert locators[passage['id']]==(p,l) and f'{PADUKA_URL}/page/n{l}/mode/1up' in body
    assert hashlib.sha256(passage['text'].encode()).hexdigest() in body
    assert '<br>'.join(html.escape(row) for row in passage['text'].split('\n')) in body
for mutation in ('digest','text','extent','rights'):
    edition=copy.deepcopy(book['edition']); altered=copy.deepcopy(expected)
    if mutation=='digest': edition['sourceSha256']='0'*64
    elif mutation=='text': altered['chapters'][0]['passages'][3]['text']+=' अ'
    elif mutation=='extent': altered['chapters'][0]['passages'].pop()
    else: edition['licenseUrl']='https://creativecommons.org/licenses/by/4.0/'
    try: validate_paduka(altered,edition,ROOT/'data/reader-additions')
    except ValueError: pass
    else: raise AssertionError('Tampered Paduka source passed')
print('PASS Paduka Panchaka separate exact 1924 seven numbered verses, seven source locators, earlier IDs unchanged, no translation/audio claim, tamper rejection')

# Cowell is a standalone translation, not a Sanskrit edition or aligned pack.
from hooks.reader_corpus_cowell1861 import (
    SLUG as COWELL, SOURCE as COWELL_WITNESS, URL as COWELL_URL,
    project as project_cowell, validate as validate_cowell,
)
cowell=all_loaded_books[-1]
expected, locators=project_cowell((ROOT/'data/reader-additions'/COWELL_WITNESS).read_bytes())
assert expected=={k:cowell[k] for k in expected}
old=saved_passage_index(all_current_books)
new=saved_passage_index(all_loaded_books)
assert new['routes'][:len(old['routes'])]==old['routes']
assert all(new['passages'][k]==v for k,v in old['passages'].items())
assert (len(new['routes'])-len(old['routes']),len(new['passages'])-len(old['passages']))==(4,49)
assert [len(p['passages']) for p in pages(cowell)]==[7,15,8,19]
assert authentic.coverage_for_book(cowell,pages(cowell))['state']=='unavailable'
assert not any(v['reviewedPassages'] for v in review_inventory(all_with_kena)['books'][COWELL]['languages'].values())
for page in pages(cowell):
    body=render(cowell,page,pages(cowell))
    assert 'Historical English translation reader' in body and 'lang="en" translate="no"' in body
    assert 'data-reader-parallel-controls' not in body and 'data-reader-listen' not in body
    assert body.count('data-reader-passage-source')==len(page['passages'])
    for passage in page['passages']:
        assert passage['id'] in body and hashlib.sha256(passage['text'].encode()).hexdigest() in body
        assert all(f'#page={q}' in body for q in locators[passage['id']][1])
for mutation in ('digest','text','extent','rights'):
    edition=copy.deepcopy(cowell['edition']); altered=copy.deepcopy(expected)
    if mutation=='digest': edition['sourceSha256']='0'*64
    elif mutation=='text': altered['chapters'][0]['passages'][3]['text']+=' altered'
    elif mutation=='extent': altered['chapters'][-1]['passages'].pop()
    else: edition['licenseUrl']='https://creativecommons.org/licenses/by/4.0/'
    try:validate_cowell(altered,edition,ROOT/'data/reader-additions')
    except ValueError:pass
    else:raise AssertionError('Tampered Cowell translation passed')
print('PASS Cowell 1861 exact standalone English edition: 49 paragraphs, four chapter routes, retained IDs, source locators, explicit historical scope, no audio/parallel claim, tamper rejection')

from hooks.reader_corpus_muller1884 import (
    SLUG as MULLER, SOURCE as MULLER_WITNESS, project as project_muller,
    validate as validate_muller,
)
muller=all_current_with_muller[-1]
expected, locators=project_muller((ROOT/'data/reader-additions'/MULLER_WITNESS).read_bytes())
assert expected=={k:muller[k] for k in expected}
old=saved_passage_index(all_loaded_books);new=saved_passage_index(all_current_with_muller)
assert new['routes'][:len(old['routes'])]==old['routes']
assert all(new['passages'][k]==v for k,v in old['passages'].items())
assert (len(new['routes'])-len(old['routes']),len(new['passages'])-len(old['passages']))==(6,113)
assert [len(p['passages']) for p in pages(muller)]==[16,17,21,22,14,23]
assert authentic.coverage_for_book(muller,pages(muller))['state']=='unavailable'
assert not any(v['reviewedPassages'] for v in review_inventory(all_with_kena)['books'][MULLER]['languages'].values())
for page in pages(muller):
    body=render(muller,page,pages(muller))
    assert 'Historical English translation reader' in body and 'lang="en" translate="no"' in body
    assert 'data-reader-historical-english' in body
    assert 'data-reader-parallel-controls' not in body and 'data-reader-listen' not in body
    assert body.count('data-reader-passage-source')==len(page['passages'])
    for passage in page['passages']:
        assert passage['id'] in body and hashlib.sha256(passage['text'].encode()).hexdigest() in body
        assert all(f'#page={q}' in body for q in locators[passage['id']][1])
assert 'separate 1917 Sanskrit edition' in contents(muller)
for mutation in ('digest','text','extent','rights'):
    edition=copy.deepcopy(muller['edition']); altered=copy.deepcopy(expected)
    if mutation=='digest':edition['sourceSha256']='0'*64
    elif mutation=='text':altered['chapters'][0]['passages'][3]['text']+=' altered'
    elif mutation=='extent':altered['chapters'][-1]['passages'].pop()
    else:edition['licenseUrl']='https://creativecommons.org/licenses/by/4.0/'
    try:validate_muller(altered,edition,ROOT/'data/reader-additions')
    except ValueError:pass
    else:raise AssertionError('Tampered Müller translation passed')
print('PASS Müller 1884 historical English: 113 numbered passages, six chapters, source locators, distinct historical edition, no aligned/audio claim and tamper rejection')

# Owner-approved historical partial Chapter 1 only; original and standalone remain distinct.
from hooks.reader_translations import collect, SHVET_PACK
from hooks.reader_books import render, pages, load_books
import html, re
all_books = load_books()
index, assets = collect(all_books)
assert index["books"]["shvetashvatara-upanishad"]["languages"]["en"]["reviewedPassages"] == 12
assert not index["books"]["shvetashvatara-upanishad-muller-1884"]["languages"]
pack = json.loads(assets["assets/reader-translations/shvetashvatara-upanishad/en.json"])
assert set(pack["translations"]) == {f"shvetashvatara-upanishad-1917-1-{n}" for n in range(1,17) if n not in {2,9,14,16}}
s = next(b for b in all_books if b["id"]=="shvetashvatara-upanishad")
p = pages(s)
body = render(s,p[0],p,{"en":pack})
assert body.count('data-reader-translation-context="en"') == 12
assert body.count('Source and editorial review') == 24
for unit in pack["translations"].values():
    assert re.sub(r"\*([^*]+)\*",r"<em>\1</em>",html.escape(unit["text"])) in body
print("PASS Śvetāśvatara Ch1: twelve exact historical parallels, four holds, distinct editions, noJS and dynamic source contexts")
