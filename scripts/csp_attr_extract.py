#!/usr/bin/env python3
"""Restore only nonmedia bytes from the exact verified-live pager artifact.
No GitHub credentials/network inside this process. Only the archived baseline is live; the proposed candidate is not.
"""
import argparse, hashlib, json, re, stat, tarfile, zipfile
from pathlib import Path, PurePosixPath

COMMIT="274acb6b512ad096f2a2e7b79af7f927e211d2e8"
RUN="52564902785"
ATTEMPT="1"
ARTIFACT=18161564579
NAME=f"qualified-site-{COMMIT}-{RUN}-{ATTEMPT}"
OUTER="7feb026dfaf1aff244e4c1ab137b5da4a5c8c50d9c9aedc5bdd1cccc6fe1314d"
ARCHIVE="4834aea1d9bccc183178a0f6a259592dd41e8c80b904e93e9473d93bba778deb"
MANIFEST="50fc0a1815ebf38a54b68719de51aca17bcc2341a11c79c4c03d95f6c4ebe660"
OUTER_SIZE=421569458
FILE_COUNT=9102
HTML_COUNT=7057
MEDIA=re.compile(r"\.(?:mp3|mp2|mpeg|mpg|m4a|m4b|m4p|mp4|m4v|webm|weba|ogg|oga|ogv|wav|flac|aac|opus|mid|midi|aif|aiff|aifc|amr|wma|wmv|mov|avi|mkv|mka|m3u|m3u8|mpd|pls|ts|m2ts|mts|3gp|3g2|ac3|eac3|au|caf|ra|rm|asf|vtt|srt)$",re.I)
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
