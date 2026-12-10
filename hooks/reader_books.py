"""Preview-only static original-language book pages; reuse existing Reader state/UI."""
from __future__ import annotations

import hashlib
import html
import json
import posixpath
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "reader-books"


def load_books():
    manifest = json.loads((DATA / "manifest.json").read_text(encoding="utf-8"))
    books = []
    for filename, digest in manifest["outputs"].items():
        raw = (DATA / filename).read_bytes()
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError(f"Reader text hash changed: {filename}; inspect and reimport")
        book = json.loads(raw)
        ids = [p["id"] for c in book["chapters"] for p in c["passages"]]
        if not ids or len(ids) != len(set(ids)):
            raise ValueError("Missing or duplicate Reader passage IDs")
        books.append(book)
    return books


def pages(book):
    result = []
    for chapter in book["chapters"]:
        size = 80 if book["id"] == "bhagavad-gita" else 25
        for start in range(0, len(chapter["passages"]), size):
            part = start // size + 1
            base = f"reader/{book['id']}/chapter-{chapter['number']}/"
            path = base + (f"part-{part}/" if part > 1 else "")
            result.append({"path": path, "title": f"{book['title']} — {chapter['title']}" + (f" · Part {part}" if part > 1 else ""),
                           "chapter": chapter, "part": part, "passages": chapter["passages"][start:start + size]})
    return result


def hub():
    from hooks.reader_translations import review_inventory
    books = load_books()
    inventory = review_inventory(books)["books"]
    labels = {"en": "English", "hi": "Hindi", "mr": "Marathi", "gu": "Gujarati",
              "bn": "Bengali", "pa": "Punjabi", "te": "Telugu", "kn": "Kannada",
              "ml": "Malayalam", "ta": "Tamil"}
    out = [
           '<section aria-label="Complete original-language books" markdown="0">',
           '<p class="hdc-reader-hub-resume" data-reader-hub-resume hidden>'
           '<a data-reader-hub-continue>Continue reading</a><small>Saved in this browser</small></p>',
           '<h2>Choose a book</h2>',
           '<p>Open a book, choose a chapter, then read. Your bookmarks and reading progress stay in this browser.</p><div class="hdc-reader-books">']
    for book in books:
        legacy = '<p id="gita-2-47"><a href="bhagavad-gita/chapter-2/#gita-2-47">Bhagavad Gita 2.47</a></p>' if book['id']=='bhagavad-gita' else ''
        out.append(f'<article><h3><a href="{book["id"]}/">{html.escape(book["title"])}</a></h3><p>{len(book["chapters"])} reading chapters · Original {"Awadhi and Sanskrit" if book["language"]=="awa" else "Sanskrit"}</p><a href="{book["id"]}/">Choose a chapter →</a>{legacy}</article>')
    out.append(
        '</div><details id="translation-coverage" class="hdc-practice-details">'
        '<summary>What can I read in another language?</summary>'
        '<p>Changing the site language changes the interface where translations are available. '
        'It does not translate the scripture. Only separately reviewed, source-linked Reader passages count below. '
        'The Library also lists external editions whose coverage can differ.</p><ul>')
    for book in books:
        row = inventory[book["id"]]
        coverage = [f'{labels[code]}: {value["reviewedPassages"]:,} of {row["sourcePassages"]:,} passages'
                    for code, value in row["languages"].items() if value["reviewedPassages"]]
        status = "; ".join(coverage) or "No reviewed on-site passage translations yet"
        out.append(f'<li><strong>{html.escape(book["title"])}</strong> · {html.escape(status)}</li>')
    out.append('</ul></details><p>Open chapters online before reading them offline.</p></section>')
    return "\n".join(out)


def contents(book):
    out=[f'# {book["title"]}\n','<p><a href="../">All books</a></p>', '<h2>Choose a chapter</h2><div data-book-contents>']
    groups={}
    for chapter in book['chapters']:
        groups.setdefault(chapter.get('group','Chapters'),[]).append(chapter)
    for name,chapters in groups.items():
        if len(groups)>1:out.append(f'<details class="hdc-practice-details"><summary>{html.escape(name)} · {len(chapters)} chapters</summary>')
        out.append('<ol>')
        for chapter in chapters:out.append(f'<li><a href="chapter-{chapter["number"]}/">{html.escape(chapter["title"])}</a></li>')
        out.append('</ol>')
        if len(groups)>1:out.append('</details>')
    out.append('</div>')
    return '\n'.join(out)


