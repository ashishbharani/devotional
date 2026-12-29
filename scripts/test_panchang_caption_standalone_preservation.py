"""Exact CSS-only generated artifact preservation. No exclusion or normalization beyond qualified version literals."""
from pathlib import Path
import sys, re, json, hashlib
sys.path.insert(0, "scripts")
import qualified_release as qr
old, new, manifest_path = map(Path, sys.argv[1:])
baseline = qr.snapshot(old)
candidate = qr.snapshot(new)
assert baseline["files"].keys() == candidate["files"].keys()
assert baseline["dirs"] == candidate["dirs"]
assert len(baseline["files"]) == 9102 and len(baseline["dirs"]) == 7124
css = "stylesheets/hdc-home-room-cohesion.css"
def blob(b): return hashlib.sha1(f"blob {len(b)}\0".encode()+b).hexdigest()
a=(old/css).read_bytes(); b=(new/css).read_bytes()
assert blob(a)=="aadcfb73d02c5145e8eba536ff6be4f3a9f5b1ed"
assert blob(b)=="70e8a8efaef0692516cc1097597884752ac84fb3"
assert len(a)==11607 and len(b)==12993 and b.startswith(a)
assert b==(Path("docs")/css).read_bytes()
worker="sw.js"
wa=(old/worker).read_bytes(); wb=(new/worker).read_bytes()
pattern=rb'const VERSION = "([0-9a-f]{12})";'
pa=re.findall(pattern,wa); pb=re.findall(pattern,wb)
assert len(pa)==len(pb)==1 and pa[0]!=pb[0]
assert wa.replace(b'const VERSION = "'+pa[0]+b'";',b'const VERSION = "'+pb[0]+b'";',1)==wb
shell=re.findall(rb"const SHELL = (\[[^\n]*\]);",wa)
assert len(shell)==1
paths=json.loads(shell[0])
assert len(paths)==len(set(paths)) and paths.count(css)==1
# The exact same shell path list is guaranteed by exact worker rewrite.
def size(root,p):
    return (root/(p+"index.html" if not p or p.endswith("/") else p)).stat().st_size
old_size=sum(size(old,p) for p in paths); new_size=sum(size(new,p) for p in paths)
assert new_size-old_size==1386
marker=lambda v: b'<meta name="hdc-reader-release" content="'+v+b'">'
changed={css,worker}; reader=0
for p in sorted(baseline["files"]):
    if p in changed: continue
    if p.startswith("reader/") and p.endswith(".html"):
        a=(old/p).read_bytes()
        if marker(pa[0]) in a:
            assert a.count(marker(pa[0]))==1
            assert a.replace(marker(pa[0]),marker(pb[0]),1)==(new/p).read_bytes(),p
            reader+=1; changed.add(p); continue
    assert baseline["files"][p]==candidate["files"][p],p
assert reader==3428,reader
assert {p for p in baseline["files"] if baseline["files"][p]!=candidate["files"][p]}==changed
assert (new/"index.html").stat().st_size<=190000
manifest_path.write_text(json.dumps(candidate,sort_keys=True,separators=(",",":")),encoding="utf-8")
print("PASS exact 9102 files/7124 dirs, sole actual CSS append +1386, worker marker and",reader,"Reader stamps; unchanged Home, assets, all protected content/URLs and shell order",len(paths),"raw shell",old_size,new_size)
