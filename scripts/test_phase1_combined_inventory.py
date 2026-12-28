"""Bound exact live artifact and qualify all generated Phase 1 HTML. Test only."""
import argparse, json, re, gzip, hashlib, zipfile
from pathlib import Path, PurePosixPath
from html.parser import HTMLParser
import qualified_release as qr

BASE="5aaec611328b362cb772a6d5a43f6a6982d30e09"
RUN="52332483476"
MANIFEST="d4624d9e4bd13c3339e0c8c98d4ff7ee57b1b1f8381ed76e29afc2f936cd0ac0"
ARCHIVE="61dce85e11f6817ad0ddcf8b2b9d0bd99d93f419b28f61d6276cff287d8189fe"
OUTER="9f0f58ad331ff154ace7132c1d7325c25e4badef6e7eeac8e9f9e3602b9546ea"
ARTIFACT="18064184105"
SEASON_NEW={
 "assets/panchang/hero-season-state.mjs",
 "javascripts/hdc-seasonal-layer.mjs",
 "stylesheets/hdc-seasonal-layer.css",
}
SECURITY_NEW={"javascripts/hdc-recitation-studio-fcaf31edb7d929b6.js"}
NEW=SEASON_NEW|SECURITY_NEW
CAPTION_CSS="stylesheets/hdc-home-room-cohesion.css"
CAPTION_DIGEST="2a809047d8f5e22468fb8ecf8734e275edcca6b78f3e8c8b156231e43de2a084"

INTERMEDIATE_ID="18078195329"
INTERMEDIATE_RUN="52358078275"
INTERMEDIATE_HEAD="38920eb7d14775815cc4e8e00311801cae964145"
INTERMEDIATE_OUTER="efb2997d67341d3019bbf34f4ec7d122a13b6cc65ba636fed2ed7f87d22ddea1"
INTERMEDIATE_SIZE=2774676
STUDIO="assets/scripture-companion/recitation-studio.html"
RECITATION=next(iter(SECURITY_NEW))
OLD_POLICY="base-uri 'self'; object-src 'none'; form-action 'self'"
NEW_POLICY="default-src 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'self'; script-src-attr 'none'; style-src 'self' 'sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg='; style-src-elem 'self' 'sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg='; style-src-attr 'none'; font-src 'self'; img-src 'none'; media-src 'none'; manifest-src 'none'; connect-src 'none'; worker-src 'none'; frame-src 'none'"
PAGER_ATTR=b" onclick=\"window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('abp-still')?'auto':'smooth'});(document.querySelector('.md-content h1')||document.body).focus({preventScroll:true});return false\""
CAPTION_ADDITION=b"@media(max-width:860px){html[data-living-light-home] #panchang .gallery.panorama.sky .gal-copy{isolation:isolate}}\n"
def technical_intermediate(zip_path,metadata):
 # Prior seasonal visual result FAILED. Only the source-pinned generated
 # inventory passed and was independently unchanged after that test.
 meta=json.loads(metadata.read_text())
 assert str(meta["id"])==INTERMEDIATE_ID and meta["name"]=="phase1-seasonal-pager-evidence"
 assert meta["digest"]=="sha256:"+INTERMEDIATE_OUTER and meta["size_in_bytes"]==INTERMEDIATE_SIZE and meta["expired"] is False
 assert str(meta["workflow_run"]["id"])==INTERMEDIATE_RUN and meta["workflow_run"]["head_sha"]==INTERMEDIATE_HEAD
 assert zip_path.stat().st_size==INTERMEDIATE_SIZE and qr.digest_file(zip_path)==INTERMEDIATE_OUTER
 with zipfile.ZipFile(zip_path) as z:
  members=[m for m in z.infolist() if PurePosixPath(m.filename).name=="inventory.json" and not m.is_dir()]
  assert len(members)==1
  member=members[0]; safe=PurePosixPath(member.filename)
  assert not safe.is_absolute() and ".." not in safe.parts and member.file_size<20*1024*1024
  payload=z.read(member)
 r=json.loads(payload)
 assert r["baselineCommit"]==BASE and r["baselineRun"]==RUN and r["baselineManifestDigest"]==MANIFEST
 assert r["baselineFiles"]==9100 and r["candidateFiles"]==9103 and r["htmlFiles"]==7057
 assert r["oldInlineHandlers"]==7037 and r["candidateInlineHandlers"]==0 and r["protectedFilesIdentical"]==1308
 assert r["homeBytes"]==189669
 snapshot=r["candidateInventory"]
 assert set(snapshot)=={"files","dirs"} and len(snapshot["files"])==9103
 print("PASS authenticated prior technical intermediate inventory (not visual qualification)",hashlib.sha256(payload).hexdigest())
 return snapshot
