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
assert old.keys()==new.keys(),(set(old)-set(new),set(new)-set(old))
worker_old,worker_new=old["sw.js"].read_bytes(),new["sw.js"].read_bytes()
pattern=br'const VERSION = "([0-9a-f]{12})";'
ov,nv=re.findall(pattern,worker_old),re.findall(pattern,worker_new)
assert len(ov)==len(nv)==1 and ov[0]!=nv[0]
assert once(worker_old,b'const VERSION = "'+ov[0]+b'";',b'const VERSION = "'+nv[0]+b'";',"Worker version")==worker_new
old_stamp=b'<meta name="hdc-reader-release" content="'+ov[0]+b'">'
new_stamp=b'<meta name="hdc-reader-release" content="'+nv[0]+b'">'
chooser=b'<div class="shared-view"><a class="action" id="darshan-artwork" href="./tools/art-gallery/">Choose deity</a></div>'
prayer=b'<div class="shared-view"><a class="action" href="./categories/01-deities-sub-deities-and-divine-forms/ganesha/">Ganesha prayers</a></div>'
link=b'<a class="darshan-artwork-link" id="darshan-artwork" href="./tools/art-gallery/">Other deity artworks</a>'
assert new_stamp not in old["index.html"].read_bytes() and old_stamp not in new["index.html"].read_bytes()
payloads={
    "javascripts/living-light-ritual.js":("9a2192f03e09f5988b2a7ff767785356d7ddf1b4","c83993f4352fb04c32915f7dec239f58c86aa962"),
    "stylesheets/hdc-darshan-artwork.css":("914fde10ce91b195ad9f3185c675da2b89d533be","f1c33025732ef0cfe0bb1e71c06e1a72106723c9"),
}
stamps=0
checked=set()
gzip_changed=[]
for path in sorted(old):
    x,y=old[path].read_bytes(),new[path].read_bytes()
    if path=="sw.js":
        continue
    if path in payloads:
        assert (git_blob(x),git_blob(y))==payloads[path],path
        assert y==Path("docs",path).read_bytes(),path
        checked.add(path)
        continue
    if path=="index.html":
        x=once(x,chooser,b"","Removal of exact redundant chooser")
        x=once(x,prayer,prayer[:-6]+link+b"</div>","Precise quiet chooser in existing prayer row")
    if path.endswith(".html"):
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
assert old["assets/stylesheet-bundle.json"].read_bytes()==new["assets/stylesheet-bundle.json"].read_bytes()
assert old["search/search_index.json"].read_bytes()==new["search/search_index.json"].read_bytes()
print(f"PASS exact {len(old)} public files; one Home chooser row, two exact source payloads, SW version + {stamps} Reader markers only; all artwork, content, search, route and other bytes preserved; gzip identity {gzip_changed}.")
