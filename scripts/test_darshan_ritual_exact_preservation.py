"""Generated Darshan repair exact preservation, no broad byte ignores."""
from pathlib import Path
import gzip, hashlib, re, sys
a,b=(Path(p) for p in sys.argv[1:3])
def inventory(root):
    return {p.relative_to(root).as_posix():p for p in root.rglob("*") if p.is_file()}
def git_blob(raw):
    return hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
def once(data,old,new,label):
    assert data.count(old)==1,label
    return data.replace(old,new,1)
old,new=inventory(a),inventory(b)
old_bundle="assets/javascripts/bundle.hdc-lazy-ba99cc3802519483.min.js"
new_bundle="assets/javascripts/bundle.hdc-lazy-35c306e9ba248b76.min.js"
assert set(old)-set(new)=={old_bundle} and set(new)-set(old)=={new_bundle},(set(old)-set(new),set(new)-set(old))
old_bundle_bytes=old[old_bundle].read_bytes()
new_bundle_bytes=new[new_bundle].read_bytes()
assert len(old_bundle_bytes)==114372 and hashlib.sha256(old_bundle_bytes).hexdigest()=="ba99cc3802519483be6366b9fa2f58007ab25939a3e1bfed4cf504bbfea32320"
assert len(new_bundle_bytes)==114523 and hashlib.sha256(new_bundle_bytes).hexdigest()=="35c306e9ba248b76ed38132db500bc2306cafb167f8b22ff94c373471505438d"
sys.path.insert(0,str(Path.cwd()))
from hooks.material_search_loading import prepare,UPSTREAM,NAVIGATION_PATCH
# Exactly the reviewed three native-fragment changes to the signed lazy bundle.
patched=old_bundle_bytes
assert len(NAVIGATION_PATCH)==3
for before,after in NAVIGATION_PATCH:
    patched=once(patched,before,after,"Exact Material native fragment patch")
assert patched==new_bundle_bytes
upstream=old[UPSTREAM].read_bytes()
assert hashlib.sha256(upstream).hexdigest()=="f288ab99e197c406766aea4581ba6e902d7d0e28c013bdd3cd3fab6cc77fb7c8" and upstream==new[UPSTREAM].read_bytes()
assert prepare(upstream,lazy=True)==(Path(new_bundle).name,new_bundle_bytes)
bundle_delta=len(new_bundle_bytes)-len(old_bundle_bytes)
assert bundle_delta==151
worker_old,worker_new=old["sw.js"].read_bytes(),new["sw.js"].read_bytes()
pattern=br'const VERSION = "([0-9a-f]{12})";'
ov,nv=re.findall(pattern,worker_old),re.findall(pattern,worker_new)
assert len(ov)==len(nv)==1 and ov[0]!=nv[0]
expected_worker=once(worker_old,b'const VERSION = "'+ov[0]+b'";',b'const VERSION = "'+nv[0]+b'";',"Worker version")
expected_worker=once(expected_worker,old_bundle.encode(),new_bundle.encode(),"Worker content-addressed Material shell migration")
assert expected_worker==worker_new
old_stamp=b'<meta name="hdc-reader-release" content="'+ov[0]+b'">'
new_stamp=b'<meta name="hdc-reader-release" content="'+nv[0]+b'">'
chooser=b'<div class="shared-view"><a class="action" id="darshan-artwork" href="./tools/art-gallery/">Choose deity</a></div>'
prayer=b'<div class="shared-view"><a class="action" href="./categories/01-deities-sub-deities-and-divine-forms/ganesha/">Ganesha prayers</a></div>'
link=b'<a class="darshan-artwork-link" id="darshan-artwork" href="./tools/art-gallery/">Other deity artworks</a>'
assert new_stamp not in old["index.html"].read_bytes() and old_stamp not in new["index.html"].read_bytes()
payloads={
    "javascripts/living-light-ritual.js":("9a2192f03e09f5988b2a7ff767785356d7ddf1b4","1677b153e2b1851de74915dba5b71e0755a87871"),
    "stylesheets/hdc-darshan-artwork.css":("914fde10ce91b195ad9f3185c675da2b89d533be","ed046eaca311009d5f5fe1b3545303fad49c1e51"),
    "assets/scripture-companion/recitation-studio.html":("e059ab2ae57c972179065f503b9041e2d0fd77a0","eca052f4d0e7a2c1672c1cb60c7b81ebddf7990f"),
    "assets/panchang/panchang-app.mjs":("adf42b4eafe2a6805302385affb765ba6719edf3","e09d10b4d9c19c169fe99d2e4c68d2785698c218"),
}
# MkDocs emits the reviewed bounded retry graph from sources, not copies.
# Reconstruct the only changed derived retry module independently and compare
# exact old signed and new built bytes; other retry/fallbacks stay byte-identical.
retry_script=Path("scripts/panchang_retry_graph.py").read_bytes()
assert git_blob(retry_script)=="997977466000f6cc1814e2439d2395e36d76a78a"
ui_modules=("panchang-app","settings","festival-links","panchang-client","date-time",
            "festival-rules","panchang-display","festival-list","calendar-export",
            "location-controls","regional-festival-references")
