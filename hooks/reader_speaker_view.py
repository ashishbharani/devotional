"""Optional index of speaker labels explicitly present in the hosted Gita."""
from __future__ import annotations

from html import escape

# Match marked openings only, allowing datasets that print the verse directly
# after the marker. Never infer a role from a word later in a verse or carry
# the previous speaker through a nested quotation.
PREFIXES = (
    ("धृतराष्ट्र उवाच", "Dhritarashtra"),
    ("सञ्जय उवाच", "Sanjaya"),
    ("संजय उवाच", "Sanjaya"),
    ("अर्जुन उवाच", "Arjuna"),
    ("श्री भगवानुवाच", "Krishna"),
)


def marked_starts(passages):
    for passage in passages:
        opening = passage["text"].lstrip().split("\n", 1)[0]
        for marker, speaker in PREFIXES:
            if opening.startswith(marker):
                yield passage, speaker, marker
                break


def panel(book, page):
    if book["id"] != "bhagavad-gita":
        return ""
    entries = list(marked_starts(page["passages"]))
    if not entries:
        return ""
    start = ('<details class="hdc-practice-details" data-reader-speakers>'
             '<summary>Speaker view</summary>'
             '<p>Jump to the places where this edition explicitly names a speaker. '
             'Unmarked verses and speakers quoted within a speech are not labelled. '
             'The original text below is unchanged.</p><ul>')
    links = "".join(
        f'<li><a href="#{escape(passage["id"], quote=True)}">{escape(passage["label"])}</a> '
        f'· {escape(speaker)} <span lang="sa-Deva">({escape(marker)})</span></li>'
        for passage, speaker, marker in entries
    )
    return start + links + '</ul></details>'
