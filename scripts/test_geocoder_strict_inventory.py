#!/usr/bin/env python3
"""Exact signed baseline/candidate differential. Never serve or extract media."""
import hashlib,json,re,sys
from pathlib import Path
from panchang_retry_graph import UI_MODULES, STATIC_IMPORT
baseline=Path(sys.argv[1])
site=Path(sys.argv[2])
output=Path(sys.argv[3])
m=json.loads((baseline/"package/manifest.json").read_bytes())
assert hashlib.sha256((baseline/"package/manifest.json").read_bytes()).hexdigest()=="02a1de7eba34294ad33d9aacf21163867b8ef5b0cc8811698b836645bd7ce0f9"
assert m["context"]=={"commit":"9afdba6c7d36ec2c43959c73030c88342a377c8c","run":"52484057255","attempt":"2"}
old=baseline/"site"
assert not any(p.is_symlink() for p in site.rglob("*"))
files={p.relative_to(site).as_posix():p for p in site.rglob("*") if p.is_file()}
assert set(files)==set(m["files"]), "Generated paths changed"
assert {p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_dir()}==set(m["dirs"])
sha=lambda b:hashlib.sha256(b).hexdigest()
def blob(b): return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
paths={"assets/panchang/location-search.json":("76bf60fbb4679cd26975a091450d3b9e590fd8b3","6aa0402d70d307d9879aaef0182031c1dc7cf931"),"assets/panchang/location-controls.mjs":("b80d30b6c8a8f59deb51570a4e127ea592645ece","a21d38ea3787f2a70bc8db3ad5bfe9c31f31469a")}
for name,(a,b) in paths.items():
    assert blob((old/name).read_bytes())==a
    assert blob(files[name].read_bytes())==b
    assert files[name].read_bytes()==(Path("docs")/name).read_bytes()
assert json.loads(files["assets/panchang/location-search.json"].read_bytes())["enabled"] is False
# Generated alternative is deterministic and equally fail-closed.
mapping={f"./{name}.mjs":f"./{name}.retry.mjs" for name in UI_MODULES}
def alternate(match):
    return f'{match["prefix"]}{match["quote"]}{mapping[match["specifier"]]}{match["quote"]}'
retry="assets/panchang/location-controls.retry.mjs"
for path in (old,site):
    source=(path/"assets/panchang/location-controls.mjs").read_text(encoding="utf-8")
    assert (path/retry).read_bytes()==STATIC_IMPORT.sub(alternate,source).encode()
def worker(path):
    raw=(path/"sw.js").read_bytes()
    version=re.findall(rb'const VERSION = "([0-9a-f]{12})";',raw)
    shell=re.findall(rb'const SHELL = (\[[^\n]*\]);',raw)
    assert len(version)==len(shell)==1
    return raw,version[0],shell[0],json.loads(shell[0])
a,av,ash,alist=worker(old)
b,bv,bsh,blist=worker(site)
config="assets/panchang/location-search.json"
assert av!=bv and config not in alist and blist.count(config)==1
assert [x for x in blist if x!=config]==alist
assert a.replace(b'const VERSION = "'+av+b'";',b'const VERSION = "'+bv+b'";',1).replace(b'const SHELL = '+ash+b';',b'const SHELL = '+bsh+b';',1)==b
expected=set(paths)|{retry,"sw.js"}
marker=lambda v:b'<meta name="hdc-reader-release" content="'+v+b'">'
candidate={}
for key,path in sorted(files.items()):
    with path.open("rb") as f:digest=hashlib.file_digest(f,"sha256").hexdigest()
    candidate[key]=digest
    if digest==m["files"][key]["sha256"]:
        assert path.stat().st_size==m["files"][key]["size"]
        if key.startswith("reader/") and key.endswith(".html"):
            assert marker(av) not in path.read_bytes(), "Unrestamped Reader release"
        continue
    if key in expected: continue
    assert key.startswith("reader/") and key.endswith(".html"),f"Unexpected generated delta: {key}"
    oldbytes=(old/key).read_bytes()
    assert oldbytes.count(marker(av))==1
    assert oldbytes.replace(marker(av),marker(bv),1)==path.read_bytes(),key
    expected.add(key)
assert {"assets/panchang/location-search.json","assets/panchang/location-controls.mjs",retry,"sw.js"} <= expected
assert set(expected)=={k for k,v in candidate.items() if v!=m["files"][k]["sha256"]}
assert len(files)==9102 and sum(k.endswith(".html") for k in files)==7057
baseline_normalized=(baseline/"normalized-manifest.json").read_bytes()
assert json.loads(baseline_normalized)=={"commit":m["context"]["commit"],"files":{k:v["sha256"] for k,v in sorted(m["files"].items())}}
record={"baseline":m["context"],"baselineNormalizedSHA":sha(baseline_normalized),"candidateTree":"c2f6cc5f5e034d66d5a0aea13bd1bde507f76104","files":candidate,"oldVersion":av.decode(),"newVersion":bv.decode(),"delta":sorted(expected)}
output.write_text(json.dumps(record,sort_keys=True,separators=(",",":"))+"\n",encoding="utf-8")
# Four product source bytes unchanged; the corrected normal browser fixture is not a generated input.
# Therefore compare the full prior strict output receipt including its original candidate-tree label.
assert sha(output.read_bytes())=="36b71e72f7d18b4792ee9e33fc7a2479cc7e72078773f25ede524c29fe0c3742","Strict rebuild must exactly reproduce the prior actually qualified generated output"
print("PASS exact signed output",len(files),"files;",len(expected)-4,"Reader marker-only;",len(expected),"scoped deltas; old/new worker",av.decode(),bv.decode(),"candidate inventory SHA",sha(output.read_bytes()))
