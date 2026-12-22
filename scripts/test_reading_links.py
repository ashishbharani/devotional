"""Offline renderer and built-route regressions; never edits the source catalogue."""
import copy
import json
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from hooks.generate import HOSTED_LIBRARY_BOOKS, LIBRARY_BUTTONS, LIBRARY_READERS, LIBRARY_V15, library_content, load, page_vrat_katha_parayan


class Links(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.links = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.links.append(dict(attrs))


raw = json.loads((ROOT / "data/collection.json").read_text(encoding="utf-8"))
before = copy.deepcopy(raw)
rendered = library_content(raw)
assert raw == before, "library rendering mutated source data"
assert rendered.count('class="abp-book"') == 80
existing = [b for shelf in raw["library"] for b in shelf["books"]]
added = [b for shelf in LIBRARY_V15 for b in shelf["books"]]
books = existing + added
assert len(existing) == 24 and len(added) == 56
assert len({b["title"].casefold() for b in books}) == 80
assert [s["page"] for s in LIBRARY_V15] == list(range(22, 29))
assert all(len(s["books"]) == 8 for s in LIBRARY_V15)
assert set(LIBRARY_READERS) <= {b["title"] for b in books}
rendered_links = Links(rendered).links
links = [a for a in rendered_links if "data-book-action" in a]
shelf_links = [a["href"] for a in rendered_links if "data-book-action" not in a]
assert shelf_links == [f"#library-shelf-{i}" for i in range(1, 11)]
assert all(f'id="{href[1:]}"' in rendered for href in shelf_links)
expected = []
SANSKRIT_TITLE = "Shvetashvatara Upanishad"
SANSKRIT_SOURCE = "https://gretil.sub.uni-goettingen.de/gretil/corpustei/transformations/html/sa_zvetAzvataropaniSad.htm"
SANSKRIT_ACTIONS = {"english", "find_text", "find_hindi", "listen", "sanskrit"}
# Verified 2026-12-22 migration of the same source, not a general host rewrite.
# The former BharatKosha provider explicitly identifies itself as SarvaKosh.
# Garuda's equivalent edition starts on page 1 (Gita Press book 1189).
# Keep the literal title/old path/new path pairs independent of production overrides.
SARVAKOSH_MIGRATIONS = {
    "Valmiki Ramayana": ("shrimad-valmiki-ramayana-gita-press", "shrimad-valmiki-ramayana-gita-press"),
    "Ramcharitmanas": ("shri-ramcharitmanas-gita-press", "shri-ramcharitmanas-gita-press"),
    "Mahabharata": ("mahabharat-by-gita-press-vol-1", "mahabharat-by-gita-press-vol-1"),
    "Srimad Bhagavata Purana": ("shrimad-bhagavata-puran-gita-press", "shrimad-bhagavata-puran-gita-press"),
    "Rig Veda": ("rigveda-samhita-hindi", "rigveda-samhita-hindi"),
    "Yajur Veda": ("yajurveda-samhita-hindi", "yajurveda-samhita-hindi"),
    "Sama Veda": ("samaveda-samhita-hindi", "samaveda-samhita-hindi"),
    "Atharva Veda": ("atharvaveda-samhita-hindi", "atharvaveda-samhita-hindi"),
    "Garuda Purana": ("garuda-puran-gita-press", "garuda-puran-gita-press/1"),
    "Narada Purana": ("narada-puran-gita-press", "narada-puran-gita-press"),
    "Agni Purana": ("agni-puran-gita-press", "agni-puran-gita-press"),
    "Skanda Purana": ("skanda-puran-gita-press", "skanda-puran-gita-press"),
    "Ganesha Purana": ("ganesha-purana-gita-press", "ganesha-purana-gita-press"),
    "Patanjali Yoga Sutras": ("patanjali-yoga-darshan-gita-press", "patanjali-yoga-darshan-gita-press"),
    "Brahma Sutras": ("brahma-sutra-shankara-bhashya-gita-press", "brahma-sutra-shankara-bhashya-gita-press"),
    "Sankhya Aphorisms": ("sankhya-darshan-hindi", "sankhya-darshan-hindi"),
}
assert len(SARVAKOSH_MIGRATIONS) == 16
migration_actions = set()
for b in books:
    override = LIBRARY_READERS.get(b["title"], {})
    urls = {**b["links"], **{k: v for k, v in override.items() if k != "note"}}
    assert urls.keys() <= LIBRARY_BUTTONS.keys()
    if b["title"] == SANSKRIT_TITLE:
        assert urls.keys() == SANSKRIT_ACTIONS
        assert urls["sanskrit"] == SANSKRIT_SOURCE
    else:
        assert len(urls) == 4, b["title"]
    expected.extend(urls[k] for k in LIBRARY_BUTTONS if k in urls)
    for k, url in urls.items():
        if k.startswith("find_"):
            parsed = urlsplit(url)
            assert (parsed.scheme, parsed.hostname, parsed.path) == ("https", "www.google.com", "/search")
    assert urls["listen"] == b["links"]["listen"]
    if b in existing:
        title = b["title"]
        if title in SARVAKOSH_MIGRATIONS:
            old_path, new_path = SARVAKOSH_MIGRATIONS[title]
            old_url = "https://bharatkosha.org/hi/granth/" + old_path
            new_url = "https://sarvakosh.com/hi/granth/" + new_path
            if title == "Valmiki Ramayana":
                # This title already used a distinct override before migration.
                assert b["links"]["hindi"] == "https://www.valmiki.iitk.ac.in/"
                assert urls["open"] == urls["english"] == "https://www.valmikiramayan.net/"
                assert old_url == "https://bharatkosha.org/hi/granth/shrimad-valmiki-ramayana-gita-press"
                keys = ("hindi",)
            else:
                keys = ("hindi", "open")
                assert all(b["links"][k] == old_url for k in keys), title
            for k in keys:
                assert override[k] == urls[k] == new_url, (title, k)
                migration_actions.add((title, k))
        else:
            assert urls["hindi"] == b["links"]["hindi"] and urls["open"] == b["links"]["open"], title
assert len(migration_actions) == 31
assert {title for title, _ in migration_actions} == set(SARVAKOSH_MIGRATIONS)
assert {(b["title"], k) for b in books for k, url in LIBRARY_READERS.get(b["title"], {}).items()
         if isinstance(url, str) and url.startswith("https://sarvakosh.com/")} == migration_actions
assert len(links) == 321
sanskrit = [a for a in links if a["href"] == SANSKRIT_SOURCE]
assert len(sanskrit) == 1 and sanskrit[0]["data-book-action"] == "sanskrit"
assert SANSKRIT_TITLE in sanskrit[0]["aria-label"]
assert [a["href"] for a in links] == expected
for a in links:
    key, kind = a["data-book-action"], a["data-book-link-kind"]
    if key.startswith("find_"):
        assert (kind, a["aria-description"]) == ("edition-search", "Web search. Internet needed.")
    elif key == "listen":
        assert (kind, a["aria-description"]) == ("audio-search", "YouTube search. Internet needed.")
    else:
        assert (kind, a["aria-description"]) == ("source", urlsplit(a["href"]).hostname.removeprefix("www.") + ". Internet needed.")
assert all(a["href"].startswith("https://") and a["target"] == "_blank" and a["rel"] == "noopener noreferrer" for a in links)
assert 'iframe' not in rendered and 'data-book-reader' not in rendered
hosted = [a for a in Links(library_content(raw, "../reader/")).links if "data-book-reader" in a]
assert len(hosted) == len(HOSTED_LIBRARY_BOOKS) == 4
assert {a["href"] for a in hosted} == {"../reader/" + slug + "/" for slug in HOSTED_LIBRARY_BOOKS.values()}
assert all("target" not in a for a in hosted)
for route in ("index.html", "library/index.html"):
    html = (ROOT / "site" / route).read_text(encoding="utf-8")
    actual = [a for a in Links(html).links if "abp-btn" in a.get("class", "") and a.get("aria-label", "").endswith("(opens in a new tab)")]
    # Other page tools have links too: select exact existing book accessible names.
    actual = [a for a in actual if any(a["aria-label"].startswith(prefix) for b in books for prefix in tuple(name.format(t=b["title"]) for _, name in LIBRARY_BUTTONS.values()))]
    assert [a["href"] for a in actual] == expected, route
    if (ROOT / "site/reader/index.html").is_file():
        native = [a for a in Links(html).links if "data-book-reader" in a]
        assert len(native) == 4
        for a in native:
            assert "target" not in a
            resolved = urlsplit(urljoin("https://example.test/devotional/" + route, a["href"]))
            assert (ROOT / "site" / resolved.path.removeprefix("/devotional/") / "index.html").is_file(), resolved.path

data = load()
hub = page_vrat_katha_parayan(data)
assert 'id="vrat-katha"' in hub and 'id="parayan"' in hub
assert 'find/?w=vrat' not in hub
for a in Links(hub).links:
    url = urlsplit(urljoin("https://example.test/devotional/vrat-katha-parayan/", a["href"]))
    target = ROOT / "site" / unquote(url.path.removeprefix("/devotional/")) / "index.html"
    assert target.is_file(), target
home = (ROOT / "site/index.html").read_text(encoding="utf-8")
assert 'href="vrat-katha-parayan/"' in home
assert (ROOT / "site/vrat-katha-parayan/index.html").is_file()
print("PASS: 80 books / 321 links agree on both hosts; all language overrides, unchanged Listen and unmigrated Hindi/Open, exact 31 migrated actions, immutable source, no iframe, and every hub destination exists")
