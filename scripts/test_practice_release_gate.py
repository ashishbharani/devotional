"""Assert preview inclusion AND absence from default public builds."""
from pathlib import Path
import sys
import json
import re

assert sys.argv[1:] in [['enabled'], ['disabled'], ['festival-release']]
living = sys.argv[1] == 'festival-release'
enabled = sys.argv[1] != 'disabled'
site = Path(__file__).resolve().parent.parent / 'site'
home = (site / 'index.html').read_text(encoding='utf-8')
worker = (site / 'sw.js').read_text(encoding='utf-8')
shell = json.loads(re.search(r'^const SHELL = (.+);', worker, re.MULTILINE).group(1))
bundle_file = site / 'assets/stylesheet-bundle.json'
assert bundle_file.exists() == enabled
bundled = json.loads(bundle_file.read_text(encoding='utf-8')) if enabled else {'sources': []}
if enabled:
    assert bundled['bundle'] in home and bundled['bundle'] in shell
    assert (site / bundled['bundle']).is_file()
for route in ('reader', 'journeys', 'explore', 'tools',
              'tools/temple-directory', 'tools/festival-recipe-cards',
              'tools/sacred-rivers-ghats'):
    assert (site / route / 'index.html').exists() == enabled, route
for asset in ('javascripts/abp-local-state.js', 'stylesheets/practice.css',
              'javascripts/abp-practice-loader.js', 'javascripts/abp-discovery.js',
              'javascripts/abp-sharing.js', 'javascripts/abp-japa-history.js',
              'javascripts/abp-section-shortcuts.js'):
    if asset.startswith('stylesheets/'):
        assert (asset in [item['path'] for item in bundled['sources']]) == enabled, asset
    else:
        expected_asset = Path(asset).name if asset in ('javascripts/abp-local-state.js', 'javascripts/abp-practice-loader.js') else asset
        assert (expected_asset in home) == enabled, asset
    assert (asset in worker) == enabled, asset
# The small loader is included in practice profiles. The larger controllers
# must not become eager Home dependencies, but must remain in the offline shell.
deferred = {
    'javascripts/abp-practice.js': ('reader/bhagavad-gita/chapter-2', 'data-reader'),
    'javascripts/abp-journeys.js': ('journeys', 'data-journey'),
}
loader_path = 'javascripts/abp-practice-loader.js'
assert (loader_path in shell) == enabled, loader_path
graph = json.loads(re.search(r'^const PRACTICE_GRAPH = (.+);', worker, re.MULTILINE).group(1))
assert bool(graph) == enabled
if enabled:
    import base64
    from hashlib import sha256
    names = {'abp-local-state.js', 'abp-practice-loader.js', 'abp-practice.js', 'abp-journeys.js'}
    assert {Path(item).name for item in graph} == names
    directories = {str(Path(item).parent) for item in graph}
    assert len(directories) == 1
    directory = directories.pop()
    assert re.fullmatch(r'javascripts/practice-[0-9a-f]{64}', directory)
    for asset, integrity in graph.items():
        assert asset in shell
        assert integrity == 'sha256-' + base64.b64encode(sha256((site / asset).read_bytes()).digest()).decode('ascii')
        assert (site / asset).read_bytes() == (site / 'javascripts' / Path(asset).name).read_bytes()
    for name in ('abp-local-state.js', 'abp-practice-loader.js'):
        path = directory + '/' + name
        assert f'{path}" integrity="{graph[path]}"' in home
        assert f'javascripts/{name}"' not in home
    loader = (site / directory / 'abp-practice-loader.js').read_text(encoding='utf-8')
for asset, (route, marker) in deferred.items():
    assert asset not in home, f'Controller loaded eagerly on Home: {asset}'
    assert (asset in shell) == enabled, f'Offline controller gate: {asset}'
    if enabled:
        assert (site / asset).is_file(), asset
        rendered = (site / route / 'index.html').read_text(encoding='utf-8')
        path = directory + '/abp-practice-loader.js'
        assert f'{path}" integrity="{graph[path]}"' in rendered and marker in rendered, route
        assert f'data-hdc-practice-graph="{Path(directory).name}"' in rendered, route
        assert f'javascripts/{Path(loader_path).name}"' not in rendered, route
        assert asset not in rendered, f'Controller loaded eagerly on {route}: {asset}'
        assert f"path:'{Path(asset).name}'" in loader and f'[{marker}]' in loader, asset
sources = [item['path'] for item in bundled['sources']]
assert ('stylesheets/festivals.css' in sources) == (enabled and not living)
assert ('stylesheets/living-festivals.css' in sources) == living
for asset in ('javascripts/abp-festivals.js', 'stylesheets/festivals.css', 'assets/festivals/themes.mjs'):
    assert (asset in shell) == (enabled and not living), asset
assert ('javascripts/abp-festivals.js' in home) == (enabled and not living)
for asset in ('javascripts/abp-living-festivals.js', 'stylesheets/living-festivals.css', 'assets/festivals/living-policy.json',
              'assets/festivals/puja-muhurta.mjs', 'assets/festivals/puja-muhurta-registry.json'):
    assert (asset in shell) == living, asset
assert ('javascripts/abp-living-festivals.js' in home) == living
if living:
    policy = json.loads((site / 'assets/festivals/living-policy.json').read_text(encoding='utf-8'))
    assert policy['enabled'] is True and policy['previewEnabled'] is False
    assert 'Festival appearance — development preview' not in home
    assert 'data-living-puja' in (site / 'panchang/index.html').read_text(encoding='utf-8')
assert 'Devotional Sanctuary' not in home
assert not (site / 'sanctuary/index.html').exists()
assert 'sanctuary/' not in worker
assert ('class="hdc-daily-reader-tab"' in home) == enabled
assert 'Open the Sacred Reader' not in home
assert 'Festival appearance (preview)' not in home
assert ('data-festival-experience' in home) == (enabled and not living)
assert ('data-living-festival' in home) == living
assert ('data-share-page' in home) == enabled
assert ('data-daily-reader' in home) == enabled
for minutes in (5,10,20):
    assert f'sanctuary/?minutes={minutes}' not in worker
for asset in ('sitemap.xml', 'search/search_index.json'):
    assert (asset in shell) == enabled, asset
assert 'assets/i18n.json' in shell, 'PR56 base interface dictionary is available offline in both build modes'
for code in ('hi', 'mr', 'gu', 'bn', 'pa', 'te', 'kn', 'ml', 'ta'):
    assert f'assets/translations/{code}.json' not in shell, 'full language packs remain selected-language, on-demand assets'
assert any(asset.startswith('assets/javascripts/workers/search.') for asset in shell) == enabled
assert 'assets/works-index.json' not in shell and 'assets/universal-search.json' not in shell and 'assets/universal-search-lite.json' not in shell, 'large universal payload pair remains on demand'
assert 'data-panchang-view="summary"' in home, 'existing Daily Darshan must remain'
japa = (site / 'japa-counter/index.html').read_text(encoding='utf-8')
assert ('data-japa-history-enabled' in japa) == enabled
assert ('data-japa-history' in japa) == enabled
assert ('japa-counter/' in shell) == enabled
registry = site / 'assets/section-shortcuts.json'
assert registry.exists() == enabled
assert 'assets/section-shortcuts.json' not in shell, 'section metadata remains on demand'
category = next((site / 'categories').glob('*/index.html')).read_text(encoding='utf-8')
assert ('data-section-shortcut-control' in category) == enabled
if enabled:
    assert 'data-section-shortcut-list' in (site / 'journeys/index.html').read_text(encoding='utf-8')
print(f'PASS practice release gate: {sys.argv[1]}')
