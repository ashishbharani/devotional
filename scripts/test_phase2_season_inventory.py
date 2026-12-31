"""Exact signed live vs actual generated candidate. Test-only, no publish."""
import argparse,json,re,hashlib,subprocess
from pathlib import Path
from html.parser import HTMLParser
import qualified_release as qr
BASE="4ff4eb028b84eb8c2e4026e1d4788f9ddcc81336"
MANIFEST="0bb39180f3fde1fd483188e4542290b470211daf86408b6ad1c7e4c214a553a9"
NEW={"assets/panchang/hero-season-state.mjs","javascripts/hdc-seasonal-layer.mjs","stylesheets/hdc-seasonal-layer.css"}
STATIC_PINS={"assets/panchang/hero-season-state.mjs":"8f4df6993ac5e58e446e4e0ae6eaafec7cf65139","javascripts/hdc-seasonal-layer.mjs":"63804664866714479e2f69f4484d3869b08bf47a","javascripts/hdc-panchang-hero-motion.js":"7876dd7dcbd5aeb3d3582428ddaaf901e1b913db","stylesheets/hdc-seasonal-layer.css":"4241b338949790ba3acf47b066f8d5a2134cbb1d","javascripts/hdc-cinematic-review.js":"df7ebacfee1b332d8845db072beb4f9d0947c230","stylesheets/hdc-home-room-cohesion.css":"4d59fc5448f5da83c31756625f75d4cff5fb7bde","javascripts/hdc-home-hero-motion.js":"ed1dc1cb31188c789fc0968356f0fa33de5c6524"}
CHANGED_STATIC={"javascripts/hdc-cinematic-review.js","javascripts/hdc-panchang-hero-motion.js"}
HOME_COMMENT_REMOVALS=(b"/* One continuous canvas: the image uses its original aspect ratio. Only lighting overlaps. */",b"/* One shared frame and quiet wayfinding, without putting artwork behind reading. */")
HOME_ADDITION=b"<link rel=stylesheet href=stylesheets/hdc-seasonal-layer.css><script type=module src=javascripts/hdc-seasonal-layer.mjs></script>"
class HTML(HTMLParser):
 def __init__(self):
  super().__init__(convert_charrefs=True); self.events=[]; self.script_urls=[]; self.anchors=[]; self.ids=[]; self.canonical=[]; self.tops=[]
 def handle_starttag(self,tag,attrs):
  d=dict(attrs)
  if "id" in d:self.ids.append(d["id"])
  if tag=="a":
   self.anchors.append(d.get("href"))
   if "abp-pager__top" in d.get("class","").split():self.tops.append((d.get("href"),d.get("onclick")))
  if tag=="link" and "canonical" in d.get("rel","").split():self.canonical.append(d.get("href"))
  for k,v in attrs:
   if k in {"href","src","action","formaction","xlink:href"} and v and re.sub(r"[\x00-\x20]+","",v).lower().startswith("javascript:"):self.script_urls.append((tag,k))
   if re.fullmatch(r"on[a-z0-9_-]+",k):self.events.append((tag,k,v,d.get("class",""),d.get("href")))
 handle_startendtag=handle_starttag
def parse(path):
 h=HTML();h.feed(path.read_text(encoding="utf-8"));h.close();return h

