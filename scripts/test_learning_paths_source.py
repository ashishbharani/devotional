"""Source-only contract test and unchanged #242 public-anchor verification."""
import base64
import hashlib
import json
from pathlib import Path
import re
import sys
import unittest
from html.parser import HTMLParser

CAND = Path(__file__).resolve().parents[1]
BASE = Path(sys.argv.pop(1))
SITE = Path(sys.argv.pop(1))
sys.path.insert(0, str(CAND))
from hooks.learning_paths import render

class Tags(HTMLParser):
    def __init__(self, markup):
        super().__init__()
        self.rows = []
        self.feed(markup)
    def handle_starttag(self, tag, attrs):
        self.rows.append((tag, dict(attrs)))

class LearningSource(unittest.TestCase):
    def test_existing_anchors_and_witnesses(self):
        x = json.loads((CAND/'data/learning-paths.json').read_text())
        stories = Tags((SITE/'guides/childrens-story-corner/index.html').read_text())
        self.assertEqual([l['id'] for l in x['lessons']], ['welcome','friendship','service'])
        self.assertEqual(x['schema'], 1)
        self.assertEqual(x['compare']['kind'],'distinct-literary-tradition')
        refs = []
        for lesson in x['lessons']:
            self.assertEqual(lesson['read']['route'], 'guides/childrens-story-corner/')
            self.assertEqual(sum(row.get('id') == lesson['read']['anchor'] for _, row in stories.rows), 1)
            self.assertRegex(lesson['promptHi'], r'[\u0900-\u097f]')
            refs += lesson['sources']
        refs.append(x['compare'])
        self.assertEqual(len(refs), 6)
        for ref in refs:
            book = ref['book']
            chapter = ref['chapter']
            anchor = ref['anchor']
            source = BASE/'data'/'reader-books'/'valmiki-ramayana.json' if book=='valmiki-ramayana' else BASE/'data'/'reader-additions'/f'{book}.json'
            obj = json.loads(source.read_text())
            self.assertEqual(obj['language'],ref['language'])
            # The Hanuman Reader page combines the electronic witness’s internal chapter groups.
            hits = [(c,p) for c in obj['chapters'] for p in c['passages'] if p['id']==anchor]
            self.assertEqual(len(hits),1)
            ch, passage = hits[0]
            if book == 'valmiki-ramayana':
                self.assertEqual(ch['number'], chapter)
                self.assertEqual(ch['sourceRevision'],ref['revision'])
                self.assertEqual(ref['citation'], f'https://sa.wikisource.org/w/index.php?oldid={ref["revision"]}')
            elif book == 'hanuman-chalisa':
                witness=json.loads((BASE/'data/reader-additions/edition-sources.json').read_text())['editions'][book]
                self.assertEqual(ref['citation'], witness['sourceUrl'])
                self.assertIn(ref['revision'], witness['sourceUrl'])
            else:
                editions=json.loads((BASE/'data/reader-additions/adhyatma-ramayanam-kilippattu-revisions.json').read_text())
                self.assertTrue(any(p['revision']==ref['revision'] and p['revisionUrl']==ref['citation'] for p in editions['sourcePages']))
            html=Tags((SITE/f'reader/{book}/chapter-{chapter}/index.html').read_text())
            matches=[a for t,a in html.rows if t=='article' and a.get('id')==anchor]
            self.assertEqual(len(matches),1)
            self.assertIn('data-reader-source-sha256',matches[0])

    def test_render_scope(self):
        markup=render()
        tags=Tags(markup).rows
        hrefs=[a['href'] for t,a in tags if t=='a' and 'href' in a]
        self.assertEqual(len(hrefs),18)
        self.assertEqual(sum(t=='li' and 'data-learning-lesson' in a for t,a in tags),3)
        self.assertEqual(sum(t=='p' and a.get('lang')=='hi' for t,a in tags),4)
        self.assertEqual(sum(t=='input' and a.get('data-learning-mark') is not None for t,a in tags),3)
        scripts=[a for t,a in tags if t=='script']
        self.assertEqual(len(scripts),1)
        raw=(CAND/'docs/javascripts/hdc-learning-paths.js').read_bytes()
        self.assertEqual(scripts[0]['integrity'],'sha256-'+base64.b64encode(hashlib.sha256(raw).digest()).decode())
        styles=[a for t,a in tags if t=='link' and a.get('rel')=='stylesheet']
        self.assertEqual(len(styles),1)
        css=(CAND/'docs/stylesheets/learning-paths.css').read_bytes()
        self.assertEqual(styles[0]['integrity'],'sha256-'+base64.b64encode(hashlib.sha256(css).digest()).decode())
        self.assertIn('and path.name != "hdc-learning-paths.js"', (CAND/'hooks/generate.py').read_text())
        self.assertIn('noscript',markup)
        self.assertNotIn('iframe',markup)
        self.assertNotIn('form action=',markup)
        self.assertEqual(sum(t=='details' and 'hdc-practice-details' in a.get('class','') for t,a in tags),4)
        for href in hrefs:
            if not href.startswith('../../'): continue
            route, _, anchor=href.removeprefix('../../').partition('#')
            page=SITE/route/'index.html'
            self.assertTrue(page.is_file(),href)
            if anchor:
                self.assertEqual(sum(a.get('id')==anchor for _,a in Tags(page.read_text()).rows),1,href)
        gate=(CAND/'hooks/generate.py').read_text()
        self.assertIn('os.getenv("HDC_LEARNING_PATHS_PREVIEW") == "1"',gate)
        self.assertIn('withheld.update({"tools/learning-paths/index.md", "javascripts/hdc-learning-paths.js", "stylesheets/learning-paths.css"})',gate)
        self.assertIn('robots: noindex,nofollow',(CAND/'docs/tools/learning-paths/index.md').read_text())

if __name__=='__main__': unittest.main()
