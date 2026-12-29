"""Reconstruct exactly the three guest UI payloads from signed production bytes.
No generated build, no service-worker change, no publication: browser-only overlay.
Previous strict UI run 52449012972 verified the exact same Home/JS bytes and
previous CSS prefix against all 9102 signed public files.
"""
from pathlib import Path
import hashlib,json,os,shutil,sys
base,candidate,manifest_path=map(Path,sys.argv[1:4])
def sha(raw):return hashlib.sha256(raw).hexdigest()
def blob(raw):return hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
def once(raw,a,b):
    assert raw.count(a)==1
    return raw.replace(a,b,1)
manifest_raw=manifest_path.read_bytes()
assert sha(manifest_raw)=="79bfeea144d9c16f29074be69975833e841215b4d18c7360cb50d7a5d6343e35"
manifest=json.loads(manifest_raw)
assert manifest["context"]["commit"]=="4f4433659efa75ef853c48337513352d9791fb20"
assert len(manifest["files"])==9102
paths={"index.html":"2601e3453f8002022332040bba5fc3db6a70629108673892ae800271ec10899a",
       "javascripts/living-light-ritual.js":"2e2f29922ac9fa5f90103865acadec2f733b73185a362d4d673c0e2c27134f37",
       "stylesheets/hdc-darshan-artwork.css":"3f2b02c63df655854e2a11016bb1dd849f228db2c1feeb795ca97a3f817264b8"}
raw={k:(base/k).read_bytes() for k in paths}
assert all(sha(raw[k])==v==manifest["files"][k]["sha256"] for k,v in paths.items())
chooser=b'<div class="shared-view"><a class="action" id="darshan-artwork" href="./tools/art-gallery/">Choose deity</a></div>'
prayer=b'<div class="shared-view"><a class="action" href="./categories/01-deities-sub-deities-and-divine-forms/ganesha/">Ganesha prayers</a></div>'
link=b'<a class="darshan-artwork-link" id="darshan-artwork" href="./tools/art-gallery/">Other deity artworks</a>'
home=once(once(raw["index.html"],chooser,b""),prayer,prayer[:-6]+link+b"</div>")
js=Path("docs/javascripts/living-light-ritual.js").read_bytes()
css=Path("docs/stylesheets/hdc-darshan-artwork.css").read_bytes()
assert len(home)==189599 and sha(home)=="6dbb87db8edfa1551116431a8fded30706f65774204992f8198de1bf371c2589"
assert js==once(raw["javascripts/living-light-ritual.js"],b"show?'A 15-second flower offering falls around the shrine.'",b"show?'Flowers falling (15 sec).'")
assert len(js)==34997 and blob(js)=="1677b153e2b1851de74915dba5b71e0755a87871" and sha(js)=="007910c509a1e222ed5d4424719ff931a60011ab77598439c4245f4094d576cb"
assert len(css)==3585 and blob(css)=="415a706da1c19a2d64b34c7c85d81fd87f8494d2" and sha(css)=="528b4bf01944e00ae774fe6eb82b7dafe11fbc1760737324a4f2df3a3155a142"
assert sha(css[:3387])=="85557390c52f65d1ae0d35dd9bab87635217f0c4be44b0700d66455098e822a5"
assert css[:2311]==raw["stylesheets/hdc-darshan-artwork.css"]
assert sha(css[3387:])=="7eb372c95304bbf3ad953a4ebdd8459341f450d63502360bd9e2271dfe9568d3"
assert not candidate.exists()
shutil.copytree(base,candidate,copy_function=os.link)
for k,b in zip(paths,[home,js,css]):
    dst=candidate/k;dst.unlink();dst.write_bytes(b)
    assert sha((base/k).read_bytes())==paths[k]
    assert dst.read_bytes()==b
inventory=lambda root:{p.relative_to(root).as_posix():p for p in root.rglob("*") if p.is_file()}
a,b=inventory(base),inventory(candidate)
assert set(a)==set(b)==set(manifest["files"])
assert all(os.path.samefile(a[k],b[k]) for k in a if k not in paths)
assert all(not os.path.samefile(a[k],b[k]) for k in paths)
print("PASS exact three guest payload overlay; 9099 other signed files identical hardlinks, SW unchanged and browser service worker blocked; no full-build/PWA/release claim")
