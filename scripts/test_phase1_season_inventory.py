"""Bound exact live artifact and qualify all generated Phase 1 HTML. Test only."""
import argparse, json, re, gzip, hashlib
from pathlib import Path
from html.parser import HTMLParser
import qualified_release as qr

BASE="5aaec611328b362cb772a6d5a43f6a6982d30e09"
RUN="52332483476"
MANIFEST="d4624d9e4bd13c3339e0c8c98d4ff7ee57b1b1f8381ed76e29afc2f936cd0ac0"
ARCHIVE="61dce85e11f6817ad0ddcf8b2b9d0bd99d93f419b28f61d6276cff287d8189fe"
OUTER="9f0f58ad331ff154ace7132c1d7325c25e4badef6e7eeac8e9f9e3602b9546ea"
ARTIFACT="18064184105"
NEW={
 "assets/panchang/hero-season-state.mjs",
 "javascripts/hdc-seasonal-layer.mjs",
 "stylesheets/hdc-seasonal-layer.css",
}
class HTML(HTMLParser):
 def __init__(self):
  super().__init__(convert_charrefs=True); self.events=[]; self.anchors=[]; self.ids=[]; self.canonical=[]; self.tops=[]
 def handle_starttag(self,tag,attrs):
  d=dict(attrs)
  if "id" in d:self.ids.append(d["id"])
  if tag=="a":
   self.anchors.append(d.get("href"))
   if "abp-pager__top" in d.get("class","").split():self.tops.append((d.get("href"),d.get("onclick")))
  if tag=="link" and "canonical" in d.get("rel","").split():self.canonical.append(d.get("href"))
  for k,v in attrs:
   if re.fullmatch(r"on[a-z0-9_-]+",k):self.events.append((tag,k,v,d.get("class",""),d.get("href")))
 handle_startendtag=handle_starttag
def parse(path):
 h=HTML();h.feed(path.read_text(encoding="utf-8"));h.close();return h
def main():
 p=argparse.ArgumentParser();p.add_argument("package",type=Path);p.add_argument("baseline",type=Path);p.add_argument("candidate",type=Path);p.add_argument("receipt",type=Path);a=p.parse_args()
 manifest_path=a.package/"manifest.json";archive=a.package/"site.tar.gz"
 # The exact pinned manifest cryptographically binds the release attempt.
 assert qr.digest_file(manifest_path)==MANIFEST
 peek=json.loads(manifest_path.read_text());ctx=peek["context"]
 assert ctx["commit"]==BASE and ctx["run"]==RUN and qr.NUMBER.fullmatch(ctx["attempt"])
 manifest=qr.read_manifest(manifest_path,ctx,MANIFEST)
 assert len(manifest["files"])==9100
 # Outer Actions ZIP digest and inner tar digest are distinct integrity pins.
 qr.fetch_metadata(ctx,{"manifest_sha":MANIFEST,"archive_sha":ARCHIVE,"artifact_id":ARTIFACT,"artifact_digest":OUTER})
 qr.check_archive(archive,ARCHIVE);qr.compare_tar(archive,manifest,"site",a.baseline);qr.compare_site(a.baseline,manifest)
 base_files=set(manifest["files"]);candidate=qr.snapshot(a.candidate);files=set(candidate["files"])
 assert files-base_files==NEW,(sorted(files-base_files),sorted(base_files-files))
 assert base_files<=files,sorted(base_files-files)
 hpaths=sorted(x for x in base_files if x.endswith(".html"));assert len(hpaths)==7057
 counts=[0,0,0];handlers=set()
 for rel in hpaths:
  old=parse(a.baseline/rel);new=parse(a.candidate/rel)
  counts[0]+=len(old.events);counts[1]+=len(new.events);counts[2]+=len(old.tops)
  for tag,key,value,classes,href in old.events:
   assert tag=="a" and key=="onclick" and "abp-pager__top" in classes.split() and href=="#", (rel,tag,key)
   handlers.add(value)
  assert not new.events,(rel,new.events)
  assert old.anchors==new.anchors,rel+" anchor href regression"
  assert old.ids==new.ids,rel+" ID/fragment regression"
  assert old.canonical==new.canonical,rel+" canonical regression"
  assert [href for href,_ in old.tops]==[href for href,_ in new.tops]==["#"]*len(old.tops),rel
  assert all(v is None for _,v in new.tops),rel
 assert counts==[7037,0,7037],counts
 assert len(handlers)==1
 # No source visual, font, text source, audio or protected media changes.
 protected={".png",".jpg",".jpeg",".webp",".svg",".gif",".ico",".woff",".woff2",".ttf",".otf",".mp3",".wav",".ogg",".mp4",".webm",".pdf"}
 checked=0
 for rel in base_files:
  if Path(rel).suffix.lower() in protected:
   assert candidate["files"][rel]==manifest["files"][rel],rel
   checked+=1
 home=(a.candidate/"index.html").stat().st_size;assert home<=190000,home
 bundle=json.loads((a.candidate/"assets/stylesheet-bundle.json").read_text())
 helpers=["sitemap.xml","assets/i18n.json","search/search_index.json",bundle["bundle"],"assets/stylesheet-bundle.json"]
 helpers += [x.relative_to(a.candidate).as_posix() for x in (a.candidate/"assets/javascripts/workers").glob("search.*.min.js")]
 raw=sum((a.candidate/x).stat().st_size for x in helpers)
 transfer=sum(len(gzip.compress((a.candidate/x).read_bytes(),compresslevel=6,mtime=0)) for x in helpers)
 additional=sum((a.candidate/x).stat().st_size for x in NEW)+1477+129
 assert raw+additional<6*1024*1024,(raw,additional)
 assert transfer<1024*1024,transfer
 sw=(a.candidate/"sw.js").read_text();shell=json.loads(re.search(r"const SHELL = (\[[^\n]*\]);",sw).group(1))
 assert all(shell.count(x)==1 for x in NEW)
 assert len(shell)==len(set(shell))
 receipt={"baselineCommit":BASE,"baselineRun":RUN,"baselineArtifact":ARTIFACT,"outerArtifactDigest":OUTER,"innerArchiveDigest":ARCHIVE,"baselineManifestDigest":MANIFEST,"baselineFiles":len(base_files),"candidateFiles":len(files),"htmlFiles":len(hpaths),"oldInlineHandlers":counts[0],"candidateInlineHandlers":counts[1],"oldUniqueHandlers":len(handlers),"nativeTopAnchors":counts[2],"protectedFilesIdentical":checked,"homeBytes":home,"decodedHelperBytes":raw,"conservativeAdditionalSeasonBytes":additional,"gzipEquivalentHelperBytes":transfer,"candidateInventory":candidate}
 a.receipt.parent.mkdir(parents=True,exist_ok=True);qr.dump(a.receipt,receipt)
 print("PASS exact live artifact, all 7057 HTML, 7037->0 handlers, anchors/IDs/URLs, protected bytes, cap and PWA shell",json.dumps({k:v for k,v in receipt.items() if k!="candidateInventory"}))
if __name__=="__main__":main()
