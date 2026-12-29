"""Exact signed live vs actual generated candidate. Test-only, no publish."""
import argparse,json,re,hashlib,subprocess
from pathlib import Path
from html.parser import HTMLParser
import qualified_release as qr
BASE="7106129dca7673f283415a7ee904a3928c4f54ee"
MANIFEST="ecedbd430e8198dbb68fb1be129cdff3ef401f7da383984e6d3f87010425c882"
NEW={"assets/panchang/hero-season-state.mjs","javascripts/hdc-seasonal-layer.mjs","stylesheets/hdc-seasonal-layer.css"}
STATIC_PINS={"assets/panchang/hero-season-state.mjs":"8f4df6993ac5e58e446e4e0ae6eaafec7cf65139","javascripts/hdc-seasonal-layer.mjs":"e505796547c330f0d26fd58ac8e5129d0de7c4b7","stylesheets/hdc-seasonal-layer.css":"4241b338949790ba3acf47b066f8d5a2134cbb1d","javascripts/hdc-cinematic-review.js":"df7ebacfee1b332d8845db072beb4f9d0947c230","javascripts/abp-a11y.js":"f72cd3e504834fff5585e73080d5ff2ae439703c","stylesheets/hdc-home-room-cohesion.css":"cc46d11e9fdb2bf96ebffa5a5450c3d2c79758ce","javascripts/hdc-home-hero-motion.js":"ed1dc1cb31188c789fc0968356f0fa33de5c6524"}
PAGER_ATTR=b" onclick=\"window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('abp-still')?'auto':'smooth'});(document.querySelector('.md-content h1')||document.body).focus({preventScroll:true});return false\""
CAPTION_CSS="stylesheets/hdc-home-room-cohesion.css"
CAPTION_ADDITION="\n/* Keep the original mobile observatory label and place/date text in the text\n   panel's normal flow below the artwork. No sibling overlap or duplicate\n   caption; desktop and contrast/no-JS fallbacks keep existing layout. */\n@media(max-width:860px) and (forced-colors:none){\n html[data-living-light-home][data-tone]:not([data-clear]) #panchang .gallery.panorama.sky .gal-copy{margin-top:0}\n}\n".encode()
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
 assert old["context"]=={"commit":BASE,"run":"52516622847","attempt":"1"} and len(old["files"])==9102 and len(old["dirs"])==7124
 import os
 new=qr.read_manifest(a.candidate_manifest,qr.context(),os.environ["HDC_CANDIDATE_MANIFEST_SHA"])
 qr.compare_site(a.base,old);qr.compare_site(a.candidate,new)
 before=old["files"];after=new["files"];assert set(after)-set(before)==NEW and set(before)<=set(after)
 assert old["dirs"]==new["dirs"] and len(after)==9105
 location_config="assets/panchang/location-search.json";location_controls="assets/panchang/location-controls.mjs"
 for key,pin in {location_config:"6aa0402d70d307d9879aaef0182031c1dc7cf931",location_controls:"a21d38ea3787f2a70bc8db3ad5bfe9c31f31469a"}.items():
  assert before[key]==after[key] and blob((a.base/key).read_bytes())==blob((a.candidate/key).read_bytes())==pin,key
 assert json.loads((a.candidate/location_config).read_text())["enabled"] is False
 for path,pin in STATIC_PINS.items():assert blob((a.candidate/path).read_bytes())==pin,path
 assert (a.base/CAPTION_CSS).read_bytes()+CAPTION_ADDITION==(a.candidate/CAPTION_CSS).read_bytes()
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
 counts=[0,0,0];handlers=set();html_count=readers=protected=unchanged=0
 for path in sorted(before):
  if path.endswith(".html"):
   aa=parse(a.base/path);bb=parse(a.candidate/path);html_count+=1
   counts[0]+=len(aa.events);counts[1]+=len(bb.events);counts[2]+=len(aa.tops)
   for tag,key,value,classes,href in aa.events:
    assert tag=="a" and key=="onclick" and "abp-pager__top" in classes.split() and href=="#",path
    handlers.add(value)
   assert not bb.events and not bb.script_urls,path
   expected_links=aa.anchors
   assert expected_links==bb.anchors and aa.ids==bb.ids and aa.canonical==bb.canonical,path
   assert [h for h,_ in aa.tops]==[h for h,_ in bb.tops]==["#"]*len(aa.tops) and all(v is None for _,v in bb.tops),path
   original=(a.base/path).read_bytes();result=(a.candidate/path).read_bytes()
   assert original.count(PAGER_ATTR)<=1 and result.count(PAGER_ATTR)==0,path
   expected=original.replace(PAGER_ATTR,b"",1)
   if path.startswith("reader/"):
    assert expected.count(marker(x[0]))==1 and result.count(marker(y[0]))==1,path
    expected=expected.replace(marker(x[0]),marker(y[0]),1);readers+=1
   if path=="index.html":
    assert HOME_ADDITION not in original and result.count(HOME_ADDITION)==1,path
    result=result.replace(HOME_ADDITION,b"",1)
   assert expected==result,path+" unexpected HTML byte change"
  elif path not in STATIC_PINS and path!="sw.js":
   assert before[path]==after[path],path
   unchanged+=1
  if Path(path).suffix.lower() in {".png",".jpg",".jpeg",".webp",".svg",".gif",".ico",".woff",".woff2",".ttf",".otf",".mp3",".wav",".ogg",".mp4",".webm",".pdf"}:
   assert before[path]==after[path],path;protected+=1
 assert counts[0]==counts[2]==7037 and counts[1]==0 and len(handlers)==1
 assert html_count==7057 and readers==3428 and protected==1308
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