retry_paths={f"assets/panchang/{n}.retry.mjs" for n in ui_modules}|{"assets/panchang/settings.retry-fallback.mjs"}
assert retry_paths=={p for p in old if p.startswith("assets/panchang/") and (p.endswith(".retry.mjs") or p.endswith(".retry-fallback.mjs"))}
assert retry_paths=={p for p in new if p.startswith("assets/panchang/") and (p.endswith(".retry.mjs") or p.endswith(".retry-fallback.mjs"))}
canonical_app="assets/panchang/panchang-app.mjs"
retry_app="assets/panchang/panchang-app.retry.mjs"
allowed={f"./{n}.mjs":f"./{n}.retry.mjs" for n in ui_modules}
static_import=re.compile(r'(?P<prefix>\b(?:from|import)\s+)(?P<quote>["\'])(?P<specifier>[^"\']+)(?P=quote)')
def retry_bytes(raw):
    source=raw.decode("utf-8")
    assert source.encode("utf-8")==raw and not re.search(r"\bimport\s*\(",source)
    specifiers=[]
    def replace(match):
        specifier=match["specifier"];assert specifier in allowed,specifier
        specifiers.append(specifier)
        return f'{match["prefix"]}{match["quote"]}{allowed[specifier]}{match["quote"]}'
    transformed=static_import.sub(replace,source).encode("utf-8")
    assert len(specifiers)==11
    return transformed,specifiers
old_retry,old_imports=retry_bytes(old[canonical_app].read_bytes())
new_retry,new_imports=retry_bytes(new[canonical_app].read_bytes())
assert old_imports==new_imports
assert len(old_retry)==53233 and git_blob(old_retry)=="f8de8bd1d6d04370e20944f18e6f073fa6877b92"
assert len(new_retry)==53957 and git_blob(new_retry)=="29b14cfe3ed19b18e329d6191df0481811ace321"
assert old[retry_app].read_bytes()==old_retry and new[retry_app].read_bytes()==new_retry
assert len(new_retry)-len(old_retry)==724
for path in retry_paths-{retry_app}:
    assert old[path].read_bytes()==new[path].read_bytes(),path
print("PASS exact retry graph",len(retry_paths),"derived aliases",len(old_imports),"static imports","one changed alias +724 bytes")
stamps=0
nav_references=0
checked=set()
gzip_changed=[]
for path in sorted(old):
    if path==old_bundle:
        continue
    x,y=old[path].read_bytes(),new[path].read_bytes()
    if path=="sw.js":
        continue
    if path==retry_app:
        assert x==old_retry and y==new_retry,path
        continue
    if path in payloads:
        assert (git_blob(x),git_blob(y))==payloads[path],path
        assert y==Path("docs",path).read_bytes(),path
        if path=="javascripts/living-light-ritual.js":
            assert once(x,b"show?'A 15-second flower offering falls around the shrine.'",b"show?'Flowers falling (15 sec).'","Only active status copy")==y

        if path=="assets/panchang/panchang-app.mjs":
            assert len(x)==53167 and len(y)==53891 and len(y)-len(x)==724
            assert x.count(b"history.replaceState(")==4 and y.count(b"history.replaceState(")==1
        if path=="assets/scripture-companion/recitation-studio.html":
            sri=b"sha256-/K8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss="
            z=once(x,b"script-src 'self';",b"script-src '"+sri+b"';","Recitation exact CSP script source")
            z=once(z,b'<script src="../../javascripts/hdc-recitation-studio-fcaf31edb7d929b6.js">',b'<script src="../../javascripts/hdc-recitation-studio-fcaf31edb7d929b6.js" integrity="'+sri+b'">',"Recitation exact SRI")
            assert z==y and len(y)-len(x)==111
            import base64
            assert sri==b"sha256-"+base64.b64encode(hashlib.sha256(new["javascripts/hdc-recitation-studio-fcaf31edb7d929b6.js"].read_bytes()).digest())
        checked.add(path)
        continue
    if path=="index.html":
        x=once(x,chooser,b"","Removal of exact redundant chooser")
        x=once(x,prayer,prayer[:-6]+link+b"</div>","Precise quiet chooser in existing prayer row")
        status=b'<span class="status" id="diya-status" role="status"></span>'
        reserve=b'<span class="darshan-status-reserve" aria-hidden="true">The flower offering is complete.</span>'
        x=once(x,status,b'<div class="darshan-status-slot">'+status+reserve+b'</div>','Exact intrinsic status sizing sibling')
        assert len(x)==189733 and hashlib.sha256(x).hexdigest()=="9e606ff4e32dfebda6916b59e411442e1e54c17a671ab6a44c9b2bbeafff7da2"
    if path.endswith(".html"):
        old_name=Path(old_bundle).name.encode()
        new_name=Path(new_bundle).name.encode()
        script_pattern=rb'(<script src="[^"<>]*?assets/javascripts/)'+re.escape(old_name)+rb'("></script>)'
        expected_refs=x.count(old_name)
        assert x.count(new_name)==0 and y.count(old_name)==0,path
        x,count=re.subn(script_pattern,lambda m:m[1]+new_name+m[2],x)
        assert count==expected_refs==y.count(new_name),(path,count,expected_refs)
        nav_references+=count
        if old_stamp in x:
            assert x.count(old_stamp)==y.count(new_stamp)==1,path
            x=once(x,old_stamp,new_stamp,path)
            stamps+=1
        else:
            assert new_stamp not in y,path
        assert old_stamp not in y,path
    if x!=y:
        assert path=="sitemap.xml.gz" and gzip.decompress(x)==gzip.decompress(y),path
        gzip_changed.append(path)
