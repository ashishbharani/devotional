"""Metadata-only coverage of human recordings already present in the approved site.

This projection never opens, requests, generates or duplicates an audio asset.
Its links return to the existing source-labelled playback controls.
"""
from __future__ import annotations

import html
import posixpath


def coverage_for_book(book, reader_pages, *, gita_chapter_available=False,
                      gita_verses_available=False, separate_witness_available=False):
    slug = book["id"]
    result = {"state": "unavailable", "chapter": False, "verses": 0, "links": []}
    if slug == "bhagavad-gita":
        chapters = len(book["chapters"])
        result["chapter_count"] = chapters
        if gita_chapter_available:
            first = [page for page in reader_pages if page["chapter"]["number"] == 1 and page["part"] == 1]
            if len(first) != 1:
                raise ValueError("The existing Gita chapter-recording target is missing or ambiguous")
            result["chapter"] = True
            result["links"].append((
                first[0]["path"] + "#reader-listen-shortcut-target",
                "Chapter 1 · complete chapter recording",
                "Soorya Hebbar, CC BY-SA 4.0. Chapter-level recording; not synchronized to the reading edition's individual passages.",
            ))
        if gita_verses_available:
            ids = ("gita-2-48", "gita-2-49", "gita-2-50")
            for passage in ids:
                found = [page for page in reader_pages if any(p["id"] == passage for p in page["passages"])]
                if len(found) != 1:
                    raise ValueError("The existing incipit-matched verse recording target is missing or ambiguous: " + passage)
                result["links"].append((
                    found[0]["path"] + "#" + passage,
                    "Verse 2." + passage.rsplit("-", 1)[1] + " · separate recording",
                    "NehalDaveND, CC BY-SA 4.0. Matched by the opening words; no word timing.",
                ))
                result["verses"] += 1
        if result["links"]:
            result["state"] = "partial"
    elif slug == "isha-upanishad" and separate_witness_available:
        result["state"] = "separate"
        result["links"].append((
            "tools/recitation-studio/transcripts/",
            "Isha Upanishad verse 3 · short recording in Recitation Studio",
            "Su-śrotā Sanskrit ASR scholarly subset, Prof. Prathosh A P, CC BY 4.0. Separate source witness; not an edition-wide match. One whole-clip caption, no word timing.",
        ))
    return result


def coverage_summary(rows):
    rows = list(rows)
    partial = sum(row["state"] == "partial" for row in rows)
    separate = sum(row["state"] == "separate" for row in rows)
    unavailable = sum(row["state"] == "unavailable" for row in rows)
    return ('<p class="hdc-reader-credit" data-reader-authentic-summary>'
            '<strong>Authentic human recordings:</strong> '
            f'0 of {len(rows)} complete-book recordings; {partial} partial Reader edition'
            f'{"s" if partial != 1 else ""}; {separate} separate short witness'
            f'{"es" if separate != 1 else ""}; {unavailable} without an available authentic recording. '
            'Device read-aloud, where available, is separate and is not counted.</p>')


def coverage_label(row):
    if row["state"] == "partial":
        parts = []
        if row["chapter"]:
            parts.append(f'1 of {row["chapter_count"]} chapters')
        if row["verses"]:
            parts.append(f'{row["verses"]} individual verses')
        return "Partial authentic audio · " + " + ".join(parts)
    if row["state"] == "separate":
        return "Short authentic recording in Recitation Studio (separate witness)"
    return "No verified authentic recording available"


def coverage_badge(row):
    return ('<p class="hdc-reader-credit" data-reader-authentic-status="' +
            html.escape(row["state"], quote=True) + '"><small>' +
            html.escape(coverage_label(row)) + '</small></p>')


def coverage_panel(row, book_route):
    if not row["links"]:
        return coverage_badge(row)
    out = ['<details class="hdc-practice-details hdc-reader-credit" data-reader-authentic-panel>',
           '<summary>Authentic human recordings</summary>',
           '<p>' + html.escape(coverage_label(row)) + '. No complete-book human recording is hosted. '
           'Choose a source-labelled existing player; playback begins only after you choose Play. '
           'Device read-aloud is separate.</p><ul>']
    for route, label, credit in row["links"]:
        path, mark, fragment = route.partition("#")
        relative = posixpath.relpath(path.rstrip("/"), book_route.rstrip("/")) + "/"
        href = relative + (mark + fragment if mark else "")
        out.append('<li><a href="' + html.escape(href, quote=True) + '">' + html.escape(label) +
                   '</a><br><small>' + html.escape(credit) + '</small></li>')
    out.append('</ul></details>')
    return "".join(out)
