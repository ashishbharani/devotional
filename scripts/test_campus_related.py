"""Validate bounded campus paths on the actual built artifact.
Run: python scripts/test_campus_related.py site [baseline-site]
"""
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote
from posixpath import normpath
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hooks.campus_related import registry, related

class Panel(HTMLParser):
    def __init__(self):
        super().__init__()
        self.depth = 0
        self.panels = 0
        self.hrefs = []
        self.rows = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "details":
            if "data-campus-related" in attrs:
                assert not self.depth
                self.depth = 1
                self.panels += 1
            elif self.depth:
                self.depth += 1
        if self.depth and tag == "a":
            self.hrefs.append(attrs["href"])
        if self.depth and tag == "li":
            self.rows.append((attrs["data-campus-type"], attrs["data-campus-direction"]))
    def handle_endtag(self, tag):
        if tag == "details" and self.depth:
            self.depth -= 1

def validate(site, baseline=None):
    d=registry()
    nodes=d["nodes"]
    graph=json.loads((site/"assets/identity-graph.json").read_text())
    assert len(graph)==156773
    assert all(any(e["to"]==k or e["from"]==k for e in graph) for k in ("deity:hanuman","deity:rama","deity:shiva","deity:mehandipur-balaji"))
    assert len([n for n in nodes if n.startswith("HDL2-CWID-")])==9
    for n in nodes.values():
        if n["kind"]=="external":continue
        p=site/n["route"]/"index.html"
        assert p.exists(), p
        if n["anchor"]:
            assert re.search(r'id="'+re.escape(n["anchor"])+r'"',p.read_text()), n
            if n["kind"]=="work":
                assert 'data-work-id="'+n["anchor"][5:]+'"' in p.read_text(), n
    routes=sorted({n["route"] for n in nodes.values() if n["kind"]!="external"})
    links=0; rows=0
    for route in routes:
        p=site/route/"index.html"
        parser=Panel();parser.feed(p.read_text())
        expected=Panel();expected.feed(related(route))
        assert parser.panels==1 and parser.hrefs==expected.hrefs and parser.rows==expected.rows, route
        for href in parser.hrefs:
            u=urlsplit(href)
            if u.scheme=="https":continue
            assert not u.scheme and not u.netloc and not u.query,href
            dest=site/normpath(route+unquote(u.path))/"index.html"
            assert dest.exists(),(route,href)
            if u.fragment:assert f'id="{unquote(u.fragment)}"' in dest.read_text(),(route,href)
        links+=len(parser.hrefs);rows+=len(parser.rows)
    for route in ("","darshan/","find/","reader/","tools/art-gallery/"):
        p=site/route/"index.html"
        if p.exists():assert "data-campus-related" not in p.read_text(),route
    if baseline:
        for f in ("assets/identity-graph.json","assets/works-index.json","assets/universal-search.json","assets/universal-search-lite.json","index.html"):
            assert (site/f).read_bytes()==(baseline/f).read_bytes(),f
    print(f"PASS {len(routes)} exact routes, {rows} directional rows, {links} source/target links; graph 156773 edges, 9 canonical catalogue records; protected Home/Darshan and graph unchanged" if baseline else f"PASS {len(routes)} routes, {rows} rows, {links} links; graph 156773 edges")

if __name__=="__main__":validate(Path(sys.argv[1]),Path(sys.argv[2]) if len(sys.argv)>2 else None)
