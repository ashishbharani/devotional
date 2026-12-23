"""Strict source witness checks for two original-language Reader editions."""
import collections
import hashlib
import html
import json
import re
from urllib.parse import quote

PA = "atharvaveda-paippalada"
ML = "adhyatma-ramayanam-kilippattu"
SPECS = {
    PA: ("apparatus", "atharvaveda-paippalada-apparatus.json", "2d2b2eec3d3714653a0171ec8bba455f056562648eb2d2434c2f5ebded41d355", 5323501),
    ML: ("revisions", "adhyatma-ramayanam-kilippattu-revisions.json", "0cb299226192a260c80ee042da3b95d49b1e9690d4ad5485bfc42588fe37bb94", 1651571),
}
SOURCE_HASH = {
    PA: "c6ffd9e8bae027999794ce90051213888d3b587125af630a7983a496ed657f1d",
    ML: "0cb299226192a260c80ee042da3b95d49b1e9690d4ad5485bfc42588fe37bb94",
}
TEXT_HASH = {
    PA: "4366ace9309bcb978464269aa26caa8bd9fe3ada9494f1997face18d7aeb84b8",
    ML: "7ca67c9223d65be83bacb24ca71e2a71ce3e9ea865bbbebd178b1a99eb87b354",
}
def sha(raw):
    return hashlib.sha256(raw).hexdigest()
def require(ok, message):
    if not ok:
        raise ValueError(message)
def supplement(slug, edition, directory):
    """Only named, hash-pinned local supplementary files can enter the build."""
    if slug not in SPECS:
        require(not edition.get("supplementary"), "Unapproved supplementary Reader asset")
        return None
    role, name, digest, size = SPECS[slug]
    require(edition.get("supplementary") == [{"role": role, "file": name, "sha256": digest, "bytes": size}],
            "Unexpected Reader supplementary manifest " + slug)
    require(edition.get("sourceSha256") == SOURCE_HASH[slug] and edition.get("sha256") == TEXT_HASH[slug],
            "Unexpected Reader source/text digest " + slug)
    raw = (directory / name).read_bytes()
    require(len(raw) == size and sha(raw) == digest, "Reader supplementary hash changed: " + slug)
    return json.loads(raw)

def _nodewalk(node):
    yield node
    for child in node["children"]:
        yield from _nodewalk(child)

def _text(node):
    result = node["text"] or ""
    for c in node["children"]:
        if c["kind"] != "note":
            result += _text(c)
        result += c["tail"] or ""
    return result

def validate_pa(book, source):
    require(book["language"] == "sa-Latn" and book["license"] == "CC BY-NC-SA 4.0", "Paippalada language/licence")
    require(source["schema"] == 1 and source["sourceSha256"] == SOURCE_HASH[PA], "Paippalada source witness")
    require(len(book["chapters"]) == 20 and len(source["passages"]) == 7828 and len(source["trailers"]) == 157, "Paippalada completeness")
    counts = collections.Counter()
    lines = set()
    hymns = set()
    refs = []
    for chapter in book["chapters"]:
        kanda = chapter["number"]
        for p in chapter["passages"]:
            pid = p["id"]
            record = source["passages"][pid]
            ref = record["sourceRef"]
            require(re.fullmatch(r"PS_\d+\.\d+\.\d+", ref) and pid == PA+"-"+ref[3:].replace(".","-")
                    and p["label"] == ref.replace("PS_", "PS ") and int(ref[3:].split(".")[0]) == kanda, "Paippalada reference mismatch")
            refs.append(pid)
            hymns.add(ref.rsplit(".",1)[0])
            nodes = list(_nodewalk(record["source"]))
            counts.update(n["kind"] for n in nodes)
            reading = []
            for node in nodes:
                if node["kind"] == "l":
                    line_id = node["attributes"]["id"]
                    require(line_id not in lines and re.sub(r"[a-z]+$", "", line_id) == ref, "Paippalada duplicate/mismatched source line")
                    lines.add(line_id)
                    reading.append(re.sub(r"\s+", " ", _text(node)).strip())
            value = "\n".join(reading)
            if ref == "PS_20.51.9":
                require(not value.strip() and [n["text"] for line in nodes if line["kind"] == "l" for n in _nodewalk(line) if n["kind"] == "note"] == ["PS 8.16.8 is repeated"], "Paippalada repeat note mismatch")
                value = "[Source note: PS 8.16.8 is repeated]"
            require(p["text"] == value, "Paippalada source text mismatch")
    for trailer in source["trailers"]:
        counts.update(n["kind"] for n in _nodewalk(trailer["source"]))
    require(len(set(refs)) == 7828 and set(refs) == set(source["passages"]) and len(hymns) == 923 and len(lines) == 29186, "Paippalada coverage")
    require({k: counts[k] for k in ("l","lg","note","corr","sic","trailer")} ==
            {"l":29186,"lg":7674,"note":2758,"corr":2533,"sic":1491,"trailer":157}, "Paippalada apparatus coverage")
    require(PA+"-20-54-101" in refs and PA+"-8-16-8" in refs, "Paippalada source reference preservation")

