"""Independent stage output preservation check; no provider or network."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
from firebase_staging_account_bundle import TAG,NAMES,PINS,git_blob,READER_MARKER

def audit(old,new,receipt):
    old=Path(old);new=Path(new)
    before={p.relative_to(old).as_posix() for p in old.rglob("*") if p.is_file()}
    after={p.relative_to(new).as_posix() for p in new.rglob("*") if p.is_file()}
    expected={x["path"] for x in receipt["bundles"]}
    assert len(expected)==2 and after-before==expected and not before-after
    changed=0;account=0
    for name in sorted(before):
        a=(old/name).read_bytes();b=(new/name).read_bytes()
        if name=="sw.js":
            assert a!=b;continue
        if not name.endswith(".html"):
            assert a==b,name
            continue
        orig=a.decode("utf-8");actual=b.decode("utf-8")
        if name=="find/index.html":
            # Exact inverse of the one approved route-specific preload, not a
            # blanket ignore of other legacy references or HTML differences.
            legacy='<link rel="preload" as="script" href="../javascripts/abp-firebase-config.js" media="(scripting: enabled)">'
            first=receipt["bundles"][0]
            staged=('<link rel="preload" as="script" href="../'+first["path"]+'" media="(scripting: enabled)" integrity="'+first["sri"]+'" crossorigin="anonymous">')
            assert orig.count(legacy)==1 and actual.count(staged)==1
            actual=actual.replace(staged,legacy,1)
        tags=list(TAG.finditer(orig))
        if tags:
            assert len(tags)==4 and tuple(m[2] for m in tags)==NAMES
            prefix=tags[0][1]
            # Inverse exact splice independently recovers all original content.
            pair="\n".join('<script src="'+prefix+Path(x["path"]).name+'" integrity="'+x["sri"]+'" crossorigin="anonymous"></script>' for x in receipt["bundles"])
            assert actual.count(pair)==1,name
            actual=actual.replace(pair,orig[tags[0].start():tags[-1].end()],1)
            account+=1
        if name.startswith("reader/") and "hdc-reader-release" in orig:
            mark=READER_MARKER.search(orig)
            staged='<meta name="hdc-reader-release" content="'+receipt["worker_version"]+'">'
            assert mark and actual.count(staged)==1
            actual=actual.replace(staged,mark[0],1)
        assert actual==orig,name
        if a!=b: changed+=1
    for entry in receipt["bundles"]:
        data=(new/entry["path"]).read_bytes()
        assert sha256(data).hexdigest()==entry["sha256"]
    for n in NAMES:
        assert git_blob((new/"javascripts"/n).read_bytes())==PINS[n]
    assert account==receipt["account_routes"] and changed==receipt["changed_html"]
    print(f"PASS exact stage transformation: {len(before)} preserved paths, {account} atomic script pairs, {changed} expected HTML changes, 2 added immutable bundles; no other bytes altered")

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--old",type=Path,required=True);p.add_argument("--new",type=Path,required=True);p.add_argument("--receipt",type=Path,required=True)
    a=p.parse_args();audit(a.old,a.new,json.loads(a.receipt.read_text(encoding="utf-8")))
