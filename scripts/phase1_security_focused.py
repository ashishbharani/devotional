"""Focused nonpublishing security evidence: safe native tar and exact generated preservation."""
import argparse
from collections import Counter, defaultdict
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
import json, os, re, tarfile

STUDIO="assets/scripture-companion/recitation-studio.html"
SCRIPT="javascripts/hdc-recitation-studio-fcaf31edb7d929b6.js"
OLD_POLICY="base-uri 'self'; object-src 'none'; form-action 'self'"
NEW_POLICY="default-src 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'self'; script-src-attr 'none'; style-src 'self' 'sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg='; style-src-elem 'self' 'sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg='; style-src-attr 'none'; font-src 'self'; img-src 'none'; media-src 'none'; manifest-src 'none'; connect-src 'none'; worker-src 'none'; frame-src 'none'"
BASE="5aaec611328b362cb772a6d5a43f6a6982d30e09"
WITNESS_SHA="14a1f0e49ead954dae7f26d3d8ff0ec9b0822d51821286d856eaa8452146b630"
def digest_file(p):
    with p.open("rb") as f:
        import hashlib
        return hashlib.file_digest(f,"sha256").hexdigest()
def extract(archive,receipt,site):
    rec=json.loads(receipt.read_bytes())
    assert rec["commit"]==os.environ["GITHUB_SHA"] and rec["run_id"]==os.environ["GITHUB_RUN_ID"]
    assert rec["artifact_name"]==os.environ["EXPECTED_ARTIFACT_NAME"]
    assert digest_file(archive)==rec["pages_tar_sha256"]
    assert not site.exists()
    site.mkdir()
    with tarfile.open(archive,"r:") as tar:
        names=set()
        for member in tar:
            path=PurePosixPath(member.name)
            name=path.as_posix()
            assert not path.is_absolute() and ".." not in path.parts and (member.isfile() or member.isdir()), member.name
            assert name not in names,member.name
            assert name!="." or member.isdir()
            names.add(name)
            tar.extract(member,site,filter="data")
    print("PASS verified same-run native Pages tar, safe files/directories",len(names))
class Inventory(HTMLParser):
    def __init__(self,path,counts,events):
        super().__init__(convert_charrefs=False); self.path=path; self.counts=counts; self.events=events
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        for k,v in attrs:
            if k.startswith("on") and v:
                self.counts["events"]+=1
                key=tag+" "+k+" "+sha256(v.encode()).hexdigest()
                e=self.events.setdefault(key,{"count":0,"examples":[],"pager":0})
                e["count"]+=1
                e["pager"]+=int(tag=="a" and "abp-pager__top" in (d.get("class") or "").split())
                if len(e["examples"])<3:e["examples"].append(self.path)
        self.counts["styleAttrs"]+=int(bool(d.get("style")))
        if tag=="style":self.counts["styleBlocks"]+=1
        if tag=="script":
            if d.get("src"):self.counts["scriptSrc"]+=1
            else:
                kind=(d.get("type") or "").strip().lower()
                if kind in ("","text/javascript","application/javascript","text/ecmascript","application/ecmascript","module"):
                    self.counts["inlineExecutable"]+=1
                else:self.counts["inlineInert:"+kind]+=1
def inventory(site):
    events={};counts=Counter()
    for f in sorted(site.rglob("*.html")):
        counts["html"]+=1
        parser=Inventory(f.relative_to(site).as_posix(),counts,events)
        parser.feed(f.read_text(encoding="utf-8"));parser.close()
    return counts,events
def files(site):
    return {p.relative_to(site).as_posix():p for p in site.rglob("*") if p.is_file()}
