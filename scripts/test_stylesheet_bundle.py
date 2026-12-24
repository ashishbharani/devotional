"""Delivery equivalence, URL compatibility and exact generated cascade audit."""
import base64
import hashlib
import json
from pathlib import Path
import tempfile
import posixpath
from urllib.parse import urlsplit
from stylesheet_bundle import CSS_URL, READER_HUB_STYLE, LEARNING_PATH_STYLE, local_styles, publish_bundle, rebase_css

assert rebase_css('a{background:url("../images/a.webp?v=2#x")}', 'assets/stylesheets/main.css') == 'a{background:url("../assets/images/a.webp?v=2#x")}'
for value in ('data:image/svg+xml,%3Csvg%3E', 'https://example.org/a.svg', '/devotional/a.svg', '#mark'):
    original = 'a{background:url("' + value + '")}'
    assert rebase_css(original, 'stylesheets/a.css') == original
temp_root = Path(__file__).resolve().parent.parent / 'work' / 'stylesheet-bundle-tests'
temp_root.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=temp_root) as directory:
    root = Path(directory).resolve()
    assert root.is_relative_to(temp_root.resolve())
    for name in ('stylesheets', 'assets', 'nested'):
        (root / name).mkdir()
    (root / 'stylesheets/a.css').write_text('a{color:red}', encoding='utf-8')
    (root / 'stylesheets/b.css').write_text('a{color:gold}', encoding='utf-8')
    links = '<link rel="stylesheet" href="stylesheets/a.css"><link rel="stylesheet" href="stylesheets/b.css"><link rel="stylesheet" href="https://example.org/font.css">'
    (root / 'index.html').write_text(links, encoding='utf-8')
    (root / 'nested/index.html').write_text(links.replace('href="stylesheets/', 'href="../stylesheets/'), encoding='utf-8')
    (root / '404.html').write_text(links.replace('href="stylesheets/', 'href="/devotional/stylesheets/'), encoding='utf-8')
    bundle = publish_bundle(root, '/devotional/')
    assert 'href="/devotional/' + bundle + '"' in (root / '404.html').read_text(encoding='utf-8')
    assert (root / bundle).read_text(encoding='utf-8') == 'a{color:red}\na{color:gold}'
    assert 'https://example.org/font.css' in (root / 'index.html').read_text(encoding='utf-8')
    for target in ('index.html','nested/index.html','404.html'):
        assert 'href="/devotional/' + bundle + '"' in (root / target).read_text(encoding='utf-8')
    assert [name for _, name in local_styles((root / 'nested/index.html').read_text(encoding='utf-8'), 'nested', '/devotional/')] == [bundle]
    assert (root / 'stylesheets/a.css').read_text(encoding='utf-8') == 'a{color:red}'
    manifest = json.loads((root / 'assets/stylesheet-bundle.json').read_text(encoding='utf-8'))
    assert [item['path'] for item in manifest['sources']] == ['stylesheets/a.css', 'stylesheets/b.css']
    assert manifest['sources'][0]['sha256'] == hashlib.sha256(b'a{color:red}').hexdigest()
    # Only the exact Reader hub route may retain the trailing scoped style.
    for file in ('index.html', 'nested/index.html', '404.html'):
        (root / file).write_text(links if file == 'index.html' else links.replace('href="stylesheets/', 'href="../stylesheets/' if file.startswith('nested/') else 'href="/devotional/stylesheets/'), encoding='utf-8')
    (root / 'reader').mkdir()
    (root / READER_HUB_STYLE).write_text('.sc-reader-hub-hero{color:gold}', encoding='utf-8')
    reader_links = links.replace('href="stylesheets/', 'href="../stylesheets/') + '<link rel="stylesheet" href="../' + READER_HUB_STYLE + '">'
    (root / 'reader/index.html').write_text(reader_links, encoding='utf-8')
    assert publish_bundle(root, '/devotional/') == bundle
    assert [name for _, name in local_styles((root / 'reader/index.html').read_text(), 'reader', '/devotional/')] == [bundle, READER_HUB_STYLE]
    for file in ('index.html', 'nested/index.html', '404.html'):
        (root / file).write_text(links if file == 'index.html' else links.replace('href="stylesheets/', 'href="../stylesheets/' if file.startswith('nested/') else 'href="/devotional/stylesheets/'), encoding='utf-8')
    (root / 'reader/index.html').write_text(reader_links, encoding='utf-8')
    (root / 'nested/index.html').write_text(reader_links, encoding='utf-8')
    try:
        publish_bundle(root, '/devotional/')
        raise AssertionError('Direct Reader style on another page must fail closed')
    except ValueError as error:
        assert 'cascade' in str(error)
    # Wrong name and wrong position cannot become separate route styles.
    for rejected in (reader_links.replace(READER_HUB_STYLE, 'stylesheets/b.css'), '<link rel="stylesheet" href="../' + READER_HUB_STYLE + '">' + links.replace('href="stylesheets/', 'href="../stylesheets/')):
        for file in ('index.html', 'nested/index.html', '404.html'):
            (root / file).write_text(links if file == 'index.html' else links.replace('href="stylesheets/', 'href="../stylesheets/' if file.startswith('nested/') else 'href="/devotional/stylesheets/'), encoding='utf-8')
        (root / 'reader/index.html').write_text(rejected, encoding='utf-8')
        try:
            publish_bundle(root, '/devotional/')
            raise AssertionError('Wrong reader stylesheet name/order must fail closed')
        except ValueError as error:
            assert 'cascade' in str(error)
    (root / 'index.html').write_text(links, encoding='utf-8')
    (root / 'nested/index.html').write_text('<link rel="stylesheet" href="../stylesheets/b.css">', encoding='utf-8')
    try:
        (root / '404.html').unlink()
        publish_bundle(root)
        raise AssertionError('Different cascade must not be silently reordered')
    except ValueError as error:
        assert 'cascade' in str(error)
