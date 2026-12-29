#!/usr/bin/env python3
"""Exact signed baseline to strict candidate, only one meta directive + release stamp."""
import argparse,gzip,hashlib,json,re
from html.parser import HTMLParser
from pathlib import Path
OLD=b"base-uri 'self'; object-src 'none'; form-action 'self'"
NEW=OLD+b"; script-src-attr 'none'"
EXEMPT={"full-site-tools.html","assets/scripture-companion/recitation-studio.html"}
MEDIA=re.compile(r"\.(?:mp3|mp2|mpeg|mpg|m4a|m4b|m4p|mp4|m4v|webm|weba|ogg|oga|ogv|wav|flac|aac|opus|mid|midi|aif|aiff|aifc|amr|wma|wmv|mov|avi|mkv|mka|m3u|m3u8|mpd|pls|ts|m2ts|mts|3gp|3g2|ac3|eac3|au|caf|ra|rm|asf|vtt|srt)$",re.I)
STAMP=re.compile(br'<meta name="hdc-reader-release" content="[0-9a-f]{12}">')
VERSION=re.compile(br'const VERSION = "([0-9a-f]{12})";')
class Audit(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.policies=[];self.events=[];self.urls=[];self.early=[];self.inert=0;self.exec=0;self.in_head=False;self.out_head=False
    def handle_endtag(self,tag):
        if tag=="head":self.in_head=False;self.out_head=True
    def handle_starttag(self,tag,attrs):
        tag=tag.lower();d=dict(attrs)
        if tag=="head":self.in_head=True
        for k,v in attrs:
            if re.fullmatch(r"on[a-z][a-z0-9]*",k,re.I):self.events.append(k)
            if v and re.sub(r"[\x00-\x20]+","",v).lower().startswith("javascript:"):self.urls.append(k)
        if tag=="meta" and str(d.get("http-equiv","")).lower()=="content-security-policy":
            assert len([x for x in attrs if x[0]=="content"])==1
            self.policies.append((d["content"],self.in_head and not self.out_head))
        if tag=="script":
            mode=(d.get("type") or "").strip().lower().split(";")[0]
            if mode in ("application/json","application/ld+json","importmap","speculationrules"):self.inert+=1
            else:
                self.exec+=1
                if not self.policies:self.early.append("script")
    handle_startendtag=handle_starttag
def audit(raw):
    a=Audit();a.feed(raw.decode("utf-8"));a.close();return a
def digest(path):
    with path.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()
def once(x,a,b,label):
    assert x.count(a)==1,label
    return x.replace(a,b,1)
def main():
    p=argparse.ArgumentParser();p.add_argument("baseline",type=Path);p.add_argument("candidate",type=Path);p.add_argument("manifest",type=Path);p.add_argument("output",type=Path);o=p.parse_args()
    manifest=json.loads(o.manifest.read_bytes());files=manifest["files"]
    assert manifest["context"]=={"commit":"274acb6b512ad096f2a2e7b79af7f927e211d2e8","run":"52564902785","attempt":"1"}
    candidates={x.relative_to(o.candidate).as_posix():x for x in o.candidate.rglob("*") if x.is_file()}
    dirs=sorted(x.relative_to(o.candidate).as_posix() for x in o.candidate.rglob("*") if x.is_dir())
    assert set(candidates)==set(files) and len(files)==9102 and dirs==manifest["dirs"] and len(dirs)==7124
    aw=(o.baseline/"sw.js").read_bytes();bw=candidates["sw.js"].read_bytes()
    av,bv=VERSION.findall(aw),VERSION.findall(bw);assert len(av)==len(bv)==1
    assert once(aw,b'const VERSION = "'+av[0]+b'";',b'const VERSION = "'+bv[0]+b'";',"worker version")==bw
    assert av!=bv,"candidate must use new cache version"
    changed=0;stamps=0;inert=0;execs=0;policy_families={};unchanged_media=0;gzip_equal=[];cand_hash={}
    for name,new in sorted(candidates.items()):
        cand_hash[name]=digest(new);old=o.baseline/name
        if MEDIA.search(name):
            assert not old.exists() and new.stat().st_size==files[name]["size"] and cand_hash[name]==files[name]["sha256"],name
            unchanged_media+=1;continue
        assert old.is_file() and digest(old)==files[name]["sha256"],name
        x,y=old.read_bytes(),new.read_bytes()
        if name=="sw.js":continue
        if name.endswith(".html"):
            a,b=audit(x),audit(y)
            assert not a.events and not a.urls and not b.events and not b.urls,(name,a.events,b.events,a.urls,b.urls)
            assert a.exec==b.exec and a.inert==b.inert,name
            inert+=b.inert;execs+=b.exec
            if name in EXEMPT:
                assert x==y and a.policies==b.policies,name
                assert len(b.policies)==1 and not b.early,name
                policy_families[name]=1
            else:
                assert a.policies==[(OLD.decode(),True)] and b.policies==[(NEW.decode(),True)],(name,a.policies,b.policies)
                assert not a.early and not b.early,(name,"executable script before CSP")
                x=once(x,OLD,NEW,name);changed+=1
                policy_families["home" if name=="index.html" else "material"]=policy_families.get("home" if name=="index.html" else "material",0)+1
                if STAMP.search(x) or STAMP.search(y):
                    old_stamp=b'<meta name="hdc-reader-release" content="'+av[0]+b'">'
                    new_stamp=b'<meta name="hdc-reader-release" content="'+bv[0]+b'">'
                    assert STAMP.findall(x)==[old_stamp] and STAMP.findall(y)==[new_stamp],name
                    x=once(x,old_stamp,new_stamp,name);stamps+=1
                assert x==y,("unapproved HTML delta",name)
        elif x!=y:
            assert name=="sitemap.xml.gz" and gzip.decompress(x)==gzip.decompress(y),name
            gzip_equal.append(name)
    assert changed==7055 and policy_families=={"home":1,"material":7054,"full-site-tools.html":1,"assets/scripture-companion/recitation-studio.html":1}
    assert stamps==3428
    result={"commit":"274acb6b512ad096f2a2e7b79af7f927e211d2e8","files":cand_hash}
    o.output.write_text(json.dumps(result,sort_keys=True,separators=(",",":"))+"\n")
    print(json.dumps({"exactFiles":len(files),"exactDirs":len(dirs),"families":policy_families,"htmlChanged":changed,"readerStamp":stamps,"executableScripts":execs,"inertScripts":inert,"eventAttrs":0,"javascriptURLs":0,"unchangedMediaByDigest":unchanged_media,"gzipEquivalent":gzip_equal,"workerVersionOld":av[0].decode(),"workerVersionNew":bv[0].decode(),"candidateInventorySHA":digest(o.output)}))
if __name__=="__main__":main()
