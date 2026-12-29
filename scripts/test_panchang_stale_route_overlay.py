"""Exact signed overlay for isolated Panchang route ownership diagnosis."""
from pathlib import Path
import hashlib, os, re, shutil, sys
baseline=Path(sys.argv[1])
out=Path(sys.argv[2])
def sha(data): return hashlib.sha256(data).hexdigest()
def gitblob(data): return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()
def inventory(root): return {p.relative_to(root).as_posix():p for p in root.rglob("*") if p.is_file()}
def replace_file(path,data):
    path.unlink()
    path.write_bytes(data)
NAVIGATION_PATCH = (
    # Material 9.7.7's location subject is unseeded. Seed only the pathname
    # distinct operator and drop the seed emission, not actual history events.
    # Otherwise the first native fragment popstate fetches/replaces its own DOM.
    (b'let s=t.pipe(ne("pathname"),b(a=>xr(a,{progress$:o})', b'let s=t.pipe(Q(we()),ne("pathname"),g((a,c)=>c>0),b(a=>xr(a,{progress$:o})'),
    # Same-document nonempty fragment links retain native focus/scroll/history.
    # Cross-page and query navigation, modifier and target behavior are unchanged.
    (b'let o=new URL(r.href);return o.search=o.hash="",t.has(`${o}`)?(e.preventDefault(),$(r)):y',
     b'let o=new URL(r.href),n=we();if(o.hash&&o.origin===n.origin&&o.pathname===n.pathname&&o.search===n.search)return y;return o.search=o.hash="",t.has(`${o}`)?(e.preventDefault(),$(r)):y'),
    # After an instant document injection, the location-only scroll branch
    # otherwise re-clicks a native hash with null history state (duplicate
    # popstate). Let native fragments scroll/focus themselves; keep the real
    # injected-document branch, non-null history offsets and no-hash unchanged.
    (b's.pipe(b(()=>t),ne("hash"))',
     b's.pipe(b(()=>t),ne("hash"),g(a=>history.state!==null||!a.hash))'),
)

oldpath="assets/javascripts/bundle.hdc-lazy-ba99cc3802519483.min.js"
newpath="assets/javascripts/bundle.hdc-lazy-35c306e9ba248b76.min.js"
app="assets/panchang/panchang-app.mjs"
before=inventory(baseline)
assert len(before)==9102 and oldpath in before and newpath not in before
old_bundle=before[oldpath].read_bytes()
assert len(old_bundle)==114372 and sha(old_bundle)=="ba99cc3802519483be6366b9fa2f58007ab25939a3e1bfed4cf504bbfea32320"
new_bundle=old_bundle
assert len(NAVIGATION_PATCH)==3
for old,new in NAVIGATION_PATCH:
    assert new_bundle.count(old)==1
    new_bundle=new_bundle.replace(old,new,1)
assert len(new_bundle)==114523 and sha(new_bundle)=="35c306e9ba248b76ed38132db500bc2306cafb167f8b22ff94c373471505438d"
oldapp=before[app].read_bytes()
assert gitblob(oldapp)=="adf42b4eafe2a6805302385affb765ba6719edf3"
candidateapp=Path("scripts/fixtures/panchang-app-route-guard-candidate.mjs").read_bytes()
assert gitblob(candidateapp)=="e09d10b4d9c19c169fe99d2e4c68d2785698c218"
assert oldapp!=candidateapp
assert not out.exists()
out.mkdir(parents=True)
oldsite=out/"unchanged"
newsite=out/"route-guard"
shutil.copytree(baseline,oldsite,copy_function=os.link)
(oldsite/oldpath).unlink()
(oldsite/newpath).write_bytes(new_bundle)
oldname=Path(oldpath).name.encode();newname=Path(newpath).name.encode()
pattern=rb'(<script src="[^"<>]*?assets/javascripts/)'+re.escape(oldname)+rb'("></script>)'
refs=0
changed=set()
for path,p in before.items():
    if not path.endswith(".html"):continue
    data=p.read_bytes()
    replacement,count=re.subn(pattern,lambda m:m[1]+newname+m[2],data)
    assert data.count(oldname)==count and replacement.count(newname)==count
    if count:
        replace_file(oldsite/path,replacement)
        changed.add(path)
    refs+=count
assert refs==7054 and len(changed)==7054
shutil.copytree(oldsite,newsite,copy_function=os.link)
replace_file(newsite/app,candidateapp)
o,n=inventory(oldsite),inventory(newsite)
assert set(o)==set(n)==(set(before)-{oldpath})|{newpath}
assert (o[newpath].read_bytes(),n[newpath].read_bytes())==(new_bundle,new_bundle)
assert o[app].read_bytes()==oldapp and n[app].read_bytes()==candidateapp
for name in o:
    if name!=app:assert os.path.samefile(o[name],n[name]),name
    if name!=newpath and name not in changed:
        assert os.path.samefile(before[name],o[name]),name
# No service-worker mutation or qualification claim; actual fixture blocks SW.
assert os.path.samefile(before["sw.js"],o["sw.js"]) and os.path.samefile(o["sw.js"],n["sw.js"])
print("PASS exact signed overlay inventory",len(before),"references",refs,"candidate module one changed payload",gitblob(oldapp),gitblob(candidateapp))