def _source_lines(wikitext):
    """Exact archived, reviewed extraction rules; no textual modernization."""
    text = re.sub(r"<!--.*?-->", "", wikitext, flags=re.S)
    text = re.sub(r"\{\{header2.*?\}\}", "", text, flags=re.S)
    text = re.sub(r"\{\{[^{}]+\}\}", "", text)
    text = re.sub(r"</?div[^>]*>|</?poem[^>]*>", "", text)
    out = []
    for line in map(str.strip, text.splitlines()):
        if not line or line.startswith(("[[",":#[[",":*[[","*[[")):
            continue
        line = line.lstrip(":").strip().replace("'''","").replace("''","")
        if line:
            require((re.search("[\u0d00-\u0d7f]",line) or line==".") and not any(m in line for m in ("[[","{{","<",">")), "Unexpected Malayalam source markup")
            out.append(line)
    return out

def validate_ml(book, source):
    require(book["language"] == "ml" and book["license"] == "CC BY-SA 4.0" and source["license"] == book["license"], "Malayalam language/licence")
    pages = source["sourcePages"]
    require(source["schema"] == 1 and len(pages) == 133 and pages[0]["revision"] == 237837 and len(book["chapters"]) == 6, "Malayalam coverage")
    require(len({p["pageId"] for p in pages}) == len({p["revision"] for p in pages}) == 133, "Malayalam source duplicates")
    for page in pages:
        require(page["revisionUrl"] == "https://ml.wikisource.org/w/index.php?oldid="+str(page["revision"])
                and page["historyUrl"] == "https://ml.wikisource.org/w/index.php?title="+quote(page["title"].replace(" ","_"))+"&action=history"
                and sha(page["wikitext"].encode()) == page["sha256"], "Malayalam pinned source mismatch")
    require({246709,246716,246881}.issubset({p["revision"] for p in pages}), "Malayalam canonical aliases not retained")
    position = 1
    sources = {}
    expected_sections = [15,20,21,18,12,40]
    expected_lines = [1741,3189,2042,2285,1473,5226]
    chapter_revisions = [247054,246739,246826,246877,246919,246942]
    for index, chapter in enumerate(book["chapters"],1):
        groups = collections.OrderedDict()
        for passage in chapter["passages"]:
            m = re.fullmatch(ML+r"-(\d+)-(\d+)-(\d+)", passage["id"])
            require(m and int(m[1]) == index, "Malformed Malayalam passage")
            groups.setdefault(int(m[2]), []).append(passage)
        require(list(groups) == list(range(expected_sections[index-1]+1)), "Malayalam section sequence")
        line_count = 0
        root_title = pages[position]["title"]
        require(pages[position]["revision"] == chapter_revisions[index-1], "Malayalam chapter revision")
        for section, passages in groups.items():
            page = pages[position]; position += 1
            require(page["title"] == root_title if section==0 else page["title"].startswith(root_title+"/"), "Malayalam hierarchy")
            lines = _source_lines(page["wikitext"])
            line_count += len(lines)
            require(len(passages) == (len(lines)+9)//10, "Malayalam grouping")
            for number, p in enumerate(passages,1):
                start=(number-1)*10; chunk=lines[start:start+10]
                require(p["id"] == f"{ML}-{index}-{section}-{number}" and p["text"] == "\n".join(chunk)
                        and p["label"] == f'{page["title"].split("/")[-1]} · {start+1}–{start+len(chunk)}', "Malayalam passage text/location mismatch")
                sources[p["id"]] = (page["revisionUrl"], page["historyUrl"])
        require(line_count == expected_lines[index-1], "Malayalam chapter line count")
    require(position==133 and len(sources)==1643, "Malayalam passage coverage")
    return sources

def validate(book, edition, directory):
    slug = book["id"]
    source = supplement(slug, edition, directory)
    if slug == PA:
        require(edition.get("displayScript")=="source", "Vedic source accents must not be projected")
        validate_pa(book, source)
    elif slug == ML:
        require(edition.get("displayScript")=="source", "Malayalam must use original script")
        book["passageSources"] = validate_ml(book, source)

def passage_credit(book, passage):
    links = book.get("passageSources", {}).get(passage["id"])
    if not links:
        return ""
    revision, history = links
    return (f'<p class="hdc-reader-credit" data-reader-passage-source>'
            f'<a href="{html.escape(revision,quote=True)}">Passage source revision</a> · '
            f'<a href="{html.escape(history,quote=True)}">Contributors and revision history</a></p>')
