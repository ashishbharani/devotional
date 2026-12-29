"""Exact native diya JavaScript-only generated artifact preservation. No exclusion or normalization beyond qualified version literals."""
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
runtime = "javascripts/hdc-home-hero-motion.js"
def blob(b): return hashlib.sha1(f"blob {len(b)}\0".encode()+b).hexdigest()
a=(old/runtime).read_bytes(); b=(new/runtime).read_bytes()
assert blob(a)=="40528f08a3ae860a85b4af7c180cdd99462dc1c0"
assert blob(b)=="ed1dc1cb31188c789fc0968356f0fa33de5c6524"
assert len(a)==82910 and len(b)==89425
assert b==(Path("docs")/runtime).read_bytes()
worker="sw.js"
wa=(old/worker).read_bytes(); wb=(new/worker).read_bytes()
pattern=rb'const VERSION = "([0-9a-f]{12})";'
pa=re.findall(pattern,wa); pb=re.findall(pattern,wb)
assert len(pa)==len(pb)==1 and pa[0]!=pb[0]
assert wa.replace(b'const VERSION = "'+pa[0]+b'";',b'const VERSION = "'+pb[0]+b'";',1)==wb
shell=re.findall(rb"const SHELL = (\[[^\n]*\]);",wa)
assert len(shell)==1
paths=json.loads(shell[0])
assert len(paths)==182 and len(paths)==len(set(paths)) and paths.count(runtime)==0
# The exact same shell path list is guaranteed by exact worker rewrite.
def size(root,p):
    return (root/(p+"index.html" if not p or p.endswith("/") else p)).stat().st_size
old_size=sum(size(old,p) for p in paths); new_size=sum(size(new,p) for p in paths)
assert new_size==old_size
marker=lambda v: b'<meta name="hdc-reader-release" content="'+v+b'">'
changed={runtime,worker}; reader=0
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
print("PASS exact 9102 files/7124 dirs, sole actual native diya runtime delta +6515, worker marker and",reader,"Reader stamps; unchanged Home, assets, all protected content/URLs and shell order",len(paths),"raw shell",old_size,new_size)
