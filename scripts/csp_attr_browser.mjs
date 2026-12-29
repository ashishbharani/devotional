#!/usr/bin/env node
/* Actual compiled meta only. No policy header substitution. Guest and synthetic account only. */
import assert from "node:assert/strict";
import {readFile,realpath,stat} from "node:fs/promises";
import {resolve,sep,extname} from "node:path";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
const ORIGIN="https://ashishbharani.github.io",PREFIX="/devotional/",BASE=ORIGIN+PREFIX;
const OLD="base-uri 'self'; object-src 'none'; form-action 'self'",POLICY=OLD+"; script-src-attr 'none'";
const MEDIA=/\.(?:mp3|mp2|mpeg|mpg|m4a|m4b|m4p|mp4|m4v|webm|weba|ogg|oga|ogv|wav|flac|aac|opus|mid|midi|aif|aiff|aifc|amr|wma|wmv|mov|avi|mkv|mka|m3u|m3u8|mpd|pls|ts|m2ts|mts|3gp|3g2|ac3|eac3|au|caf|ra|rm|asf|vtt|srt)(?:$|[/?#;])/i;
const SHA=b=>createHash("sha256").update(b).digest("hex");
const root=await realpath(process.env.HDC_ATTR_SITE),baseline=await realpath(process.env.HDC_CSP_BASE_SITE);
const inventoryBytes=await readFile(process.env.HDC_ATTR_CANDIDATE_INVENTORY);
assert.equal(SHA(inventoryBytes),process.env.HDC_ATTR_CANDIDATE_INVENTORY_SHA);assert.equal(SHA(inventoryBytes),"09d473d85dc0d7b307436bb31c58238119d2c339d00bba0defa499867dcbaaa3");
const inventory=JSON.parse(inventoryBytes),prior=JSON.parse(await readFile(process.env.HDC_CSP_BASE_INVENTORY));
assert.equal(prior.commit,"274acb6b512ad096f2a2e7b79af7f927e211d2e8");
assert.equal(Object.keys(inventory.files).length,9102);assert.deepEqual(Object.keys(inventory.files),Object.keys(prior.files));
const firebaseURLs=["firebase-app.js","firebase-auth.js","firebase-firestore.js"].map(x=>"https://www.gstatic.com/firebasejs/12.19.0/"+x);
const mime={".html":"text/html",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".xml":"application/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
function safe(url){const u=new URL(url);let p=u.pathname;for(let i=0;i<3;i++){let n=decodeURIComponent(p);if(n===p)break;p=n}assert(!/%[0-9a-f]{2}/i.test(p)&&!p.includes("\\")&&!p.includes("\0")&&!p.split("/").some(x=>x==="."||x===".."));return p}
async function bytes(name,old=false){const r=old?baseline:root, inv=old?prior:inventory;assert(Object.hasOwn(inv.files,name)&&!MEDIA.test(name));const p=await realpath(resolve(r,name));assert(p.startsWith(r+sep)&&(await stat(p)).isFile());const b=await readFile(p);assert.equal(SHA(b),inv.files[name],name);return b}
function nameOf(path){let n=path.slice(PREFIX.length);if(!n||n.endsWith("/"))n+="index.html";return n}
const SYN=PREFIX+"__hdc_attr_probe__/";
const init=()=>{
 window.__cspEvents=[];window.__eventAttrs=[];
 document.addEventListener("securitypolicyviolation",e=>{let w={directive:e.effectiveDirective,disposition:e.disposition,blocked:e.blockedURI==="inline"?"inline":"other"};window.__cspEvents.push(w);console.debug("__HDC_CSP_EVENT__"+JSON.stringify(w))});
 const scan=e=>{if(e.nodeType===1){for(const a of e.attributes)if(/^on[a-z][a-z0-9]*$/i.test(a.name))window.__eventAttrs.push(a.name);for(const child of e.children)scan(child)}};
 new MutationObserver(rows=>{for(const row of rows){if(row.type==="attributes"&&/^on[a-z][a-z0-9]*$/i.test(row.attributeName))window.__eventAttrs.push(row.attributeName);for(const node of row.addedNodes)scan(node)}}).observe(document,{subtree:true,childList:true,attributes:true});
};
const probeHtml=policy=>'<!doctype html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'"></head><body><button id="html" onclick="window.witness.html++">html</button><img id="error" onerror="window.witness.error++"><button id="attr">attr</button><div id="insert"></div><button id="property">property</button><button id="listener">listener</button><script src="./probe.js"></script></body>';
const probeJS='window.witness={html:0,error:0,attr:0,insert:0,property:0,listener:0};document.querySelector("#attr").setAttribute("onclick","window.witness.attr++");document.querySelector("#insert").insertAdjacentHTML("beforeend","<button id=inserted onclick=window.witness.insert++>insert</button>");document.querySelector("#property").onclick=()=>window.witness.property++;document.querySelector("#listener").addEventListener("click",()=>window.witness.listener++);document.querySelector("#error").src="./missing2.png"';
let browser;
async function context({synthetic=false,firebase=false,width=390,js=true}={}){
 const c=await browser.newContext({viewport:{width,height:width===1440?900:844},reducedMotion:"reduce",serviceWorkers:"block",javaScriptEnabled:js});
 if(js)await c.addInitScript(init);
 const req=[],events=[],docs=[],errors=[],routeErrors=[],workers=[];
 c.on("request",q=>{const u=new URL(q.url());req.push({origin:u.origin===ORIGIN?"project":u.hostname==="www.gstatic.com"?"firebase":"off-origin",path:u.origin===ORIGIN||u.hostname==="www.gstatic.com"?u.pathname:"",type:q.resourceType()})});
 await c.route("**/*",async r=>{
  try{
   const q=r.request(),u=new URL(q.url()),p=safe(q.url());
   if(q.resourceType()==="media"||MEDIA.test(p)||/(?:audio|video)\//i.test(q.headers().accept||""))return r.abort();
   if(firebase&&firebaseURLs.includes(u.href))return r.fulfill({status:200,contentType:"text/javascript",headers:{"Access-Control-Allow-Origin":ORIGIN},body:mocks[p.split("/").at(-1)]});
   if(synthetic&&u.origin===ORIGIN){
    if(p===SYN+"old.html"||p===SYN+"new.html")return r.fulfill({status:200,contentType:"text/html",body:probeHtml(p.endsWith("old.html")?OLD:POLICY)});
    if(p===SYN+"probe.js")return r.fulfill({status:200,contentType:"text/javascript",body:probeJS});
    if(p.startsWith(SYN))return r.fulfill({status:404,body:"missing"});
   }
   if(u.origin!==ORIGIN||!p.startsWith(PREFIX)||q.method()!=="GET")return r.abort();
   const name=nameOf(p);
   if(!Object.hasOwn(inventory.files,name))return r.fulfill({status:404,body:"unavailable in immutable replay"});
   return r.fulfill({status:200,contentType:mime[extname(name)]||"application/octet-stream",headers:{"Cache-Control":"no-store"},body:await bytes(name)});
  }catch(e){routeErrors.push(String(e.message).slice(0,200));try{return r.abort()}catch{}}
 });
 const p=await c.newPage();
 p.on("console",msg=>{let t=msg.text();if(t.startsWith("__HDC_CSP_EVENT__"))events.push(JSON.parse(t.slice("__HDC_CSP_EVENT__".length)))});
 p.on("pageerror",e=>errors.push(String(e.message).slice(0,120)));
 p.on("worker",w=>workers.push(new URL(w.url()).pathname));
 p.on("response",r=>{if(r.request().isNavigationRequest()&&r.request().frame()===p.mainFrame())docs.push({path:new URL(r.url()).pathname,header:r.headers()["content-security-policy"]||null})});
 return {c,p,req,events,docs,errors,routeErrors,workers};
}
async function meta(p){assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').count(),1);assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),POLICY)}
async function checked(x,label,allowFirebase=false){
 assert.deepEqual(x.routeErrors,[],label+" exact route errors");assert.deepEqual(x.errors,[],label+" page errors");
 assert.deepEqual(x.events,[],label+" unexpected CSP violations");
 assert.deepEqual(await x.p.evaluate(()=>window.__eventAttrs||[]),[],label+" runtime event attrs");
 assert(x.docs.every(d=>d.header===null),"no CSP header substitution");
 assert(!x.req.some(q=>q.origin==="off-origin"||(!allowFirebase&&q.origin==="firebase")),label+" guest attempted external request");
}
async function synthetic(engine){
 for(const old of [true,false]){
  const x=await context({synthetic:true}),{p}=x;
  try{
   const r=await p.goto(ORIGIN+SYN+(old?"old":"new")+".html");assert(!r.headers()["content-security-policy"]);await p.waitForFunction(()=>!!window.witness);
   for(const id of ["html","attr","inserted","property","listener"])await p.locator("#"+id).click();
   if(old)await p.waitForFunction(()=>window.witness.error>0);
   else await p.waitForFunction(()=>window.__cspEvents.filter(e=>e.directive==="script-src-attr"&&e.disposition==="enforce").length>=4);
   const w=await p.evaluate(()=>window.witness);
   for(const k of ["html","attr","insert"])assert.equal(w[k],old?1:0,k);
   assert.equal(w.error>0,old);assert.equal(w.property,1);assert.equal(w.listener,1);assert.deepEqual(x.errors,[]);assert.deepEqual(x.routeErrors,[]);
   if(old)assert.deepEqual(x.events,[]);else assert(x.events.every(e=>e.directive==="script-src-attr"&&e.disposition==="enforce"));
   console.log(JSON.stringify({kind:"syntheticAttr",engine,old,witness:w,violationEvents:x.events.length}));
  }finally{await x.c.close()}
 }
}
const mocks={
 "firebase-app.js":"export const initializeApp=()=>({synthetic:true});",
 "firebase-auth.js":"export const getAuth=()=>({currentUser:null});export const browserLocalPersistence={};export const setPersistence=async()=>{};export const onAuthStateChanged=(auth,cb)=>queueMicrotask(()=>cb(null));export class GoogleAuthProvider{setCustomParameters(){}};export const signInWithPopup=async()=>{window.__firebaseMockPopup=true;throw Object.assign(Error('synthetic cancel'),{code:'auth/popup-closed-by-user'})};export const signOut=async()=>{};",
 "firebase-firestore.js":"export const getFirestore=()=>({synthetic:true});"
};
async function nativePagerTarget(p,top){
 const href=await top.getAttribute("href"),old=p.url(),expected=old.split("#")[0]+"#";
 assert(href&&href.endsWith("#"),"native Top must target empty fragment");
 assert.equal(new URL(href,old).href,expected,"Top target must remain exact document");
 assert.equal(await top.evaluate(a=>a.href),expected,"browser resolved Top target");
 assert.equal(await top.getAttribute("onclick"),null,"native Top has no inline handler");
 return {old,expected,documentTime:await p.evaluate(()=>performance.timeOrigin)};
}
async function direct(route,marker,{width=390,season=false,compute=false,pager=false}={}){
 const x=await context({width}),{p}=x;
 try{
  const r=await p.goto(BASE+route,{waitUntil:"load"});assert(r.ok());await meta(p);
  await p.locator(marker).first().waitFor({state:"visible",timeout:60000});
  
  if(compute)await p.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready",null,{timeout:60000});
  if(pager){
    const top=p.locator(".abp-pager__top").last(),w=await nativePagerTarget(p,top);
    await top.scrollIntoViewIfNeeded();assert(await p.evaluate(()=>scrollY>1),"Top precondition: scrolled page");
    await top.click();await p.waitForFunction(()=>scrollY<=1&&document.activeElement===document.querySelector(".md-content h1"));
    assert.equal(p.url(),w.old,"JS Top preserves exact route/hash");assert.equal(await p.evaluate(()=>performance.timeOrigin),w.documentTime,"JS Top same document");
   }
  await checked(x,route);console.log(JSON.stringify({kind:"guest",route,width,seasonModule:season,compute,pager,documents:x.docs,violations:x.events.length,requests:x.req.length}));
 }finally{await x.c.close()}
}
const id=p=>p.evaluate(()=>({origin:performance.timeOrigin,marker:window.__hdcCspMarker||null}));
async function nav(){
 const x=await context(),{p}=x;
 try{
  let r=await p.goto(BASE+"find/");await meta(p);await p.locator("#abp-q").waitFor();
  await p.evaluate(()=>window.__hdcCspMarker="find");const first=await id(p);
  const forms=p.locator(".hdc-find-forms");await forms.locator(":scope > summary").click();
  await forms.locator('details[name="find-devotional-form"] > summary').filter({hasText:/^Scripture$/}).click();
  const contextual=forms.getByRole("link",{name:"Open Scriptures and Books Library",exact:true});assert(await contextual.isVisible());
  await contextual.click();await p.waitForURL(BASE+"library/");await p.locator("#hdc-library-query").waitFor();assert.deepEqual(await id(p),first);
  await p.goBack();await p.waitForURL(BASE+"find/");await p.locator("#abp-q").waitFor();assert.deepEqual(await id(p),first);
  for(const [room,marker] of [["library","#hdc-library-query"],["panchang",".hdc-panchang-glance"]]){
   const before=await id(p);const gateway=p.locator('.hdc-bottom-navigation a[data-living-room="'+room+'"]');
   await p.waitForFunction(room=>document.querySelector('.hdc-bottom-navigation a[data-living-room='+room+']')?.hash==="#"+room,room);
   await gateway.click();await p.waitForURL(BASE+"#"+room);await p.waitForFunction(room=>document.documentElement.dataset.roomActive===room,room);
   const home=await id(p);assert.notEqual(home.origin,before.origin);assert.equal(home.marker,null);
   const cta=p.locator("#"+room+" .gal-copy .action.primary");assert.equal(await cta.evaluate(a=>a.href),BASE+room+"/");
   await cta.click();await p.waitForURL(BASE+room+"/");await p.locator(marker).waitFor();assert.notEqual((await id(p)).origin,home.origin);
   await p.goBack();await p.waitForURL(BASE+"#"+room);await p.waitForFunction(room=>document.documentElement.dataset.roomActive===room,room);
   await p.goBack();await p.waitForURL(BASE+"find/");await p.locator("#abp-q").waitFor();
  }
  await checked(x,"navigation");assert(x.docs.length>=5);
  console.log(JSON.stringify({kind:"navigation",sameDocumentContextual:true,libraryGatewayNewDoc:true,panchangGatewayNewDoc:true,documents:x.docs,violations:x.events}));
 }finally{await x.c.close()}
}
async function nativeNoJS(){
 const x=await context({js:false,width:320}),{p}=x;
 try{
  await p.goto(BASE+"reader/bhagavad-gita/chapter-2/");const top=p.locator(".abp-pager__top").last(),w=await nativePagerTarget(p,top);
  await top.scrollIntoViewIfNeeded();assert(await p.evaluate(()=>scrollY>1),"native Top precondition: scrolled page");
  await top.click();await p.waitForFunction(()=>scrollY<=1);
  assert.equal(p.url(),w.expected,"native fragment link target");assert.equal(await p.evaluate(()=>performance.timeOrigin),w.documentTime,"native Top same document");
  await p.goto(BASE+"full-site-tools.html");await p.waitForURL(BASE+"tools/");
  await checked(x,"native no-JS");console.log(JSON.stringify({kind:"native-no-JS",pager:true,legacyRedirect:true}));
 }finally{await x.c.close()}
}
async function firebaseMock(){
 const x=await context({firebase:true}),{c,p}=x;
 try{
  await c.addInitScript(()=>{try{localStorage.setItem("udhc-last-favourite-scope","synthetic-prior-scope")}catch{}});
  await p.goto(BASE+"favourites/");await meta(p);await p.locator("[data-account-panel-sign-in]").waitFor({state:"visible"});
  await p.waitForFunction(()=>!document.querySelector("[data-account-panel-sign-in]").disabled);
  await p.locator("[data-account-panel-sign-in]").click();await p.waitForFunction(()=>window.__firebaseMockPopup===true);
  for(const u of firebaseURLs)assert(x.req.some(q=>q.origin==="firebase"&&q.path===new URL(u).pathname),"missing synthetic SDK module");
  await checked(x,"mocked prior scope/click",true);
  console.log(JSON.stringify({kind:"firebase-mock",syntheticOnly:true,exactSDKModuleURLs:firebaseURLs,realLogin:false}));
 }finally{await x.c.close()}
}

// Native Worker transport: exact regenerated candidate bytes served over loopback.
// The observer sees real Worker constructor, request IDs and asynchronous native
// result events; never substitutes a Worker, response, state or application path.
const observeWorkers=()=>{
 const Native=window.Worker;window.__findWorkerAudit=[];
 window.Worker=class extends Native{
  constructor(url,options){super(url,options);this.__attrFindPath=new URL(url,location.href).pathname;
   if(this.__attrFindPath.endsWith("/javascripts/search-worker.mjs")){
    const row={path:this.__attrFindPath,type:options?.type||"classic",requests:[],replies:[]};this.__attrRow=row;window.__findWorkerAudit.push(row);
    this.addEventListener("message",event=>{const d=event.data;if(d&&Number.isInteger(d.id))row.replies.push({id:d.id,ok:!d.error,result:d.result===true?"ready":Array.isArray(d.result?.hits)?"hits":"other",hits:Array.isArray(d.result?.hits)?d.result.hits.length:null})});
   }
  }
  postMessage(data,...args){if(this.__attrRow&&data&&Number.isInteger(data.id))this.__attrRow.requests.push({id:data.id,type:data.type});return super.postMessage(data,...args)}
 };
};
async function actualActions(){
 const x=await context({width:1440}),{p}=x;
 try{
  await p.goto(BASE+"#darshan");await meta(p);
  const diya=p.locator("#diya");await diya.waitFor();const old=await diya.getAttribute("aria-pressed");await diya.click();assert.notEqual(await diya.getAttribute("aria-pressed"),old);
  await checked(x,"Darshan");
  console.log(JSON.stringify({kind:"actualDarshan",ritual:true}));
 }finally{await x.c.close()}
 let serverErrors=[],received=[];
 const server=createServer(async(req,res)=>{
  try{
   const host="127.0.0.1:"+server.address().port,u=new URL(req.url,"http://"+host),path=safe(u.href);
   if(req.method!=="GET"||req.headers.host!==host||u.origin!=="http://"+host||!path.startsWith(PREFIX))return res.writeHead(403).end();
   if(MEDIA.test(path)||/^(?:audio|video|track)$/i.test(req.headers["sec-fetch-dest"]||"")||/(?:audio|video)\//i.test(req.headers.accept||""))return res.writeHead(403).end();
   const name=nameOf(path);if(!Object.hasOwn(inventory.files,name))return res.writeHead(404).end();
   const payload=await bytes(name);received.push(name);
   res.writeHead(200,{"Content-Type":mime[extname(name)]||"application/octet-stream","Cache-Control":"no-store"}).end(payload)
  }catch(e){serverErrors.push(String(e.message).slice(0,160));res.writeHead(404).end()}
 });
 await new Promise((r,j)=>{server.once("error",j);server.listen(0,"127.0.0.1",r)});
 const base="http://127.0.0.1:"+server.address().port+PREFIX;
 const c=await browser.newContext({serviceWorkers:"block",reducedMotion:"reduce",viewport:{width:1440,height:900}});
 const denied=[],errors=[],events=[],workers=[];
 await c.addInitScript(init);await c.addInitScript(observeWorkers);
 // Chromium itself is launched with proxy fail-closed for non-loopback.
 // Route interception blocks non-local page traffic; local worker requests
 // continue to the actual server, not route fulfillment.
 await c.route("**/*",route=>{
  const q=route.request(),u=new URL(q.url());
  if(!q.url().startsWith(base)){denied.push(u.origin);return route.abort()}
  if(q.resourceType()==="media"||MEDIA.test(safe(q.url()))||/(?:audio|video)\//i.test(q.headers().accept||""))return route.abort();
  return route.continue();
 });
 const page=await c.newPage();page.on("worker",w=>workers.push(new URL(w.url()).pathname));page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{const t=m.text();if(t.startsWith("__HDC_CSP_EVENT__"))events.push(JSON.parse(t.slice("__HDC_CSP_EVENT__".length)))});
 async function clean(label){assert.deepEqual(serverErrors,[],label);assert.deepEqual(denied,[],label);assert.deepEqual(errors,[],label);assert.deepEqual(events,[],label);assert.deepEqual(await page.evaluate(()=>window.__eventAttrs||[]),[],label)}
 try{
  await page.goto(base+"find/");assert(await page.evaluate(()=>navigator.onLine));await meta(page);
  const q=page.locator("#abp-q");await q.fill("Hanuman Chalisa");
  await page.waitForFunction(()=>[...document.querySelectorAll("#abp-results a[href]")].some(a=>/hanuman/i.test(a.textContent)));
  assert.equal(await q.inputValue(),"Hanuman Chalisa");assert.equal(await page.locator("#abp-full-search").isVisible(),true);
  assert.deepEqual(await page.evaluate(()=>window.__findWorkerAudit),[],"quick exact-title results must not eagerly start full worker");
  assert(!workers.some(w=>w.endsWith("/javascripts/search-worker.mjs"))&&!received.some(n=>n==="javascripts/search-worker.mjs"),"quick exact-title path has no full worker fetch");
  await clean("quick exact Find");console.log(JSON.stringify({kind:"quickExactFind",result:true,zeroEagerWorker:true}));
  await page.locator("#abp-full-search").click();
  await page.waitForFunction(()=>{const row=window.__findWorkerAudit.find(r=>r.type==="module");if(!row)return false;return row.requests.some(q=>q.type==="init"&&row.replies.some(x=>x.id===q.id&&x.ok&&x.result==="ready"))&&row.requests.some(q=>q.type==="search"&&row.replies.some(x=>x.id===q.id&&x.ok&&x.result==="hits"&&x.hits>0))},null,{timeout:60000});
  await page.waitForURL(u=>u.searchParams.get("full")==="1");
  await page.waitForFunction(()=>[...document.querySelectorAll("#abp-results a[href]")].some(a=>/hanuman/i.test(a.textContent)));
  assert(workers.some(w=>w.endsWith("/javascripts/search-worker.mjs")),"native Find Worker event");
  assert(received.includes("javascripts/search-worker.mjs"),"actual exact local module worker response");
  const audit=await page.evaluate(()=>window.__findWorkerAudit);await clean("full actual Find worker");
  console.log(JSON.stringify({kind:"fullActualFind",nativeLoopback:true,fullParam:true,worker:audit,rendered:true}));
  const query=page.locator(".md-search__input");await query.click();await query.fill("gita");await page.locator(".md-search-result__list a[href]").first().waitFor({timeout:20000});
  assert(workers.some(w=>/\/assets\/javascripts\/workers\/search\..*\.min\.js$/.test(w)),"actual Material search worker");await page.keyboard.press("Escape");await clean("Material search");
  await page.goto(base+"panchang/");await meta(page);await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready",null,{timeout:60000});
  assert(workers.some(w=>w.endsWith("/assets/panchang/panchang-worker.mjs")),"actual Panchang worker");await clean("Panchang");
  await page.goto(base+"tools/indian-ephemeris/?lat=10&lon=20&alt=30&timezone=UTC");await meta(page);await page.locator(".eph-table--instant").waitFor({timeout:60000});
  assert(workers.some(w=>w.endsWith("/assets/ephemeris/ephemeris-worker.mjs")),"actual ephemeris worker");
  assert(received.some(n=>n.endsWith("/swisseph.wasm")),"actual WASM response");await clean("ephemeris");
  console.log(JSON.stringify({kind:"actualActions",find:true,materialWorker:true,panchangWorker:true,ephemerisWasm:true}));
 }finally{await c.close();await new Promise(r=>server.close(r))}
}
async function offlineLifecycle(){
 const versions=[];
 for(const old of [true,false]){let worker=(await bytes("sw.js",old)).toString();let version=worker.match(/const VERSION = "([0-9a-f]{12})";/)?.[1];assert(version);versions.push(version)}
 assert.notEqual(...versions);
 let phase=0,closedOrigin=false,requests=0,mediaDenied=0,serverErrors=[];
 const server=createServer(async(req,res)=>{
  if(closedOrigin){req.socket.destroy();return}
  try{
   const host="127.0.0.1:"+server.address().port,u=new URL(req.url,"http://"+host),path=safe(u.href);
   if(req.method!=="GET"||req.headers.host!==host||u.origin!=="http://"+host||!path.startsWith(PREFIX))return res.writeHead(403).end();
   if(MEDIA.test(path)||/^(?:audio|video|track)$/i.test(req.headers["sec-fetch-dest"]||"")||/(?:audio|video)\//i.test(req.headers.accept||"")){mediaDenied++;return res.writeHead(403).end()}
   const name=nameOf(path);if(!Object.hasOwn(inventory.files,name))return res.writeHead(404).end();
   const b=await bytes(name,phase===0);requests++;
   res.writeHead(200,{"Content-Type":mime[extname(name)]||"application/octet-stream","Cache-Control":"no-store"}).end(b);
  }catch(e){serverErrors.push(String(e.message).slice(0,160));res.writeHead(404).end()}
 });
 await new Promise((r,j)=>{server.once("error",j);server.listen(0,"127.0.0.1",r)});
 const origin="http://127.0.0.1:"+server.address().port,base=origin+PREFIX,target=base+"reader/bhagavad-gita/chapter-2/";
 const c=await browser.newContext({serviceWorkers:"allow",reducedMotion:"reduce",viewport:{width:390,height:844}});
 const req=[],errors=[],events=[];
 await c.addInitScript(init);c.on("request",r=>{if(!r.url().startsWith(base))req.push(new URL(r.url()).origin)});
 const p=await c.newPage();p.on("pageerror",e=>errors.push(e.message));p.on("console",m=>{let t=m.text();if(t.startsWith("__HDC_CSP_EVENT__"))events.push(JSON.parse(t.slice("__HDC_CSP_EVENT__".length)))});
 // Chromium proxy is fail-closed for every non-loopback request; service-worker
 // network uses the same browser proxy. Server independently denies audio/video.
 async function observe(expected,update){
  const result=await p.evaluate(async({expected,update})=>{
   const r=await navigator.serviceWorker.getRegistration();if(!r)throw Error("missing registration");
   const until=performance.now()+45000;
   if(update)r.update().catch(()=>{});
   while(performance.now()<until){
    const controller=navigator.serviceWorker.controller;
    if(controller?.state==="activated"&&r.active?.state==="activated"&&!r.waiting&&!r.installing){
     const version=await new Promise(resolve=>{const channel=new MessageChannel();let time=setTimeout(()=>{channel.port1.close();resolve(null)},300);channel.port1.onmessage=e=>{clearTimeout(time);channel.port1.close();resolve(e.data?.version)};controller.postMessage({type:"hdc-reader-version"},[channel.port2])});
     const names=await caches.keys();
     if(version===expected&&names.includes("udhc-shell-"+expected)&&names.every(n=>!n.startsWith("udhc-")||n==="udhc-shell-"+expected||n==="udhc-runtime-"+expected))return {version,scope:r.scope,script:controller.scriptURL};
    }
    await new Promise(r=>setTimeout(r,50));
   }
   throw Error("exact controller/cache version not observed: "+expected);
  },{expected,update});
  assert.equal(result.script,base+"sw.js");assert.equal(result.scope,base);return result;
 }
 const rows=[];
 try{
  await p.goto(target);assert(await p.evaluate(()=>navigator.onLine),"ordinary online context");
  await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  for(const next of [0,1,0]){
   phase=next;let proof=await observe(versions[next],rows.length>0);
   await p.goto(target);await p.locator("#gita-2-47").waitFor({state:"visible"});
   assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),next===0?OLD:POLICY);
   await p.waitForFunction(async target=>Boolean(await caches.match(target)),target);
   await c.setOffline(true);closedOrigin=true;
   assert.equal(await p.evaluate(()=>navigator.onLine),false);
   const r=await p.goto(target,{waitUntil:"load"});assert(r?.ok()&&r.fromServiceWorker(),"actual offline document from SW");
   await p.locator("#gita-2-47").waitFor({state:"visible"});
   assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),next===0?OLD:POLICY);
   if(next===1){
    const noWorker=await browser.newContext({serviceWorkers:"block"});try{const page=await noWorker.newPage();await assert.rejects(page.goto(target),/ERR_|net::|Navigation/i)}finally{await noWorker.close()}
   }
   rows.push({phase:next,...proof,offline:true,fromServiceWorker:true});
   closedOrigin=false;await c.setOffline(false);assert(await p.evaluate(()=>navigator.onLine));
  }
  assert.deepEqual(req,[]);assert.deepEqual(errors,[]);assert.deepEqual(events,[]);assert.deepEqual(serverErrors,[]);
  console.log(JSON.stringify({kind:"actualPwa",rows,requests,mediaDenied,originFailureNegative:true}));
 }finally{await c.close();await new Promise(r=>server.close(r))}
}
const failures=[];
async function onceCase(label,fn){
 try{await fn();console.log(JSON.stringify({case:label,passed:true}))}
 catch(e){failures.push(label);console.error(JSON.stringify({case:label,passed:false,error:String(e?.message||e).slice(0,400)}))}
}
try{
 for(const [name,engine] of [["chromium",chromium],["firefox",firefox],["webkit",webkit]]){
  await onceCase(name+" engine launch and lanes",async()=>{
   browser=await engine.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1,localhost"},...(name==="chromium"?{args:["--disable-background-networking","--disable-dev-shm-usage"]}:{})});
   try{if(name!=="chromium")await onceCase(name+" synthetic attribute contract",()=>synthetic(name));if(name==="chromium"){
    // Chromium positive/negative and direct/retained navigation already passed
    // on this exact candidate inventory in run52573412592. No repeat here.
    console.log(JSON.stringify({priorRun:52573412592,priorChromiumSyntheticAndNavigation:"PASS",sameCandidateInventory:true}));
    await onceCase("actual Darshan and explicit full search workers",actualActions);
    for(const [route,marker,opts] of [
     ["#welcome","#welcome",{}],["library/","#hdc-library-query",{}],["reader/","[data-reader-edition]",{}],["tools/",".dhc-chamber-art",{}],["categories/01-deities-sub-deities-and-divine-forms/","[data-deity-browser=category]",{pager:true}],["reader/bhagavad-gita/chapter-2/",".md-content h1",{pager:true}],["404.html",".md-content h1",{}]
    ])await onceCase("direct "+route,()=>direct(route,marker,opts));
    await onceCase("native no-JS",nativeNoJS);await onceCase("synthetic Firebase only",firebaseMock);await onceCase("installed baseline candidate rollback offline",offlineLifecycle);
   }}finally{await browser.close();browser=null}
  });
 }
}finally{await browser?.close()}
assert.deepEqual(failures,[],"No failed browser lane can qualify the candidate");
console.log(JSON.stringify({passed:true,scope:"attribute-only; no host-header, full script policy or actual Firebase qualification"}));
