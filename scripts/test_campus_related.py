"""Validate bounded campus paths on the actual built artifact.
Run: python scripts/test_campus_related.py site [baseline-site]
"""
import json
import hashlib
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote
from posixpath import normpath
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hooks.campus_related import registry, related, insert, href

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

def cohort_proof():
    d = registry()
    nodes = d["nodes"]
    # Preserve the exact first cohort and all seven new scoped relations.
    first_nodes = dict(list(nodes.items())[:27])
    first_edges = d["edges"][:25]
    pilot_bytes = json.dumps([first_nodes, first_edges], sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()
    assert hashlib.sha256(pilot_bytes).hexdigest() == "ced5885a1b7128ea20bfaceefc7869ddca4a8031a6d04e631bf2572c5666ec8a"
    cohort = d["edges"][25:]
    expected_cohort = {
        ('deity:krishna', 'reader:bhagavad-gita:gita-11-41', 'TEXT_MENTION'): 'https://github.com/gita/gita/blob/c6fce39595445768876ddbb8d1268a9c935e1d2b/data/verse.json',
        ('deity:krishna', 'observance:krishna-janmashtami', 'OBSERVANCE'): 'https://www.incredibleindia.gov.in/en/festivals-and-events/janmashtami',
        ('deity:krishna', 'shrine:guruvayur-sri-krishna-temple', 'TEMPLE_DEITY'): 'https://www.keralatourism.org/temples/thrissur/guruvayoor',
        ('deity:goda-devi-andal', 'reader:tiruppavai:tiruppavai-1', 'TEXT_TRADITION'): 'https://tnrajbhavantour.tn.gov.in/tnrb-website-archive/Archives/Website1621/Speeches/2019/Sp190719-2.pdf#page=3',
        ('deity:vishnu', 'reader:tiruppavai:tiruppavai-1', 'DEVOTION'): 'https://ta.wikisource.org/w/index.php?oldid=1526476',
        ('deity:goda-devi-andal', 'shrine:srivilliputhur-andal-temple', 'TEMPLE_DEITY'): 'https://hrce.tn.gov.in/hrcehome/history.php?tid=35740',
        ('HDL2-CWID-583E6358219532CB68B5', 'reader:tiruppavai:tiruppavai-1', 'SAME_WORK_REFERENCE'): 'local:categories/04-temples-shakti-peethas-and-sacred-shrines/srivilliputhur-andal-temple/#work-HDL2-CWID-583E6358219532CB68B5',
    }
    assert len(nodes) == 36 and len(cohort) == 7
    assert {(e["source"], e["target"], e["type"]): e["url"] for e in cohort} == expected_cohort
    assert all(e["reciprocal"] is True for e in cohort)
    assert len({frozenset((e["source"], e["target"])) for e in d["edges"]}) == len(d["edges"])
    for e in cohort:
        a, b = nodes[e["source"]], nodes[e["target"]]
        assert a["route"] != b["route"]
        for current, target, direction in ((a, b, "outgoing"), (b, a, "incoming")):
            dest = target["route"] + ("#" + target["anchor"] if target["anchor"] else "")
            proof = Panel()
            proof.feed(related(current["route"]))
            assert (e["type"], direction) in proof.rows
            assert href(current["route"], dest) in proof.hrefs
            claim_source = href(current["route"], e["url"][6:]) if e["url"].startswith("local:") else e["url"]
            assert claim_source in proof.hrefs
    return d, {nodes[k]["route"] for k in list(nodes)[27:]}

def source_only(predecessor):
    """Read-only insertion/anchor proof on the exact predecessor's actual pages."""
    d, routes = cohort_proof()
    for node in list(d["nodes"].values())[27:]:
        page = predecessor / node["route"] / "index.html"
        old = page.read_text()
        assert "data-campus-related" not in old
        if node["anchor"]:
            assert f'id="{node["anchor"]}"' in old
        if node["kind"] == "work":
            row = re.search(r'<tr[^>]*id="' + re.escape(node["anchor"]) + r'"[^>]*>.*?</tr>', old, re.S)
            assert row and all(x in row[0] for x in ('data-work-id="HDL2-CWID-583E6358219532CB68B5"', 'data-title="Tiruppavai"', 'data-source-page="2732"', '>Tamil<', 'not a verified recording'))
    rows = 0
    for route in routes:
        old = (predecessor/route/"index.html").read_text()
        block = related(route)
        candidate = insert(old, route)
        assert candidate.replace("\n"+block+"\n", "", 1) == old
        panel = Panel(); panel.feed(candidate)
        expected = Panel(); expected.feed(block)
        assert panel.panels == 1 and panel.rows == expected.rows and panel.hrefs == expected.hrefs
        rows += len(panel.rows)
    assert len(routes) == 8 and rows == 14
    print("PASS source-only: exact pilot; 7 new reciprocal edges, 8 actual predecessor route insertions and 14 directed rows, original HTML preserved by inverse; native anchors and exact catalogue record")

def validate(site, baseline=None):
    d, _ = cohort_proof()
    nodes = d["nodes"]
    graph=json.loads((site/"assets/identity-graph.json").read_text())
    assert len(graph)==156773
    assert all(any(e["to"]==k or e["from"]==k for e in graph) for k in ("deity:hanuman","deity:rama","deity:shiva","deity:mehandipur-balaji"))
    assert len([n for n in nodes if n.startswith("HDL2-CWID-")])==10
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
    print(f"PASS {len(routes)} exact routes, {rows} directional rows, {links} source/target links; graph 156773 edges, 10 canonical catalogue records; protected Home/Darshan and graph unchanged" if baseline else f"PASS {len(routes)} routes, {rows} rows, {links} links; graph 156773 edges")

if __name__=="__main__":
    if sys.argv[1] == "--source-only":
        source_only(Path(sys.argv[2]))
    else:
        validate(Path(sys.argv[1]),Path(sys.argv[2]) if len(sys.argv)>2 else None)
