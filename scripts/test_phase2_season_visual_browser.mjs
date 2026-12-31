/* Test-only exact artifact weather proof. Production sources are never edited. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer,request as httpRequest} from "node:http";
import {createRequire} from "node:module";
import {createReadStream,statSync,mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {inflateSync} from "node:zlib";
import {chromium} from "playwright";
assert(process.env.HDC_SEASON_BASELINE_SITE_DIR,"exact restored live artifact required");
const out=resolve("work/phase2-season-344-integrated"),prefix="/devotional/";
mkdirSync(out,{recursive:true});
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"};
const media=/\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$/i;
const mediaAccept=value=>/(?:^|[\s,;])(?:audio|video)\//i.test(String(value||""));
const mediaDestination=value=>/^(?:audio|video|track|media)$/i.test(String(value||""));
function rejectedMedia(path,accept,destination){let decoded;try{decoded=decodeURIComponent(path);}catch{return true;}return media.test(decoded)||mediaAccept(accept)||mediaDestination(destination);}
for(const [path,accept,dest,expected]of [
 ["/x.MP3","","",true],["/x.aiff","","",true],["/x.mpga","","",true],["/x.ogv","","",true],["/x%2Em4b","","",true],["/x.m3u8","","",true],["/x.mpd","","",true],["/x.ttml","","",true],["/asset","audio/*","",true],["/asset","application/json, video/mp4;q=0.8","",true],["/asset","","media",true],["/asset","","track",true],["/image.webp","image/webp","image",false],["/find","text/html","document",false],["/script.js","*/*","script",false]
])assert.equal(rejectedMedia(path,accept,dest),expected);
function localMediaRoute(host,route){const req=route.request(),u=new URL(req.url()),h=req.headers(),local=u.origin===new URL(host.base).origin&&u.protocol==="http:"&&u.pathname.startsWith(prefix);return local&&!rejectedMedia(u.pathname,h.accept,req.resourceType())&&!mediaDestination(h["sec-fetch-dest"])?route.continue():route.abort();}
async function host(dir,{rewriteSitemap=true}={}){
 let root=resolve(dir);const server=createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||rejectedMedia(u.pathname,req.headers.accept,req.headers["sec-fetch-dest"]))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice(prefix.length)),f=resolve(root,!p||p.endsWith("/")?p+"index.html":p);
  try{if(!f.startsWith(root+sep)||!statSync(f).isFile())throw Error();}catch{return res.writeHead(404).end();}
  res.writeHead(200,{"Content-Type":types[extname(f)]||"application/octet-stream"});
  // Material instant-navigation indexes the actual served origin and port.
  // Only the test server rewrites sitemap origin; both exact artifacts remain unchanged.
  if(rewriteSitemap&&p==="sitemap.xml"){res.end(readFileSync(f,"utf8").replaceAll("https://ashishbharani.github.io/devotional/","http://127.0.0.1:"+server.address().port+prefix));return;}
  createReadStream(f).pipe(res);
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));return {server,base:"http://127.0.0.1:"+server.address().port+prefix,setRoot:dir=>{root=resolve(dir)}};
}
const [candidate,baseline]=await Promise.all([host("site"),host(process.env.HDC_SEASON_BASELINE_SITE_DIR)]);
assert(process.env.HDC_CANDIDATE_MANIFEST&&process.env.HDC_BASELINE_MANIFEST,"Signed source manifest witnesses required");
Object.assign(candidate,{root:resolve("site"),manifest:JSON.parse(readFileSync(process.env.HDC_CANDIDATE_MANIFEST,"utf8"))});Object.assign(baseline,{root:resolve(process.env.HDC_SEASON_BASELINE_SITE_DIR),manifest:JSON.parse(readFileSync(process.env.HDC_BASELINE_MANIFEST,"utf8"))});
assert.equal(createHash("sha256").update(readFileSync(process.env.HDC_BASELINE_MANIFEST)).digest("hex"),"0bb39180f3fde1fd483188e4542290b470211daf86408b6ad1c7e4c214a553a9");
assert.equal(createHash("sha256").update(readFileSync(process.env.HDC_CANDIDATE_MANIFEST)).digest("hex"),process.env.MANIFEST_SHA);
assert.deepEqual(baseline.manifest.context,{commit:"4ff4eb028b84eb8c2e4026e1d4788f9ddcc81336",run:"52891212759",attempt:"1"});
assert.deepEqual(candidate.manifest.context,{commit:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,attempt:process.env.GITHUB_RUN_ATTEMPT});
assert.equal(Object.keys(baseline.manifest.files).length,9106);
assert.equal(Object.keys(candidate.manifest.files).length,9109);
const browser=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"},args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
assert.equal(browser.version(),"151.0.7922.34","Original locked engine for every visual/pixel/route scene gate");
const modulePath="javascripts/hdc-seasonal-layer.mjs";
const scenes=[
 ["welcome","#welcome","#welcome .ghat-home-frame > figure",false],
 ["darshan","#darshan","#darshan .temple-shot",false],
 ["panchang","#panchang","#panchang .feature-art",false],
 ["library","#library","#library .feature-art",false],
 ["reader","#reader","#reader .reader-lamp-scene",false],
 ["find","#find","#find .feature-art",false],
 ["panchang","panchang/",".sc-room-gateway.sc-room-calendar .sc-rail-art",true],
 ["library","library/",".sc-room-gateway.sc-room-library .sc-rail-art",true],
 ["reader","reader/",".sc-reader-hub-hero .reader-lamp-scene",true],
 ["find","find/",".sc-room-gateway.sc-room-discovery .sc-rail-art",true],
 ["tools","tools/",".dhc-chamber-art",true]
];
function png(buf){
 assert.equal(buf.subarray(1,4).toString(),"PNG");let w,h,depth,type,interlace,parts=[];
 for(let k=8;k<buf.length;){let n=buf.readUInt32BE(k),id=buf.subarray(k+4,k+8).toString(),a=buf.subarray(k+8,k+8+n);k+=12+n;
  if(id==="IHDR"){w=a.readUInt32BE(0);h=a.readUInt32BE(4);depth=a[8];type=a[9];interlace=a[12];}
  if(id==="IDAT")parts.push(a);
 }
 assert.equal(depth,8);assert.equal(interlace,0);assert.ok(type===2||type===6,"RGB/RGBA PNG");
 const channels=type===2?3:4,stride=w*channels,raw=inflateSync(Buffer.concat(parts)),data=Buffer.alloc(h*stride);
 assert.equal(raw.length,(stride+1)*h);
 function paeth(a,b,c){let p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
 for(let y=0;y<h;y++){let f=raw[y*(stride+1)];assert.ok(f<=4);for(let x=0;x<stride;x++){
  let i=y*stride+x,a=x>=channels?data[i-channels]:0,b=y?data[i-stride]:0,c=y&&x>=channels?data[i-stride-channels]:0;
  data[i]=(raw[y*(stride+1)+1+x]+(f===1?a:f===2?b:f===3?((a+b)>>1):f===4?paeth(a,b,c):0))&255;
 }}return {w,h,channels,data};
}
const pixelSHA=b=>createHash("sha256").update(png(b).data).digest("hex");
function diff(a,b,zones=null){
 a=png(a);b=png(b);assert.deepEqual([a.w,a.h,a.channels],[b.w,b.h,b.channels],"art rectangle and PNG format");
 let changed=0,outside=0,max=0;const {w,h,channels}=a;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=0,k=(y*w+x)*channels;for(let i=0;i<channels;i++)m=Math.max(m,Math.abs(a.data[k+i]-b.data[k+i]));
  if(!m)continue;changed++;max=Math.max(max,m);
  if(zones&&!zones.some(([l,t,r,b])=>x>=l-2&&x<=r+2&&y>=t-2&&y<=b+2))outside++;
 }return {changed,outside,max,w,h};
}
const evidence=[],checks=[],caseFailures=[];
function check(label,fn,detail={}){try{fn();checks.push({label,ok:true,detail});return true;}catch(e){checks.push({label,ok:false,detail,error:e.message});console.error("STRICT_CHECK_FAILED",label,e.message);return false;}}
async function runCase(tag,fn){try{await fn();}catch(e){caseFailures.push({tag,error:e.message});console.error("CASE_FAILED",tag,e.message);}}
const backendSession=await browser.newBrowserCDPSession();const gpu=await backendSession.send("SystemInfo.getInfo");const backend={devices:gpu.gpu.devices.map(d=>({vendorString:d.vendorString,deviceString:d.deviceString})),renderer:gpu.gpu.auxAttributes?.glRenderer,vendor:gpu.gpu.auxAttributes?.glVendor,version:gpu.gpu.auxAttributes?.glVersion,features:gpu.gpu.featureStatus};await backendSession.detach();console.log("RENDER_BACKEND",JSON.stringify(backend));
async function open(host,path,width,date,reduced="reduce"){
 const context=await browser.newContext({viewport:{width,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:reduced,serviceWorkers:"block"});
 const page=await context.newPage(),errors=[],requests=[];page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>requests.push(r.url()));
 await context.route("**/*",r=>localMediaRoute(host,r));
 await page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse(date+"T12:00:00Z"));
 await page.addInitScript(()=>{
  const sources=new WeakMap(),details=new WeakMap(),live=new Map(),oldDraw=CanvasRenderingContext2D.prototype.drawImage,oldBlob=HTMLCanvasElement.prototype.toBlob,oldURL=URL.createObjectURL,oldRevoke=URL.revokeObjectURL;
  const allowed=path=>/\/assets\/(?:living-light\/9c861220c8d146bc\.webp|images\/sanctuary-review\/orbit\.webp|images\/dhc-atlas-panchang-[^/]+\.webp)$/.test(path);
  CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
   if(img instanceof HTMLImageElement){try{const u=new URL(img.currentSrc||img.src,location.href);if(u.origin===location.origin&&allowed(u.pathname))sources.set(this.canvas,{path:u.pathname,natural:[img.naturalWidth,img.naturalHeight],canvas:[this.canvas.width,this.canvas.height],args});}catch{}}
   return oldDraw.call(this,img,...args);
  };
  HTMLCanvasElement.prototype.toBlob=function(callback,...args){const witness=sources.get(this);return oldBlob.call(this,blob=>{if(blob&&witness&&blob.type==="image/png")details.set(blob,witness);callback(blob);},...args);};
  URL.createObjectURL=function(blob){const url=oldURL.call(this,blob),witness=details.get(blob);if(witness)live.set(url,{blob,witness});return url;};
  URL.revokeObjectURL=function(url){live.delete(url);return oldRevoke.call(this,url);};
  window.__panchangSourceProbe=async url=>{const v=live.get(url);if(!v)return null;const bytes=await v.blob.arrayBuffer();const h=b=>crypto.subtle.digest("SHA-256",b).then(x=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,"0")).join(""));const bitmap=await createImageBitmap(v.blob);const c=document.createElement("canvas");c.width=bitmap.width;c.height=bitmap.height;const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(bitmap,0,0);bitmap.close();return {...v.witness,bytes:bytes.byteLength,blobSHA:await h(bytes),pixelsSHA:await h(ctx.getImageData(0,0,c.width,c.height).data),decoded:[c.width,c.height]};};
 });
 await page.goto(host.base+path,{waitUntil:"domcontentloaded"});
 return {page,context,errors,requests};
}
async function ready(x,selector){
 let art=x.page.locator(selector).first();await art.waitFor({state:"visible",timeout:30000});await art.scrollIntoViewIfNeeded();
 await x.page.evaluate(async s=>{await document.fonts.ready;const f=document.querySelector(s);for(const i of f?.querySelectorAll("img")||[]){if(i.decode)await i.decode().catch(()=>{});}},selector);
 // Fixed readiness observation: direct calendar's source canvas can settle
 // after scrolling. No retries or tolerance; two control frames must match.
 await x.page.waitForTimeout(1800);return art;
}
async function assertHomeNeutralReady(x,date,host){
 const selector="#welcome .ghat-home-frame > figure",instant=new Date(date+"T12:00:00Z").toISOString();
 await x.page.waitForFunction(({selector,instant})=>{const f=document.querySelector(selector),note=f?.closest(".ghat-home-frame")?.querySelector(".hdc-moon-phase-note"),grade=f?.querySelector(".hdc-sky-grade-canvas"),moon=f?.querySelector(".hdc-moon-phase-canvas"),imgs=[...(f?.querySelectorAll("img")||[])];return document.fonts.status==="loaded"&&imgs.length>0&&imgs.every(i=>i.complete&&i.naturalWidth>0)&&note?.dataset.moonInstant===instant&&grade&&!grade.hidden&&grade.width>0&&grade.height>0&&moon&&moon.width>0&&moon.height>0;},{selector,instant},{timeout:15000});
 const state=()=>x.page.evaluate(s=>{const f=document.querySelector(s),r=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};return {figure:r(f),scroll:[scrollX,scrollY],images:[...f.querySelectorAll("img")].map(i=>[i.currentSrc||i.src,i.naturalWidth,i.naturalHeight,...r(i)]),canvas:[...f.querySelectorAll("canvas")].map(c=>[c.className,c.hidden,c.width,c.height,...r(c)]),phase:{...f.closest(".ghat-home-frame").querySelector(".hdc-moon-phase-note").dataset},weather:document.querySelectorAll(".hdc-season-layer").length,running:f.querySelectorAll(".hdc-hero-light[data-running]").length,visible:document.visibilityState};},selector);
 const first=await state();await x.page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const second=await state();assert.deepEqual(first,second,"Exact Home neutral renderer state stable across two completed frames");assert.equal(second.weather,0);assert.equal(second.running,0);assert.equal(second.visible,"visible");
 const sourceWitness=second.images.map(([src,w,h])=>{const u=new URL(src),key=u.pathname.slice(prefix.length),entry=host.manifest.files[key];assert.equal(u.origin,new URL(host.base).origin);assert(u.pathname.startsWith(prefix)&&entry);const bytes=readFileSync(resolve(host.root,key));const sha256=createHash("sha256").update(bytes).digest("hex");assert.equal(bytes.length,entry.size);assert.equal(sha256,entry.sha256);return {key,w,h,sha256,size:bytes.length};});
 const imageRequests=await x.page.evaluate(()=>performance.getEntriesByType("resource").filter(e=>new URL(e.name).origin===location.origin&&/\.(?:webp|png|jpg)$/i.test(new URL(e.name).pathname)).map(e=>({path:new URL(e.name).pathname,complete:e.responseEnd>0,encoded:e.encodedBodySize})));console.log("HOME_NEUTRAL_READY",JSON.stringify({date,figure:second.figure,canvas:second.canvas,phase:second.phase,sourceWitness,imageRequests}));
 return {state,stable:second};
}
async function snap(art,name){let b=await art.screenshot({animations:"disabled"});writeFileSync(resolve(out,name+".png"),b);return b;}
// Exact neutral geometry, source URLs and signed asset hashes, independent of
// renderer-instance variance proven by #342 same-document 70/70. Keep raw
// cross-document raster as observation, not a claim of cross-instance equality.
async function artWitness(x,host,selector){
 const witness=await x.page.evaluate(async sel=>{
  const f=document.querySelector(sel);if(!f)throw Error("Missing art");
  const traces=new Map();
  const nodes=[f,...f.querySelectorAll("img,canvas")];const urls=new Set([...f.querySelectorAll("img")].map(e=>e.currentSrc||e.src));
  for(const e of nodes){for(const match of getComputedStyle(e).backgroundImage.matchAll(/url\((["']?)(.*?)\1\)/g))urls.add(match[2]);}
  for(const q of ["::before","::after"]){for(const m of getComputedStyle(f,q).backgroundImage.matchAll(/url\((["']?)(.*?)\1\)/g))urls.add(m[2]);}
  for(const url of urls){if(!url.startsWith("blob:"))continue;const trace=await window.__panchangSourceProbe(url);if(!trace||!trace.path.startsWith("/devotional/")||trace.natural[0]!==trace.decoded[0]||trace.natural[1]!==trace.decoded[1])throw Error("Unproved clean artwork provenance");const expected=trace.natural[0]===620&&trace.natural[1]===413?"dfc5aa9941469a799ef5ecee00cb3a373c15c6a74eec25b2d77050fe56e5ab98":trace.natural[0]===1536&&trace.natural[1]===1024?"5e31920101e4229e3788fff35a99f05b0fa1734721a3bb5659159f4d07d5f9ad":null;if(!expected||trace.pixelsSHA!==expected)throw Error("Clean artwork differs from exact qualified native pixels");traces.set(url,trace);}
  const norm=v=>v.replace(/url\((["']?)(.*?)\1\)/g,(_,q,u)=>{if(traces.has(u))return "url("+traces.get(u).path+")";const p=new URL(u,location.href);return "url("+(p.origin===location.origin?p.pathname:u)+")";});
  const rect=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
  function props(e){const c=getComputedStyle(e);return {tag:e.tagName,cls:e.className?.baseVal??e.className,rect:rect(e),display:c.display,visibility:c.visibility,opacity:c.opacity,position:c.position,objectFit:c.objectFit,objectPosition:c.objectPosition,backgroundImage:norm(c.backgroundImage),backgroundPosition:c.backgroundPosition,backgroundSize:c.backgroundSize,transform:c.transform,filter:c.filter,mask:c.maskImage,clip:c.clipPath};}
  const safeUrl=u=>{if(traces.has(u))return traces.get(u).path;const p=new URL(u,location.href);if(p.origin!==location.origin)throw Error("Nonlocal artwork");return p.pathname;};
  return {traces:[...traces.values()].map(({path,natural,decoded,blobSHA,pixelsSHA,bytes})=>({path,natural,decoded,blobSHA,pixelsSHA,bytes})),figure:props(f),images:[...f.querySelectorAll("img")].map(e=>({...props(e),path:safeUrl(e.currentSrc||e.src),natural:[e.naturalWidth,e.naturalHeight],complete:e.complete})),canvases:[...f.querySelectorAll("canvas")].map(e=>({...props(e),backing:[e.width,e.height],hidden:e.hidden})),pseudo:["::before","::after"].map(p=>{const c=getComputedStyle(f,p);return [c.content,c.opacity,c.zIndex,norm(c.backgroundImage),c.backgroundSize,c.backgroundPosition];})};
 },selector);
 const paths=new Set([...witness.images.map(v=>v.path),...witness.traces.map(v=>v.path)]);
 for(const part of [witness.figure,...witness.images,...witness.canvases])for(const match of part.backgroundImage.matchAll(/url\((\/devotional\/[^)]+)\)/g))paths.add(match[1]);
 const signed=[...paths].sort().map(path=>{assert(path.startsWith(prefix));const key=path.slice(prefix.length),entry=host.manifest.files[key];assert(entry,key);const bytes=readFileSync(resolve(host.root,key));assert.equal(bytes.length,entry.size);assert.equal(createHash("sha256").update(bytes).digest("hex"),entry.sha256);return {key,...entry};});
 return {witness,signed};
}
async function assertPanchangNeutralReady(x,selector,date,direct){
 const instant=new Date(date+"T12:00:00Z").toISOString();
 const read=()=>x.page.evaluate(({selector,direct})=>{const f=document.querySelector(selector),r=f?.getBoundingClientRect(),img=f?.querySelector("img"),url=direct?getComputedStyle(f).backgroundImage.match(/^url\((["']?)(.*?)\1\)$/)?.[2]:img?.currentSrc;const note=f?.closest(".sc-room-rail,.gallery")?.querySelector(".hdc-moon-phase-note");return {rect:r?[r.x,r.y,r.width,r.height]:null,url,phase:note?.dataset.moonInstant??null,natural:img?[img.naturalWidth,img.naturalHeight]:null,visible:document.visibilityState};},{selector,direct});
 await x.page.waitForFunction(({selector,direct,instant})=>{const f=document.querySelector(selector);if(!f)return false;const im=f.querySelector("img"),url=direct?getComputedStyle(f).backgroundImage.match(/^url\((["']?)(.*?)\1\)$/)?.[2]:im?.currentSrc;const note=f.closest(".sc-room-rail,.gallery")?.querySelector(".hdc-moon-phase-note");return url?.startsWith("blob:")&&note?.dataset.moonInstant===instant;},{selector,direct,instant},{timeout:15000});
 const first=await read();await x.page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const second=await read();assert.deepEqual(first,second,"Exact Panchang phase, source and geometry stable across two frames");assert.equal(second.visible,"visible");assert(await x.page.evaluate(url=>window.__panchangSourceProbe(url),second.url),"Actual cleaned PNG source trace required");return {state:read,stable:second};
}
async function visual(scene,width,date,tag){
 const [id,path,selector,direct]=scene;let before=null,after=null;
 try{
  // Hosted diagnostic 52365273984 reproduced identical baseline-to-baseline
  // 5006-pixel mismatch with simultaneous pages; one foreground page at a
  // time retains the real existing mobile eyebrow in exactly both artifacts.
  before=await open(baseline,path,width,date);await before.page.bringToFront();
  const b=await ready(before,selector);
  assert.equal(await before.page.evaluate(()=>document.visibilityState),"visible",tag+" baseline foreground visibility");
  const baseState=id==="welcome"?await assertHomeNeutralReady(before,date,baseline):id==="panchang"?await assertPanchangNeutralReady(before,selector,date,direct):null;const base=await snap(b,tag+"-original"),baselineControl=await snap(b,tag+"-original-control");if(baseState){const post=await baseState.state();check(tag+" exact renderer state retained across baseline pair",()=>assert.deepEqual(post,baseState.stable),{post});}
  const baseRepeat=diff(base,baselineControl);check(tag+" baseline same-page control",()=>assert.equal(baseRepeat.changed,0),{...baseRepeat,firstSHA:pixelSHA(base),secondSHA:pixelSHA(baselineControl)});
  const baselineArt=await artWitness(before,baseline,selector);
  await before.context.close();const beforeErrors=before.errors;before=null;
  after=await open(candidate,path,width,date);await after.page.bringToFront();
  const a=await ready(after,selector);
  assert.equal(await after.page.evaluate(()=>document.visibilityState),"visible",tag+" candidate foreground visibility");
  const candidateState=id==="welcome"?await assertHomeNeutralReady(after,date,candidate):id==="panchang"?await assertPanchangNeutralReady(after,selector,date,direct):null;const neutral=await snap(a,tag+"-neutral"),control=await snap(a,tag+"-control");if(candidateState){const post=await candidateState.state();check(tag+" exact renderer state retained across candidate pair",()=>assert.deepEqual(post,candidateState.stable),{post});}
  const candidateArt=await artWitness(after,candidate,selector);
  check(tag+" exact signed neutral source and geometry",()=>assert.deepEqual(candidateArt,baselineArt),{baselineArt,candidateArt});
  const crossNeutral=diff(base,neutral);console.log("CROSS_DOCUMENT_RASTER_OBSERVATION",tag,JSON.stringify(crossNeutral));
  const neutralLayers=await after.page.locator(".hdc-season-layer").count();check(tag+" no actual seasonal layer in reduced neutral",()=>assert.equal(neutralLayers,0));
  const candidateRepeat=diff(neutral,control);check(tag+" baseline control",()=>assert.equal(candidateRepeat.changed,0),{...candidateRepeat,firstSHA:pixelSHA(neutral),secondSHA:pixelSHA(control)});
  const geometry=await after.page.evaluate(async ([id,selector,direct,date])=>{
   const {SCENES,paintSeasonLayer}=await import("/devotional/javascripts/hdc-seasonal-layer.mjs");
   const {getHeroSeasonState}=await import("/devotional/assets/panchang/hero-season-state.mjs");
   const data=SCENES.find(x=>x.id===id&&!!x.direct===direct),f=document.querySelector(selector),fr=f.getBoundingClientRect();assertLocal(!!data);
   function assertLocal(v){if(!v)throw Error("Missing exact source mask");}
   let r=fr;
   if(data.background){const css=getComputedStyle(f);assertLocal(css.backgroundSize==="contain"&&css.backgroundPosition==="50% 50%");const src=css.backgroundImage.match(/^url\((["\']?)(.*?)\1\)$/)?.[2];const proof=window[Symbol.for("dhc.panchang.cleanArtwork")]?.get(f,src);assertLocal(!!proof&&proof.cleanURL===src&&[[620,413],[1536,1024]].some(([w,h])=>w===proof.width&&h===proof.height));const trace=await window.__panchangSourceProbe(src);assertLocal(!!trace&&new URL(proof.originalURL).pathname===trace.path&&trace.natural[0]===proof.width&&trace.natural[1]===proof.height);const scale=Math.min(r.width/proof.width,r.height/proof.height),w=proof.width*scale,h=proof.height*scale;r={left:r.left+(r.width-w)/2,top:r.top+(r.height-h)/2,width:w,height:h};}
   else if(!data.figure){const img=f.querySelector("img");assertLocal(img?.naturalWidth);if(data.native)assertLocal(img.naturalWidth===data.native[0]&&img.naturalHeight===data.native[1]);r=img.getBoundingClientRect();}
   const [l,t,rr,bb]=data.mask,q={left:r.left+r.width*l,top:r.top+r.height*t,width:r.width*(rr-l),height:r.height*(bb-t)};
   const p=f.parentElement,pr=p.getBoundingClientRect(),portal=data.portal||getComputedStyle(p).position==="static",cv=document.createElement("canvas");
   cv.className="hdc-season-layer";cv.dataset.scene=id;cv.setAttribute("aria-hidden","true");cv.toggleAttribute("data-portal",!!portal);
   // Controlled painter under reduced motion to freeze original scene. Only
   // test canvas display is overridden; no source style/asset/renderer changes.
   cv.style.setProperty("display","block","important");
   Object.assign(cv.style,{left:(portal?q.left:q.left-pr.left-p.clientLeft+p.scrollLeft)+"px",top:(portal?q.top:q.top-pr.top-p.clientTop+p.scrollTop)+"px",width:q.width+"px",height:q.height+"px"});
   const scale=Math.min(1,1100/q.width,700/q.height);cv.width=Math.max(1,Math.round(q.width*scale));cv.height=Math.max(1,Math.round(q.height*scale));(portal?document.body:p).append(cv);
   assertLocal(getComputedStyle(cv).pointerEvents==="none");
   const s=getHeroSeasonState(new Date(date+"T12:00:00Z"),{latitude:28.61,longitude:77.21,timezone:"Asia/Kolkata"});
   const homeZones=[[.50,.075,.67,.25],[.89,.065,.975,.37],[.835,.805,.98,.955]],actual=cv.getBoundingClientRect();
   if(id==="welcome"){
    assertLocal(JSON.stringify(data.mask)===JSON.stringify([.50,.065,.98,.955]));
    assertLocal(actual.left>=fr.left+fr.width*.50-1&&actual.top>=fr.top+fr.height*.065-1);
    assertLocal(actual.right<=fr.left+fr.width*.98+1&&actual.bottom<=fr.top+fr.height*.955+1);
    assertLocal(actual.top>fr.top+2);
   }
   // Exact hosted isolated diagnosis 52357218610 reproduced the default
   // readback observer effect; production-display context is never read.
   // Separate CPU backing witness is explicit from FIRST context creation.
   let backingCanvas=null,backingCtx=null;
   if(id==="welcome"){
    backingCanvas=document.createElement("canvas");backingCanvas.width=cv.width;backingCanvas.height=cv.height;
    backingCtx=backingCanvas.getContext("2d",{willReadFrequently:true});assertLocal(backingCtx?.getContextAttributes().willReadFrequently===true);
   }
   window.__testSeasonPhase=async phase=>{
    const ctx=cv.getContext("2d");paintSeasonLayer(ctx,cv.width,cv.height,id,s,phase);
    if(id!=="welcome")return null;
    paintSeasonLayer(backingCtx,backingCanvas.width,backingCanvas.height,id,s,phase);
    const pixels=backingCtx.getImageData(0,0,backingCanvas.width,backingCanvas.height).data,epsX=(rr-l)/cv.width,epsY=(bb-t)/cv.height;
    let painted=0,outside=0;
    for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++)if(pixels[(y*cv.width+x)*4+3]){
     painted++;const u=l+(x+.5)*epsX,v=t+(y+.5)*epsY;
     if(!homeZones.some(([x0,y0,x1,y1])=>u>=x0-epsX&&u<=x1+epsX&&v>=y0-epsY&&v<=y1+epsY))outside++;
    }
    assertLocal(painted>0&&outside===0);
    const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",pixels))).map(n=>n.toString(16).padStart(2,"0")).join("");
    return {painted,outside,sha256};
   };
   const firstBacking=await window.__testSeasonPhase(0);
   return {zones:id==="welcome"?homeZones.map(([l,t,r,b])=>[l*fr.width,t*fr.height,r*fr.width,b*fr.height]):[[q.left-fr.left,q.top-fr.top,q.left-fr.left+q.width,q.top-fr.top+q.height]],physical:[actual.left-fr.left,actual.top-fr.top,actual.width,actual.height],firstBacking};
  },[id,selector,direct,date]);
  const first=await snap(a,tag+"-active");const nextBacking=await after.page.evaluate(()=>window.__testSeasonPhase(1));const next=await snap(a,tag+"-next");
  const repeatBacking=await after.page.evaluate(()=>window.__testSeasonPhase(0));const repeat=await snap(a,tag+"-repeat");
  await after.page.evaluate(()=>{document.querySelector(".hdc-season-layer").remove();delete window.__testSeasonPhase;});
  const restored=await snap(a,tag+"-restored"),active=diff(neutral,first,geometry.zones),motion=diff(first,next,geometry.zones);
  console.log("MEASURE",tag,JSON.stringify({active,motion,geometry,nextBacking,repeatBacking,replay:diff(first,repeat),restored:diff(neutral,restored)}));
  check(tag+" bounded visible effect",()=>assert.ok(active.changed>0&&active.outside===0),active);
  check(tag+" bounded temporal effect",()=>assert.equal(motion.outside,0),motion);
  if(["welcome","panchang"].includes(id))check(tag+" moving seasonal weather",()=>assert.ok(motion.changed>0),motion);else check(tag+" static indoor light",()=>assert.equal(motion.changed,0),motion);
  const replay=diff(first,repeat),restoredNeutral=diff(neutral,restored);
  check(tag+" same phase replay",()=>assert.equal(replay.changed,0),replay);
  if(id==="welcome"){
   check(tag+" separate CPU backing exact replay",()=>assert.deepEqual(geometry.firstBacking,repeatBacking));
   check(tag+" separate CPU backing temporal motion",()=>assert.notEqual(geometry.firstBacking.sha256,nextBacking.sha256));
  }
  check(tag+" restored neutral",()=>assert.equal(restoredNeutral.changed,0),restoredNeutral);
  check(tag+" runtime errors",()=>assert.deepEqual(after.errors,[]));check(tag+" baseline runtime errors",()=>assert.deepEqual(beforeErrors,[]));
  check(tag+" no weather forecast/geolocation endpoint",()=>assert(!after.requests.some(u=>/weatherapi|openweather|geolocation/i.test(u))));
  evidence.push({tag,active,motion,crossDocumentNeutralObservation:crossNeutral,neutralSource:baselineArt.signed,replay,restored:restoredNeutral});console.log("CASE_MEASURED",tag,active,motion);
 }finally{if(after)await after.context.close();if(before)await before.context.close();}
}
async function expectLayer(page,id){
 await page.waitForFunction(id=>document.querySelectorAll(".hdc-season-layer").length===1&&document.querySelector(".hdc-season-layer").dataset.scene===id&&getComputedStyle(document.querySelector(".hdc-season-layer")).pointerEvents==="none"&&document.querySelector(".hdc-season-layer").getAttribute("aria-hidden")==="true",id,{timeout:15000});
}
async function expectNone(page){await page.waitForFunction(()=>document.querySelectorAll(".hdc-season-layer").length===0,undefined,{timeout:10000});}
async function rootRuntime(width){
 const x=await open(candidate,"",width,"2027-08-01","no-preference"),p=x.page;
 try{
  for(const id of ["welcome","darshan","find","library","reader","panchang","welcome","reader","find","welcome"]){
   await p.evaluate(id=>location.hash=id,id);await ready(x,scenes.find(s=>s[0]===id&&!s[3])[2]);await expectLayer(p,id);
  }
  await p.emulateMedia({reducedMotion:"reduce"});await expectNone(p);await p.emulateMedia({reducedMotion:"no-preference"});await expectLayer(p,"welcome");
  await p.emulateMedia({forcedColors:"active"});await expectNone(p);await p.emulateMedia({forcedColors:"none"});await expectLayer(p,"welcome");
  await p.evaluate(()=>{Object.defineProperty(navigator.connection,"saveData",{configurable:true,get:()=>true});navigator.connection.dispatchEvent(new Event("change"));});await expectNone(p);
  await p.evaluate(()=>{delete navigator.connection.saveData;navigator.connection.dispatchEvent(new Event("change"));});await expectLayer(p,"welcome");
  for(const cl of ["abp-still","abp-hc"]){await p.evaluate(cl=>document.documentElement.classList.add(cl),cl);await expectNone(p);await p.evaluate(cl=>document.documentElement.classList.remove(cl),cl);await expectLayer(p,"welcome");}
  for(const attr of ["data-still","data-clear","data-reading-focus"]){await p.evaluate(attr=>document.documentElement.setAttribute(attr,""),attr);await expectNone(p);await p.evaluate(attr=>document.documentElement.removeAttribute(attr),attr);await expectLayer(p,"welcome");}
  await p.evaluate(()=>{Object.defineProperty(navigator.connection,"effectiveType",{configurable:true,get:()=>"2g"});navigator.connection.dispatchEvent(new Event("change"));});await expectNone(p);
  await p.evaluate(()=>{delete navigator.connection.effectiveType;navigator.connection.dispatchEvent(new Event("change"));});await expectLayer(p,"welcome");
  await p.evaluate(async()=>{const m=await import("/devotional/assets/panchang/settings.mjs");window.__seasonOriginalLocation=m.loadSettings();m.saveSettings({convention:window.__seasonOriginalLocation.convention,location:{id:"synthetic-neutral",name:"Synthetic equator",latitude:0,longitude:0,altitude:0,timezone:"UTC",timezoneOffset:0,source:"manual"}},{persist:false});});await expectNone(p);
  await p.evaluate(async()=>{const m=await import("/devotional/assets/panchang/settings.mjs");m.saveSettings(window.__seasonOriginalLocation,{persist:false});delete window.__seasonOriginalLocation;});await expectLayer(p,"welcome");
  if(width>=1440)await p.setViewportSize({width,height:420});await p.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await expectNone(p);await ready(x,scenes[0][2]);await expectLayer(p,"welcome");
  assert.deepEqual(x.errors,[]);console.log("PASS root lifecycle",width);
 }finally{await x.context.close();}
}
async function directRuntime(scene,width){
 const [id,path,selector]=scene,x=await open(candidate,path,width,"2027-08-01","no-preference");
 try{await ready(x,selector);await expectLayer(x.page,id);await x.page.emulateMedia({reducedMotion:"reduce"});await expectNone(x.page);assert.deepEqual(x.errors,[]);console.log("PASS direct lifecycle",id,width);}finally{await x.context.close();}
}
async function material(){
 const x=await open(candidate,"about/",390,"2027-08-01","no-preference"),p=x.page;
 try{
  assert(!x.requests.some(u=>u.includes("hdc-seasonal-layer")));const response=await p.request.get(candidate.base+"sitemap.xml");assert.equal(response.status(),200);const locs=await p.evaluate(xml=>Array.from(new DOMParser().parseFromString(xml,"application/xml").getElementsByTagNameNS("*","loc"),e=>e.textContent.trim()),await response.text());for(const route of ["about/","reader/","tools/"])assert(locs.includes(candidate.base+route),"Material test route exists in actual served loopback sitemap: "+route);await p.evaluate(()=>window.__seasonWitness="retained");
  async function visit(path){await p.evaluate(path=>{const a=document.createElement("a");a.href="/devotional/"+path;a.textContent="private test route";document.querySelector("main").append(a);a.click();},path);await p.waitForURL("**/devotional/"+path);assert.equal(await p.evaluate(()=>window.__seasonWitness),"retained");}
  await visit("reader/");await ready(x,scenes[8][2]);await expectLayer(p,"reader");assert.equal(await p.locator("link[data-hdc-season-style]").count(),1);
  await visit("about/");await expectNone(p);
  await visit("tools/");await ready(x,scenes[10][2]);await expectLayer(p,"tools");assert.equal(await p.locator("link[data-hdc-season-style]").count(),1);assert.deepEqual(x.errors,[]);
  console.log("PASS actual Material retained-document lazy stylesheet and layer lifecycle");
 }finally{await x.context.close();}
}
// Only the true service-worker lifecycle uses a separate pinned browser.
// No same-origin route interception: a verified signed-member server and
// dead external proxy enforce the actual deny boundary before any file read.
async function strictWorkerHost(initial){
 let current=initial;const counts={served:0,media:0,invalid:0,errors:[],socket:{}};
 const socketNames=new Set(["candidate-online","candidate-offline-before","candidate-offline-after","rollback-online","rollback-offline-before","rollback-offline-after"]);
 let base,origin;
 function decodePath(value){let path=value;for(let i=0;i<3;i++){const next=decodeURIComponent(path);if(next===path)return path;path=next;}if(/%[0-9a-f]{2}/i.test(path))throw Error("Nested encoded path");return path;}
 const server=createServer((req,res)=>{
  try{
   const u=new URL(req.url,base),path=decodePath(u.pathname);
   if(req.method!=="GET"||u.origin!==origin||req.headers.host!==new URL(base).host||!path.startsWith(prefix)||path.includes("\\")){counts.invalid++;return res.writeHead(404).end();}
   if(media.test(path)||mediaAccept(req.headers.accept)||mediaDestination(req.headers["sec-fetch-dest"])){counts.media++;return res.writeHead(403).end();}
   if(path===prefix+"__season_socket_probe"){
    const name=u.searchParams.get("phase");assert(socketNames.has(name)&&u.searchParams.size===1);
    counts.socket[name]=(counts.socket[name]||0)+1;
    return res.writeHead(200,{"Cache-Control":"no-store","Content-Type":"text/plain"}).end("synthetic-noncached");
   }
   const rel=path.slice(prefix.length),key=!rel||rel.endsWith("/")?rel+"index.html":rel,file=resolve(current.root,key),entry=current.manifest.files[key];
   if(!file.startsWith(current.root+sep)||!Object.hasOwn(current.manifest.files,key)||!statSync(file).isFile()){counts.invalid++;return res.writeHead(404).end();}
   const bytes=readFileSync(file);assert.equal(bytes.length,entry.size,key);assert.equal(createHash("sha256").update(bytes).digest("hex"),entry.sha256,key);
   counts.served++;return res.writeHead(200,{"Content-Type":types[extname(file)]||"application/octet-stream","Cache-Control":"no-store"}).end(bytes);
  }catch(e){counts.errors.push(e.name);return res.writeHead(500).end();}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));base="http://127.0.0.1:"+server.address().port+prefix;origin=new URL(base).origin;
 return {server,base,origin,counts,setRoot(dir){const selected=resolve(dir)===baseline.root?baseline:resolve(dir)===candidate.root?candidate:null;assert(selected,"Only exact signed old/candidate hosts");current=selected;},async proveDeny(){
  const probes=[["__synthetic.MP3",{}],["__synthetic%2Eopus",{}],["__synthetic%252Eaac",{}],["index.html",{Accept:"audio/*"}],["index.html",{"Sec-Fetch-Dest":"video"}]];
  for(const [path,headers] of probes){const status=await new Promise((res,rej)=>{const req=httpRequest(base+path,{method:"GET",headers},r=>{r.resume();r.on("end",()=>res(r.statusCode));});req.on("error",rej);req.end();});assert.equal(status,403,"Actual server denies synthetic media-shaped request before file access");}
  assert.equal(counts.media,probes.length);assert.equal(counts.served,0);assert.deepEqual(counts.errors,[]);counts.media=0;
 }};
}
async function workerCycle(){
 const baseDir=process.env.HDC_SEASON_BASELINE_SITE_DIR;
 const stableModule=process.env.HDC_SEASON_WORKER_PLAYWRIGHT,stableBrowsers=process.env.HDC_SEASON_WORKER_BROWSERS;
 assert(stableModule&&stableBrowsers&&process.env.HDC_SEASON_WORKER_BROWSER_VERSION==="161.0.8219.4","Exact isolated stable worker engine required");
 const priorBrowserPath=process.env.PLAYWRIGHT_BROWSERS_PATH;
 let workerBrowser=null,ctx=null;const observed={external:0,media:0},socketWitness=[];
 const version=dir=>{const m=/const VERSION = "([0-9a-f]{12})";/.exec(readFileSync(resolve(dir,"sw.js"),"utf8"));assert.ok(m);return m[1];};
 const old=version(baseDir),fresh=version("site");assert.notEqual(old,fresh);
 const h=await strictWorkerHost(baseline);
 try{
  await h.proveDeny();
  // Load the stable registry only after all locked151 scene/pixel work. Its
  // isolated browser path never changes the locked registry or cached binary.
  process.env.PLAYWRIGHT_BROWSERS_PATH=stableBrowsers;
  const stableChromium=createRequire(import.meta.url)(stableModule).chromium;
  workerBrowser=await stableChromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"},args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  assert.equal(workerBrowser.version(),process.env.HDC_SEASON_WORKER_BROWSER_VERSION);
  console.log("WORKER_ENGINE",workerBrowser.version(),"Native reload gate on proved stable engine; visual gates remain locked151");
  ctx=await workerBrowser.newContext({viewport:{width:390,height:950},timezoneId:"Asia/Kolkata",serviceWorkers:"allow",reducedMotion:"no-preference"});
  ctx.on("request",req=>{const u=new URL(req.url()),headers=req.headers();if(rejectedMedia(u.pathname,headers.accept,req.resourceType())||mediaDestination(headers["sec-fetch-dest"]))observed.media++;if(!(u.protocol==="http:"&&u.origin===h.origin&&u.pathname.startsWith(prefix)))observed.external++;});
  const p=await ctx.newPage();
  const proveSocket=async(name,online)=>{
   const before=h.counts.socket[name]||0;
   await p.waitForFunction(expected=>navigator.onLine===expected,online,{timeout:10000});
   assert.equal(await p.evaluate(()=>navigator.onLine),online,name+" native online state");
   const result=await p.evaluate(async url=>{try{const response=await fetch(url,{cache:"no-store"});return {status:response.status,text:await response.text()};}catch(e){return {rejected:e.name};}},h.base+"__season_socket_probe?phase="+name);
   if(online){assert.deepEqual(result,{status:200,text:"synthetic-noncached"});assert.equal(h.counts.socket[name],before+1);}else{assert.deepEqual(result,{rejected:"TypeError"});assert.equal(h.counts.socket[name]||0,before,"zero actual socket delivery");}
   socketWitness.push({name,online,delivered:(h.counts.socket[name]||0)-before,result});console.log("WORKER_SOCKET",JSON.stringify(socketWitness.at(-1)));
  };
  const waitExactWorker=async(v,timeout,update=false)=>{
   // A real controllerchange can reload the document while an evaluate is
   // outstanding. Observe only actual main-frame navigation, preserve the
   // original deadline, scope and exact controller/cache/version checks.
   const end=Date.now()+timeout,navs=[];let updateRequested=false,last=null,stable=null;
   const onNav=f=>{if(f===p.mainFrame()){const u=f.url();navs.push({url:u,at:Date.now()});}};
   p.on("framenavigated",onNav);
   try{
    while(Date.now()<end){
     const before=navs.length;
     try{
      const result=await p.evaluate(async({v,base,update})=>{
       const registration=await navigator.serviceWorker.getRegistration();
       if(registration&&registration.scope!==base)throw Error("Expected exact scoped registration");
       let requested=false;
       if(update&&registration){requested=true;registration.update().catch(()=>{});}
       const controller=navigator.serviceWorker.controller;
       const snapshot={requested,install:registration?.installing?.state??null,waiting:registration?.waiting?.state??null,active:registration?.active?.state??null,version:null,caches:[],scope:registration?.scope??null,originTime:performance.timeOrigin,url:location.href,document:document.readyState};
       if(registration&&!registration.installing&&!registration.waiting&&controller?.state==="activated"&&controller===registration.active&&controller.scriptURL===base+"sw.js"){
        snapshot.version=await new Promise(resolve=>{const channel=new MessageChannel(),timer=setTimeout(()=>done(null),200);function done(value){clearTimeout(timer);channel.port1.close();resolve(value)}channel.port1.onmessage=e=>done(e.data?.version??null);try{controller.postMessage({type:"hdc-reader-version"},[channel.port2]);}catch{done(null)}});
        if(snapshot.version===v)snapshot.caches=await caches.keys();
        snapshot.ready=snapshot.version===v&&snapshot.caches.includes("udhc-shell-"+v)&&!snapshot.caches.some(n=>n.startsWith("udhc-shell-")&&n!=="udhc-shell-"+v)&&snapshot.document!=="loading"&&snapshot.url===base;
       }
       return snapshot;
      },{v,base:h.base,update:update&&!updateRequested});
      updateRequested ||= result.requested;last=result;
      if(result.ready&&(!update||updateRequested)){
       const marker={originTime:result.originTime,navCount:navs.length,version:result.version};
       if(stable&&JSON.stringify(stable)===JSON.stringify(marker)){console.log("WORKER_ACTUAL_NAVIGATION_WITNESS",JSON.stringify({requested:update,navs,stable:marker}));return {version:result.version,caches:result.caches,scope:result.scope};}
       stable=marker;
      }else stable=null;
     }catch(e){
      if(!/Execution context was destroyed, most likely because of a navigation|Cannot find context with specified id/.test(String(e.message)))throw e;
      const until=Math.min(end,Date.now()+3000);
      while(navs.length===before&&Date.now()<until)await new Promise(r=>setTimeout(r,50));
      assert(navs.length>before,"Actual main-frame navigation must explain destroyed context");
      assert(navs.slice(before).every(n=>n.url===h.base),"Only exact same Home navigation is accepted");
      console.log("WORKER_RETAINED_DEADLINE_NAV",JSON.stringify({v,remaining:end-Date.now(),navs:navs.slice(before)}));
      if(update)updateRequested=true;
      stable=null;
     }
     await new Promise(r=>setTimeout(r,50));
    }
    throw Error("Expected exact activated worker "+v+" last="+JSON.stringify(last)+" navs="+JSON.stringify(navs));
   }finally{p.off("framenavigated",onNav);}
  };
  const locationKey="assets/panchang/location-search.json",locationEntry=baseline.manifest.files[locationKey];
  assert(locationEntry&&locationEntry.size>0&&/^[0-9a-f]{64}$/.test(locationEntry.sha256));
  assert.deepEqual(candidate.manifest.files[locationKey],locationEntry,"same exact signed disabled location config bytes");
  const verifyLocationCache=async(v,phase)=>{
   const result=await p.evaluate(async({v,locationKey})=>{
    const cache=await caches.open("udhc-shell-"+v),keys=await cache.keys(),url=new URL(locationKey,location.href).href;
    const matches=keys.filter(r=>r.url===url);if(matches.length!==1)throw Error("Missing or duplicated location config in exact active shell");
    const r=await cache.match(url);if(!r||!r.ok)throw Error("Missing location config cached response");
    const bytes=await r.arrayBuffer(),sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("");
    return {size:bytes.byteLength,sha256,enabled:JSON.parse(new TextDecoder().decode(bytes)).enabled,count:matches.length};
   },{v,locationKey});
   assert.deepEqual(result,{size:locationEntry.size,sha256:locationEntry.sha256,enabled:false,count:1},phase+" exact disabled location cache");
   console.log("WORKER_DISABLED_LOCATION",phase,JSON.stringify(result));
  };
  await p.goto(h.base);console.log("WORKER_READY",JSON.stringify(await waitExactWorker(old,60000)));
  await verifyLocationCache(old,"baseline");
  const change=async(dir,v)=>{h.setRoot(dir);console.log("WORKER_CHANGED",JSON.stringify(await waitExactWorker(v,90000,true)));await p.goto(h.base);};
  await change("site",fresh);await p.locator("#welcome .ghat-home-frame > figure").scrollIntoViewIfNeeded();await expectLayer(p,"welcome");
  const pins={"assets/panchang/hero-season-state.mjs":"72ffd6966a37fa056f9eecbac2839c1ccb19614d746ba852996fcbb99bbc52b6","javascripts/hdc-seasonal-layer.mjs":"642fd28c0998d996338435c087649f4b0e4699b49c9673e6f7c74b243e4d0a63","stylesheets/hdc-seasonal-layer.css":"02f3fb4bb50287f6d6e18f0349e8ad12f12538651d4f2dff8f50f00073957cee"};
  const actual=await p.evaluate(async([v,pins])=>{const c=await caches.open("udhc-shell-"+v),out={};for(const key of Object.keys(pins)){const r=await c.match(new URL(key,location.href));if(!r)throw Error("Missing "+key);const hash=await crypto.subtle.digest("SHA-256",await r.arrayBuffer());out[key]=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");}return out;},[fresh,pins]);
  assert.deepEqual(actual,pins,"exact same-version seasonal shell payload");
  await verifyLocationCache(fresh,"candidate");
  await proveSocket("candidate-online",true);
  await ctx.setOffline(true);await proveSocket("candidate-offline-before",false);const offlineServed=h.counts.served;
  const offline=await p.reload({waitUntil:"domcontentloaded"});assert(offline?.ok()&&offline.fromServiceWorker(),"Actual offline Home reload served by controlling worker");assert.equal(await p.evaluate(()=>navigator.onLine),false);await proveSocket("candidate-offline-after",false);await p.locator("#welcome .ghat-home-frame > figure").scrollIntoViewIfNeeded();await expectLayer(p,"welcome");
  await verifyLocationCache(fresh,"offline candidate");
  const verifyOfflineLocationResponse=async label=>{
   const configURL=new URL(locationKey,h.base).href,observedResponse=p.waitForResponse(r=>r.url()===configURL);
   const offlineLocation=await p.evaluate(async u=>{const r=await fetch(u);if(!r.ok)throw Error("Offline location config failed");const bytes=await r.arrayBuffer();return {size:bytes.byteLength,sha256:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join(""),enabled:JSON.parse(new TextDecoder().decode(bytes)).enabled};},configURL);
   const offlineLocationResponse=await observedResponse;assert(offlineLocationResponse.ok()&&offlineLocationResponse.fromServiceWorker(),"Actual offline disabled location config served by worker");
   assert.deepEqual(offlineLocation,{size:locationEntry.size,sha256:locationEntry.sha256,enabled:false});
   console.log("WORKER_OFFLINE_DISABLED_CONFIG",label,JSON.stringify(offlineLocation));
  };
  await verifyOfflineLocationResponse("candidate");
  assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(h.counts.served,offlineServed,"No actual server delivery during candidate offline");
  await ctx.setOffline(false);await change(baseDir,old);await expectNone(p);
  await verifyLocationCache(old,"rollback");
  const stale=await p.evaluate(async([v,keys])=>{const c=await caches.open("udhc-shell-"+v);return Promise.all(keys.map(k=>c.match(new URL(k,location.href)).then(Boolean)));},[old,Object.keys(pins)]);
  assert.deepEqual(stale,[false,false,false],"rollback shell contains no new seasonal payload");
  await proveSocket("rollback-online",true);await ctx.setOffline(true);await proveSocket("rollback-offline-before",false);const rollbackServed=h.counts.served;
  const rollback=await p.reload({waitUntil:"domcontentloaded"});assert(rollback?.ok()&&rollback.fromServiceWorker(),"Actual offline rollback Home reload from controlling worker");assert.equal(await p.evaluate(()=>navigator.onLine),false);await proveSocket("rollback-offline-after",false);await expectNone(p);await verifyLocationCache(old,"offline rollback");await verifyOfflineLocationResponse("rollback");assert.equal(h.counts.served,rollbackServed,"No actual server delivery during rollback offline");
  assert.equal(observed.external,0,"No external requests in actual worker lifecycle");assert.equal(observed.media,0,"No media requests in actual worker lifecycle");assert.equal(h.counts.media,0,"No media delivered or attempted at verified worker host");assert.deepEqual(h.counts.errors,[]);
  console.log("PASS exact worker upgrade, offline weather assets, rollback and old shell retirement",old,fresh);
 }finally{writeFileSync(resolve(out,"worker-stable-receipt.json"),JSON.stringify({engine:workerBrowser?.version()||null,counts:h.counts,observed,socketWitness},null,2));if(ctx){await ctx.setOffline(false);await ctx.close();}if(workerBrowser)await workerBrowser.close();if(priorBrowserPath===undefined)delete process.env.PLAYWRIGHT_BROWSERS_PATH;else process.env.PLAYWRIGHT_BROWSERS_PATH=priorBrowserPath;await new Promise(r=>h.server.close(r));}
}
try{
 const allSeasons=["2027-01-28","2027-04-01","2027-06-01","2027-08-01","2027-10-01","2027-12-01"];
 for(const width of [390,1440]){
  for(const date of allSeasons){const tag="home-"+width+"-"+date;await runCase(tag,()=>visual(scenes[0],width,date,tag));}
  for(const scene of scenes.slice(2)){const tag=scene[0]+"-"+(scene[3]?"direct":"home")+"-"+width;await runCase(tag,()=>visual(scene,width,scene[0]==="panchang"?"2027-08-01":"2027-01-28",tag));}
 }
 for(const width of [320,677,1200])for(const date of ["2027-08-01","2027-01-28"]){const tag="home-"+width+"-"+date;await runCase(tag,()=>visual(scenes[0],width,date,tag));}
 for(const width of [320,390,1440]){const tag="darshan-"+width;await runCase(tag,()=>visual(scenes[1],width,"2027-01-28",tag));}
 check("39 complete visual measures",()=>assert.equal(evidence.length,39));
 for(const date of allSeasons)await runCase("native Home "+date,async()=>{const x=await open(candidate,"#welcome",390,date,"no-preference");try{await ready(x,scenes[0][2]);await expectLayer(x.page,"welcome");await x.page.emulateMedia({reducedMotion:"reduce"});await expectNone(x.page);assert.deepEqual(x.errors,[]);}finally{await x.context.close();}});
 writeFileSync(resolve(out,"visual-receipt.json"),JSON.stringify(evidence,null,2));
 for(const width of [320,390,1440])await runCase("root lifecycle "+width,()=>rootRuntime(width));
 for(const scene of scenes.filter(s=>s[3]))for(const width of [390,1440])await runCase("direct lifecycle "+scene[0]+" "+width,()=>directRuntime(scene,width));
 await runCase("Material retained lifecycle",material);
 await runCase("actual worker lifecycle",workerCycle);
 writeFileSync(resolve(out,"strict-aggregate.json"),JSON.stringify({backend,checks,caseFailures,visualCount:evidence.length},null,2));
 assert(checks.every(c=>c.ok)&&caseFailures.length===0,"One or more original strict gates failed; all possible cases measured, no tolerance or release qualification.");
}finally{await browser.close();await Promise.all([candidate,baseline].map(x=>new Promise(r=>x.server.close(r))));}
