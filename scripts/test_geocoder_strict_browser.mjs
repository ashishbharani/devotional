/* Actual strict candidate and signed exact previous worker; no provider delivery. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { createRequire } from "node:module";
const { chromium }=createRequire(import.meta.url)(process.env.HDC_GEOCODER_PLAYWRIGHT||"playwright");
import { testLocationWorkflow } from "./test_location_workflow_browser.mjs";
const sha=b=>createHash("sha256").update(b).digest("hex");
const site=resolve(process.env.HDC_GEOCODER_SITE),replay=resolve(process.env.HDC_CSP_SITE),candidateRaw=await readFile(process.env.HDC_CANDIDATE_INVENTORY),oldRaw=await readFile(process.env.HDC_CSP_INVENTORY);
const candidate=JSON.parse(candidateRaw),old=JSON.parse(oldRaw);
assert.equal(candidate.candidateTree,"c2f6cc5f5e034d66d5a0aea13bd1bde507f76104");assert.equal(candidate.baselineNormalizedSHA,sha(oldRaw));assert.equal(sha(oldRaw),process.env.HDC_CSP_INVENTORY_SHA);
assert.equal(old.commit,"9afdba6c7d36ec2c43959c73030c88342a377c8c");assert.equal(Object.keys(old.files).length,9102);assert.equal(Object.keys(candidate.files).length,9102);
const media=/\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$/i;
const mediaAccept=value=>/(?:^|[\s,;])(?:audio|video)\//i.test(String(value||""));
const mediaDestination=value=>/^(?:audio|video|track|media)$/i.test(String(value||""));
function rejectedMedia(path,accept,destination){let decoded;try{decoded=decodeURIComponent(path);}catch{return true;}return media.test(decoded)||mediaAccept(accept)||mediaDestination(destination);}
for(const [path,accept,dest,expected]of [
 ["/x.MP3","","",true],["/x.aiff","","",true],["/x.mpga","","",true],["/x.ogv","","",true],["/x%2Em4b","","",true],["/x.m3u8","","",true],["/x.mpd","","",true],["/x.ttml","","",true],["/asset","audio/*","",true],["/asset","application/json, video/mp4;q=0.8","",true],["/asset","","media",true],["/asset","","track",true],["/image.webp","image/webp","image",false],["/find","text/html","document",false],["/script.js","*/*","script",false]
])assert.equal(rejectedMedia(path,accept,dest),expected);


