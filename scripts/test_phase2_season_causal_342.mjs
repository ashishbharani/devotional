/* Test-only exact artifact weather proof. Production sources are never edited. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer,request as httpRequest} from "node:http";
import {createRequire} from "node:module";
import {createReadStream,statSync,mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {inflateSync,gunzipSync} from "node:zlib";
import {chromium} from "playwright";
assert(process.env.HDC_SEASON_BASELINE_SITE_DIR,"exact restored live artifact required");
const out=resolve("work/phase2-season-342-causal"),prefix="/devotional/";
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
assert.equal(createHash("sha256").update(readFileSync(process.env.HDC_BASELINE_MANIFEST)).digest("hex"),"87f50beb4b0ef3c8f585634bb66e5384e8149cd89b10256f7f9b64d97584e5be");
assert.equal(createHash("sha256").update(readFileSync(process.env.HDC_CANDIDATE_MANIFEST)).digest("hex"),process.env.MANIFEST_SHA);
assert.deepEqual(baseline.manifest.context,{commit:"412193c05621bdec476d66fefd1da97c47cc4f84",run:"52818904567",attempt:"1"});
assert.deepEqual(candidate.manifest.context,{commit:"35d0f05d28e41c075c68af9dcdc35c87c14f3524",run:"52875389558",attempt:"1"});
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

const receipts=[];
function emit(tag,value){receipts.push({tag,value});console.log("SEASON_CAUSAL",tag,JSON.stringify(value));writeFileSync(resolve(out,"receipt.json"),JSON.stringify(receipts,null,2));}
function inventory(){
 const a=readFileSync(resolve(baseline.root,"sitemap.xml.gz")),b=readFileSync(resolve(candidate.root,"sitemap.xml.gz")),aa=gunzipSync(a),bb=gunzipSync(b),digest=x=>createHash("sha256").update(x).digest("hex");
 emit("gzip-source",{sameDecoded:aa.equals(bb),samePublicXML:aa.equals(readFileSync(resolve(baseline.root,"sitemap.xml")))&&bb.equals(readFileSync(resolve(candidate.root,"sitemap.xml"))),rawA:digest(a),rawB:digest(b),decodedA:digest(aa),decodedB:digest(bb),headerA:a.subarray(0,10).toString("hex"),headerB:b.subarray(0,10).toString("hex"),sameCompressedAfterHeader:a.subarray(10).equals(b.subarray(10))});
}
async function provenance(host,direct,width,tag){
 const path=direct?"panchang/":"#panchang",selector=direct?".sc-room-gateway.sc-room-calendar .sc-rail-art":"#panchang .feature-art";
 const x=await open(host,path,width,"2027-08-01","reduce");
 try{
  const art=await ready(x,selector);
  const state=()=>x.page.evaluate(async({selector,direct})=>{
   const f=document.querySelector(selector),img=f.querySelector("img"),css=getComputedStyle(f);
   const raw=direct?(css.backgroundImage.match(/^url\((["']?)(.*?)\1\)$/)?.[2]||""):(img?.currentSrc||img?.src||"");
   const r=f.getBoundingClientRect(),p=f.parentElement.getBoundingClientRect(),ir=img?.getBoundingClientRect();
   const rect=q=>q?[q.x,q.y,q.width,q.height]:null;
   const prov=raw.startsWith("blob:")?await window.__panchangSourceProbe(raw):null;
   return {sourceProtocol:raw.startsWith("blob:")?"blob":raw?"static":"missing",staticPath:raw&&!raw.startsWith("blob:")?new URL(raw,location.href).pathname:null,provenance:prov,box:rect(r),parent:rect(p),image:rect(ir),imageNatural:img?[img.naturalWidth,img.naturalHeight]:null,backgroundSize:css.backgroundSize,backgroundPosition:css.backgroundPosition,artHeight:f.clientHeight,existingHero:f.dataset.heroLight??null,seasonal:document.querySelectorAll(".hdc-season-layer").length,phase:f.closest(".sc-room-rail,.gallery")?.querySelector(".hdc-moon-phase-note")?.dataset.moonInstant??null};
  },{selector,direct});
  const observations=[];for(const ms of [0,500,1500]){if(ms)await x.page.waitForTimeout(ms);observations.push(await state());}
  await x.page.emulateMedia({reducedMotion:"no-preference"});await x.page.waitForTimeout(1800);observations.push(await state());
  for(const o of observations){const key=(o.provenance?.path??o.staticPath)?.slice(prefix.length);if(key&&host.manifest.files[key]){const bytes=readFileSync(resolve(host.root,key));assert.equal(bytes.length,host.manifest.files[key].size);assert.equal(createHash("sha256").update(bytes).digest("hex"),host.manifest.files[key].sha256);o.signedOriginal={key,...host.manifest.files[key]};}}
  emit(tag,{observations,errors:x.errors,requests:x.requests.length});
  // Do not claim qualification, require evidence that source lineage was actually observed.
  assert(observations.some(o=>o.provenance&&o.signedOriginal),"No actual registered local PNG ancestry witnessed");
  assert.deepEqual(x.errors,[]);
 }finally{await x.context.close();}
}
async function darshanControl(host,tag){
 const x=await open(host,"#darshan",1440,"2027-08-01","reduce");
 try{
  const art=await ready(x,"#darshan .temple-shot");const a=await snap(art,tag+"-a");await x.page.waitForTimeout(500);const b=await snap(art,tag+"-b");
  await x.page.emulateMedia({reducedMotion:"no-preference"});await x.page.waitForTimeout(1500);const c=await snap(art,tag+"-active");await x.page.waitForTimeout(500);const d=await snap(art,tag+"-active-b");
  await x.page.emulateMedia({reducedMotion:"reduce"});await x.page.waitForTimeout(1500);const e=await snap(art,tag+"-restore");await x.page.waitForTimeout(500);const f=await snap(art,tag+"-restore-b");
  emit(tag,{neutralControl:diff(a,b),activeControl:diff(c,d),neutralToActive:diff(b,c),neutralRestoration:diff(b,e),restoredControl:diff(e,f),errors:x.errors});
  assert.deepEqual(x.errors,[]);
 }finally{await x.context.close();}
}
const failures=[];
async function arm(tag,fn){try{await fn();}catch(e){failures.push({tag,error:String(e.message)});emit(tag+"-ERROR",{error:String(e.message)});}}
try{
 inventory();
 for(const width of [390,1440])for(const direct of [false,true])for(const [name,h] of [["base",baseline],["candidate",candidate]])await arm(name+"-panchang-"+direct+"-"+width,()=>provenance(h,direct,width,name+"-panchang-"+direct+"-"+width));
 for(const [name,h] of [["base",baseline],["candidate",candidate]])await arm(name+"-darshan",()=>darshanControl(h,name+"-darshan"));
 emit("aggregate",{failures,diagnosticOnly:true,releaseQualified:false,originalGatesRemainHeld:true});
 assert.equal(failures.length,0,"Causal evidence incomplete; no publication");
}finally{await browser.close();await Promise.all([candidate,baseline].map(x=>new Promise(r=>x.server.close(r))));}
