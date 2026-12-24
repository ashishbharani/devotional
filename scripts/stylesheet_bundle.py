"""Preview-only delivery of unchanged, ordered local CSS as one cacheable asset."""
import base64
import hashlib
import json
import posixpath
import re
from html.parser import HTMLParser
from urllib.parse import urlsplit

READER_HUB_STYLE = "stylesheets/hdc-reader-hub-family.css"
LEARNING_PATH_STYLE = "stylesheets/learning-paths.css"

LINK = re.compile(r'<link\b[^>]*>', re.I)
CSS_URL = re.compile(r'url\(\s*(?:([\'"])(.*?)\1|([^)]*?))\s*\)', re.I | re.S)


class Link(HTMLParser):
    def handle_starttag(self, tag, attrs):
        self.attrs = dict(attrs)


def local_styles(text, directory, site_path='/'):
    found = []
    for match in LINK.finditer(text):
        parser = Link()
        parser.feed(match.group())
        attrs = parser.attrs
        if attrs.get('rel') != 'stylesheet':
            continue
        href = urlsplit(attrs.get('href', ''))
        if href.scheme or href.netloc:
            continue
        if attrs.get('media') or attrs.get('title') or 'disabled' in attrs:
            raise ValueError('Conditional local stylesheet cannot be bundled')
        if href.path.startswith('/'):
            if not href.path.startswith(site_path):
                raise ValueError('Stylesheet outside site scope')
            name = posixpath.normpath(href.path[len(site_path):])
        else:
            name = posixpath.normpath(posixpath.join(directory, href.path))
        if name.startswith('../') or href.query or href.fragment:
            raise ValueError('Unsupported local stylesheet address')
        found.append((match, name))
    return found


def rebase_css(css, source):
    def replace(match):
        value = match.group(2) if match.group(1) else match.group(3)
        url = urlsplit(value)
        if not value or value.startswith(('/', '#')) or url.scheme or url.netloc:
            return match.group()
        destination = posixpath.normpath(posixpath.join(posixpath.dirname(source), url.path))
        relative = posixpath.relpath(destination, 'stylesheets')
        return 'url("' + relative + ('?' + url.query if url.query else '') + ('#' + url.fragment if url.fragment else '') + '")'
    return CSS_URL.sub(replace, css)


def publish_bundle(site, site_path='/'):
    """Keep original files/URLs; fail closed if a page has a different cascade."""
    home = (site / 'index.html').read_text(encoding='utf-8')
    names = [name for _, name in local_styles(home, '', site_path)]
    if not names or len(names) != len(set(names)):
        raise ValueError('Missing or repeated global stylesheet')
    sources, parts = [], []
    for name in names:
        raw = (site / name).read_bytes()
        if re.search(r'@import\b', raw.decode('utf-8'), re.I):
            raise ValueError('Imported stylesheet requires explicit delivery review: ' + name)
        sources.append({'path': name, 'sha256': hashlib.sha256(raw).hexdigest()})
        parts.append(rebase_css(raw.decode('utf-8'), name))
    content = '\n'.join(parts).encode('utf-8')
    bundle = 'stylesheets/hdc-preview-' + hashlib.sha256(content).hexdigest()[:16] + '.css'
    (site / bundle).write_bytes(content)
    for target in sorted(site.rglob('*.html')):
        text = target.read_text(encoding='utf-8')
        directory = target.parent.relative_to(site).as_posix()
        links = local_styles(text, directory, site_path)
        # The downloaded Recitation Studio is a standalone, offline HTML
        # document. Avoid rewriting it or weakening the cascade gate elsewhere.
        if target.relative_to(site).as_posix() == 'assets/scripture-companion/recitation-studio.html' and not links:
            continue
        page = target.relative_to(site).as_posix()
        cascade = [name for _, name in links]
        # The direct Reader landing hub alone has an approved trailing stylesheet.
        # Keep it outside the unchanged global bundle, in exact cascade order.
        # Any extra style, order variation, or use on a chapter still fails closed.
        if page == 'reader/index.html' and cascade == names + [READER_HUB_STYLE]:
            if not (site / READER_HUB_STYLE).is_file():
                raise ValueError('Missing approved direct Reader stylesheet')
            links = links[:-1]
        elif page == 'tools/learning-paths/index.html':
            if cascade != names + [LEARNING_PATH_STYLE]:
                raise ValueError('Unexpected guided learning stylesheet cascade: ' + page)
            guide_style = site / LEARNING_PATH_STYLE
            if not guide_style.is_file():
                raise ValueError('Missing approved guided learning stylesheet')
            scoped = Link()
            scoped.feed(links[-1][0].group())
            expected = 'sha256-' + base64.b64encode(hashlib.sha256(guide_style.read_bytes()).digest()).decode('ascii')
            if scoped.attrs.get('integrity') != expected or scoped.attrs.get('crossorigin') != 'anonymous':
                raise ValueError('Invalid guided learning stylesheet integrity')
            # Preserve the route-only stylesheet tag and its SRI exactly, after the shared bundle.
            links = links[:-1]
        elif cascade != names:
            raise ValueError('Unexpected stylesheet cascade: ' + page)
        first = links[0][0].start()
        # Stable origin-local root paths survive instant pushState without
        # reassigning the already loaded shared stylesheet; also valid in the
        # nested 404 document and controlled PWA offline pages.
        href = site_path + bundle
        replacements = {match.start(): (match.end(), '<link rel="stylesheet" href="' + href + '">' if match.start() == first else '') for match, _ in links}
        for start, (end, replacement) in sorted(replacements.items(), reverse=True):
            text = text[:start] + replacement + text[end:]
        target.write_text(text, encoding='utf-8')
    manifest = {'schema': 1, 'bundle': bundle, 'sitePath': site_path, 'bytes': len(content), 'sources': sources}
    (site / 'assets' / 'stylesheet-bundle.json').write_text(json.dumps(manifest, separators=(',', ':')), encoding='utf-8')
    return bundle
