"""A bounded text index of original-script opening lines, derived from hosted editions."""
import re

from hooks.reader_books import pages

SCOPES = {"bhagavad-gita": "Bhagavad Gita", "hanuman-chalisa": "Hanuman Chalisa"}
SPEAKER = re.compile(r"(?:अर्जुन|सञ्जय|संजय|धृतराष्ट्र|श्रीभगवान्?)\s+उवाच[।॥\s]*\Z")


def first_line_index(books):
    records = []
    found = set()
    for book in books:
        slug = book["id"]
        if slug not in SCOPES:
            continue
        found.add(slug)
        for page in pages(book):
            route = page["path"].removeprefix("reader/")
            if not re.fullmatch(rf"{slug}/chapter-[1-9][0-9]*/(?:part-[1-9][0-9]*/)?", route):
                raise ValueError(f"Invalid verse route: {route}")
            for passage in page["passages"]:
                lines = (line.strip() for line in passage["text"].splitlines())
                line = next((line for line in lines if line and not SPEAKER.fullmatch(line)), None)
                pid = passage["id"]
                if not line or not re.fullmatch(r"[a-z0-9-]+", pid):
                    raise ValueError(f"Invalid verse opening: {pid}")
                records.append([slug, route, pid, passage["label"], line])
    if found != SCOPES.keys() or not records or len({record[2] for record in records}) != len(records):
        raise ValueError("First-line index requires both complete hosted editions with distinct IDs")
    return {"schema": 1, "openings": records}


def first_line_markup():
    return (
        '<details class="abp-search-assist" id="reader-first-line" markdown="0">'
        '<summary>Find a verse by its first line</summary>'
        '<p id="reader-first-line-scope">Search the original Devanagari openings in the Bhagavad Gita and Hanuman Chalisa. '
        'Enter the first few words. This does not search translations or other books.</p>'
        '<form hidden data-first-line-form aria-label="Search verse openings">'
        '<label for="reader-first-line-query">First words of the verse</label>'
        '<input type="search" id="reader-first-line-query" dir="auto" maxlength="180" autocomplete="off" '
        'aria-describedby="reader-first-line-scope" required>'
        '<div class="abp-search-assist__actions"><button class="abp-btn" type="submit">Find verse</button></div>'
        '</form><p role="status" data-first-line-status></p><ol data-first-line-results hidden></ol>'
        '<p><a href="../reader/">Browse Sacred Reader</a></p>'
        '<script type="module" src="../javascripts/reader-first-line.mjs"></script></details>\n'
    )