def hash_bytes(b):return {"sha256":hashlib.sha256(b).hexdigest(),"size":len(b)}
def exact_union(baseline,site,manifest,candidate,prior):
 old_files=manifest["files"]; files=candidate["files"]; intermediate=prior["files"]
 assert set(intermediate)-set(old_files)==SEASON_NEW and set(old_files)<=set(intermediate)
 assert set(files)-set(intermediate)==SECURITY_NEW and set(intermediate)<=set(files)
 assert candidate["dirs"]==prior["dirs"]
 old=baseline/STUDIO; new=site/STUDIO
 old_bytes=old.read_bytes(); new_bytes=new.read_bytes(); script=(site/RECITATION).read_bytes()
 assert intermediate[STUDIO]==old_files[STUDIO]
 inline=list(re.finditer(br"<script>([\s\S]*?)</script>",old_bytes))
 assert len(inline)==1 and inline[0].group(1)==script and len(script)==1907
 assert hashlib.sha256(script).hexdigest()=="fcaf31edb7d929b62560a0a43754343125574dd47355c3e67f33dbb5f0ab2ecb"
 old_meta=('<meta http-equiv="Content-Security-Policy" content="'+OLD_POLICY+'">').encode()
 new_meta=('<meta http-equiv="Content-Security-Policy" content="'+NEW_POLICY+'">').encode()
 assert old_bytes.count(old_meta)==1
 assert old_bytes.replace(inline[0].group(),('<script src="../../'+RECITATION+'"></script>').encode(),1).replace(old_meta,new_meta,1)==new_bytes
 assert hashlib.sha256(new_bytes).hexdigest()=="5f9f1e387602d5606f10aed675033d717bee69fe3bb1742146bb3e69855a3f16"
 # Seasonal intermediate CSS was unchanged. New source is exact reviewed
 # append-only caption isolation; all old CSS bytes preserved.
 css0=(baseline/CAPTION_CSS).read_bytes();css1=(site/CAPTION_CSS).read_bytes()
 assert intermediate[CAPTION_CSS]==old_files[CAPTION_CSS] and css1.startswith(css0)
 assert css1[len(css0):].endswith(CAPTION_ADDITION)
 assert hash_bytes(css1)==files[CAPTION_CSS] and files[CAPTION_CSS]["sha256"]==CAPTION_DIGEST
 # Worker must be precisely baseline version+shell changes and one proven
 # seasonal dispatch addition, no arbitrary behavior changes.
 sw0=(baseline/"sw.js").read_bytes();sw1=(site/"sw.js").read_bytes()
 vr=re.compile(br'const VERSION = "([0-9a-f]{12})";');sr=re.compile(br"const SHELL = (\[[^\n]*\]);")
 a,b=vr.findall(sw0),vr.findall(sw1);sa,sb=sr.findall(sw0),sr.findall(sw1)
 assert len(a)==len(b)==len(sa)==len(sb)==1 and a!=b
 old_shell,new_shell=json.loads(sa[0]),json.loads(sb[0])
 assert all(x not in old_shell and new_shell.count(x)==1 for x in NEW)
 assert [x for x in new_shell if x not in NEW]==old_shell and STUDIO not in new_shell
 dispatch=b'    if (url.pathname.includes("/assets/panchang/")) {'
 extra=b'    if (["/javascripts/hdc-seasonal-layer.mjs", "/stylesheets/hdc-seasonal-layer.css", "/assets/panchang/hero-season-state.mjs"].some(path => url.pathname.endsWith(path))) {\n      event.respondWith(caches.open(SHELL_CACHE).then(async cache => (await cache.match(request)) || fetch(request)));\n      return;\n    }\n'
 assert sw0.count(dispatch)==1
 expected=vr.sub(lambda _:b'const VERSION = "'+b[0]+b'";',sw0,count=1).replace(sa[0],sb[0],1).replace(dispatch,extra+dispatch,1)
 assert expected==sw1
 marker=lambda x:b'<meta name="hdc-reader-release" content="'+x+b'">'
 readers=0; protected_technical=0
 for path in sorted(intermediate):
  if path in (STUDIO,CAPTION_CSS,"sw.js"):continue
  if path.startswith("reader/") and path.endswith(".html"):
   x=(baseline/path).read_bytes();y=(site/path).read_bytes()
   assert x.count(marker(a[0]))==1 and y.count(marker(b[0]))==1,path
   assert x.count(PAGER_ATTR)<=1,path
   assert x.replace(PAGER_ATTR,b"",1).replace(marker(a[0]),marker(b[0]),1)==y,path
   readers+=1
  else:
   assert files[path]==intermediate[path],path+" differs from exact prior technical output"
   protected_technical+=1
 assert readers==3428
 print("PASS exact combined byte preservation",json.dumps({"technicalIntermediateFileMatches":protected_technical,"readerMarkerAndPagerOnly":readers,"exactStudio":True,"appendOnlyCaption":True,"exactWorker":True,"oldWorker":a[0].decode(),"newWorker":b[0].decode()}))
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
 p=argparse.ArgumentParser();p.add_argument("package",type=Path);p.add_argument("baseline",type=Path);p.add_argument("candidate",type=Path);p.add_argument("receipt",type=Path);p.add_argument("intermediate_zip",type=Path);p.add_argument("intermediate_metadata",type=Path);a=p.parse_args()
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
 prior=technical_intermediate(a.intermediate_zip,a.intermediate_metadata)
 exact_union(a.baseline,a.candidate,manifest,candidate,prior)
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
 # Count the entire new security asset conservatively too, and the exact
 # incremental isolated-caption stylesheet bytes in the helper budget.
 assert candidate["files"][CAPTION_CSS]["sha256"]==CAPTION_DIGEST
 caption_delta=candidate["files"][CAPTION_CSS]["size"]-manifest["files"][CAPTION_CSS]["size"]
 assert caption_delta>0
 additional=sum((a.candidate/x).stat().st_size for x in NEW)+1477+129+caption_delta
 assert raw+additional<6*1024*1024,(raw,additional)
 assert transfer<1024*1024,transfer
 sw=(a.candidate/"sw.js").read_text();shell=json.loads(re.search(r"const SHELL = (\[[^\n]*\]);",sw).group(1))
 assert all(shell.count(x)==1 for x in NEW)
 assert len(shell)==len(set(shell))
 receipt={"baselineCommit":BASE,"baselineRun":RUN,"baselineArtifact":ARTIFACT,"outerArtifactDigest":OUTER,"innerArchiveDigest":ARCHIVE,"baselineManifestDigest":MANIFEST,"baselineFiles":len(base_files),"candidateFiles":len(files),"htmlFiles":len(hpaths),"oldInlineHandlers":counts[0],"candidateInlineHandlers":counts[1],"oldUniqueHandlers":len(handlers),"nativeTopAnchors":counts[2],"protectedFilesIdentical":checked,"homeBytes":home,"decodedHelperBytes":raw,"conservativeAdditionalSeasonAndSecurityBytes":additional,"captionCssDeltaBytes":caption_delta,"captionCssDigest":CAPTION_DIGEST,"gzipEquivalentHelperBytes":transfer,"candidateInventory":candidate}
 a.receipt.parent.mkdir(parents=True,exist_ok=True);qr.dump(a.receipt,receipt)
 print("PASS exact live artifact, all 7057 HTML, 7037->0 handlers, anchors/IDs/URLs, protected bytes, cap and PWA shell",json.dumps({k:v for k,v in receipt.items() if k!="candidateInventory"}))
if __name__=="__main__":main()
