"""Source-only checks with exact prior artifact; built-site absence checks after qualification."""
import ast
import hashlib
import os
from pathlib import Path
import re
import sys
from html.parser import HTMLParser

ROOT=Path(__file__).resolve().parents[1]
BASE=Path(sys.argv[1]).resolve()
SITE=Path(sys.argv[2]).resolve()
sys.path.insert(0,str(BASE))
from hooks import reader_books as old

class Tags(HTMLParser):
    def __init__(self,body):
        super().__init__()
        self.rows=[]
        self.feed(body)
    def handle_starttag(self,tag,attrs): self.rows.append((tag,dict(attrs)))

# Execute the exact candidate function with unchanged actual release dependencies.
candidate=ast.parse((ROOT/'hooks/reader_books.py').read_text())
func=next(n for n in candidate.body if isinstance(n,ast.FunctionDef) and n.name=='offline_gita_link')
scope=dict(vars(old))
exec(compile(ast.Module(body=[func],type_ignores=[]),'candidate-offline-gita-link','exec'),scope)
render=scope['offline_gita_link']
os.environ.update(HDC_READER_ADDITIONS='1',HDC_CINEMATIC_REVIEW='1',HDC_ROUND1_PREVIEW='1')
relative=lambda p:'../../'+p
book={'id':'bhagavad-gita'}
for i in range(1,19):
    page={'chapter':{'number':i}}
    previous=Tags((SITE/f'reader/bhagavad-gita/chapter-{i}/index.html').read_text())
    old_link=[a for t,a in previous.rows if t=='a' and 'download' in a and 'reader-offline/' in a.get('href','')]
    assert len(old_link)==1
    assert old_link[0]['href'].endswith(f'bhagavad-gita-chapter-{i}.txt')
    old_save=[a for t,a in previous.rows if t=='button' and 'data-save-offline' in a]
    assert len(old_save)==1
    body=render(book,page,relative)
    new=Tags(body)
    assert not any(t=='a' and 'download' in a for t,a in new.rows)
    assert 'Download Sanskrit chapter' not in body
    save=[a for t,a in new.rows if t=='button' and 'data-save-offline' in a]
    assert len(save)==1
    assert save[0]['data-offline-chapter']==str(i)
    assert 'hidden' in save[0]
    assert save[0]['data-size']==old_save[0]['data-size']
    assert save[0]['data-sha256']==old_save[0]['data-sha256']
    raw=(SITE/f'assets/reader-offline/bhagavad-gita-chapter-{i}.txt').read_bytes()
    assert len(raw)==int(save[0]['data-size'])
    assert hashlib.sha256(raw).hexdigest()==save[0]['data-sha256']
    assert len([a for t,a in new.rows if t=='a' and 'tools/offline-shelf' in a.get('href','')])==1
os.environ.pop('HDC_ROUND1_PREVIEW')
assert render(book,{'chapter':{'number':1}},relative)==''
os.environ['HDC_ROUND1_PREVIEW']='1'
assert render({'id':'hanuman-chalisa'},{'chapter':{'number':1}},relative)==''
print('PASS 18 actual #242 chapter assets, exact size/SHA preservation, download links removed, Save/Open Offline Shelf kept, disabled and unrelated route unchanged')

if len(sys.argv)>3:
    built=Path(sys.argv[3]).resolve()
    for p in built.rglob('*.html'):
        raw=p.read_bytes()
        assert not re.search(rb'Download\s+(?:Sanskrit chapter|(?:this |the )?book)', raw, re.I),p
        if b'data-offline-save' not in raw: continue
        tags=Tags(raw.decode())
        assert not any(t=='a' and 'download' in a and 'reader-offline/' in a.get('href','') for t,a in tags.rows),p
    print('PASS all built routes contain no explicit book/chapter download control')
