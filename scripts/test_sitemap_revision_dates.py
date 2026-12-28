"""Actual MkDocs miniature build + signed-sitemap render replay.

Default: validate the current repository build (when site/ exists).
Optional --reference PATH checks an independently retained live sitemap and gzip.
No full-site build, network calls, indexing submission, or real page changes.
"""
from argparse import ArgumentParser
from collections import Counter
from datetime import date
from hashlib import sha256
from pathlib import Path
from types import SimpleNamespace
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
import gzip
import json
import shutil
import sys

import mkdocs
from jinja2 import Environment, FileSystemLoader
from mkdocs.commands.build import build
from mkdocs.config import load_config

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from hooks.seo import on_template_context, sitemap_revision_date

NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
BASE = "https://ashishbharani.github.io/devotional/"
TODAY = date(2026, 12, 26)
BODY = "<p>Reviewed significant new body.</p>"
GOOD = {
    "date": "2026-12-13",
    "canonical_url": BASE + "reviewed/",
    "body_sha256": sha256(BODY.encode()).hexdigest(),
    "review_reference": "Fixture editorial record documenting significant on-site body correction",
}


def page(meta=None, *, url=GOOD["canonical_url"], body=BODY, home=False, link=False, absolute=None):
    return SimpleNamespace(meta=meta or {}, canonical_url=url, abs_url=absolute or url,
                           content=body, update_date="2026-12-26", is_homepage=home, is_link=link)


def file(name, p):
    return SimpleNamespace(src_uri=name, page=p)


def entries(xml):
    tree = ET.fromstring(xml)
    assert tree.tag == NS + "urlset"
    out = []
    for item in tree:
        assert item.tag == NS + "url"
        children = list(item)
        assert len(children) in (1, 2) and children[0].tag == NS + "loc"
        assert children[0].text
        if len(children) == 2:
            assert children[1].tag == NS + "lastmod"
            assert date.fromisoformat(children[1].text).isoformat() == children[1].text
        out.append((children[0].text, children[1].text if len(children) == 2 else None))
    assert len(out) == len({x[0] for x in out})
    return out


def compact_rows(raw):
    """Keep one readable XML record per line, without redundant indentation."""
    items=entries(raw)
    lines=raw.splitlines()
    assert len(lines)==len(items)+3, "one compact row per canonical URL"
    assert lines[0]==b'<?xml version="1.0" encoding="UTF-8"?>'
    assert lines[1]==b'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    assert lines[-1]==b'</urlset>'
    for line in lines[2:-1]:
        assert line.startswith(b"<url><loc>") and line.endswith(b"</url>")
        assert b"</loc> " not in line and b"</lastmod> " not in line
    return items


def render(files, template=ROOT / "theme" / "sitemap.xml"):
    env = Environment(loader=FileSystemLoader(template.parent), auto_reload=False)
    ctx = on_template_context({"pages": files}, template_name="sitemap.xml", config={})
    return env.get_template(template.name).render(ctx).encode("utf-8")


def contract():
    assert sitemap_revision_date(page({"hdc_content_revision": GOOD}), today=TODAY) == GOOD["date"]
    assert sitemap_revision_date(page({"hdc_content_revision": {**GOOD, "date": date(2026,12,13)}}), today=TODAY) == GOOD["date"]
    invalid = [
        {}, {"lastmod": "2026-12-26"}, {"hdc_content_revision": True},
        *[{"hdc_content_revision": {**GOOD, "date": bad}} for bad in
          ("2026-02-30", "2027-01-01", "2026-12-27", "2026/12/13", "20261213", "2026-12-13T00:00:00Z", "", 20261213, None)],
        *[{"hdc_content_revision": {**GOOD, "review_reference": bad}} for bad in ("", "   ", None, False, ["reference"])],
        *[{"hdc_content_revision": {**GOOD, "body_sha256": bad}} for bad in ("0"*64, "a"*63, "A"*64, None)],
        {"hdc_content_revision": {**GOOD, "canonical_url": BASE+"another/"}},
    ]
    for meta in invalid:
        assert sitemap_revision_date(page(meta), today=TODAY) is None, meta
    for extra in (dict(body="<p>Changed body.</p>"), dict(body=""), dict(home=True),
                  dict(link=True), dict(url=None), dict(url=BASE+"different/")):
        assert sitemap_revision_date(page({"hdc_content_revision": GOOD}, **extra), today=TODAY) is None
    for robots in ["none", "NOINDEX,follow", "noindex,nofollow"]:
        assert sitemap_revision_date(page({"hdc_content_revision":GOOD, "robots":robots}), today=TODAY) is None
    # One dated page, one unsupported page; stock canonical preference and XML escaping.
    valid = file("reviewed.md", page({"hdc_content_revision": GOOD}))
    unknown = file("unknown.md", page(url=BASE+"unknown/?a=1&b=2"))
    private = file("private.md", page({"robots":"noindex,follow"}, url=BASE+"private/"))
    link = file("link.md", page(url=BASE+"link/",link=True))
    fallback = file("fallback.md", page(url=None,absolute=BASE+"fallback/"))
    raw = render([private, valid, file("missing.md", None), link, unknown, fallback])
    assert compact_rows(raw) == [(GOOD["canonical_url"],GOOD["date"]),(BASE+"unknown/?a=1&b=2",None),(BASE+"fallback/",None)]
    assert b"&amp;b=2" in raw
    # Non-sitemap context unchanged.
    untouched={"pages":[private]}
    assert on_template_context(untouched, template_name="index.html", config={}) is untouched
    assert set(untouched)=={"pages"}
    print("PASS explicit, valid reviewed dates; 24+ missing/invalid/stale/future/private/home and exact XML escaping/filter cases")