# The guided route's additional CSS is a separate reviewed, trailing SRI asset.
# It must never join the global bundle or become legal anywhere else.
guide_bytes = b'.hdc-learning-lessons{color:inherit}'
guide_sri = 'sha256-' + base64.b64encode(hashlib.sha256(guide_bytes).digest()).decode('ascii')
def guide_fixture(case):
    with tempfile.TemporaryDirectory(dir=temp_root) as directory:
        root = Path(directory).resolve()
        for name in ('stylesheets', 'assets', 'tools/learning-paths', 'other'):
            (root / name).mkdir(parents=True, exist_ok=True)
        (root / 'stylesheets/a.css').write_text('a{color:red}')
        (root / 'stylesheets/b.css').write_text('a{color:gold}')
        head = '<link rel="stylesheet" href="stylesheets/a.css"><link rel="stylesheet" href="stylesheets/b.css">'
        (root / 'index.html').write_text(head)
        if case != 'missing':
            (root / LEARNING_PATH_STYLE).write_bytes(guide_bytes)
        shared = head.replace('href="stylesheets/', 'href="../../stylesheets/')
        scoped = '<link rel="stylesheet" href="../../' + LEARNING_PATH_STYLE + '" integrity="' + guide_sri + '" crossorigin="anonymous">'
        if case == 'invalid-sri':
            scoped = scoped.replace(guide_sri, 'sha256-invalid')
        if case == 'missing-crossorigin':
            scoped = scoped.replace(' crossorigin="anonymous"', '')
        if case == 'wrong-order':
            markup = scoped + shared
        elif case == 'missing-tag':
            markup = shared
        else:
            markup = shared + scoped
        page = root / 'tools/learning-paths/index.html'
        if case == 'outside-route':
            page = root / 'other/index.html'
            markup = markup.replace('../../stylesheets/', '../stylesheets/')
        page.write_text(markup)
        if case == 'valid':
            bundle = publish_bundle(root, '/devotional/')
            assert (root / bundle).read_bytes() == b'a{color:red}\na{color:gold}'
            assert [name for _, name in local_styles(page.read_text(), 'tools/learning-paths', '/devotional/')] == [bundle, LEARNING_PATH_STYLE]
            assert scoped in page.read_text(), 'Exact separate SRI tag must remain unchanged'
            assert [name for _, name in local_styles((root / 'index.html').read_text(), '', '/devotional/')] == [bundle]
            assert LEARNING_PATH_STYLE not in [item['path'] for item in json.loads((root / 'assets/stylesheet-bundle.json').read_text())['sources']]
        else:
            try:
                publish_bundle(root, '/devotional/')
                raise AssertionError('Unexpected guided stylesheet accepted: ' + case)
            except ValueError as error:
                assert 'cascade' in str(error) or 'stylesheet integrity' in str(error) or 'Missing approved guided learning stylesheet' in str(error), str(error)
for case in ('valid', 'wrong-order', 'outside-route', 'missing', 'invalid-sri', 'missing-crossorigin', 'missing-tag'):
    guide_fixture(case)
site = Path(__file__).resolve().parent.parent / 'site'
manifest_file = site / 'assets/stylesheet-bundle.json'
if manifest_file.exists():
    manifest = json.loads(manifest_file.read_text(encoding='utf-8'))
    content = (site / manifest['bundle']).read_bytes()
    assert hashlib.sha256(content).hexdigest()[:16] in manifest['bundle']
    expected = '\n'.join(rebase_css((site / item['path']).read_bytes().decode('utf-8'), item['path']) for item in manifest['sources'])
    assert content == expected.encode('utf-8')
    for match in CSS_URL.finditer(content.decode('utf-8')):
        value = match.group(2) if match.group(1) else match.group(3)
        parsed = urlsplit(value)
        if not value or value.startswith('#') or parsed.scheme or parsed.netloc:
            continue
        if parsed.path.startswith('/'):
            assert parsed.path.startswith(manifest['sitePath'])
            resource = parsed.path[len(manifest['sitePath']):]
        else:
            resource = posixpath.normpath(posixpath.join('stylesheets', parsed.path))
        assert (site / resource).is_file(), resource
    for item in manifest['sources']:
        assert hashlib.sha256((site / item['path']).read_bytes()).hexdigest() == item['sha256']
    for target in site.rglob('*.html'):
        text = target.read_text(encoding='utf-8')
        styles = local_styles(text, target.parent.relative_to(site).as_posix(), manifest['sitePath'])
        if target.relative_to(site).as_posix() == 'assets/scripture-companion/recitation-studio.html':
            # The downloadable tool must render on its own, including offline.
            assert not styles and '<style>' in text, target
            assert '<link rel="stylesheet"' not in text and '@import' not in text, target
            continue
        expected_styles = [manifest['bundle']]
        if target.relative_to(site).as_posix() == 'reader/index.html' and 'sc-reader-hub-hero' in text:
            expected_styles.append(READER_HUB_STYLE)
        if target.relative_to(site).as_posix() == 'tools/learning-paths/index.html':
            expected_styles.append(LEARNING_PATH_STYLE)
            digest = 'sha256-' + base64.b64encode(hashlib.sha256((site / LEARNING_PATH_STYLE).read_bytes()).digest()).decode('ascii')
            assert 'integrity="' + digest + '"' in styles[-1][0].group()
            assert 'crossorigin="anonymous"' in styles[-1][0].group()
        assert [name for _, name in styles] == expected_styles, target
print('PASS stylesheet delivery: original bytes/order, rebased paths, nested links, external fonts, cascade guards and generated audit')
