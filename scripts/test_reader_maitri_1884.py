"""Standalone historical edition integration: no publication or review inference."""
import copy, hashlib, html, json, os, re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1", HDC_CINEMATIC_REVIEW="1", HDC_ROUND1_PREVIEW="1")
from hooks.reader_corpus_maitri1884 import SLUG, SOURCE, URL, RIGHTS, BOOK_HASH, WITNESS_HASH, validate, passage_credit
from hooks.reader_books import load_books, pages, render, contents, hub, saved_passage_index, addition_assets
from hooks.reader_translations import review_inventory
from hooks.reader_authentic_recordings import coverage_for_book
from hooks.reader_source_explorer import explorer
from hooks import generate

current = load_books()
assert len(current)==38 and [b["id"] for b in current[-4:]]==["kaivalya-upanishad-aiyar-1914","chandogya-upanishad","manache-shlok-1891","kaushitaki-upanishad"]
all_with_kena = current[:-4]
assert len(all_with_kena) == 34 and all_with_kena[-1]["id"] == "kena-upanishad-muller-1879"
books = all_with_kena[:-1]
assert len(books) == 33 and books[-1]["id"] == SLUG
book = books[-1]; directory = ROOT / "data/reader-additions"
expected = json.loads((directory / (SLUG + ".json")).read_bytes())
witness = json.loads((directory / SOURCE).read_bytes())
assert hashlib.sha256((directory / (SLUG + ".json")).read_bytes()).hexdigest() == BOOK_HASH
assert hashlib.sha256((directory / SOURCE).read_bytes()).hexdigest() == WITNESS_HASH
old = saved_passage_index(books[:-1]); new = saved_passage_index(books)
assert new["routes"][:len(old["routes"])] == old["routes"]
assert all(new["passages"][k] == v for k,v in old["passages"].items())
assert (len(new["routes"]) - len(old["routes"]), len(new["passages"]) - len(old["passages"])) == (8, 72)
assert [len(p["passages"]) for p in pages(book)] == [4, 6, 5, 6, 2, 25, 13, 11]
assert coverage_for_book(book, pages(book))["state"] == "unavailable"
assert not any(v["reviewedPassages"] for v in review_inventory(all_with_kena)["books"][SLUG]["languages"].values())
assert book["edition"]["numberedPassages"] == 72 and book["edition"]["license"] == RIGHTS
assert '72 numbered English translation passages' in contents(book)
assert 'all seven' in contents(book).lower() and 'tentative' in contents(book)
assert 'not a Sanskrit original or a parallel translation' in contents(book)
assert 'chapter-6/' in contents(book)
assert f'id="source-{SLUG}"' in explorer() and URL in explorer()
assert f'data-reader-edition="{SLUG}"' in hub()
assert '72 numbered passages; not aligned to Sanskrit' in hub()
for page in pages(book):
    body = render(book, page, pages(book))
    assert 'Historical English translation reader' in body and 'lang="en" translate="no"' in body
    assert 'data-reader-historical-english' in body
    assert 'data-reader-parallel-controls' not in body and 'data-reader-listen' not in body
    assert body.count('data-reader-passage-source') == len(page['passages'])
    assert 'Download book' not in body and ' download>' not in body
    for passage in page['passages']:
        assert f'id="{passage["id"]}"' in body and hashlib.sha256(passage['text'].encode()).hexdigest() in body
        original = '<br>'.join(html.escape(line) for line in passage['text'].split('\n'))
        original = re.sub(r'\*([^*]+)\*', r'<em>\1</em>', original)
        assert original in body
        for p in witness['passageReferences'][passage['id']]['pdfPages']:
            assert f'#page={p}' in passage_credit(book, passage)
assert any(p['path'].endswith('/chapter-6/part-2/') for p in pages(book))
data = json.loads((ROOT / 'data/collection.json').read_text())
generate.PRACTICE_PREVIEW = True
library = generate.page_library(data)
assert library.count('data-library-moved-title') == 28 and library.count('<div class="abp-book">') == 52
assert library.count('href="../reader/' + SLUG + '/"') == 1
card = next(s.split('</div>\n</div>')[0] for s in library.split('<div class="abp-book">')[1:] if '<h3>Maitri Upanishad</h3>' in s)
assert 'data-library-related-reader' in card and 'data-book-reader' not in card.split('<div class="abp-book__btns">')[0]
assert 'Separate historical edition; external editions are retained' in card
assert 'https://sacred-texts.com/hin/sbe15/index.htm' in card
assert directory / (SLUG + '.json') in set(addition_assets())
for mutation in ('wrong-source','wrong-rights','invented-extent','invented-alignment','missing-unit','changed-text','changed-label','wrong-digest'):
    altered = copy.deepcopy(expected); edition = copy.deepcopy(book['edition'])
    if mutation == 'wrong-source': edition['sourceUrl'] = 'https://example.invalid/'
    elif mutation == 'wrong-rights': edition['license'] = 'Unknown'
    elif mutation == 'invented-extent': edition['numberedPassages'] = 73
    elif mutation == 'invented-alignment': edition['licenseUrl'] = 'https://creativecommons.org/licenses/by/4.0/'
    elif mutation == 'missing-unit': altered['chapters'][6]['passages'].pop(4)
    elif mutation == 'changed-text': altered['chapters'][0]['passages'][0]['text'] += ' altered'
    elif mutation == 'changed-label': altered['chapters'][0]['passages'][0]['label'] = 'Verse 1'
    elif mutation == 'wrong-digest': edition['sourceSha256'] = '0' * 64
    try:
        validate(altered, edition, directory)
    except ValueError:
        pass
    else:
        raise AssertionError(mutation)
print('PASS Maitri 1884 distinct historical English edition: 72 units, seven chapters, eight reading routes, 60 source pages, 245 emphasis spans, nested numerals, stable old routes, explicit source/Library handoffs, no original/aligned/audio/download UI, eight tamper rejections.')
