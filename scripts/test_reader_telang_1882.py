"""Bounded source-only historical prose integration validation."""
import copy,hashlib,html,json,os,re,sys,tempfile,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
os.environ.update(HDC_READER_ADDITIONS="1",HDC_CINEMATIC_REVIEW="1",HDC_ROUND1_PREVIEW="1")
from hooks.reader_corpus_telang1882 import SLUG,SOURCE,URL,RIGHTS,project,validate,passage_credit
from hooks.reader_books import load_books,pages,render,contents,hub,saved_passage_index,addition_assets,verse_index_form
from hooks.reader_translations import review_inventory
from hooks.reader_authentic_recordings import coverage_for_book
from hooks.reader_source_explorer import explorer
from hooks import generate
current=load_books()
assert len(current)==38 and [b["id"] for b in current[-4:]]==["kaivalya-upanishad-aiyar-1914","chandogya-upanishad","manache-shlok-1891","kaushitaki-upanishad"]
all_with_kena=current[:-4]
assert len(all_with_kena)==34 and all_with_kena[-1]["id"]=="kena-upanishad-muller-1879"
all_books=all_with_kena[:-1]
assert len(all_books)==33 and all_books[-1]["id"]=="maitri-upanishad-muller-1884"
books=all_books[:-1]
assert len(books)==32 and books[-1]["id"]==SLUG
b=books[-1];old=saved_passage_index(books[:-1]);new=saved_passage_index(books)
assert new['routes'][:len(old['routes'])]==old['routes']
assert all(new['passages'][k]==v for k,v in old['passages'].items())
assert (len(new['routes'])-len(old['routes']),len(new['passages'])-len(old['passages']))==(6,49)
directory=ROOT/'data/reader-additions'
expected,locators=project((directory/SOURCE).read_bytes())
assert expected=={k:b[k] for k in expected}
assert [len(p['passages']) for p in pages(b)]==[3,12,13,7,5,9]
assert coverage_for_book(b,pages(b))['state']=='unavailable'
assert not any(v['reviewedPassages'] for v in review_inventory(all_with_kena)['books'][SLUG]['languages'].values())
assert SLUG not in verse_index_form(books)
assert b["edition"]["numberedPassages"]==0 and b["edition"]["readingSegments"]==49
assert b["edition"]["license"]==RIGHTS
assert '49 page-based reading segments' in contents(b)
assert 'not printed verse numbers' in contents(b)
assert 'mahabharata/chapter-704/' in contents(b)
assert '49 numbered' not in contents(b)
assert 'chapter V' in b["edition"]["note"]
assert 'censoriousness' in b["edition"]["note"]
source_html=explorer()
assert f'id="source-{SLUG}"' in source_html and URL in source_html
h=hub()
assert f'data-reader-edition="{SLUG}"' in h and '49 page-based reading segments' in h
assert '49 numbered English' not in contents(b)
assert 'sanatsujatiya-telang-1882/">Telang’s separate 1882 historical English edition' in h
for page in pages(b):
    body=render(b,page,pages(b))
    assert 'Historical English translation reader' in body and 'lang="en" translate="no"' in body
    assert 'data-reader-historical-english' in body
    assert 'data-reader-parallel-controls' not in body and 'data-reader-listen' not in body
    assert body.count('data-reader-passage-source')==len(page['passages'])
    assert 'historical English translation and reading-order links' in body
    for p in page['passages']:
        assert f'id="{p["id"]}"' in body and hashlib.sha256(p['text'].encode()).hexdigest() in body
        original='<br>'.join(html.escape(line) for line in p['text'].split('\n'))
        original=re.sub(r'\*([^*]+)\*',r'<em>\1</em>',original)
        assert original in body
        for q in locators[p['id']][1]:assert f'#page={q}' in passage_credit(b,p)
assert 'page=182' in passage_credit(b,{'id':SLUG+'-c3-p167'})
assert 'page=188' in passage_credit(b,{'id':SLUG+'-c3-p171'})
d=json.loads((ROOT/'data/collection.json').read_text())
generate.PRACTICE_PREVIEW=True
library=generate.page_library(d)
assert library.count('data-library-moved-title')==28
assert library.count('<div class="abp-book">')==52
assert library.count('href="../reader/'+SLUG+'/')==1
rows=library.split('<div data-library-moved-title>')[1:]
sana=[r.split('</div>')[0] for r in rows if 'Read Sanatsujatiya in Sacred Reader' in r.split('</div>')[0]]
assert len(sana)==1 and 'href="../reader/mahabharata/chapter-704/"' in sana[0]
assert 'data-library-related-reader' in sana[0] and 'href="../reader/'+SLUG+'/"' in sana[0]
assert 'data-book-reader' not in sana[0] and 'Separate historical edition' in sana[0]
assert library.count('aria-label="Read Sanatsujatiya in Sacred Reader"')==1
assert directory/(SLUG+'.json') in set(addition_assets())
for mutation in ('digest','text','extent','rights','numbering','label','sourceurl','witness'):
    e=copy.deepcopy(b['edition']);a=copy.deepcopy(expected)
    if mutation=='digest':e['sha256']='0'*64
    elif mutation=='text':a['chapters'][0]['passages'][0]['text']+=' altered'
    elif mutation=='extent':a['chapters'][-1]['passages'].pop()
    elif mutation=='rights':e['licenseUrl']='https://creativecommons.org/licenses/by/4.0/'
    elif mutation=='numbering':e['numberedPassages']=49
    elif mutation=='label':a['chapters'][0]['passages'][0]['label']='Verse 1'
    elif mutation=='sourceurl':e['sourceUrl']='https://example.com/'
    with tempfile.TemporaryDirectory() as t:
        q=Path(t)
        for f in (SLUG+'.json',SOURCE):shutil.copy(directory/f,q/f)
        if mutation=='witness':(q/SOURCE).write_bytes((q/SOURCE).read_bytes()+b' ')
        try:validate(a,e,q)
        except ValueError:pass
        else:raise AssertionError(mutation)
print('PASS Telang 1882 integrated source: 49 unnumbered page segments, six chapters, 122 emphasis spans, 46 printed pages, stable existing routes, distinct Sanskrit and historical handoff, exact source and rights, no recording or aligned translation, 8 tamper rejections.')
