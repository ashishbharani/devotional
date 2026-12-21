"""Validate generated discovery against actual canonical groups and work anchors."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
import sys
import json
from jinja2 import Environment, FileSystemLoader

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from hooks import generate


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links, self.images, self.ids, self.works, self.pathways = [], [], set(), {}, []
        self.options = {}
        self.select = None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'select' and a.get('name') in {'category', 'language', 'form'}:
            self.select = a['name']
            self.options[self.select] = []
        if tag == 'option' and self.select and a.get('value'):
            self.options[self.select].append(a['value'])
        if a.get('id'):
            assert a['id'] not in self.ids, ('duplicate ID', a['id'])
            self.ids.add(a['id'])
        if tag == 'a' and a.get('href'):
            self.links.append(a['href'])
            if 'data-featured-work-id' in a:
                self.works[a['data-featured-work-id']] = a['href']
        if tag == 'img':
            self.images.append(a)
        if 'data-discovery-pathway' in a:
            self.pathways.append(int(a['data-discovery-pathway']))

    def handle_endtag(self, tag):
        if tag == 'select':
            self.select = None


site = ROOT / 'site'
html = (site / 'explore/index.html').read_text(encoding='utf-8')
page = Page(html)
data = generate.load()
compact = json.loads((site / 'assets/works-index.json').read_text(encoding='utf-8'))
assert page.options == {
    'category': [str(n) for n in sorted({row[1] for row in compact['places']})],
    'language': compact['langs'],
    'form': compact['forms'],
}, 'rendered options must match canonical search exactly'
assert '<!-- HDC_DISCOVERY_FILTERS -->' not in html
assert page.pathways == [12, 3, 7, 5, 9]
for category in data['categories']:
    if category['num'] in page.pathways:
        for group in category['merged']:
            assert '../' + group['url'] in page.links, ('missing canonical group', group['name'])
assert set(page.works) == {'HDL2-CWID-25F980F2BD34A2107382', 'HDL2-CWID-E73C30069833764A47B2'}
parsed = {}
checked = 0
for href in page.links:
    url = urlsplit(urljoin('https://example.test/devotional/explore/', href))
    if url.hostname != 'example.test':
        continue
    assert url.path.startswith('/devotional/'), href
    path = site / unquote(url.path.removeprefix('/devotional/'))
    path = path / 'index.html' if path.is_dir() else path
    assert path.is_file(), ('broken path', href)
    if url.fragment:
        if path not in parsed:
            parsed[path] = Page(path.read_text(encoding='utf-8'))
        assert unquote(url.fragment) in parsed[path].ids, ('broken anchor', href)
    checked += 1
for cwid, href in page.works.items():
    url = urlsplit(href)
    assert url.fragment == 'work-' + cwid
    destination = site / url.path.removeprefix('../') / 'index.html'
    text = destination.read_text(encoding='utf-8')
    assert f'data-work-id="{cwid}" id="work-{cwid}"' in text
    assert text.count(f'id="work-{cwid}"') == 1
portraits = [i for i in page.images if 'abp-deity-portrait' in i.get('class', '')]
assert len(portraits) == 4
for image in portraits:
    assert image.get('loading') == 'lazy' and image.get('alt')
    assert (site / image['src'].removeprefix('../')).is_file()
assert '<!-- HDC_DISCOVERY_PATHS -->' not in html
print(f'PASS five complete canonical pathways, four approved portraits, two exact work landings and {checked} existing links')


# Context is visible without script and deliberately outside the primary nav.
# Test the exact template in the base CI lane as well as built link targets.
context = Environment(loader=FileSystemLoader(ROOT / "theme"), autoescape=True).get_template(
    "partials/editorial-context.html"
)
context_config = {"extra": {"navigation_base": "/devotional/"}}
guide_parent = "/devotional/explore/#collection-reading-guides"
assert "collection-reading-guides" in page.ids
for md in sorted((ROOT / "docs" / "guides").rglob("*.md")):
    rel = md.relative_to(ROOT / "docs")
    route = str(rel.parent if rel.name == "index.md" else rel.with_suffix("")) + "/"
    html = context.render(route=route, config=context_config)
    assert Page(html).links == [guide_parent], route
    assert "Collection guide" in html and "<nav" not in html, route
for route in ("rules/", "legend/"):
    html = context.render(route=route, config=context_config)
    assert Page(html).links == ["/devotional/about/"] and "Publication method" in html, route
    assert "<nav" not in html
for route in ("", "welcome/", "404.html", "offline/", "tools/", "reader/bhagavad-gita/chapter-1/"):
    assert not context.render(route=route, config=context_config).strip(), route

sources = (
    ("rules/", generate.page_rules(data), "../legend/", "Read the publication legend"),
    ("legend/", generate.page_legend(data), "../master-index/", "Browse the devotional catalogue"),
    ("guides/devotional-forms/", (ROOT / "docs/guides/devotional-forms.md").read_text(encoding="utf-8"),
     "../../categories/10-devotional-literary-forms-and-genres/", "Browse works by devotional form"),
)
for route, source, href, label in sources:
    marker = f'<a class="abp-btn" data-editorial-primary href="{href}">{label}</a>'
    assert source.count(marker) == 1, route
    destination = urlsplit(urljoin("https://example.test/devotional/" + route, href)).path
    assert (site / destination.removeprefix("/devotional/") / "index.html").is_file(), route
print("PASS editorial context for all Guides and Rules/Legend, three exact contextual actions, neutral recovery and unchanged primary navigation")
