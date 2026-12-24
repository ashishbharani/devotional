"""Fail-closed gate for a separately scoped, local-only guided learning path."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from hooks import generate

assert sys.argv[1:] in [['contract'], ['enabled'], ['disabled']]
mode = sys.argv[1]
flags = {'HDC_READER_ADDITIONS': '1', 'HDC_CINEMATIC_REVIEW': '1',
         'HDC_ROUND1_PREVIEW': '1', 'HDC_LEARNING_PATHS_PREVIEW': '1'}
# Real gate function: even a complete practice/Reader staging profile cannot
# expose this guide without its separate explicit approval flag.
for practice, omitted in [(True, None), (False, None), *[(True, k) for k in flags]]:
    env = {k: v for k, v in flags.items() if k != omitted}
    with patch.dict(os.environ, env, clear=True), patch.object(generate, 'PRACTICE_PREVIEW', practice):
        assert generate.learning_paths_enabled() is (practice and omitted is None), (practice, omitted)
print('PASS real guide gate requires all four environment flags and practice; default-OFF retained')
if mode == 'contract':
    sys.exit(0)

site = Path(os.environ.get('HDC_SITE_DIR', ROOT/'site')).resolve()
enabled = mode == 'enabled'
route = 'tools/learning-paths/'
script = 'javascripts/hdc-learning-paths.js'
style = 'stylesheets/learning-paths.css'
gateway = ['tools/', 'tools/first-visit/', 'tools/family-practice-cards/', 'journeys/']
base = 'https://ashishbharani.github.io/devotional/'
class Tags(HTMLParser):
    def __init__(self, text):
        super().__init__(); self.rows=[]; self.feed(text)
    def handle_starttag(self, tag, attrs): self.rows.append((tag, dict(attrs)))
def hrefs(text, page):
    return [urljoin(base+page,a.get('href','')) for t,a in Tags(text).rows if t=='a' and a.get('href')]
def exact_sri(p):
    return 'sha256-'+base64.b64encode(hashlib.sha256((site/p).read_bytes()).digest()).decode('ascii')
for p in [route+'index.html', script, style]:
    assert (site/p).is_file() == enabled, p
worker=(site/'sw.js').read_text()
shell=json.loads(re.search(r'^const SHELL = (.+);',worker,re.M).group(1))
assert not any(p in shell for p in [route,script,style]), 'Optional guide remains on demand'
bundle=site/'assets/stylesheet-bundle.json'
if bundle.is_file():
    assert style not in [row['path'] for row in json.loads(bundle.read_text())['sources']]
sitemap=(site/'sitemap.xml').read_text()
assert base+route not in sitemap, 'Noindex guide is not a searchable scripture edition'
for p in gateway:
    file=site/p/'index.html'
    if enabled: assert file.is_file(), p
    if file.is_file():
        hits=hrefs(file.read_text(),p).count(base+route)
        assert hits == int(enabled),(p,hits)
# Neither controller nor scoped stylesheet may be emitted on unrelated pages.
for p in ['', 'find/', 'reader/', 'panchang/', 'library/', *gateway]:
    f=site/p/'index.html'
    if f.is_file():
        text=f.read_text()
        assert script not in text and style not in text and 'data-learning-path=' not in text,p
if enabled:
    page=(site/route/'index.html').read_text()
    rows=Tags(page).rows
    assert ('meta',{'name':'robots','content':'noindex,nofollow'}) in rows
    assert sum(t=='li' and 'data-learning-lesson' in a for t,a in rows)==3
    assert sum(t=='input' and 'data-learning-mark' in a for t,a in rows)==3
    assert sum(t=='p' and a.get('lang')=='hi' for t,a in rows)==4
    for tag,attr,name in [('script','src',script),('link','href',style)]:
        matches=[a for t,a in rows if t==tag and a.get(attr,'').endswith(name)]
        assert len(matches)==1 and matches[0]['integrity']==exact_sri(name)
        assert matches[0].get('crossorigin')=='anonymous'
    # The guide itself contains no form submission, frame, audio or video.
    # Global navigation/search markup may have its existing form, so limit
    # this assertion to the page-scoped original guide section.
    guide=page.split('data-learning-path=',1)[1].split('</section>',1)[0]
    assert not re.search(r'<(?:iframe|audio|video|form)\b',guide,re.I)
    assert 'not encrypted or synchronized' in guide
    assert 'distinct literary tradition' in guide
else:
    # No dangling optional guide markup in a default or disabled build.
    for p in gateway:
        f=site/p/'index.html'
        if f.is_file():assert 'Guided learning paths' not in f.read_text(), p
print('PASS guided learning built release gate:',mode)
