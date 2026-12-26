"""Source-pinned distinct Aiyar 1914 historical prose; no verse alignment."""
import hashlib
import html
import json

SLUG = "kaivalya-upanishad-aiyar-1914"
TITLE = "Kaivalya Upanishad — Aiyar (1914)"
URL = "https://ignca.gov.in/Asi_data/16305.pdf"
SOURCE = SLUG + "-print-witness.json"
RIGHTS = "Public domain (historical English translation)"
LICENSE = "https://creativecommons.org/publicdomain/mark/1.0/"
BOOK_HASH = "38c1bf1771db34a8969adf2cbb88324dad4fcbcb679b20bd69a0a07cb324d2aa"
WITNESS_HASH = "7e5a2d22dff4e42de60f71dc16e039d76f7f4ba25210da21d367b18ea9a7e30c"
PDF_HASH = "756605622c989bfe326b59c22b4574802cad363f3b71d20b033e74b1a3e3e0e7"
ADYAR_HASH = "a97627ee07ff5b1ccaf7a656eb6e3202cd60a77968a823b0cb04770a3080af90"
ADYAR_WITNESS = "2289c01c3b3af3cf0b987792121451fb0240933a4d18d5aef5214b6a6bde998e"
PAGES = ([31], [31], [31, 32], [32, 33], [33])


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def require(ok, detail):
    if not ok:
        raise ValueError("Aiyar 1914 historical English: " + detail)


def validate(book, edition, directory):
    braw = (directory / (SLUG + ".json")).read_bytes()
    wraw = (directory / SOURCE).read_bytes()
    require(sha(braw) == BOOK_HASH and sha(wraw) == WITNESS_HASH, "source text and witness pins")
    require(sha((directory / "kaivalya-upanishad.json").read_bytes()) == ADYAR_HASH
            and sha((directory / "kaivalya-upanishad-print-witness.json").read_bytes()) == ADYAR_WITNESS,
            "distinct original preserved")
    w = json.loads(wraw)
    require(book == json.loads(braw) and book["id"] == SLUG and book["title"] == TITLE
            and book["language"] == "en" and book["license"] == RIGHTS and book["schema"] == 1
            and len(book["chapters"]) == 1, "exact separate English edition")
    require(edition["sourceUrl"] == URL and edition["sourceFile"] == SOURCE
            and edition["sourceSha256"] == WITNESS_HASH and edition["originalPdfSha256"] == PDF_HASH
            and edition["sha256"] == BOOK_HASH and edition["license"] == RIGHTS and edition["licenseUrl"] == LICENSE
            and edition["displayScript"] == "source" and edition["printedPages"] == [31, 32, 33]
            and edition["numberedPassages"] == 0 and edition["proseParagraphs"] == 5
            and edition["ancillaryUnits"] == 1 and edition["historicalFootnotes"] == 3
            and edition["chapterCounts"] == [5] and not edition.get("supplementary")
            and "provisional" in edition["note"] and "not a Sanskrit original" in edition["note"], "rights and explicit limits")
    require(w["schema"] == 1 and w["edition"] == SLUG and w["sourceUrl"] == URL
            and w["originalPdfSha256"] == PDF_HASH and w["originalPdfPages"] == 288
            and w["titlePdfLeaf"] == 4 and w["printedPages"] == [31,32,33]
            and w["primaryPdfPages"] == [48,49,50] and w["nextTextPdfPage"] == 51
            and w["originalAdyarTextSha256"] == ADYAR_HASH and w["originalAdyarWitnessSha256"] == ADYAR_WITNESS
            and w["counts"]["bodyParagraphs"] == 5 and w["counts"]["alignedParallel"] == 0
            and len(w["glyphHolds"]) == 4 and w["counts"]["fineGlyphReviewHolds"] == 4
            and len(w["footnotes"]) == 3 and w["review"]["reviewer"] == "Repository owner (explicit content-scope approval in Codex chat)",
            "exact primary provenance, owner scope, unresolved glyphs and no alignment")
    ch = book["chapters"][0]
    require(ch["number"] == 1 and len(ch["passages"]) == 5 and ch["closingNote"] == w["closingFormula"]["text"]
            and sha(ch["closingNote"].encode()) == w["closingFormula"]["sha256"]
            and w["closingFormula"]["printedPages"] == [33] and w["closingFormula"]["pdfLeaves"] == [50],
            "five prose paragraphs and separate closing")
    refs = w["passageReferences"]
    require(set(refs) == {p["id"] for p in ch["passages"]}, "exact prose extent")
    for n,(p,pg) in enumerate(zip(ch["passages"], PAGES, strict=True),1):
        require(p["id"] == f"kaivalya-aiyar-1914-p{n}" and p["label"] == f"Prose paragraph {n} (reading locator)"
                and refs[p["id"]] == {"printedPages":pg,"pdfPages":[x+17 for x in pg],"textSha256":sha(p["text"].encode())},
                "stable paragraph identifier and exact locator")
    for n,note in enumerate(w["footnotes"],1):
        require(note["id"] == f"kaivalya-aiyar-1914-note-{n}" and note["locator"] == f"p31 n{n}"
                and note["sourcePdfLeaf"] == 48 and sha(note["text"].encode()) == note["sha256"], "separate historical note")
    book["aiyarPrintPages"] = refs
    book["aiyarFootnotes"] = w["footnotes"]
    book["aiyarGlyphHolds"] = w["glyphHolds"]


def passage_credit(book, passage):
    ref = book.get("aiyarPrintPages", {}).get(passage["id"])
    if not ref:
        return ""
    links = [f'<a href="{URL}#page={q}">Aiyar 1914, printed p. {p}</a>' for p,q in zip(ref["printedPages"],ref["pdfPages"])]
    return '<p class="hdc-reader-credit" data-reader-passage-source>' + " · ".join(links) + '</p>'


def footnotes(book):
    notes = book.get("aiyarFootnotes", [])
    holds = book.get("aiyarGlyphHolds", [])
    esc = html.escape
    out = ['<aside class="hdc-reader-credit" aria-label="Historical source notes"><h2>Historical translator’s notes</h2><ol>']
    for note in notes:
        out.append(f'<li id="{esc(note["id"])}"><span lang="en" translate="no">{esc(note["text"])}</span> · <a href="{URL}#page=48">{esc(note["locator"])}</a> · {esc(note["attachedTo"])}</li>')
    out.append('</ol><h2>Provisional typographic readings</h2><p>Four fine glyphs remain uncertain in the scan, with normalized readings retained:</p><ul>')
    for hold in holds:
        out.append(f'<li><strong>{esc(hold["reading"])}</strong> · {esc(hold["locator"])}: {esc(hold["issue"])}</li>')
    out.append('</ul><p>Historical notes and provisional readings are not numbered scripture or parallel translations.</p></aside>')
    return "".join(out)