const config="assets/panchang/location-search.json",module="assets/panchang/location-controls.mjs",alternate="assets/panchang/location-controls.retry.mjs";
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".xml":"application/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
const counts={served:0,byPhase:{},externalBlocked:0,mediaBlocked:0,invalid:0},errors=[],failures=[],lifecycle=[],prefix="/devotional/";
let phase="candidate",normalizeSitemap=true;
const socketCounts={},socketNames=new Set(["candidate-online","candidate-offline-before","candidate-offline-after","rollback-online","rollback-offline-before","rollback-offline-after"]);
const server=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,"http://127.0.0.1");if(req.method!=="GET"||!u.pathname.startsWith(prefix)){counts.invalid++;return res.writeHead(404).end();}
  if(rejectedMedia(u.pathname,req.headers.accept,req.headers["sec-fetch-dest"])){counts.mediaBlocked++;return res.writeHead(403).end();}
  if(u.pathname===prefix+"__geo_socket_probe"&&!normalizeSitemap){const name=u.searchParams.get("phase");assert(socketNames.has(name)&&u.searchParams.size===1);socketCounts[name]=(socketCounts[name]||0)+1;return res.writeHead(200,{"Cache-Control":"no-store","Content-Type":"text/plain"}).end("synthetic-noncached");}
  const rel=decodeURIComponent(u.pathname.slice(prefix.length)),key=!rel||rel.endsWith("/")?rel+"index.html":rel;
  const chosen=phase==="old"?{dir:replay,manifest:old.files}:{dir:site,manifest:candidate.files};
  const file=resolve(chosen.dir,key);
  if(!file.startsWith(chosen.dir+sep)||!Object.hasOwn(chosen.manifest,key)){counts.invalid++;return res.writeHead(404).end();}
  const actual=await readFile(file);assert.equal(sha(actual),chosen.manifest[key],key);
  let bytes=actual;
  if(key==="sitemap.xml"&&normalizeSitemap){const canonical="https://ashishbharani.github.io/devotional/";bytes=Buffer.from(actual.toString().replaceAll(canonical,base));assert.equal(bytes.toString().replaceAll(base,canonical),actual.toString());}
  counts.served++;const tag=phase+":"+key;counts.byPhase[tag]=(counts.byPhase[tag]||0)+1;
  return res.writeHead(200,{"Content-Type":mime[extname(key)]||"application/octet-stream","Cache-Control":"no-store"}).end(bytes);
 }catch(e){errors.push(e.name);return res.writeHead(500).end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+prefix,origin=new URL(base).origin;
const native=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"}});
assert.equal(native.version(),process.env.HDC_GEOCODER_BROWSER_VERSION||"151.0.7922.34");
async function guardedContext(options){
 const context=await native.newContext(options);
 await context.route("**/*",r=>{const req=r.request(),u=new URL(req.url()),h=req.headers();if(rejectedMedia(u.pathname,h.accept,req.resourceType())||mediaDestination(h["sec-fetch-dest"])){counts.mediaBlocked++;return r.abort();}if(u.protocol==="http:"&&u.origin===origin&&u.pathname.startsWith(prefix))return r.continue();counts.externalBlocked++;return r.abort();});
 return context;
}
const guardedBrowser={async newContext(options){assert.equal(options.serviceWorkers,"block");return guardedContext(options);}};
async function scope(label,fn){try{await fn();console.log("PASS",label);}catch(e){const stack=e.stack?.split("\n").filter(x=>x.includes("test_geocoder_strict_browser.mjs")).map(x=>x.trim().replace(/^.*(?=test_geocoder_strict_browser\.mjs)/,"")).slice(0,6);failures.push({label,error:e.message,stack});console.error("SCOPE_FAILED",label,e.message,stack);}}
async function stable(page,expected,label){
 const end=Date.now()+90000;let last;
 while(Date.now()<end){
  last=await page.evaluate(async()=>{
   const reg=await navigator.serviceWorker.getRegistration(),controller=navigator.serviceWorker.controller;
   const s={installing:reg?.installing?.state||null,waiting:reg?.waiting?.state||null,active:reg?.active?.state||null,controller:controller?.state||null,version:null,names:await caches.keys()};
   if(reg&&!reg.installing&&!reg.waiting&&reg.active===controller&&controller?.state==="activated"){
    s.version=await new Promise(resolve=>{const c=new MessageChannel(),end=v=>{clearTimeout(t);c.port1.close();resolve(v);},t=setTimeout(()=>end(null),200);c.port1.onmessage=e=>end(e.data?.version||null);controller.postMessage({type:"hdc-reader-version"},[c.port2]);});
   }
   return s;
  });
  if(last.version===expected&&last.names.includes("udhc-shell-"+expected)&&last.names.every(n=>!n.startsWith("udhc-")||n==="udhc-shell-"+expected||n==="udhc-runtime-"+expected)){lifecycle.push({label,...last});return last;}
  await new Promise(r=>setTimeout(r,50));
 }
 throw Error(label+" exact active worker not reached: "+JSON.stringify(last));
}
async function shell(page,version,expectedFiles,checkAbsent){
 const result=await page.evaluate(async({base,version,expectedFiles,checkAbsent})=>{
  const names=await caches.keys(),name="udhc-shell-"+version;if(!names.includes(name))throw Error("Exact shell absent");
  const cache=await caches.open(name),digests={};
  for(const path of expectedFiles){const response=await cache.match(base+path);if(!response)throw Error("Exact shell member missing: "+path);digests[path]=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await response.arrayBuffer())),n=>n.toString(16).padStart(2,"0")).join("");}
  if(checkAbsent&&await cache.match(base+"assets/panchang/location-search.json"))throw Error("Old shell unexpectedly has new config");
  return digests;
 },{base,version,expectedFiles,checkAbsent});return result;
}
async function proveSocket(page,name,online){
 const before=socketCounts[name]||0;
 await page.waitForFunction(expected=>navigator.onLine===expected,online,{timeout:10000});
 assert.equal(await page.evaluate(()=>navigator.onLine),online,name+" native online state");
 const result=await page.evaluate(async url=>{try{const response=await fetch(url,{cache:"no-store"});return {status:response.status,text:await response.text()};}catch(e){return {rejected:e.name};}},base+"__geo_socket_probe?phase="+name);
 if(online){assert.deepEqual(result,{status:200,text:"synthetic-noncached"});assert.equal(socketCounts[name],before+1);}
 else{assert.deepEqual(result,{rejected:"TypeError"});assert.equal(socketCounts[name]||0,before,"zero actual socket delivery");}
 lifecycle.push({label:name,nativeOnline:online,socketDelivered:(socketCounts[name]||0)-before,result});
}
async function actualUpgrade(){
 normalizeSitemap=false;phase="old";
 // Do not install any route interception in the true worker context.
 // The dead off-origin proxy and actual server media rejection remain in force.
 // Request events independently count and fail any attempted external/media traffic.
 const context=await native.newContext({serviceWorkers:"allow",viewport:{width:390,height:950},reducedMotion:"reduce"}),control=await context.newPage();
 let provider=0;
 context.on("request",req=>{const u=new URL(req.url()),h=req.headers();if(rejectedMedia(u.pathname,h.accept,req.resourceType())||mediaDestination(h["sec-fetch-dest"]))counts.mediaBlocked++;if(u.protocol==="http:"&&u.origin===origin&&u.pathname.startsWith(prefix))return;counts.externalBlocked++;if(u.hostname==="nominatim.openstreetmap.org")provider++;});
 try{
  await control.goto(base+"reader/");
  await control.evaluate(()=>navigator.serviceWorker.ready);
  await stable(control,candidate.oldVersion,"original exact worker");
  assert.deepEqual(await shell(control,candidate.oldVersion,[module,alternate],true),{[module]:old.files[module],[alternate]:old.files[alternate]});
  // Seed only an unrelated synthetic value; actual location preference set through app below.
  await control.evaluate(()=>localStorage.setItem("qa-location-unrelated","untouched"));
  phase="candidate";
  await control.evaluate(async()=>{(await navigator.serviceWorker.getRegistration()).update().catch(()=>{});});
  await stable(control,candidate.newVersion,"new exact worker");
  assert.deepEqual(await shell(control,candidate.newVersion,[module,alternate,config],false),{[module]:candidate.files[module],[alternate]:candidate.files[alternate],[config]:candidate.files[config]});
  const app=await context.newPage();await app.goto(base+"panchang/?date=2026-10-03");
  const ready=()=>app.waitForFunction(()=>document.querySelector("[data-panchang-view=full] [data-panchang-status]")?.dataset.state==="ready");
  await ready();
  let settings=app.locator("[data-hdc-panchang-settings]");if(await settings.count()&&!(await settings.evaluate(e=>e.open)))await settings.locator(":scope > summary").click();
  const input=app.locator("[data-panchang-location]");await input.fill("London");await input.press("Enter");
  await app.waitForFunction(()=>document.querySelector("[data-panchang-location]")?.value==="London, United Kingdom");
  const saved=await app.evaluate(()=>localStorage.getItem("abp-panchang-settings-v1"));assert.equal(JSON.parse(saved).location.id,"london");
  await proveSocket(app,"candidate-online",true);
  await context.setOffline(true);
  try{
   await proveSocket(app,"candidate-offline-before",false);
   const before=counts.served,response=await app.reload();assert(response?.fromServiceWorker());assert.equal(response.status(),200);await ready();
   await proveSocket(app,"candidate-offline-after",false);
   settings=app.locator("[data-hdc-panchang-settings]");if(await settings.count()&&!(await settings.evaluate(e=>e.open)))await settings.locator(":scope > summary").click();
   const pending=app.waitForResponse(r=>r.url()===base+config);
   await input.fill("Unbundled synthetic location");await input.press("Enter");const conf=await pending;
   assert(conf.fromServiceWorker());assert.equal(sha(await conf.body()),candidate.files[config]);
   await app.locator("[data-location-message]").filter({hasText:"Online lookup is disabled"}).waitFor();
   assert.equal(await app.locator("[data-location-results] button").count(),0);assert.equal(provider,0);
   assert.equal(await app.evaluate(()=>localStorage.getItem("abp-panchang-settings-v1")),saved);
   assert.equal(counts.served,before,"no server delivery during true offline");
  }finally{await context.setOffline(false);await app.close();}
  phase="old";
  await control.evaluate(async()=>{(await navigator.serviceWorker.getRegistration()).update().catch(()=>{});});
  await stable(control,candidate.oldVersion,"exact previous rollback");
  assert.deepEqual(await shell(control,candidate.oldVersion,[module,alternate],true),{[module]:old.files[module],[alternate]:old.files[alternate]});
  await proveSocket(control,"rollback-online",true);
  await context.setOffline(true);
  await proveSocket(control,"rollback-offline-before",false);
  const response=await control.reload();assert(response?.fromServiceWorker());assert.equal(response.status(),200);
  await proveSocket(control,"rollback-offline-after",false);
  await control.getByRole("heading",{name:"Sacred Reader",exact:true}).waitFor();
  assert.equal(await control.evaluate(()=>localStorage.getItem("abp-panchang-settings-v1")),saved);
  assert.equal(await control.evaluate(()=>localStorage.getItem("qa-location-unrelated")),"untouched");
  assert.equal(provider,0);
 }finally{await context.close();}
}
let success=false;
try{
 await scope("all independent actual strict Living location browser scopes",()=>testLocationWorkflow(guardedBrowser,base));
 await scope("actual signed old-to-new-to-old worker with true offline config and saved preference",actualUpgrade);
 assert.deepEqual(errors,[]);assert.equal(counts.mediaBlocked,0,"no media requests");assert.equal(counts.externalBlocked,0,"no unexpected external request");
 assert.deepEqual(failures,[]);success=true;
}finally{
 await mkdir("work",{recursive:true});await writeFile("work/geocoder-strict-qualification.json",JSON.stringify({success,counts:{served:counts.served,externalBlocked:counts.externalBlocked,mediaBlocked:counts.mediaBlocked,invalid:counts.invalid,configOld:counts.byPhase["old:"+config]||0,configNew:counts.byPhase["candidate:"+config]||0},failures,errors,lifecycle,socketCounts,browserVersion:native.version(),candidateInventory:sha(candidateRaw),baselineInventory:sha(oldRaw)},null,2)+"\n");
 console.log("GEOCODER_STRICT",JSON.stringify({success,served:counts.served,externalBlocked:counts.externalBlocked,mediaBlocked:counts.mediaBlocked,invalid:counts.invalid,failures,lifecycle,socketCounts,browserVersion:native.version()}));await native.close();await new Promise(r=>server.close(r));
}
