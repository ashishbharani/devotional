"""Check actual generated breadcrumb URLs and preview-only private-page metadata."""
from collections import Counter
from gzip import decompress
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET
import json
import sys

assert sys.argv[1:] in [['enabled'], ['disabled']]
enabled = sys.argv[1] == 'enabled'
site = Path(__file__).resolve().parent.parent / 'site'


class Head(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.data, self.meta, self.canonical = [], {}, None
        self.in_json = self.in_title = False
        self.title = ""
        self.feed(text.split('</head>', 1)[0])

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'title':
            self.in_title = True
        if tag == 'script':
            self.in_json = a.get('type') == 'application/ld+json'
        if tag == 'meta':
            self.meta[a.get('name', a.get('property'))] = a.get('content', '')
        if tag == 'link' and a.get('rel') == 'canonical':
            self.canonical = a.get('href')

    def handle_endtag(self, tag):
        if tag == 'title':
            self.in_title = False
        if tag == 'script':
            self.in_json = False

    def handle_data(self, text):
        if self.in_title:
            self.title += text
        if self.in_json and text.strip():
            self.data.append(json.loads(text))


count = 0
all_titles, indexed, withheld = Counter(), set(), set()
maintenance = 0
xml = (site / 'sitemap.xml').read_bytes()
assert decompress((site / 'sitemap.xml.gz').read_bytes()) == xml
namespace = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
locs = [loc.text for loc in ET.fromstring(xml).iter(namespace + 'loc')]
assert len(set(locs)) == len(locs), 'Repetitive canonical URLs in sitemap'
for file in site.rglob('*.html'):
    text = file.read_text(encoding='utf-8')
    head = Head(text)
    title = head.title.strip()
    all_titles[title] += 1
    assert title and head.meta['og:title'] == head.meta['twitter:title'] == title, file
    assert [o['name'] for o in head.data if o.get('@type') == 'WebPage'] == [title], file
    robots = head.meta.get('robots', '').replace(',', ' ').casefold().split()
    blocked = 'none' in robots or 'noindex' in robots
    if head.canonical:
        (withheld if blocked else indexed).add(head.canonical)
    if file.relative_to(site).parts[0] == 'development':
        maintenance += 1
        assert blocked and head.canonical, file
    breadcrumbs = [o for o in head.data if o.get('@type') == 'BreadcrumbList']
    assert len(breadcrumbs) <= 1, file
    if not enabled:
        assert not breadcrumbs, file
    if breadcrumbs:
        items = breadcrumbs[0]['itemListElement']
        assert [i['position'] for i in items] == list(range(1, len(items) + 1)), file
        assert [i['name'] for i in items[:2]] == ['Home', 'Devotional Works'], file
        assert len(items) in (3, 4) and items[-1]['item'] == head.canonical, file
        for item in items:
            url = urlsplit(item['item'])
            assert url.scheme == 'https' and url.netloc == 'ashishbharani.github.io', file
            assert url.path.startswith('/devotional/'), file
            target = site / unquote(url.path[len('/devotional/'):])
            if target.is_dir():
                target = target / 'index.html'
            assert target.is_file(), (file, item)
        count += 1
assert set(locs) == indexed, (sorted(set(locs) - indexed)[:5], sorted(indexed - set(locs))[:5])
assert not (set(locs) & withheld), 'Noindex URLs are not navigation sitemaps'
collisions = [title for title, n in all_titles.items() if n > 1]
assert not collisions, collisions[:5]
assert maintenance >= 20
material = json.loads((site / 'search/search_index.json').read_text(encoding='utf-8'))
assert not any(doc['location'].startswith('development/') for doc in material['docs'])
help_page = site / 'help/index.html'
technical_page = site / 'development/index.html'
help_html = help_page.read_text(encoding='utf-8')
technical_html = technical_page.read_text(encoding='utf-8')
assert Head(help_html).canonical in locs
assert Head(technical_html).canonical not in locs
assert Head(technical_html).meta['robots'] == 'noindex,follow'
assert 'Help using Divine Hindu Cosmos' in help_html and 'Suggestion / Report Issue' in help_html
assert 'Archived preview and integration checks' in technical_html

error = (site / '404.html').read_text(encoding='utf-8')
assert Head(error).meta['robots'] == 'noindex,follow'
for route in ('find/', 'master-index/', 'library/', 'tools/feedback/'):
    assert f'href="/devotional/{route}"' in error, route
category = 'categories/01-deities-sub-deities-and-divine-forms/agni/index.html'
agni = Head((site / category).read_text(encoding='utf-8'))
assert agni.title.startswith('AGNI · 1. Deities'), agni.title
assert agni.canonical.endswith('/' + category.removesuffix('index.html'))
if enabled:
    assert count > 2000, count
    private = (site / 'journeys/index.html').read_text(encoding='utf-8')
    assert Head(private).meta['robots'] == 'noindex,nofollow'
    assert 'data-share-page' not in private
    assert 'Synthetic private note' not in private
    assert not (site / 'templates/editorial-article.html').exists()
print(f'PASS SEO structure ({sys.argv[1]}): {sum(all_titles.values())} distinct document titles, {len(locs)} indexable sitemap URLs, {len(withheld)} kept reachable but excluded, {maintenance} maintenance pages, {count} canonical breadcrumbs and 404 recovery')