def mini_build():
    # Use the real installed MkDocs template resolution and stock gzip writer,
    # not the project's expensive full build. No real site content modified.
    with TemporaryDirectory(prefix="dhc-sitemap-mini-") as temporary:
        fixture=Path(temporary)
        (fixture/"docs").mkdir()
        (fixture/"theme").mkdir()
        shutil.copyfile(ROOT/"theme"/"sitemap.xml",fixture/"theme"/"sitemap.xml")
        (fixture/"hook.py").write_text(
            f"import sys\nsys.path.insert(0, {str(ROOT)!r})\n"
            "from hooks.seo import on_template_context\n",encoding="utf-8")
        body="Reviewed significant new body."
        reviewed={**GOOD, "canonical_url":"https://example.test/manual/reviewed/"}
        def authored(path, revision, text=body, robots=None):
            meta={}
            if revision is not None:meta["hdc_content_revision"]=revision
            if robots is not None:meta["robots"]=robots
            # JSON scalar syntax is valid YAML. Keep dates quoted ISO.
            front="---\n"+"".join(f"{k}: {json.dumps(v)}\n" for k,v in meta.items())+"---\n\n"
            (fixture/"docs"/path).write_text(front+text+"\n",encoding="utf-8")
        authored("reviewed.md",reviewed)
        authored("unknown.md",None,"Undated site content.")
        authored("future.md",{**reviewed,"canonical_url":"https://example.test/manual/future/","date":"9999-01-01"})
        authored("changed.md",{**reviewed,"canonical_url":"https://example.test/manual/changed/"},"Changed after review.")
        authored("private.md",{**reviewed,"canonical_url":"https://example.test/manual/private/"},"Private page.",robots="noindex,follow")
        authored("index.md",{**reviewed,"canonical_url":"https://example.test/manual/"})
        (fixture/"mkdocs.yml").write_text(
            "site_name: Mini revision fixture\nsite_url: https://example.test/manual/\n"
            "theme:\n  name: mkdocs\n  custom_dir: theme\nhooks: [hook.py]\nplugins: []\n",encoding="utf-8")
        config=load_config(config_file=str(fixture/"mkdocs.yml"))
        build(config)
        raw=(fixture/"site"/"sitemap.xml").read_bytes()
        assert gzip.decompress((fixture/"site"/"sitemap.xml.gz").read_bytes())==raw
        out=dict(compact_rows(raw))
        assert out=={
            "https://example.test/manual/":None,
            "https://example.test/manual/reviewed/":"2026-12-13",
            "https://example.test/manual/future/":None,
            "https://example.test/manual/changed/":None,
            "https://example.test/manual/unknown/":None,
        },out
        print("PASS real MkDocs miniature theme override and stock gzip parity (5 canonical URLs, 1 reviewed date, 4 omitted, private excluded)")


def signed_replay(reference):
    old=(reference/"sitemap.xml").read_bytes()
    packed=(reference/"sitemap.xml.gz").read_bytes()
    assert sha256(old).hexdigest()=="e1c386f942cb3fcf7777449ee3da2715e5f23943e3a3cec3245b69a8f9a71887"
    assert sha256(packed).hexdigest()=="e7324afe2b0dccbc1ca287eab39a6774caf990f48f105ab2ccd4653b165547f0"
    assert gzip.decompress(packed)==old
    before=entries(old); assert len(before)==6632
    assert Counter(d for _,d in before)=={"2026-12-26":6632}
    files=[file(f"row-{i}.md", page(url=url,home=url==BASE)) for i,(url,_) in enumerate(before)]
    stock=Path(mkdocs.__file__).resolve().parent/"templates"/"sitemap.xml"
    assert render(files,stock)==old,"pinned stock MkDocs template replay equals actual signed sitemap bytes"
    rendered=render(files)
    output=compact_rows(rendered)
    assert [x[0] for x in output]==[x[0] for x in before],"exact signed canonical URL order and set"
    assert all(d is None for _,d in output)
    with TemporaryDirectory(prefix="dhc-sitemap-replay-") as temporary:
        dest=Path(temporary)
        (dest/"sitemap.xml").write_bytes(rendered)
        (dest/"sitemap.xml.gz").write_bytes(gzip.compress(rendered,mtime=0))
        assert gzip.decompress((dest/"sitemap.xml.gz").read_bytes())==(dest/"sitemap.xml").read_bytes()
    print("PASS signed #285 replay: 6632/6632 canonical URL order/set exact; 6632 unsupported blanket dates removed; valid XML, matching gzip",
          json.dumps({"oldSha":sha256(old).hexdigest(),"replayedXmlSha":sha256(rendered).hexdigest(),"urlOrderSha":sha256("\n".join(u for u,_ in output).encode()).hexdigest(),"bytes":len(rendered)}))


def built_site(site):
    raw=(site/"sitemap.xml").read_bytes()
    assert gzip.decompress((site/"sitemap.xml.gz").read_bytes())==raw
    items=compact_rows(raw)
    assert len(items)>2000
    # Current reviewed source has no qualifying dated page. A future genuine
    # editorial record must deliberately update this assertion and its fixture.
    assert all(d is None for _,d in items),"unsupported/fake global freshness date"
    print(f"PASS actual built sitemap: {len(items)} unique canonical URLs and no unsupported dates; gzip exact")


if __name__=="__main__":
    parser=ArgumentParser()
    parser.add_argument("--reference",type=Path,default=None)
    parser.add_argument("--site",type=Path,default=ROOT/"site")
    args=parser.parse_args()
    contract();mini_build()
    if args.reference:signed_replay(args.reference)
    if args.site.is_dir():built_site(args.site)
