#!/usr/bin/env node
/* No-build immutable artifact CSP replay. Guest/synthetic only, no real network. */
import assert from "node:assert/strict";
import {readFile,realpath,stat} from "node:fs/promises";
import {resolve,sep,extname} from "node:path";
import {createHash} from "node:crypto";
import {chromium} from "playwright";
const ORIGIN="https://ashishbharani.github.io",PREFIX="/devotional/",BASE=ORIGIN+PREFIX;
const COMMIT="2eb3c025d63d39ab3bf4f72df19aa5035702f50d",REVIEW="5880d8cd3f84e8d917b52c323f4c730070cfbbbfc78aa470f53e998d6920a4a8";
const MEDIA=/\.(?:mp3|wav|ogg|oga|opus|m4a|aac|flac|mp4|webm|m4v|mov|vtt|srt)$/i;
const SHA=b=>createHash("sha256").update(b).digest("hex"),B64=b=>createHash("sha256").update(b).digest("base64");
const root=await realpath(process.env.HDC_CSP_SITE),inventoryBytes=await readFile(process.env.HDC_CSP_INVENTORY);
assert.match(process.env.HDC_CSP_INVENTORY_SHA,/^[0-9a-f]{64}$/);assert.equal(SHA(inventoryBytes),process.env.HDC_CSP_INVENTORY_SHA);
const inventory=JSON.parse(inventoryBytes);assert.equal(inventory.commit,COMMIT);assert.equal(Object.keys(inventory.files).length,9104);
const manifestBytes=await readFile(process.env.HDC_CSP_REVIEWED);assert.equal(SHA(manifestBytes),REVIEW);
const reviewed=JSON.parse(manifestBytes);assert.equal(reviewed.reviewed.length,14);
const literalBody='\n    window.addEventListener("popstate", function (event) { window.abpFindHistory?.(event); }, true);\n  ';
assert.equal(B64(literalBody),reviewed.sharedMaterialStatic[0]);
const runMode=process.env.HDC_CSP_MODE||"union-report";assert(["union-report","union-enforce","path-enforce","path-guest","wasm-synthetic","firebase-mock"].includes(runMode));
const mode=runMode==="union-report"?"report":"enforce",project=runMode==="path-enforce"||runMode==="path-guest",wasm=runMode==="wasm-synthetic";
const remaining=process.env.HDC_CSP_REMAINING_ONLY==="1";if(remaining)assert(["union-report","union-enforce","path-guest"].includes(runMode),"remaining guest scope only");
const headerKey=mode==="report"?"Content-Security-Policy-Report-Only":"Content-Security-Policy";
const firebaseURLs=["firebase-app.js","firebase-auth.js","firebase-firestore.js"].map(x=>"https://www.gstatic.com/firebasejs/12.19.0/"+x);
const policy=["base-uri 'self'","object-src 'none'","form-action 'self'","script-src "+[project?BASE:"'self'",...reviewed.reviewed.map(x=>"'sha256-"+x.hash+"'"),...(wasm?["'wasm-unsafe-eval'"]:[]),...(runMode==="firebase-mock"?firebaseURLs:[])].join(" "),"script-src-attr 'none'"].join("; ");
const mime={".html":"text/html",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".xml":"application/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
function local(url){const u=new URL(url),p=decodeURIComponent(u.pathname);return u.origin===ORIGIN&&p.startsWith(PREFIX)&&!p.includes("\\")&&!p.includes("\0")&&!p.split("/").some(x=>x==="."||x==="..")}
async function bytes(name){assert(Object.hasOwn(inventory.files,name)&&!MEDIA.test(name));const p=await realpath(resolve(root,name));assert(p.startsWith(root+sep)&&(await stat(p)).isFile());const b=await readFile(p);assert.equal(SHA(b),inventory.files[name],name);return b}
const SYN=PREFIX+"__hdc_csp_probe__/",ESCAPE="/__hdc_csp_other_project__/escape.js";
const init=synthetic=>{
 window.__cspEvents=[];if(synthetic){window.__cspHistoryWitness=0;window.abpFindHistory=()=>window.__cspHistoryWitness++}
 document.addEventListener("securitypolicyviolation",e=>{let b=e.blockedURI||"";if(b.startsWith("https://ashishbharani.github.io/"))b=new URL(b).pathname;else if(b.startsWith("https://"))b="off-origin";else if(b.startsWith("data:"))b="data";else if(b.startsWith("blob:"))b="blob";const witness={directive:e.effectiveDirective,disposition:e.disposition,blocked:b};window.__cspEvents.push(witness);console.debug("__HDC_CSP_EVENT__"+JSON.stringify(witness))});
};
const probeSource=()=>{
 window.__probe={external:true,evalBlocked:false,functionBlocked:false,done:false};
 try{eval("window.__evalEscaped=true")}catch{window.__probe.evalBlocked=true}
 try{new Function("window.__functionEscaped=true")()}catch{window.__probe.functionBlocked=true}
 const worker=new Promise(resolve=>{try{const w=new Worker("./worker.js");w.onmessage=e=>{resolve(e.data);w.terminate()};w.onerror=()=>resolve("blocked-or-failed")}catch{resolve("blocked-or-failed")}});
 const wasm=WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0])).then(()=> "compiled",()=> "blocked");
 const attempts=[];
 for(const src of ["data:text/javascript,window.__dataEscaped%3Dtrue",URL.createObjectURL(new Blob(["window.__blobEscaped=true"],{type:"text/javascript"})),"/__hdc_csp_other_project__/escape.js?direct=1","https://invalid.example/never.js","./redirect.js"]){
  attempts.push(new Promise(resolve=>{const s=document.createElement("script");s.src=src;s.onload=()=>resolve("loaded");s.onerror=()=>resolve("blocked-or-failed");document.head.append(s)}))}
 Promise.all([worker,wasm,...attempts]).then(([worker,wasm,...scripts])=>Object.assign(window.__probe,{worker,wasm,scripts,done:true}));
};
const probeJS="("+probeSource.toString()+")()";
const probeHtml='<!doctype html><meta charset="utf-8"><script>'+literalBody+'</script><script>'+literalBody+'\nwindow.__modifiedEscaped=true;</script><button id="event" onclick="window.__eventEscaped=true">event</button><a id="javascript" href="javascript:window.__javascriptEscaped=true;void 0">javascript</a><script src="./probe.js"></script>';
const mocks={
 "firebase-app.js":"export const initializeApp=()=>({synthetic:true});",
 "firebase-auth.js":"export const getAuth=()=>({currentUser:null});export const browserLocalPersistence={};export const setPersistence=async()=>{};export const onAuthStateChanged=(auth,cb)=>queueMicrotask(()=>cb(null));export class GoogleAuthProvider{setCustomParameters(){}};export const signInWithPopup=async()=>{window.__firebaseMockPopup=true;throw Object.assign(Error('synthetic cancel'),{code:'auth/popup-closed-by-user'})};export const signOut=async()=>{};",
 "firebase-firestore.js":"export const getFirestore=()=>({synthetic:true});"
};
let browser;
async function context({synthetic=false,firebase=false,width=390,js=true}={}){
 const c=await browser.newContext({viewport:{width,height:width===1440?900:844},reducedMotion:"reduce",serviceWorkers:"block",javaScriptEnabled:js});
 if(js)await c.addInitScript(init,synthetic);
 const req=[],events=[],docs=[],errors=[],routeErrors=[];
 c.on("request",q=>{const u=new URL(q.url());req.push({origin:u.origin===ORIGIN?"project":u.hostname==="www.gstatic.com"?"firebase":"off-origin",path:u.origin===ORIGIN||u.hostname==="www.gstatic.com"?u.pathname:"",type:q.resourceType(),redirect:Boolean(q.redirectedFrom())})});
 await c.route("**/*",async r=>{
  try{
   const q=r.request(),u=new URL(q.url()),p=decodeURIComponent(u.pathname);
   if(q.resourceType()==="media"||MEDIA.test(p))return r.abort();
   if(firebase&&firebaseURLs.includes(u.href))return r.fulfill({status:200,contentType:"text/javascript",headers:{"Access-Control-Allow-Origin":ORIGIN},body:mocks[p.split("/").at(-1)]});
   if(synthetic&&u.origin===ORIGIN){
    if(p===SYN+"index.html")return r.fulfill({status:200,contentType:"text/html",headers:{[headerKey]:policy},body:probeHtml});
    if(p===SYN+"probe.js")return r.fulfill({status:200,contentType:"text/javascript",body:probeJS});
    if(p===SYN+"worker.js")return r.fulfill({status:200,contentType:"text/javascript",body:"postMessage('ok')"});
    if(p===SYN+"redirect.js")return r.fulfill({status:302,headers:{Location:ORIGIN+ESCAPE+"?redirect=1"}});
    if(p===ESCAPE)return r.fulfill({status:200,contentType:"text/javascript",body:"window."+(u.search==="?redirect=1"?"__redirectEscaped":"__directEscaped")+"=true"});
   }
   if(!local(q.url()))return r.abort();
   let name=p.slice(PREFIX.length);if(!name||name.endsWith("/"))name+="index.html";
   if(!Object.hasOwn(inventory.files,name))return r.fulfill({status:404,body:"unavailable in immutable replay"});
   const raw=await bytes(name),h={"Cache-Control":"no-store"};
   if(name.endsWith(".html")&&!["assets/scripture-companion/recitation-studio.html","full-site-tools.html"].includes(name))h[headerKey]=policy;
   return r.fulfill({status:200,contentType:mime[extname(name)]||"application/octet-stream",headers:h,body:raw});
  }catch(e){routeErrors.push(String(e.message).slice(0,200));try{return r.abort()}catch{}}
 });
 const p=await c.newPage();
 p.on("console",msg=>{const t=msg.text();if(t.startsWith("__HDC_CSP_EVENT__"))events.push(JSON.parse(t.slice("__HDC_CSP_EVENT__".length)))});
 p.on("pageerror",e=>errors.push(String(e.message).slice(0,120)));
 p.on("response",r=>{if(r.request().isNavigationRequest()&&r.request().frame()===p.mainFrame())docs.push({path:new URL(r.url()).pathname,header:r.headers()[headerKey.toLowerCase()]||null})});
 return {c,p,req,events,docs,errors,routeErrors};
}
function checked(x,label,allowFirebase=false){
 assert.deepEqual(x.routeErrors,[],label+" exact route errors");assert.deepEqual(x.errors,[],label+" page errors");
 assert.deepEqual(x.events,[],label+" actual CSP violations");
 assert(!x.req.some(q=>q.origin==="off-origin"||(!allowFirebase&&q.origin==="firebase")),label+" guest attempted external request");
}
async function synthetic(){
 const x=await context({synthetic:true}),{p}=x;
 try{
  const r=await p.goto(ORIGIN+SYN+"index.html");assert.equal(r.headers()[headerKey.toLowerCase()],policy);
  await p.evaluate(()=>dispatchEvent(new PopStateEvent("popstate")));await p.locator("#event").click();await p.locator("#javascript").click();await p.waitForFunction(()=>window.__probe?.done===true);
  if(mode==="enforce")await p.waitForFunction(()=>window.__cspEvents.some(e=>e.disposition==="enforce"&&e.blocked==="inline")&&window.__cspEvents.some(e=>e.disposition==="enforce"&&e.blocked==="eval"));
  else await p.waitForFunction(()=>window.__cspEvents.some(e=>e.disposition==="report"));
  const state=await p.evaluate(()=>({history:window.__cspHistoryWitness,probe:window.__probe,escaped:Object.fromEntries(["modified","event","javascript","eval","function","data","blob","direct","redirect"].map(k=>[k,!!window["__"+k+"Escaped"]]))}));
  console.log(JSON.stringify({kind:"synthetic",runMode,state,events:x.events,requests:x.req}));
  assert(state.probe.external&&state.probe.worker==="ok"&&state.history>0);
  if(mode==="enforce"){
   assert.equal(state.history,1);for(const k of ["modified","event","javascript","eval","function","data","blob"])assert(!state.escaped[k],k+" escaped");
   assert(state.probe.evalBlocked&&state.probe.functionBlocked);assert.equal(state.probe.wasm,wasm?"compiled":"blocked");
   if(project){
    assert(!state.escaped.direct,"direct off-project script escaped");assert(x.events.some(e=>e.disposition==="enforce"&&e.blocked===ESCAPE),"direct path CSP violation missing");
    assert(!state.escaped.redirect&&!x.req.some(q=>q.path===ESCAPE&&q.redirect),"same-host redirect reached off-project script");
   }
  }else assert(state.escaped.modified,"report-only wrongly enforced harmless mutation");
  assert.deepEqual(x.routeErrors,[]);assert.deepEqual(x.errors,[]);
 }finally{await x.c.close()}
}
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
  const r=await p.goto(BASE+route,{waitUntil:"load"});assert(r.ok());assert.equal(r.headers()[headerKey.toLowerCase()],policy);
  await p.locator(marker).first().waitFor({state:"visible",timeout:60000});
  if(season)await p.waitForFunction(()=>performance.getEntriesByType("resource").some(e=>e.name.endsWith("/javascripts/hdc-seasonal-layer.mjs")));
  if(compute)await p.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready",null,{timeout:60000});
  if(pager){
    const top=p.locator(".abp-pager__top").last(),w=await nativePagerTarget(p,top);
    await top.scrollIntoViewIfNeeded();assert(await p.evaluate(()=>scrollY>1),"Top precondition: scrolled page");
    await top.click();await p.waitForFunction(()=>scrollY<=1&&document.activeElement===document.querySelector(".md-content h1"));
    assert.equal(p.url(),w.old,"JS Top preserves exact route/hash");assert.equal(await p.evaluate(()=>performance.timeOrigin),w.documentTime,"JS Top same document");
   }
  checked(x,route);console.log(JSON.stringify({kind:"guest",route,width,seasonModule:season,compute,pager,documents:x.docs,violations:x.events.length,requests:x.req.length}));
 }finally{await x.c.close()}
}
const id=p=>p.evaluate(()=>({origin:performance.timeOrigin,marker:window.__hdcCspMarker||null}));
async function nav(){
 const x=await context(),{p}=x;
 try{
  let r=await p.goto(BASE+"find/");assert.equal(r.headers()[headerKey.toLowerCase()],policy);await p.locator("#abp-q").waitFor();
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
  checked(x,"navigation");assert(x.docs.length>=5&&x.docs.every(d=>d.header===policy));
  console.log(JSON.stringify({kind:"navigation",sameDocumentContextual:true,libraryGatewayNewDoc:true,panchangGatewayNewDoc:true,documents:x.docs,violations:x.events}));
 }finally{await x.c.close()}
}
async function standalone(){
 const x=await context(),{p}=x;
 try{
  const r=await p.goto(BASE+"assets/scripture-companion/recitation-studio.html");assert(r.ok());assert.equal(r.headers()[headerKey.toLowerCase()],undefined);
  assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),reviewed.families.recitation.csp);
  await p.locator("#chapter option").first().waitFor({state:"attached"});assert.equal(await p.locator("#chapter option").count(),18);
  const first=await p.locator("#passage").textContent();await p.locator("#next").click();assert.notEqual(await p.locator("#passage").textContent(),first);
  await p.locator("#count").click();assert.match(await p.locator("#progress").textContent(),/^1 of /);
  checked(x,"standalone");console.log(JSON.stringify({kind:"standalone",strictMeta:true,localControls:true,violations:0}));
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
  checked(x,"native no-JS");console.log(JSON.stringify({kind:"native-no-JS",pager:true,legacyRedirect:true}));
 }finally{await x.c.close()}
}
async function firebaseMock(){
 const x=await context({firebase:true}),{c,p}=x;
 try{
  await c.addInitScript(()=>{try{localStorage.setItem("udhc-last-favourite-scope","synthetic-prior-scope")}catch{}});
  await p.goto(BASE+"favourites/");await p.locator("[data-account-panel-sign-in]").waitFor({state:"visible"});
  await p.waitForFunction(()=>!document.querySelector("[data-account-panel-sign-in]").disabled);
  await p.locator("[data-account-panel-sign-in]").click();await p.waitForFunction(()=>window.__firebaseMockPopup===true);
  for(const u of firebaseURLs)assert(x.req.some(q=>q.origin==="firebase"&&q.path===new URL(u).pathname),"missing synthetic SDK module");
  checked(x,"mocked prior scope/click",true);
  console.log(JSON.stringify({kind:"firebase-mock",syntheticOnly:true,exactSDKModuleURLs:firebaseURLs,realLogin:false}));
 }finally{await x.c.close()}
}
try{
 browser=await chromium.launch({args:["--disable-background-networking","--disable-dev-shm-usage"],proxy:{server:"http://127.0.0.1:1"}});
 if(runMode==="firebase-mock")await firebaseMock();
 else{
  if(!remaining&&runMode!=="path-guest")await synthetic();if(runMode!=="wasm-synthetic"){
   if(!remaining)await nav();
   for(const [route,marker,opts] of [
    ["#welcome","#welcome",{season:true}],["#darshan","#darshan",{season:true}],["find/","#abp-q",{season:true}],["library/","#hdc-library-query",{season:true}],
    ["reader/","[data-reader-edition]",{season:true}],["panchang/",".hdc-panchang-glance",{season:true,compute:true}],["tools/",".dhc-chamber-art",{season:true}],
    ["tools/indian-ephemeris/",".eph-table--instant",{}],["categories/01-deities-sub-deities-and-divine-forms/","[data-deity-browser=category]",{pager:true}],
    ["reader/bhagavad-gita/chapter-2/",".md-content h1",{pager:true}],["tools/art-gallery/durga/","figure.dhc-art-view",{}],["legal/privacy/",".md-content h1",{}]
   ].slice(remaining?8:0))await direct(route,marker,opts);
   await direct("find/","#abp-q",{width:1440,season:true});await direct("library/","#hdc-library-query",{width:320,season:true});await standalone();await nativeNoJS();
  }
 }
}finally{await browser?.close()}
console.log(JSON.stringify({candidateOnly:true,commit:COMMIT,mode:runMode,remainingRepresentativeOnly:remaining,priorPathRedirectGate:"FAILED; no request-isolation claim",passed:true,notReleaseQualification:true}));