def compare(baseline,candidate):
    before,after=files(baseline),files(candidate)
    assert set(after)-set(before)=={SCRIPT} and not set(before)-set(after)
    prior=before[STUDIO].read_bytes(); changed=after[STUDIO].read_bytes(); source=after[SCRIPT].read_bytes()
    m=list(re.finditer(br"<script>([\s\S]*?)</script>",prior));assert len(m)==1 and m[0].group(1)==source
    assert sha256(source).hexdigest()=="fcaf31edb7d929b62560a0a43754343125574dd47355c3e67f33dbb5f0ab2ecb"
    old_meta=('<meta http-equiv="Content-Security-Policy" content="'+OLD_POLICY+'">').encode()
    new_meta=('<meta http-equiv="Content-Security-Policy" content="'+NEW_POLICY+'">').encode()
    assert prior.count(old_meta)==1
    assert prior.replace(m[0].group(),('<script src="../../'+SCRIPT+'"></script>').encode(),1).replace(old_meta,new_meta,1)==changed
    assert sha256(changed).hexdigest()=="5f9f1e387602d5606f10aed675033d717bee69fe3bb1742146bb3e69855a3f16"
    worker0,worker1=before["sw.js"].read_bytes(),after["sw.js"].read_bytes()
    version=re.compile(br'const VERSION = "([0-9a-f]{12})";')
    shell=re.compile(br"const SHELL = (\[[^\n]*\]);")
    a,b=version.findall(worker0),version.findall(worker1)
    assert len(a)==len(b)==1 and a!=b
    sa,sb=shell.findall(worker0),shell.findall(worker1);assert len(sa)==len(sb)==1
    old_shell,new_shell=json.loads(sa[0]),json.loads(sb[0])
    assert SCRIPT not in old_shell and new_shell.count(SCRIPT)==1 and [x for x in new_shell if x!=SCRIPT]==old_shell
    assert STUDIO not in new_shell
    assert version.sub(lambda _:b'const VERSION = "'+b[0]+b'";',worker0,count=1).replace(sa[0],sb[0],1)==worker1
    marker=lambda x:b'<meta name="hdc-reader-release" content="'+x+b'">'
    changed_readers=[]
    for path in sorted(before):
        if path in (STUDIO,"sw.js"):continue
        x,y=before[path].read_bytes(),after[path].read_bytes()
        if x==y:continue
        assert path.startswith("reader/") and path.endswith(".html"),path
        assert x.count(marker(a[0]))==1 and y.count(marker(b[0]))==1,path
        assert x.replace(marker(a[0]),marker(b[0]),1)==y,path
        changed_readers.append(path)
    assert changed_readers
    old_counts,old_events=inventory(baseline);new_counts,new_events=inventory(candidate)
    assert old_events==new_events
    assert old_counts["inlineExecutable"]-new_counts["inlineExecutable"]==1
    assert new_counts["scriptSrc"]-old_counts["scriptSrc"]==1
    assert {k:v for k,v in old_counts.items() if k not in ("inlineExecutable","scriptSrc")}=={k:v for k,v in new_counts.items() if k not in ("inlineExecutable","scriptSrc")}
    print(json.dumps({"oldFiles":len(before),"newFiles":len(after),"unchanged":len(before)-len(changed_readers)-2,"readerMarkerOnly":len(changed_readers),"workerVersion":[a[0].decode(),b[0].decode()],"oldInventory":old_counts,"newInventory":new_counts,"eventGroups":old_events},indent=2))
def main():
    cli=argparse.ArgumentParser()
    sub=cli.add_subparsers(dest="mode",required=True)
    p=sub.add_parser("extract");p.add_argument("archive",type=Path);p.add_argument("receipt",type=Path);p.add_argument("site",type=Path)
    p=sub.add_parser("compare");p.add_argument("baseline",type=Path);p.add_argument("candidate",type=Path)
    p=sub.add_parser("witness");p.add_argument("signed",type=Path);p.add_argument("captured",type=Path)
    x=cli.parse_args()
    if x.mode=="extract":extract(x.archive,x.receipt,x.site)
    elif x.mode=="compare":compare(x.baseline,x.candidate)
    else:
        assert digest_file(x.signed)==WITNESS_SHA
        assert json.loads(x.signed.read_bytes())["commit"]==BASE
        assert x.signed.read_bytes()==x.captured.read_bytes(),"baseline build must reproduce signed live witness bytes"
        print("PASS baseline source build reproduces all 32 signed public witnesses")
if __name__=="__main__":main()
