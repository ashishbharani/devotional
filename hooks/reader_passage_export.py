"""Passage-level edition credits for the original-text copy and print action."""
from functools import cache
from html import escape
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


@cache
def legacy():
    return json.loads((ROOT / "data" / "reader-books" / "manifest.json").read_text(encoding="utf-8"))["sources"]


def pinned(entry):
    return entry["repository"] + "/blob/" + entry["commit"] + "/" + entry["path"]


def credits(book, page, relative):
    slug = book["id"]
    edition = book.get("edition")
    if edition:
        name = edition["credit"] + " · " + edition["languageLabel"]
        license_name = edition["license"]
        terms = edition["licenseUrl"]
        if not terms.startswith("https://"):
            terms = relative("assets/reader-books") + terms
        sources = [("Edition source", edition["sourceUrl"]), ("Reuse terms", terms)]
    elif slug == "bhagavad-gita":
        name, license_name = "gita/gita Sanskrit electronic witness, source revision " + legacy()["gita"]["commit"][:12], "Unlicense"
        sources = [("Edition source", pinned(legacy()["gita"])), ("Reuse terms", relative("assets/reader-books") + "GITA-UNLICENSE.txt")]
    elif slug == "ramcharitmanas":
        name, license_name = "Ramcharitmanas contributors and DharmicData contributors", "ODbL 1.0 for the assembled database; underlying traditional text"
        a,b = (legacy()[k] for k in ("manas","openings"))
        sources = [("Verse data source", a["repository"] + "/tree/" + a["commit"]),
                   ("Opening text source", b["repository"] + "/tree/" + b["commit"]),
                   ("Reuse terms", relative("assets/reader-books") + "MANAS-ODBL.txt")]
    elif slug == "mahabharata":
        name, license_name = legacy()["mahabharata"]["label"], "CC BY-NC-SA 3.0; script adapted from SLP1"
        sources = [("Chapter source", page["chapter"]["sourceUrl"]), ("Reuse terms and credits", relative("assets/reader-books") + "MAHABHARATA-LICENCE.txt")]
    elif slug == "valmiki-ramayana":
        v = page["chapter"]["sourceRevision"]
        name, license_name = f"Sanskrit Wikisource contributors, revision {v}", "CC BY-SA 4.0; formatting adapted"
        sources = [("Chapter source", f"https://sa.wikisource.org/w/index.php?oldid={v}"),
                   ("Reuse terms and credits", relative("assets/reader-books") + "VALMIKI-LICENCE.txt")]
    else:
        return ""
    return (
        f'<div data-reader-edition-export data-export-book-title="{escape(book["title"], quote=True)}" hidden><p data-export-name>' + escape(name)
        + '</p><p data-export-license>' + escape(license_name) + '</p>'
        + ''.join(f'<a href="{escape(url, quote=True)}">{escape(label)}</a>' for label,url in sources)
        + '</div>'
    )
