#!/usr/bin/env python3
"""Reconstruct only prior actually verified strict candidate bytes from signed nonmedia baseline.
No build or media extraction. Whole normalized inventory must match prior strict receipt.
"""
import argparse,hashlib,json,os,re,sys
from pathlib import Path
from panchang_retry_graph import STATIC_IMPORT,UI_MODULES
EXPECTED="36b71e72f7d18b4792ee9e33fc7a2479cc7e72078773f25ede524c29fe0c3742"
BASE_SHA="faa849ee0849e95640a70fb5080c5f9b9ff8251fb271e91ee1c8aa0deb331207"
OLD=b"4767464aa33e";NEW=b"23351be782a3"
MEDIA=re.compile(r"\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$",re.I)
CFG="assets/panchang/location-search.json"
CONTROL="assets/panchang/location-controls.mjs"
RETRY="assets/panchang/location-controls.retry.mjs"
def sha(b):return hashlib.sha256(b).hexdigest()
def file_sha(p):
    with p.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()
def blob(b):return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def marker(v):return b'<meta name="hdc-reader-release" content="'+v+b'">'
def inventory(baseline,site,output,verify):
    mbytes=(baseline/"package/manifest.json").read_bytes()
    assert sha(mbytes)=="02a1de7eba34294ad33d9aacf21163867b8ef5b0cc8811698b836645bd7ce0f9"
    m=json.loads(mbytes);assert m["context"]=={"commit":"9afdba6c7d36ec2c43959c73030c88342a377c8c","run":"52484057255","attempt":"2"}
    old=baseline/"site";norm=(baseline/"normalized-manifest.json").read_bytes()
    assert sha(norm)==BASE_SHA
    oldfiles=json.loads(norm)["files"]
    assert oldfiles=={k:v["sha256"] for k,v in m["files"].items()} and len(oldfiles)==9102 and len(m["dirs"])==7124
    omitted={k for k in oldfiles if MEDIA.search(k)}
    assert len(omitted)==62 and sum(k.endswith(".html") for k in oldfiles)==7057
    actual_old={p.relative_to(old).as_posix() for p in old.rglob("*") if p.is_file()}
    assert actual_old==set(oldfiles)-omitted
    assert not any(p.is_symlink() for p in old.rglob("*"))
    assert {p.relative_to(old).as_posix() for p in old.rglob("*") if p.is_dir()}==set(m["dirs"])
    if not verify:
        assert not site.exists()
        site.mkdir()
        for d in sorted(m["dirs"],key=lambda x:(x.count("/"),x)):
            (site/d).mkdir(exist_ok=False)
        for key in sorted(actual_old):
            os.link(old/key,site/key)
    assert not any(p.is_symlink() for p in site.rglob("*"))
    assert {p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_dir()}==set(m["dirs"])
    assert {p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file()}==actual_old
    changes={}
    for path,pin in ((CFG,"6aa0402d70d307d9879aaef0182031c1dc7cf931"),(CONTROL,"a21d38ea3787f2a70bc8db3ad5bfe9c31f31469a")):
        changes[path]=(Path("docs")/path).read_bytes();assert blob(changes[path])==pin
    assert json.loads(changes[CFG])["enabled"] is False
    mapping={f"./{name}.mjs":f"./{name}.retry.mjs" for name in UI_MODULES}
    def alternate(match):return f'{match["prefix"]}{match["quote"]}{mapping[match["specifier"]]}{match["quote"]}'
    assert STATIC_IMPORT.sub(alternate,(old/CONTROL).read_text(encoding="utf-8")).encode()==(old/RETRY).read_bytes()
    changes[RETRY]=STATIC_IMPORT.sub(alternate,changes[CONTROL].decode()).encode()
    oldworker=(old/"sw.js").read_bytes()
    s=re.findall(rb'const SHELL = (\[[^\n]*\]);',oldworker);assert len(s)==1
    oldshell=json.loads(s[0]);assert CFG not in oldshell and oldworker.count(b'const VERSION = "'+OLD+b'";')==1
    # Exact source insertion: after sorted Panchang .mjs shell extension, before Material CSS/JS pattern.
    main=[i for i,path in enumerate(oldshell) if re.fullmatch(r"assets/stylesheets/main\..*\.min\.css",path)]
    assert len(main)==1 and main[0]>0
    insert=main[0];assert re.fullmatch(r"assets/panchang/[^/]+\.mjs",oldshell[insert-1])
    newlist=oldshell[:insert]+[CFG]+oldshell[insert:]
    changes["sw.js"]=oldworker.replace(b'const VERSION = "'+OLD+b'";',b'const VERSION = "'+NEW+b'";',1).replace(b'const SHELL = '+s[0]+b';',b'const SHELL = '+json.dumps(newlist,separators=(",",":")).encode()+b';',1)
    count=0
    for key in actual_old:
        if key.startswith("reader/") and key.endswith(".html"):
            data=(old/key).read_bytes()
            if marker(OLD) in data:
                assert data.count(marker(OLD))==1
                changes[key]=data.replace(marker(OLD),marker(NEW),1);count+=1
    assert count==3428 and len(changes)==3432
    for key,data in changes.items():
        assert sha(data)!=oldfiles[key]
        dest=site/key
        if not verify:
            # Never modify linked baseline inode.
            assert os.path.samefile(dest,old/key)
            dest.unlink();dest.write_bytes(data)
        assert dest.read_bytes()==data and not os.path.samefile(dest,old/key)
    files=dict(oldfiles)
    for key in actual_old:
        assert file_sha(old/key)==oldfiles[key]
        files[key]=file_sha(site/key)
        assert files[key]==(sha(changes[key]) if key in changes else oldfiles[key])
    assert {k for k,v in files.items() if v!=oldfiles[k]}==set(changes)
    record={"baseline":m["context"],"baselineNormalizedSHA":BASE_SHA,"candidateTree":"c2f6cc5f5e034d66d5a0aea13bd1bde507f76104","files":files,"oldVersion":OLD.decode(),"newVersion":NEW.decode(),"delta":sorted(changes)}
    raw=(json.dumps(record,sort_keys=True,separators=(",",":"))+"\n").encode()
    assert sha(raw)==EXPECTED,"Reconstructed full inventory differs from actual strict receipt"
    if verify:assert output.read_bytes()==raw
    else:
        with output.open("xb") as f:f.write(raw)
    print("PASS exact prior strict complete normalized inventory",EXPECTED,"verified nonmedia",len(actual_old),"media omitted",len(omitted),"Reader markers",count,"payload deltas",len(changes)-count,"reverify",verify)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("baseline",type=Path);p.add_argument("site",type=Path);p.add_argument("output",type=Path);p.add_argument("--verify",action="store_true");a=p.parse_args();inventory(a.baseline,a.site,a.output,a.verify)
