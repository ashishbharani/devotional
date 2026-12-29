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
const out=resolve("work/phase1-seasonal-pager"),prefix="/devotional/";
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
const candidate={root:resolve("site"),manifest:JSON.parse(readFileSync(process.env.HDC_CANDIDATE_MANIFEST,"utf8"))},baseline={root:resolve(process.env.HDC_SEASON_BASELINE_SITE_DIR),manifest:JSON.parse(readFileSync(process.env.HDC_BASELINE_MANIFEST,"utf8"))};
assert.deepEqual(baseline.manifest.context,{commit:"7106129dca7673f283415a7ee904a3928c4f54ee",run:"52516622847",attempt:"1"});
assert.deepEqual(candidate.manifest.context,{commit:"d8d9d8ed051e286eb912821b5e6677ef48578648",run:"52526549839",attempt:"1"});
async function expectLayer(page,id){
 await page.waitForFunction(id=>document.querySelectorAll(".hdc-season-layer").length===1&&document.querySelector(".hdc-season-layer").dataset.scene===id&&getComputedStyle(document.querySelector(".hdc-season-layer")).pointerEvents==="none"&&document.querySelector(".hdc-season-layer").getAttribute("aria-hidden")==="true",id,{timeout:15000});
}
async function expectNone(page){await page.waitForFunction(()=>document.querySelectorAll(".hdc-season-layer").length===0,undefined,{timeout:10000});}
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
 let workerBrowser=null,ctx=null;const observed={external:0,media:0},socketWitness=[],navEvents=[];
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
  const p=await ctx.newPage(),control=await ctx.newPage();p.on("framenavigated",frame=>{if(frame===p.mainFrame())navEvents.push({url:frame.url(),at:Date.now()});});
  const proveSocket=async(name,online)=>{
   const before=h.counts.socket[name]||0;
   await p.waitForFunction(expected=>navigator.onLine===expected,online,{timeout:10000});
   assert.equal(await p.evaluate(()=>navigator.onLine),online,name+" native online state");
   const result=await p.evaluate(async url=>{try{const response=await fetch(url,{cache:"no-store"});return {status:response.status,text:await response.text()};}catch(e){return {rejected:e.name};}},h.base+"__season_socket_probe?phase="+name);
   if(online){assert.deepEqual(result,{status:200,text:"synthetic-noncached"});assert.equal(h.counts.socket[name],before+1);}else{assert.deepEqual(result,{rejected:"TypeError"});assert.equal(h.counts.socket[name]||0,before,"zero actual socket delivery");}
   socketWitness.push({name,online,delivered:(h.counts.socket[name]||0)-before,result});console.log("WORKER_SOCKET",JSON.stringify(socketWitness.at(-1)));
  };
  const waitExactWorker=async(page,v,timeout,update=false)=>page.evaluate(async({v,timeout,update,base})=>{
   const end=performance.now()+timeout;let registration=null,last=null,updateError=null,updateRequested=false;
   const probe=worker=>new Promise(resolve=>{const channel=new MessageChannel(),timer=setTimeout(()=>done(null),Math.max(0,Math.min(200,end-performance.now())));function done(value){clearTimeout(timer);channel.port1.close();resolve(value)}channel.port1.onmessage=e=>done(e.data?.version??null);try{worker.postMessage({type:"hdc-reader-version"},[channel.port2]);}catch{done(null)}});
   while(performance.now()<end){registration=await navigator.serviceWorker.getRegistration();if(registration&&registration.scope!==base)throw Error("Expected exact scoped registration");if(update&&registration&&!updateRequested){updateRequested=true;registration.update().catch(e=>{updateError=e.name+":"+e.message});}const controller=navigator.serviceWorker.controller;
    if(registration&&!registration.installing&&!registration.waiting&&controller?.state==="activated"&&controller===registration.active&&controller.scriptURL===base+"sw.js"){
     last=await probe(controller);
     if(last===v){const names=await caches.keys();if(names.includes("udhc-shell-"+v)&&!names.some(n=>n.startsWith("udhc-shell-")&&n!=="udhc-shell-"+v))return {version:last,caches:names,scope:registration.scope};}
    }
    await new Promise(r=>setTimeout(r,50));
   }
   throw Error("Expected exact activated worker "+v+" last="+last+" install="+registration?.installing?.state+" waiting="+registration?.waiting?.state+" active="+registration?.active?.state+" updateError="+updateError);
  },{v,timeout,update,base:h.base});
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
  await control.goto(h.base+"reader/");await p.goto(h.base);
  console.log("WORKER_READY_CONTROL",JSON.stringify(await waitExactWorker(control,old,60000)));
  console.log("WORKER_READY_HOME",JSON.stringify(await waitExactWorker(p,old,60000)));
  await verifyLocationCache(old,"baseline");
  const change=async(dir,v)=>{
   const before=await p.evaluate(()=>({origin:performance.timeOrigin,url:location.href})),controlOrigin=await control.evaluate(()=>performance.timeOrigin),navStart=navEvents.length;
   assert.equal(before.url,h.base,"Exact Home route before real migration");
   const expected=p.waitForEvent("framenavigated",{predicate:frame=>frame===p.mainFrame()&&frame.url()===h.base,timeout:90000});
   h.setRoot(dir);
   const [receipt]=await Promise.all([waitExactWorker(control,v,90000,true),expected]);
   await p.waitForLoadState("domcontentloaded");
   await p.waitForFunction(({origin,url})=>performance.timeOrigin!==origin&&location.href===url,{origin:before.origin,url:before.url},{timeout:15000});
   const home=await waitExactWorker(p,v,15000),after=await p.evaluate(()=>({origin:performance.timeOrigin,url:location.href}));
   assert.equal(await control.evaluate(()=>performance.timeOrigin),controlOrigin,"Reader control must remain its actual document while Home auto-reactivates");
   assert.equal(after.url,before.url);assert.notEqual(after.origin,before.origin);assert.deepEqual(navEvents.slice(navStart).map(x=>x.url),[h.base],"Exactly one actual same-URL automatic Home navigation");
   console.log("WORKER_AUTOMATIC_HOME_RELOAD",JSON.stringify({before,after,controlOrigin,controller:receipt,home,events:navEvents.slice(navStart)}));
  };
  await change("site",fresh);await p.locator("#welcome .ghat-home-frame > figure").scrollIntoViewIfNeeded();await expectLayer(p,"welcome");
  const pins={"assets/panchang/hero-season-state.mjs":"72ffd6966a37fa056f9eecbac2839c1ccb19614d746ba852996fcbb99bbc52b6","javascripts/hdc-seasonal-layer.mjs":"1b8fb79a901dd5aee527e49b4be800d123be42e01185d755d21c321a5a6d29be","stylesheets/hdc-seasonal-layer.css":"02f3fb4bb50287f6d6e18f0349e8ad12f12538651d4f2dff8f50f00073957cee"};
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
 }finally{writeFileSync(resolve(out,"worker-stable-receipt.json"),JSON.stringify({engine:workerBrowser?.version()||null,counts:h.counts,observed,socketWitness,navEvents},null,2));if(ctx){await ctx.setOffline(false);await ctx.close();}if(workerBrowser)await workerBrowser.close();if(priorBrowserPath===undefined)delete process.env.PLAYWRIGHT_BROWSERS_PATH;else process.env.PLAYWRIGHT_BROWSERS_PATH=priorBrowserPath;await new Promise(r=>h.server.close(r));}
}

await workerCycle();
