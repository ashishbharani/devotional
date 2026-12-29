/* Synthetic same-origin SW reload diagnostic only. No product, media, provider, or native-flag override. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_GEOCODER_PLAYWRIGHT||"playwright");
const version=process.env.HDC_GEOCODER_BROWSER_VERSION||"151.0.7922.34";
assert(["151.0.7922.34","161.0.8219.4"].includes(version));
const sha=s=>createHash("sha256").update(s).digest("hex");
const html='<!doctype html><meta charset="utf-8"><title>Synthetic SW reload</title><script>window.trace=[{type:"first-script",state:navigator.onLine,timeOrigin:performance.timeOrigin,t:performance.now()}];for(const type of ["online","offline"])addEventListener(type,e=>window.trace.push({type,state:navigator.onLine,trusted:e.isTrusted,t:performance.now()}));</script><h1>Synthetic SW reload</h1>';
const state={single:"old",upgrade:"old"},sockets={},deliveries=[],unexpected=[];
const worker=(arm,v)=>`const VERSION=${JSON.stringify(v)},CACHE=${JSON.stringify("qa-"+arm+"-"+v)},prefix=${JSON.stringify("qa-"+arm+"-")},scope=new URL(self.registration.scope);
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(["control","app"].map(p=>new Request(new URL(p,scope),{cache:"reload"})));await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{await Promise.all((await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim()})()));
self.addEventListener("message",e=>{if(e.data?.type==="version"&&e.ports?.[0])e.ports[0].postMessage(VERSION)});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method==="GET"&&u.origin===scope.origin&&["control","app"].some(p=>u.pathname===new URL(p,scope).pathname)&&e.request.mode==="navigate")e.respondWith((async()=>{try{return await fetch(e.request)}catch{return await(await caches.open(CACHE)).match(e.request)||Response.error()}})())});
`;
const phaseNames=new Set(["online","offline-before","offline-after","restored"]);
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1");
 if(req.method!=="GET"){unexpected.push("method");return res.writeHead(405).end();}
 if(u.pathname==="/favicon.ico"&&!u.search){deliveries.push({arm:null,path:"favicon",phase:null});return res.writeHead(404).end();}
 const match=u.pathname.match(/^\/qa\/(single|upgrade)\/(control|app|sw\.js|socket)$/);
 if(!match){unexpected.push("path");return res.writeHead(404).end();}
 const [,arm,path]=match;deliveries.push({arm,path,phase:u.searchParams.get("phase")});
 if(path==="socket"){
  const phase=u.searchParams.get("phase");
  if(u.searchParams.size!==1||!phaseNames.has(phase)){unexpected.push("query");return res.writeHead(400).end();}
  const key=arm+":"+phase;sockets[key]=(sockets[key]||0)+1;
  return res.writeHead(200,{"Content-Type":"text/plain","Cache-Control":"no-store"}).end("synthetic-socket");
 }
 if(u.search){unexpected.push("query");return res.writeHead(400).end();}
 if(path==="sw.js")return res.writeHead(200,{"Content-Type":"text/javascript","Cache-Control":"no-store"}).end(worker(arm,state[arm]));
 return res.writeHead(200,{"Content-Type":"text/html","Cache-Control":"no-store"}).end(html);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"}});
assert.equal(browser.version(),version);
const receipts=[];
async function nativeState(page,expected,ms){
 const deadline=Date.now()+ms;let actual;
 do{actual=await page.evaluate(()=>navigator.onLine);if(actual===expected)return actual;await new Promise(r=>setTimeout(r,50));}while(Date.now()<deadline);
 return actual;
}
async function snapshot(page){return page.evaluate(()=>({state:navigator.onLine,timeOrigin:performance.timeOrigin,events:window.trace,scope:navigator.serviceWorker.controller?.scriptURL?.split("/").slice(-2).join("/")||null}));}
async function cachedDigest(page,arm,version){
 return page.evaluate(async({arm,version})=>{const name="qa-"+arm+"-"+version;if(!(await caches.keys()).includes(name))throw Error("Missing exact synthetic cache");const response=await(await caches.open(name)).match(location.href);if(!response)throw Error("Missing exact cached document");return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await response.arrayBuffer())),x=>x.toString(16).padStart(2,"0")).join("");},{arm,version});
}
async function socket(page,arm,phase){
 const key=arm+":"+phase,before=sockets[key]||0;
 const result=await page.evaluate(async url=>{const signal=AbortSignal.timeout(5000);try{const r=await fetch(url,{cache:"no-store",signal});return {status:r.status,text:await r.text()};}catch(e){return {rejected:e.name};}},origin+"/qa/"+arm+"/socket?phase="+phase);
 return {result,delivery:(sockets[key]||0)-before};
}
const online=s=>s.delivery===1&&s.result.status===200&&s.result.text==="synthetic-socket";
const denied=s=>s.delivery===0&&s.result.rejected==="TypeError";
async function active(page,arm,expected){
 const deadline=Date.now()+30000;
 while(Date.now()<deadline){
  const observed=await page.evaluate(async({arm,expected})=>{
   const r=await navigator.serviceWorker.getRegistration(),c=navigator.serviceWorker.controller;
   if(!r||r.installing||r.waiting||r.active!==c||c?.state!=="activated")return null;
   const v=await new Promise(resolve=>{const channel=new MessageChannel(),done=v=>{clearTimeout(t);channel.port1.close();resolve(v);},t=setTimeout(()=>done(null),250);channel.port1.onmessage=e=>done(e.data);c.postMessage({type:"version"},[channel.port2]);});
   return v===expected&&(await caches.keys()).includes("qa-"+arm+"-"+expected)?v:null;
  },{arm,expected});
  if(observed===expected)return observed;
  await new Promise(r=>setTimeout(r,50));
 }
 throw Error("Exact synthetic worker not controlling: "+expected);
}
async function armRun(arm){
 const ctx=await browser.newContext({serviceWorkers:"allow",viewport:{width:390,height:950},reducedMotion:"reduce"});
 const record={arm,versions:[],errors:[]};receipts.push(record);
 ctx.on("request",req=>{const u=new URL(req.url());if(u.origin!==origin||req.resourceType()==="media")record.errors.push("unexpected-network-or-media");});
 try{
  const base=origin+"/qa/"+arm+"/",control=await ctx.newPage();
  await control.goto(base+"control");
  await control.evaluate(async scope=>{await navigator.serviceWorker.register(scope+"sw.js",{scope});await navigator.serviceWorker.ready;},base);
  record.versions.push(await active(control,arm,"old"));
  let app=control;
  if(arm==="upgrade"){
   state[arm]="new";
   await control.evaluate(async()=>{await(await navigator.serviceWorker.getRegistration()).update();});
   record.versions.push(await active(control,arm,"new"));
   app=await ctx.newPage();await app.goto(base+"app");
   await active(app,arm,"new");
  }else{
   const r=await app.reload();assert(r?.fromServiceWorker());assert.equal(r.status(),200);assert.equal(sha(await r.body()),sha(html));
  }
  record.cachedBodySHA=await cachedDigest(app,arm,state[arm]);
  record.online=await snapshot(app);record.onlineSocket=await socket(app,arm,"online");
  await ctx.setOffline(true);
  record.beforeFlag=await nativeState(app,false,5000);record.before=await snapshot(app);
  record.beforeSocket=await socket(app,arm,"offline-before");
  const count=deliveries.length;
  const response=await app.reload();
  record.reload={status:response?.status(),fromServiceWorker:response?.fromServiceWorker(),bodySHA:response?sha(await response.body()):null,serverDeliveries:deliveries.length-count};
  record.afterImmediate=await snapshot(app);
  // Measure the actual independent network probe even if native state is wrong.
  record.afterSocket=await socket(app,arm,"offline-after");
  record.afterFlag=await nativeState(app,false,10000);record.after=await snapshot(app);
  record.afterCachedBodySHA=await cachedDigest(app,arm,state[arm]);
  await ctx.setOffline(false);
  record.restoredFlag=await nativeState(app,true,5000);record.restoredSocket=await socket(app,arm,"restored");
  record.transportOK=online(record.onlineSocket)&&denied(record.beforeSocket)&&denied(record.afterSocket)&&online(record.restoredSocket)&&record.reload.status===200&&record.reload.fromServiceWorker===true&&record.reload.bodySHA===sha(html)&&record.cachedBodySHA===sha(html)&&record.afterCachedBodySHA===sha(html)&&record.reload.serverDeliveries===0&&record.after.timeOrigin!==record.before.timeOrigin;
  record.nativeOK=record.online.state===true&&record.beforeFlag===false&&record.afterFlag===false&&record.restoredFlag===true;
  record.classification=record.transportOK&&record.nativeOK?"native-and-network-pass":record.transportOK&&record.beforeFlag===false&&record.afterFlag===true?"native-reload-mismatch-with-actual-offline-network":"inconclusive-or-transport-failure";
 }catch(e){record.errors.push(String(e.message).slice(0,300));record.classification="inconclusive-or-transport-failure";}
 finally{await ctx.close();}
}
try{
 await armRun("single");await armRun("upgrade");
 console.log("SYNTHETIC_SW_OFFLINE_RELOAD",JSON.stringify({browser:version,documentSHA:sha(html),receipts,sockets,unexpected}));
 assert.deepEqual(unexpected,[]);
 assert(receipts.every(r=>r.errors.length===0),"Synthetic diagnostic errors; no qualification claim");
 assert(receipts.every(r=>r.transportOK&&r.nativeOK),"Native/transport diagnostic did not pass; classify exact measured results only");
}finally{await browser.close();await new Promise(r=>server.close(r));}
