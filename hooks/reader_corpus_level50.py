"""Hash-pinned historical print witness for one complete original Sanskrit edition."""
import hashlib
import html
import json

KA = "kaivalya-upanishad"
PREFIX = "kaivalya-adyar-"
SOURCE_URL = "https://archive.org/download/wg206/WG206-1925-TheSaivaUpanishads_text.pdf"
SOURCE_HASH = "cf97868d6224ae4e8a589a553d76fa2b898d737a296c10db194847c7daf80851"
TEXT_HASH = "a97627ee07ff5b1ccaf7a656eb6e3202cd60a77968a823b0cb04770a3080af90"
WITNESS = "kaivalya-upanishad-print-witness.json"
WITNESS_HASH = "2289c01c3b3af3cf0b987792121451fb0240933a4d18d5aef5214b6a6bde998e"
WITNESS_BYTES = 23576
RIGHTS = "Public domain (historical Sanskrit text)"
OPENING = "सह नाववतु—इति शान्तिः"
PAGES = (46,47,47,47,49,49,49,50,50,50,51,52,52,52,52,53,53,54,54,55,55,55,55,56,(56,57),57)
def sha(raw):
    return hashlib.sha256(raw).hexdigest()
def require(ok, message):
    if not ok:
        raise ValueError("Kaivalya print witness: " + message)
def validate(book, edition, directory):
    require(book["id"] == KA and book["language"] == "sa" and book["license"] == RIGHTS, "native original metadata")
    require(edition["sourceUrl"] == SOURCE_URL and edition["sourceSha256"] == SOURCE_HASH
            and edition["sha256"] == TEXT_HASH and edition["displayScript"] == "source"
            and edition["license"] == RIGHTS and edition["licenseUrl"] == "https://creativecommons.org/publicdomain/mark/1.0/", "pinned edition and rights")
    require(edition.get("supplementary") == [{"role":"print-witness","file":WITNESS,"sha256":WITNESS_HASH,"bytes":WITNESS_BYTES}], "pinned witness metadata")
    raw = (directory / WITNESS).read_bytes()
    require(len(raw) == WITNESS_BYTES and sha(raw) == WITNESS_HASH, "source index digest")
    source = json.loads(raw)
    require(source["originalPdfSha256"] == SOURCE_HASH and source["sourceUrl"] == SOURCE_URL
            and source["work"] == KA and source["schema"] == 1, "original PDF identity")
    require(len(book["chapters"]) == 1 and len(source["records"]) == 26, "complete extent")
    chapter = book["chapters"][0]
    require(chapter["openingNote"] == OPENING and source["opening"]["text"] == OPENING
            and not chapter.get("closingNote") and len(chapter["passages"]) == 26, "opening, full extent and closure")
    require(set(source["pageWitnesses"]) == {str(p) for p in range(46,58)}, "all source pages documented")
    require([a["locator"] for a in source["apparatus"]]==[4,6,11,12,13,25], "six distinct historical variant references")
    require(sha((directory/(KA+".json")).read_bytes())==TEXT_HASH, "text digest")
    links = {}
    for n, (p, r, page) in enumerate(zip(chapter["passages"], source["records"], PAGES,strict=True),1):
        pp = [page] if isinstance(page,int) else list(page)
        expected_id = PREFIX+str(n)
        label = f"Mantra {n}" + (" (editorial locator; unnumbered in print)" if n in (21,23) else "")
        require(p["id"] == r["id"] == expected_id and p["label"] == label
                and r["locator"] == n and r["printedPages"] == pp and r["pdfPages"] == [x+20 for x in pp],
                "original source locator mismatch")
        require(p["text"] == r["text"] and sha(p["text"].encode()) == r["textSha256"],
                "source group text mismatch")
        number = None if n in (21,23) else n
        require(r["printedNumber"] == number, "printed group numbering")
        end = "॥" if number is None else "॥ " + str(n).translate(str.maketrans("0123456789","०१२३४५६७८९"))+" ॥"
        require(p["text"].endswith(end), "original punctuation")
        require(all(c.isspace() or "ऀ" <= c <= "ॿ" or c=="—" for c in p["text"]), "native script only")
        links[expected_id] = tuple((x,x+20) for x in pp)
    require("स वायुपूतो भवति" not in chapter["passages"][24]["text"] and "कैवल्यं फलमश्नुते" in chapter["passages"][25]["text"], "distinct main-text readings")
    book["printSources"] = links
def passage_credit(book, passage):
    links = book.get("printSources",{}).get(passage["id"])
    if not links:
        return ""
    tags = [
        f'<a href="{SOURCE_URL}#page={pdf}">Adyar print p. {printed} (PDF p. {pdf})</a>'
        for printed,pdf in links
    ]
    return '<p class="hdc-reader-credit" data-reader-passage-source>'+" · ".join(tags)+"</p>"
