"""Static credits for the exact editions emitted by Sacred Reader."""
from html import escape
import json
import re
from urllib.parse import urlsplit

from hooks.reader_books import DATA, language_label, load_books

# The first four Reader editions predate the structured addition manifest.
LEGACY = {
    "bhagavad-gita": (("gita",), ("GITA-UNLICENSE.txt",)),
    "ramcharitmanas": (("manas", "openings"), ("MANAS-UNLICENSE.txt", "MANAS-ODBL.txt")),
    "mahabharata": (("mahabharata",), ("MAHABHARATA-LICENCE.txt",)),
    "valmiki-ramayana": (("valmiki",), ("VALMIKI-LICENCE.txt",)),
}


def safe_source(value):
    parsed = urlsplit(value)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or len(value) > 1000:
        raise ValueError("Missing or non-HTTPS Reader source")
    return value


def legacy_credit(book, manifest):
    keys, licences = LEGACY[book["id"]]
    out = []
    for key in keys:
        record = manifest["sources"][key]
        if "repository" in record:
            repo, commit = safe_source(record["repository"]), record["commit"]
            if urlsplit(repo).hostname != "github.com" or not re.fullmatch(r"[a-f0-9]{40}", commit):
                raise ValueError("Unpinned or unsupported Reader repository")
            label = ("Primary text dataset" if key != "openings" else "Supplemental opening passages")
            target = f'{repo.rstrip("/")}/tree/{commit}'
        else:
            target, label = safe_source(record["url"]), record["label"]
        out.append(f'<li><a href="{escape(target)}">{escape(label)}</a></li>')
    labels = {
        "GITA-UNLICENSE.txt": "Bhagavad Gita dataset: Unlicense",
        "MANAS-UNLICENSE.txt": "Primary Ramcharitmanas dataset: Unlicense",
        "MANAS-ODBL.txt": "Assembled Ramcharitmanas database: ODbL 1.0",
        "MAHABHARATA-LICENCE.txt": "Mahabharata credit and licence",
        "VALMIKI-LICENCE.txt": "Valmiki Ramayana credit and licence",
    }
    for name in licences:
        if not (DATA / name).is_file():
            raise ValueError("Missing legacy Reader licence file")
        out.append(f'<li><a href="../../assets/reader-books/{escape(name)}">{escape(labels[name])}</a></li>')
    note = book.get("editionNote") or book.get("license")
    return f'<p>{escape(note)}</p><ul>{"".join(out)}</ul>'


def explorer():
    manifest = json.loads((DATA / "manifest.json").read_text(encoding="utf-8"))
    books = sorted(load_books(), key=lambda book: book["title"].casefold())
    out = ['<section class="hdc-practice" aria-labelledby="reader-source-list" markdown="0">',
           '<h2 id="reader-source-list">Hosted texts and credits</h2>',
           f'<p>{len(books):,} texts. Choose a title to see its source and reuse terms without leaving this page.</p>']
    for book in books:
        slug, title = book["id"], book["title"]
        if not re.fullmatch(r"[a-z0-9-]+", slug):
            raise ValueError("Invalid Reader source entry identifier")
        if "edition" in book:
            edition = book["edition"]
            source = safe_source(edition["sourceUrl"])
            licence = (safe_source(edition["licenseUrl"]) if edition["licenseUrl"].startswith("https://")
                       else "../../assets/reader-books/" + edition["licenseUrl"])
            credit = (f'<p>{escape(edition["note"])}</p><p><a href="{escape(source)}">'
                      f'{escape(edition["credit"])}</a> · <a href="{escape(licence)}">'
                      f'{escape(edition["license"])}</a></p>')
        else:
            credit = legacy_credit(book, manifest)
        out.append(f'<details class="hdc-practice-details" id="source-{slug}"><summary>{escape(title)}</summary>'
                   f'<p>{escape(language_label(book))} · <a href="../{slug}/">Open {escape(title)} in Sacred Reader</a></p>'
                   f'{credit}</details>')
    return "\n".join([*out, "</section>"])
