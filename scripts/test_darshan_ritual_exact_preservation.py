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
    "javascripts/living-light-ritual.js":("9a2192f03e09f5988b2a7ff767785356d7ddf1b4","1677b153e2b1851de74915dba5b71e0755a87871"),
    "stylesheets/hdc-darshan-artwork.css":("914fde10ce91b195ad9f3185c675da2b89d533be","78c58ff2af9a425bdc9ff4f1ce4916c56c2cef74"),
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
        if path=="javascripts/living-light-ritual.js":
            assert once(x,b"show?'A 15-second flower offering falls around the shrine.'",b"show?'Flowers falling (15 sec).'","Only active status copy")==y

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
# Raw shell is a diagnostic, not the established decoded-helper budget.
# The signed baseline and candidate must carry exactly the same ordered shell;
# all size changes must be accounted for by the three approved payloads.
import json
shell_pattern=br"const SHELL = (\[[^\n]*\]);"
oshell,nshell=re.findall(shell_pattern,worker_old),re.findall(shell_pattern,worker_new)
assert len(oshell)==len(nshell)==1 and oshell[0]==nshell[0]
entries=json.loads(oshell[0])
assert len(entries)==len(set(entries))
# The generated worker list stores URL keys (including "" and "reader/").
# Resolve exactly the bytes served at each URL, not directory inode sizes.
def shell_file(url):
    return url+"index.html" if not url or url.endswith("/") else url
members={url:shell_file(url) for url in entries}
assert all(p in old and p in new for p in members.values()),members
expected_files={"index.html",*payloads}
assert expected_files.issubset(members.values()),expected_files-set(members.values())
expected_members={url for url,p in members.items() if p in expected_files}
changes={url:new[p].stat().st_size-old[p].stat().st_size for url,p in members.items()
         if old[p].stat().st_size!=new[p].stat().st_size}
assert set(changes)==expected_members,changes
raw_old=sum(old[p].stat().st_size for p in members.values())
raw_new=sum(new[p].stat().st_size for p in members.values())
assert raw_new-raw_old==sum(changes.values())
assert changes=={"":-9,"javascripts/living-light-ritual.js":-27,"stylesheets/hdc-darshan-artwork.css":1076},changes
assert len(entries)==181 and raw_old==13465173 and raw_new==13466213,(len(entries),raw_old,raw_new)
print("PASS exact signed raw shell parity",json.dumps({"entries":len(entries),"baseline":raw_old,"candidate":raw_new,"changes":changes,"delta":raw_new-raw_old},sort_keys=True))
print(f"PASS exact {len(old)} public files; one Home chooser row, two exact source payloads, SW version + {stamps} Reader markers only; all artwork, content, search, route and other bytes preserved; gzip identity {gzip_changed}.")