assert checked==set(payloads)
assert stamps==3428,stamps
assert nav_references==7054,nav_references
print('PASS exact Material native fragment generated bundle/reference migration',nav_references,bundle_delta)
assert old["assets/stylesheet-bundle.json"].read_bytes()==new["assets/stylesheet-bundle.json"].read_bytes()
assert old["search/search_index.json"].read_bytes()==new["search/search_index.json"].read_bytes()
# Inventory the actual signed and candidate shell URL keys; permit only the
# exact reviewed content-addressed Material path migration and size deltas.
import json
shell_pattern=br"const SHELL = (\[[^\n]*\]);"
oshell,nshell=re.findall(shell_pattern,worker_old),re.findall(shell_pattern,worker_new)
assert len(oshell)==len(nshell)==1
entries=json.loads(oshell[0]);candidate_entries=json.loads(nshell[0])
assert len(entries)==len(set(entries))==181 and len(candidate_entries)==len(set(candidate_entries))==181
assert entries.count(old_bundle)==1 and candidate_entries==[new_bundle if p==old_bundle else p for p in entries]
def shell_file(url):
    return url+"index.html" if not url or url.endswith("/") else url
known_changes={"index.html":125,"javascripts/living-light-ritual.js":-27,"stylesheets/hdc-darshan-artwork.css":1824,
               "assets/scripture-companion/recitation-studio.html":111,"assets/panchang/panchang-app.mjs":724,"assets/panchang/panchang-app.retry.mjs":724,old_bundle:bundle_delta}
members=[(u,shell_file(u),shell_file(v)) for u,v in zip(entries,candidate_entries)]
assert all(p in old and q in new for _,p,q in members),members
assert {"index.html","javascripts/living-light-ritual.js","stylesheets/hdc-darshan-artwork.css",old_bundle}.issubset({p for _,p,_ in members})
changes={}
for url,p,q in members:
    delta=new[q].stat().st_size-old[p].stat().st_size
    assert delta==known_changes.get(p,0),(url,p,q,delta)
    if delta:changes[url]=delta
raw_old=sum(old[p].stat().st_size for _,p,_ in members)
raw_new=sum(new[q].stat().st_size for _,_,q in members)
module_members=sum(p==canonical_app for _,p,_ in members)
retry_members=sum(p==retry_app for _,p,_ in members)
assert module_members in (0,1) and retry_members in (0,1)
expected_delta=2073+724*(module_members+retry_members)
assert raw_old==13465173 and raw_new-raw_old==sum(changes.values())==expected_delta and raw_new==13465173+expected_delta
print("PASS exact signed raw shell migration",json.dumps({"entries":len(entries),"baseline":raw_old,"candidate":raw_new,"changes":changes,"delta":raw_new-raw_old,
 "recitation_shell_member":any(p=="assets/scripture-companion/recitation-studio.html" for _,p,_ in members),"panchang_app_shell_member":bool(module_members),"panchang_retry_app_shell_member":bool(retry_members)},sort_keys=True))
print(f"PASS exact {len(old)} public files; Home UI, two pinned Darshan payloads, exact SRI bytes, one pinned Panchang route-guard module plus exact derived retry alias, exact lazy Material migration + {nav_references} script references, SW version + {stamps} Reader markers only; all artwork, content, search, routes and other bytes preserved; gzip identity {gzip_changed}.")
