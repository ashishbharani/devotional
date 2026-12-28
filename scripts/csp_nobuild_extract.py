#!/usr/bin/env python3
"""Restore only nonmedia bytes from the exact combined Phase 1 research artifact.
No GitHub credentials/network inside this process. Candidate is NOT a live or qualified release.
"""
import argparse, hashlib, json, re, stat, tarfile, zipfile
from pathlib import Path, PurePosixPath

COMMIT="2eb3c025d63d39ab3bf4f72df19aa5035702f50d"
RUN="52369190616"
ATTEMPT="1"
ARTIFACT=18079189920
NAME=f"qualified-site-{COMMIT}-{RUN}-{ATTEMPT}"
OUTER="76a71eca06d1c4c14ca361b8aede0a385f5f494345caaf7741ef236f3a4306cf"
ARCHIVE="d84931db98932fc0194b2b9ca8eef5a79372a36ef7cf7a4a905d503359ad2c05"
MANIFEST="fd751a89a4731593c6d4554f92a9411f8e5f024c9f55ca9c34dc6571c1814dbe"
OUTER_SIZE=421434816
FILE_COUNT=9104
HTML_COUNT=7057
MEDIA=re.compile(r"\.(?:mp3|wav|ogg|oga|opus|m4a|aac|flac|mp4|webm|m4v|mov|vtt|srt)$",re.I)
HEX=re.compile(r"^[0-9a-f]{64}$")
def require(ok,msg):
    if not ok:raise AssertionError(msg)
def digest_file(p):
    with p.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()
def safe_path(name):
    require(isinstance(name,str) and name and not name.startswith("/") and "\\" not in name and all(ord(x)>=32 and ord(x)!=127 for x in name),"unsafe path")
    require(PurePosixPath(name).as_posix()==name and all(x not in ("",".","..",".git",".github") for x in name.split("/")),"unsafe path")
    return name
def stream(src,dest,pin,size):
    h=hashlib.sha256();n=0
    with dest.open("xb") as f:
        while True:
            block=src.read(1024*1024)
            if not block:break
            n+=len(block);require(n<=size,"file exceeds exact declared size")
            h.update(block);f.write(block)
    require(n==size and h.hexdigest()==pin,"restored member size/digest mismatch")
def main():
    p=argparse.ArgumentParser();p.add_argument("outer",type=Path);p.add_argument("metadata",type=Path);p.add_argument("destination",type=Path);a=p.parse_args()
    metadata=json.loads(a.metadata.read_text(encoding="utf-8"))
    require(metadata.get("id")==ARTIFACT and metadata.get("name")==NAME and metadata.get("size_in_bytes")==OUTER_SIZE and metadata.get("digest")=="sha256:"+OUTER and metadata.get("expired") is False,"exact artifact metadata mismatch")
    wr=metadata.get("workflow_run") or {}
    require(str(wr.get("id"))==RUN and wr.get("head_sha")==COMMIT,"artifact run/head mismatch")
    require(a.outer.stat().st_size==OUTER_SIZE and digest_file(a.outer)==OUTER,"outer ZIP size/digest mismatch")
    require(not a.destination.exists(),"destination must be new private runner scratch")
    a.destination.mkdir();pkg=a.destination/"package";pkg.mkdir();site=a.destination/"site";site.mkdir()
    with zipfile.ZipFile(a.outer) as z:
        members=z.infolist();require(len(members)==2 and {m.filename for m in members}=={"manifest.json","site.tar.gz"},"unexpected ZIP members")
        for item in members:
            kind=stat.S_IFMT(item.external_attr>>16)
            require(not item.is_dir() and kind in (0,stat.S_IFREG),"nonregular ZIP member")
            pin=MANIFEST if item.filename=="manifest.json" else ARCHIVE
            with z.open(item) as src:stream(src,pkg/item.filename,pin,item.file_size)
    manifest=json.loads((pkg/"manifest.json").read_text(encoding="utf-8"))
    require(set(manifest)=={"version","context","artifact","files","dirs"} and manifest["version"]==1 and manifest["context"]=={"commit":COMMIT,"run":RUN,"attempt":ATTEMPT} and manifest["artifact"]==NAME,"exact manifest context mismatch")
    files,dirs=manifest["files"],manifest["dirs"]
    require(isinstance(files,dict) and isinstance(dirs,list) and dirs==sorted(set(dirs)),"manifest shape")
    require(len(files)==FILE_COUNT and sum(k.endswith(".html") for k in files)==HTML_COUNT and not (set(files)&set(dirs)),"candidate manifest inventory mismatch")
    for name in dirs:safe_path(name)
    for name,v in files.items():
        safe_path(name);require(isinstance(v,dict) and set(v)=={"size","sha256"} and type(v["size"]) is int and v["size"]>=0 and HEX.fullmatch(v["sha256"]),"bad file record")
    for name in list(files)+dirs:
        parent=PurePosixPath(name).parent
        require(str(parent)=="." or parent.as_posix() in dirs,"missing manifest parent")
    # Outer archive and inner archive hashes were verified above. Stream tar
    # member headers for complete name/type/size comparison; do not extract,
    # open or separately hash media payloads. The exact archive digest binds
    # these skipped bytes. No content is fetched from public Pages/audio URLs.
    found_files=set();found_dirs=set();restored=set();skipped=set();saw_root=False
    with tarfile.open(pkg/"site.tar.gz","r:gz") as tf:
        for m in tf:
            name=m.name.rstrip("/")
            if name=="site":
                require(not saw_root and m.isdir(),"bad tar root");saw_root=True;continue
            require(name.startswith("site/"),"tar outside site")
            rel=safe_path(name[5:])
            if m.isdir():
                require(rel in dirs and rel not in found_dirs,"unexpected/duplicate directory")
                found_dirs.add(rel);continue
            require(m.isfile() and rel in files and rel not in found_files and m.size==files[rel]["size"],"unexpected/duplicate/nonregular file")
            found_files.add(rel)
            if MEDIA.search(rel):skipped.add(rel);continue
            destination=site/rel
            require(destination.resolve().is_relative_to(site.resolve()),"escaped destination")
            destination.parent.mkdir(parents=True,exist_ok=True)
            with tf.extractfile(m) as src:stream(src,destination,files[rel]["sha256"],m.size)
            restored.add(rel)
    require(saw_root and found_files==set(files) and found_dirs==set(dirs) and found_files==restored|skipped and not (restored&skipped),"tar inventory mismatch")
    normalized={"commit":COMMIT,"files":{k:v["sha256"] for k,v in sorted(files.items())}}
    out=a.destination/"normalized-manifest.json"
    out.write_text(json.dumps(normalized,sort_keys=True,separators=(",",":"))+"\n",encoding="utf-8")
    print(json.dumps({"candidateOnly":True,"commit":COMMIT,"run":RUN,"artifact":ARTIFACT,"outer":OUTER,"archive":ARCHIVE,"manifest":MANIFEST,"files":len(found_files),"dirs":len(found_dirs),"verifiedNonmediaFiles":len(restored),"skippedMedia":len(skipped),"normalizedSHA":digest_file(out)}))
if __name__=="__main__":main()