def controls():
    return '''<div class="hdc-practice-controls">
<label hidden>Reading passage <select data-reader-select></select></label>
<button type="button" data-bookmark aria-pressed="false">Bookmark passage</button>
<button type="button" data-read aria-pressed="false">Mark passage read</button>
</div>
<details class="hdc-practice-details" data-reader-options><summary>Search, text size and more options</summary><div class="hdc-practice-controls">
<label>Find on this reading page <input type="search" data-reader-query placeholder="Original text or passage number"></label>
<label>Text size <select data-reader-size><option value="1">Comfortable</option><option value="1.25">Large</option><option value="1.5">Extra large</option></select></label>
<label>Line spacing <select data-reader-spacing><option value="1.8">Comfortable</option><option value="2.2">Spacious</option></select></label>
<button type="button" data-reader-share>Share passage link</button>
<button type="button" data-reader-cite>Copy passage citation</button>
<button type="button" data-reader-print>Print passage</button>
<button type="button" data-reader-clear>Clear this page's progress and reader history</button>
</div></details>
<p data-reader-progress role="status"></p>
<p><a href="#" data-reader-global-continue hidden>Continue last saved reading page</a></p>
<p><a href="#" data-reader-continue hidden>Continue saved passage on this page</a></p>
<p data-reader-empty hidden>No matching passage on this reading page.</p>'''


def render(book, page, all_pages):
    esc = html.escape
    from hooks.reader_translations import digest
    relative = lambda path: posixpath.relpath(path, page["path"]) + "/"
    out = [f'# {page["title"]}\n', '<p><a href="' + relative("reader") + '">All books</a> · <a href="'+relative('reader/'+book['id'])+'">Choose another chapter</a></p>',
           '<p>Original text · Select a passage to bookmark or mark read.</p>',
           f'<section class="hdc-practice hdc-reader" data-reader data-reader-book="{esc(book["id"])}" aria-label="Original-language book reader">', controls(),
           '<p data-reader-translation-status role="status" aria-live="polite">Original text is preserved. When the selected interface language has a reviewed translation for this passage, it appears separately.</p>']
    for passage in page["passages"]:
        lines = '<br>'.join(esc(line) for line in passage["text"].split('\n'))
        out.append(f'<article id="{passage["id"]}" tabindex="-1" data-reader-passage data-reader-source-sha256="{digest(passage["text"])}"><h2>{esc(passage["label"])}</h2><p class="hdc-verse notranslate" lang="{passage.get("language", book["language"])}" translate="no">{lines}</p><details class="hdc-practice-details" data-reader-translation hidden><summary>Reviewed translation</summary><p data-reader-translation-text></p></details><p><a href="#{passage["id"]}">Permanent passage link</a></p></article>')
    out.extend(['<details class="hdc-practice-details"><summary>My local reading history</summary><p>Only explicit read marking adds an entry. Up to 50 entries stay in this browser. Clearing this page’s progress also clears that history; other pages’ flags remain.</p><ol data-reader-history-items class="notranslate" translate="no"></ol></details>',
                '<p data-reader-status role="status" aria-live="polite"></p>',
                '<label data-reader-link hidden>Passage link (copy manually if needed)<input type="text" readonly></label><label data-reader-citation hidden>Passage citation (copy manually if needed)<textarea rows="3" readonly></textarea></label></section>'])
    index = all_pages.index(page)
    out.append('<nav aria-label="Book reading order"><ul>')
    for label, neighbour in [('Previous reading page', index - 1), ('Next reading page', index + 1)]:
        if 0 <= neighbour < len(all_pages):
            target = all_pages[neighbour]
            out.append(f'<li><a href="{relative(target["path"].rstrip("/"))}">{label}: {esc(target["title"])}</a></li>')
    out.append('</ul></nav>')
    asset = relative('assets/reader-books').rstrip('/') + '/'
    chapter=page['chapter']
    if book['id']=='ramcharitmanas':
        out.append(f'<p class="hdc-reader-credit">Database credit: <a href="https://github.com/bhavykhatri/DharmicData">DharmicData contributors</a> · <a href="{asset}MANAS-ODBL.txt">ODbL 1.0</a> · <a href="{asset}ramcharitmanas.json">Database copy</a></p>')
    elif book['id']=='mahabharata':
        out.append(f'<p class="hdc-reader-credit"><a href="{chapter["sourceUrl"]}">The Sanskrit Library — Scharf / Ahlborn (2010)</a> · <a href="{asset}MAHABHARATA-LICENCE.txt">CC BY-NC-SA 3.0 and full credits</a> · SLP1 transcribed into Devanagari · <a href="{asset}mahabharata.json">Database copy</a></p>')
    elif book['id']=='valmiki-ramayana':
        out.append(f'<p class="hdc-reader-credit"><a href="https://sa.wikisource.org/w/index.php?oldid={chapter["sourceRevision"]}">Sanskrit Wikisource contributors — source revision {chapter["sourceRevision"]}</a> · <a href="{asset}VALMIKI-LICENCE.txt">CC BY-SA 4.0</a> · Formatting adapted · <a href="{asset}valmiki-ramayana.json">Database copy</a></p>')
    out.append('<noscript>The complete original text and reading-order links on this page work without JavaScript. Private progress controls require JavaScript.</noscript>')
    return '\n'.join(out)


def generated_pages():
    for book in load_books():
        yield 'reader/'+book['id']+'/index.md',book['title'],contents(book)
        book_pages = pages(book)
        for page in book_pages:
            yield page['path'] + 'index.md', page['title'], render(book, page, book_pages)
