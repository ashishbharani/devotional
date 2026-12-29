#!/usr/bin/env python3
"""Restore only nonmedia bytes from the exact verified live Phase 1 artifact.
No GitHub credentials/network inside this process. Restored input is verified live; prospective overlay is not published.
"""
import argparse, hashlib, json, re, stat, tarfile, zipfile
from pathlib import Path, PurePosixPath

COMMIT="4f4433659efa75ef853c48337513352d9791fb20"
RUN="52429864592"
ATTEMPT="1"
ARTIFACT=18107260647
NAME=f"qualified-site-{COMMIT}-{RUN}-{ATTEMPT}"
OUTER="ceeb81dc5f3f27257293f5cee271d5ee39cee3e7b679f68b8eff610f6312fa5b"
ARCHIVE="b52ae55d30778d32e33dc9acf8e0f4092a5f8418efdc4d0281bed6c43111154c"
MANIFEST="79bfeea144d9c16f29074be69975833e841215b4d18c7360cb50d7a5d6343e35"
OUTER_SIZE=422533029
FILE_COUNT=9102
HTML_COUNT=7057
MEDIA=re.compile(r"\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$",re.I)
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
    require(len(files)==FILE_COUNT and len(dirs)==7124 and sum(k.endswith(".html") for k in files)==HTML_COUNT and not (set(files)&set(dirs)),"candidate manifest inventory mismatch")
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