def blob(b):return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument("base",type=Path);p.add_argument("base_manifest",type=Path);p.add_argument("candidate",type=Path);p.add_argument("candidate_manifest",type=Path);p.add_argument("receipt",type=Path);a=p.parse_args()
 old=qr.read_manifest(a.base_manifest,json.loads(a.base_manifest.read_text())["context"],MANIFEST)
 assert old["context"]=={"commit":BASE,"run":"52891212759","attempt":"1"} and len(old["files"])==9106 and len(old["dirs"])==7128
 import os
 new=qr.read_manifest(a.candidate_manifest,qr.context(),os.environ["HDC_CANDIDATE_MANIFEST_SHA"])
 qr.compare_site(a.base,old);qr.compare_site(a.candidate,new)
 before=old["files"];after=new["files"];assert set(after)-set(before)==NEW and set(before)<=set(after)
 assert old["dirs"]==new["dirs"] and len(after)==9109
 location_config="assets/panchang/location-search.json";location_controls="assets/panchang/location-controls.mjs"
 for key,pin in {location_config:"6aa0402d70d307d9879aaef0182031c1dc7cf931",location_controls:"a21d38ea3787f2a70bc8db3ad5bfe9c31f31469a"}.items():
  assert before[key]==after[key] and blob((a.base/key).read_bytes())==blob((a.candidate/key).read_bytes())==pin,key
 assert json.loads((a.candidate/location_config).read_text())["enabled"] is False
 for path,pin in STATIC_PINS.items():assert blob((a.candidate/path).read_bytes())==pin,path
 entry_path="javascripts/hdc-cinematic-review.js"
 old_entry=(a.base/entry_path).read_bytes()
 new_entry=(a.candidate/entry_path).read_bytes()
 assert blob(old_entry)=="2aef78d0600c4426d72db5e14845a451192a00d7"
 assert blob((a.base/"javascripts/hdc-panchang-hero-motion.js").read_bytes())=="ac611674c192a49f64119fdedcb8b886fd341566"
 assert new_entry.startswith(old_entry) and new_entry[len(old_entry):].startswith(b"/* Load optional season art only on the existing illustrated room routes.")
 for path in STATIC_PINS.keys()-NEW-CHANGED_STATIC:
  assert before[path]==after[path],path
 sw0=(a.base/"sw.js").read_bytes();sw1=(a.candidate/"sw.js").read_bytes()
 vr=re.compile(br'const VERSION = "([0-9a-f]{12})";');sr=re.compile(br"const SHELL = (\[[^\n]*\]);")
 x,y=vr.findall(sw0),vr.findall(sw1);sa,sb=sr.findall(sw0),sr.findall(sw1)
 assert len(x)==len(y)==len(sa)==len(sb)==1 and x!=y
 old_shell,new_shell=json.loads(sa[0]),json.loads(sb[0])
 assert all(n not in old_shell and new_shell.count(n)==1 for n in NEW)
 assert [n for n in new_shell if n not in NEW]==old_shell and len(new_shell)==len(set(new_shell))
 assert old_shell.count(location_config)==new_shell.count(location_config)==1
 dispatch=b'    if (url.pathname.includes("/assets/panchang/")) {'
 extra=b'    if (["/javascripts/hdc-seasonal-layer.mjs", "/stylesheets/hdc-seasonal-layer.css", "/assets/panchang/hero-season-state.mjs"].some(path => url.pathname.endsWith(path))) {\n      event.respondWith(caches.open(SHELL_CACHE).then(async cache => (await cache.match(request)) || fetch(request)));\n      return;\n    }\n'
 assert sw0.count(dispatch)==1
 assert vr.sub(lambda _:b'const VERSION = "'+y[0]+b'";',sw0,count=1).replace(sa[0],sb[0],1).replace(dispatch,extra+dispatch,1)==sw1
 marker=lambda b:b'<meta name="hdc-reader-release" content="'+b+b'">'
 counts=[0,0,0];html_count=readers=protected=unchanged=0
 for path in sorted(before):
  if path.endswith(".html"):
   aa=parse(a.base/path);bb=parse(a.candidate/path);html_count+=1
   counts[0]+=len(aa.events);counts[1]+=len(bb.events);counts[2]+=len(aa.tops)
   assert aa.events==bb.events and not bb.events and not bb.script_urls,path
   assert aa.anchors==bb.anchors and aa.ids==bb.ids and aa.canonical==bb.canonical,path
   assert aa.tops==bb.tops and all(v is None for _,v in bb.tops),path
   original=(a.base/path).read_bytes();result=(a.candidate/path).read_bytes()
   expected=original
   if path.startswith("reader/"):
    assert expected.count(marker(x[0]))==1 and result.count(marker(y[0]))==1,path
    expected=expected.replace(marker(x[0]),marker(y[0]),1);readers+=1
   if path=="index.html":
    assert HOME_ADDITION not in original and result.count(HOME_ADDITION)==1,path
    result=result.replace(HOME_ADDITION,b"",1)
    for comment in HOME_COMMENT_REMOVALS:
     assert expected.count(comment)==1 and comment not in result,path
     expected=expected.replace(comment,b"",1)
   assert expected==result,path+" unexpected HTML byte change"
  elif path=="sitemap.xml.gz":
   import gzip
   raw_old=(a.base/path).read_bytes();raw_new=(a.candidate/path).read_bytes()
   assert raw_old[:4]==raw_new[:4] and raw_old[8:]==raw_new[8:],path+" non-mtime difference"
   assert gzip.decompress(raw_old)==gzip.decompress(raw_new)==(a.base/"sitemap.xml").read_bytes()==(a.candidate/"sitemap.xml").read_bytes(),path
   unchanged+=int(raw_old==raw_new)
  elif path not in CHANGED_STATIC and path!="sw.js":
   assert before[path]==after[path],path
   unchanged+=1
  if Path(path).suffix.lower() in {".png",".jpg",".jpeg",".webp",".svg",".gif",".ico",".woff",".woff2",".ttf",".otf",".mp3",".wav",".ogg",".mp4",".webm",".pdf"}:
   assert before[path]==after[path],path;protected+=1
 assert counts[0]==counts[1]==0
 assert html_count==7058 and readers>0 and protected>0
 home=(a.candidate/"index.html").stat().st_size;assert home<=190000,home
 def original_helper_receipt(root):
  source=r"""const fs=require('node:fs'),path=require('node:path'),{gzipSync}=require('node:zlib');
const root=process.argv[1],helpers=['sitemap.xml','assets/i18n.json','search/search_index.json',...fs.readdirSync(path.join(root,'assets/javascripts/workers')).filter(n=>/^search\..*\.min\.js$/.test(n)).map(n=>'assets/javascripts/workers/'+n)];
const bundled=JSON.parse(fs.readFileSync(path.join(root,'assets/stylesheet-bundle.json'),'utf8'));helpers.push(bundled.bundle,'assets/stylesheet-bundle.json');let decoded=0,gzip=0;
for(const key of helpers){const bytes=fs.readFileSync(path.join(root,key));decoded+=bytes.length;gzip+=gzipSync(bytes).length;}
console.log(JSON.stringify({helpers:helpers.sort(),decoded,gzip}));"""
  r=json.loads(subprocess.check_output(["node","-e",source,str(root.resolve())],text=True))
  assert r["decoded"]<6*1024*1024 and r["gzip"]<1024*1024,r
  return r
 base_helpers=original_helper_receipt(a.base);candidate_helpers=original_helper_receipt(a.candidate)
 assert base_helpers["helpers"]==candidate_helpers["helpers"]
 raw,transfer=candidate_helpers["decoded"],candidate_helpers["gzip"]
 delta=sum(max(0,after[n]["size"]-before.get(n,{"size":0})["size"]) for n in STATIC_PINS)+len(HOME_ADDITION)
 assert raw<6*1024*1024,raw
 assert raw+delta<6*1024*1024,(raw,delta)
 assert transfer<1024*1024,transfer
 shell_keys=[n+"index.html" if not n or n.endswith("/") else n for n in new_shell]
 assert all(n in after for n in shell_keys)
 shell_bytes=sum(after[n]["size"] for n in shell_keys)
 old_shell_keys=[n+"index.html" if not n or n.endswith("/") else n for n in old_shell]
 assert all(n in before for n in old_shell_keys)
 old_shell_bytes=sum(before[n]["size"] for n in old_shell_keys)
 exact_season_payload=sum(after[n]["size"] for n in NEW)
 assert exact_season_payload<=24*1024,exact_season_payload
 expected_shell_delta=exact_season_payload+sum(after[n]["size"]-before[n]["size"] for n in old_shell_keys)
 assert shell_bytes-old_shell_bytes==expected_shell_delta
 # Full shell raw byte totals are evidence, not the original helper subset cap.
 receipt={"baselineFiles":len(before),"candidateFiles":len(after),"htmlFiles":html_count,"oldInlineHandlers":counts[0],"candidateInlineHandlers":counts[1],"nativeTopAnchors":counts[2],"readerMarkers":readers,"exactProtectedAssets":protected,"unchangedOtherFiles":unchanged,"homeBytes":home,"helperBytes":raw,"additionalBytes":delta,"gzipHelperBytes":transfer,"baselineHelpers":base_helpers,"candidateHelpers":candidate_helpers,"shellBytes":shell_bytes,"oldShellBytes":old_shell_bytes,"shellDelta":expected_shell_delta,"exactSeasonPayloadBytes":exact_season_payload,"disabledLocationConfig":after[location_config],"unchangedLocationControls":after[location_controls],"locationConfigShellCount":new_shell.count(location_config),"candidateJavascriptURLs":0}
 a.receipt.parent.mkdir(parents=True,exist_ok=True);qr.dump(a.receipt,receipt)
 print("PASS exact source, all HTML/URLs/IDs, protected assets, worker and budgets",json.dumps(receipt))
if __name__=="__main__":main()
