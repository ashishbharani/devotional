import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {readFile,stat} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const engine=process.env.HDC_BROWSER,diagnostic=process.env.HDC_RECITATION_DIAGNOSTIC;assert((engine==="firefox"&&diagnostic==="favicon-pair")||(engine==="webkit"&&["offline-explicit","offline-socket"].includes(diagnostic)));const browserType={chromium,firefox,webkit}[engine];
const COMMIT="a64e93effaa020dd00125a8e97855604bc131fec";const baseBlob="e059ab2ae57c972179065f503b9041e2d0fd77a0",candidateBlob="eca052f4d0e7a2c1672c1cb60c7b81ebddf7990f";
const gitBlob=b=>createHash("sha1").update(Buffer.from("blob "+b.length+"\0")).update(b).digest("hex");
const baseline=resolve(process.env.HDC_CSP_SITE);const invRaw=await readFile(process.env.HDC_CSP_INVENTORY);
assert.equal(createHash("sha256").update(invRaw).digest("hex"),process.env.HDC_CSP_INVENTORY_SHA);const inventory=JSON.parse(invRaw);assert.equal(inventory.commit,COMMIT);assert.equal(Object.keys(inventory.files).length,9101);
const studio="assets/scripture-companion/recitation-studio.html";
const script="javascripts/hdc-recitation-studio-fcaf31edb7d929b6.js";
const scriptSrc="../../"+script;
const sha=x=>createHash("sha256").update(x).digest("hex");
const expectedBook="708c87b1614d94e1bbeccf174cd652aee7d86a824fef4b111e5d30f9d11dc963";
const expectedScript="fcaf31edb7d929b62560a0a43754343125574dd47355c3e67f33dbb5f0ab2ecb";
const idsHash="08da3e3081648c444b2d486e998674f36f9dc936569e0598d2560df142b26db6";
const sri="sha256-/K8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss=";
const original=await readFile(resolve(baseline,studio));assert.equal(original.length,228078);assert.equal(gitBlob(original),baseBlob);assert.equal(sha(original),inventory.files[studio]);
const rawBase=original.toString("utf8");
const oldPolicy="default-src 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'self'; script-src-attr 'none'; style-src 'self' 'sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg='; style-src-elem 'self' 'sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg='; style-src-attr 'none'; font-src 'self'; img-src 'none'; media-src 'none'; manifest-src 'none'; connect-src 'none'; worker-src 'none'; frame-src 'none'";
const strictPolicy=oldPolicy.replace("script-src 'self'","script-src '"+sri+"'");
const oldTag='<meta http-equiv="Content-Security-Policy" content="'+oldPolicy+'">',newTag='<meta http-equiv="Content-Security-Policy" content="'+strictPolicy+'">';
const oldScript='<script src="'+scriptSrc+'"></script>',newScript='<script src="'+scriptSrc+'" integrity="'+sri+'"></script>';
assert.equal(rawBase.split(oldTag).length,2);assert.equal(rawBase.split(oldScript).length,2);
const rawCandidate=rawBase.replace(oldTag,newTag).replace(oldScript,newScript);
assert.equal(rawCandidate.replace(newTag,oldTag).replace(newScript,oldScript),rawBase);
const prospective=Buffer.from(rawCandidate,"utf8");assert.equal(prospective.length,228189);assert.equal(gitBlob(prospective),candidateBlob);
assert(rawCandidate.indexOf(newTag)<rawCandidate.indexOf("<style>"));assert(rawCandidate.indexOf(newTag)<rawCandidate.indexOf("<script"));
assert(!/frame-ancestors|report-uri|report-to|unsafe-inline|unsafe-eval|strict-dynamic/.test(strictPolicy));assert.equal(rawCandidate.match(/<script\b[^>]*>/g).length,3);
const style=rawCandidate.match(/<style>([\s\S]*?)<\/style>/);assert(style);assert.equal("sha256-"+createHash("sha256").update(style[1]).digest("base64"),"sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg=");
const scriptBytes=await readFile(resolve(baseline,script));assert.equal(scriptBytes.length,1907);assert.equal(sha(scriptBytes),expectedScript);assert.equal(inventory.files[script],expectedScript);assert.equal(gitBlob(scriptBytes),"874cea4663389e75fe6123a413988b2b24c3c3c3");assert.equal("sha256-"+createHash("sha256").update(scriptBytes).digest("base64"),sri);
const j=rawCandidate.match(/<script type="application\/json" id="book">([\s\S]*?)<\/script>/);assert(j);assert.equal(sha(j[1]),expectedBook);
const book=JSON.parse(j[1]);const ids=book.chapters.flatMap(c=>c.passages.map(p=>p.id));assert.equal(book.chapters.length,18);assert.equal(ids.length,701);assert.equal(new Set(ids).size,701);assert.equal(sha(ids.join("\n")),idsHash);
const sw=await readFile(resolve(baseline,"sw.js"),"utf8");assert.equal(sha(sw),inventory.files["sw.js"]);
function workerInfo(s){const version=s.match(/const VERSION = "([0-9a-f]{12})";/)?.[1];const shell=JSON.parse(s.match(/const SHELL = (\[[^\n]*\]);/)?.[1]||"null");assert(version&&Array.isArray(shell));return {version,shell};}
const old=workerInfo(sw);assert.equal(old.shell.filter(x=>x===script).length,1);assert.equal(old.shell.includes(studio),false);
let productOverlay=false,serverFailure=false;const served=[];const denied=[];const offScope=[];const failedSockets=[],allHTTP=[];
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".css":"text/css",".xml":"text/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,"http://127.0.0.1");allHTTP.push(u.pathname);if(!u.pathname.startsWith("/devotional/"))return res.writeHead(404).end();
 if(serverFailure){failedSockets.push(u.pathname);req.socket.destroy();return;}
 const p=decodeURIComponent(u.pathname.slice(12));if(/\.(?:mp3|wav|ogg|oga|opus|m4a|aac|flac|mp4|webm|m4v|mov|vtt|srt)$/i.test(p)){denied.push(p);return res.writeHead(403).end();}
 let f=resolve(baseline,p);if(f!==baseline&&!f.startsWith(baseline+sep))return res.writeHead(403).end();
 if((await stat(f)).isDirectory())f=resolve(f,"index.html");
 const input=await readFile(f),relative=f.slice(baseline.length+1).split(sep).join("/");assert.equal(sha(input),inventory.files[relative],relative);const bytes=productOverlay&&relative===studio?prospective:input;served.push({path:relative,sha:sha(bytes),root:productOverlay?"candidate-overlay":"old"});
 return res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream","Cache-Control":"no-store"}).end(bytes);
}catch{return res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+server.address().port+"/devotional/";
const browser=await browserType.launch({...(engine==="chromium"?{args:["--disable-background-networking","--disable-dev-shm-usage"]}:{}),proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"}});const receipt={engine,browser:browser.version(),base:COMMIT,candidateBlob,script:expectedScript,book:expectedBook,ids:idsHash,version:old.version,profiles:[]};
async function safeContext(options={}){const c=await browser.newContext(options);await c.route("**/*",r=>{const url=r.request().url();if(url.startsWith(base))return r.continue();offScope.push(new URL(url).origin);return r.abort();});
 await c.addInitScript(()=>{window.__studioCSP=[];addEventListener("securitypolicyviolation",e=>window.__studioCSP.push({directive:e.effectiveDirective,disposition:e.disposition,blocked:e.blockedURI}));});return c;}
async function assertNoCSP(p){await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.deepEqual(await p.evaluate(()=>window.__studioCSP),[],"valid standalone use must not violate its actual meta policy");}
async function assertMetaEnforcement(){
 const c=await safeContext({viewport:{width:390,height:850},serviceWorkers:"block"}),p=await c.newPage();
 const attempts=[];await c.route("**/*",r=>{const u=r.request().url();if(u.includes("csp-denied")||!u.startsWith(base)){attempts.push(u);return r.abort();}return r.continue();});
 try{
  const response=await p.goto(base+studio,{waitUntil:"load"});assert(response.ok());
  assert(!response.headers()["content-security-policy"],"fixture must exercise actual HTML meta alone, not a second local policy header");
  assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),strictPolicy);
  await checkControls(p);await assertNoCSP(p);
  const start=served.length;
  await p.evaluate(base=>{
   const append=(tag,props)=>{const e=document.createElement(tag);Object.assign(e,props);document.body.append(e);return e;};
   append("script",{textContent:"window.__studioForbiddenInline=true"});
   append("script",{src:"data:text/javascript,window.__studioForbiddenData=true"});
   append("script",{src:base+"csp-denied-script.js"});
   const button=append("button",{id:"studio-csp-fixture"});button.setAttribute("onclick","window.__studioForbiddenAttr=true");button.click();
   const styled=append("span",{id:"studio-style-fixture",textContent:"Probe"});styled.setAttribute("style","color:rgb(255, 0, 0)");
   try{const w=new Worker(base+"csp-denied-worker.js");w.terminate();}catch{}
   fetch(base+"csp-denied-connect.json").catch(()=>{});
   append("video",{src:base+"csp-denied-media.bin",preload:"auto"}).load();
   append("img",{src:base+"csp-denied-image.png"});
   append("iframe",{src:base+"csp-denied-frame.html"});
   const forbidden=append("form",{action:"https://example.invalid/csp-denied-form",method:"get"});forbidden.requestSubmit();
  },base);
  const required=["script-src-elem","script-src-attr","style-src-attr","worker-src","connect-src","media-src","img-src","frame-src","form-action"];
  await p.waitForFunction(required=>required.every(d=>window.__studioCSP.some(e=>e.directive===d&&e.disposition==="enforce")),required,{timeout:15000});
  const events=await p.evaluate(()=>window.__studioCSP);
  assert(required.every(d=>events.some(e=>e.directive===d&&e.disposition==="enforce")),JSON.stringify(events));
  assert(await p.evaluate(()=>!window.__studioForbiddenInline&&!window.__studioForbiddenData&&!window.__studioForbiddenAttr&&getComputedStyle(document.querySelector("#studio-style-fixture")).color!=="rgb(255, 0, 0)"));
  assert.equal(p.url(),base+studio,"blocked native form cannot navigate");
  assert.deepEqual(attempts,[],"forbidden request must be blocked before request interception (no external network)");
  assert(!served.slice(start).some(r=>r.path.includes("csp-denied")),"forbidden source reached server");
  // Same-origin native form remains permitted. This harmless fixture reloads the same static page.
  await Promise.all([p.waitForURL(base+studio+"?csp-allowed=1"),p.evaluate(()=>{
   const f=document.createElement("form");f.action=location.pathname;f.method="get";const i=document.createElement("input");i.name="csp-allowed";i.value="1";f.append(i);document.body.append(f);f.requestSubmit();
  })]);
  await p.locator("#chapter option").first().waitFor({state:"attached"});await expectPassage(p,0,0);await assertNoCSP(p);
  console.log("PASS actual strict standalone meta: permitted source and same-origin form, blocked inline/data/event script, style attribute, worker, connect, media, image, frame and foreign form before network",JSON.stringify({events:events.map(e=>({directive:e.directive,disposition:e.disposition})),required}));
 }finally{await c.close();}
}
const optionRows=select=>select.locator("option").evaluateAll(els=>els.map(e=>({value:e.value,text:e.textContent,selected:e.selected})));
async function expectOptions(p,c,v){
 const chapter=p.locator("#chapter"),verse=p.locator("#verse");
 await chapter.waitFor({state:"visible"});await verse.waitFor({state:"visible"});
 // Native options in a closed select are attached, not visibly rendered.
 await chapter.locator("option").first().waitFor({state:"attached"});await verse.locator("option").first().waitFor({state:"attached"});
 assert.deepEqual(await optionRows(chapter),book.chapters.map((x,i)=>({value:String(i),text:"Chapter "+x.number,selected:i===c})));
 assert.deepEqual(await optionRows(verse),book.chapters[c].passages.map((_,i)=>({value:String(i),text:"Verse "+(i+1),selected:i===v})));
}
const expectPassage=async(p,c,v,focus=false)=>{
 await expectOptions(p,c,v);
 const q=book.chapters[c].passages[v];assert.equal(await p.locator("#chapter").inputValue(),String(c));assert.equal(await p.locator("#verse").inputValue(),String(v));assert.equal(await p.locator("#passage").textContent(),q.label);assert.equal(await p.locator("#text").textContent(),q.text);
 if(focus)assert(await p.locator("#passage").evaluate(e=>document.activeElement===e));
};
async function checkControls(p,touch=false){
 const act=id=>touch?p.locator("#"+id).tap():p.locator("#"+id).click();
 await p.locator("#chapter").waitFor({state:"visible"});await p.locator("#chapter option").first().waitFor({state:"attached"});assert.equal(await p.locator("#chapter option").count(),18);await expectPassage(p,0,0);assert(await p.locator("#prev").isDisabled());assert(!(await p.locator("#next").isDisabled()));
 for(const n of [1,2,3]){if(touch)await act("count");else {await p.locator("#count").focus();await p.keyboard.press("Enter");}assert.match(await p.locator("#progress").textContent(),new RegExp("^"+n+" of 3 recitations"));}
 assert(await p.locator("#count").isDisabled());assert(await p.locator("#reset").evaluate(e=>document.activeElement===e));
 await act("reset");assert.equal(await p.locator("#progress").textContent(),"0 of 3 recitations");assert(await p.locator("#count").evaluate(e=>document.activeElement===e));
 await p.locator("#goal").selectOption("5");await act("count");assert.equal(await p.locator("#progress").textContent(),"1 of 5 recitations");
 await p.locator("#verse").selectOption(String(book.chapters[0].passages.length-1));await expectPassage(p,0,46);assert.equal(await p.locator("#progress").textContent(),"0 of 5 recitations");
 await act("next");await expectPassage(p,1,0,true);await act("prev");await expectPassage(p,0,46,true);
 await p.locator("#chapter").selectOption("17");await p.locator("#verse").selectOption("77");await expectPassage(p,17,77);assert(await p.locator("#next").isDisabled());
 await p.locator("#chapter").selectOption("0");await expectPassage(p,0,0);assert(await p.locator("#prev").isDisabled());
 const size=()=>p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--verse").trim());
 for(let i=0;i<12&&!(await p.locator("#larger").isDisabled());i++)await act("larger");
 assert.equal(await size(),"3.3rem");assert(await p.locator("#larger").isDisabled());
 for(let i=0;i<15&&!(await p.locator("#smaller").isDisabled());i++)await act("smaller");
 assert.equal(await size(),"1.2rem");assert(await p.locator("#smaller").isDisabled());
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.equal(await p.locator("#book").evaluate(e=>e.textContent).then(sha),expectedBook);
}
async function cachedDigest(p,url){return p.evaluate(async url=>{const r=await caches.match(url);if(!r)return null;const b=await r.arrayBuffer();return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");},url);}
async function waitWorker(p,version){const observed=await p.evaluate(async expected=>{
 const registration=await navigator.serviceWorker.getRegistration();if(!registration)throw Error("missing actual registration");
 const deadline=performance.now()+120000;let last=null;
 while(performance.now()<deadline){
  const worker=navigator.serviceWorker.controller;
  if(!registration.installing&&!registration.waiting&&worker?.state==="activated"&&registration.active?.state==="activated"){
   last=await new Promise(resolve=>{const channel=new MessageChannel();const done=v=>{clearTimeout(timer);channel.port1.close();resolve(v);};const timer=setTimeout(()=>done(null),200);channel.port1.onmessage=e=>done(e.data?.version||null);try{worker.postMessage({type:"hdc-reader-version"},[channel.port2]);}catch(_){done(null);}});
   const names=await caches.keys();if(last===expected&&names.includes("udhc-shell-"+expected)&&names.every(n=>!n.startsWith("udhc-")||n==="udhc-shell-"+expected||n==="udhc-runtime-"+expected))return last;
  }
  await new Promise(r=>setTimeout(r,50));
 }
 throw Error("actual controller did not activate expected version; last="+last);
},version);assert.equal(observed,version);}
async function firefoxPair(){
 const rows=[];let sawOld=false,sawNew=false;
 assert(!/<link[^>]*rel=["'](?:[^"']*\s)?icon(?:\s[^"']*)?["']/i.test(rawBase));
 assert(!/<img\b/i.test(rawBase));assert.equal(oldPolicy.match(/img-src '[^']+'/)?.[0],strictPolicy.match(/img-src '[^']+'/)?.[0]);
 const favicon=new URL("/favicon.ico",base).href;
 for(const [width,touch] of [[320,false],[390,true],[1440,false]]){
  const pair=[];
  for(const overlay of [false,true]){
   productOverlay=overlay;const context=await safeContext({viewport:{width,height:900},hasTouch:touch,reducedMotion:"reduce",serviceWorkers:"block"});const p=await context.newPage();const errors=[],start=allHTTP.length,requests=[];
   p.on("pageerror",e=>errors.push(String(e)));p.on("request",r=>requests.push(r.url()));
   try{
    const response=await p.goto(base+studio,{waitUntil:"load"});assert(response.ok());assert(!response.headers()["content-security-policy"]);assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),overlay?strictPolicy:oldPolicy);
    assert.equal(await p.locator('script[src="'+scriptSrc+'"]').getAttribute("integrity"),overlay?sri:null);
    assert.equal(await p.locator('link[rel~="icon"]').count(),0);assert.equal(await p.locator("img").count(),0);
    await checkControls(p,touch);
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const events=await p.evaluate(()=>window.__studioCSP);
    // This comparison classifies only the exact automatic favicon event.
    // It cannot waive another event, request, error or original script negative.
    assert(events.every(e=>e.directive==="img-src"&&e.disposition==="enforce"&&e.blocked===favicon),JSON.stringify({unexpected:events,overlay,width}));
    assert(!allHTTP.slice(start).includes("/favicon.ico"),"automatic favicon never reached loopback HTTP server");
    assert.deepEqual(errors,[]);
    const row={overlay,width,touch,events,actualScriptRan:true,explicitIcon:false,faviconRequestEvent:requests.includes(favicon),networkFavicon:false};rows.push(row);pair.push({events,faviconRequestEvent:requests.includes(favicon)});
    if(overlay)sawNew||=events.length>0;else sawOld||=events.length>0;console.log(JSON.stringify(row));
   }finally{await context.close()}
  }
  assert.deepEqual(pair[1],pair[0],"exact paired CSP event counts and kinds");
 }
 assert(sawOld&&sawNew,"actual expected automatic favicon event must be observed in both old and candidate");
 assert.deepEqual(offScope,[]);return {diagnostic,engine,rows:rows.length,pairedFaviconOnly:true,fullQualification:false};
}
async function webkitOffline(){
 const context=await safeContext({viewport:{width:390,height:850},serviceWorkers:"allow"});const p=await context.newPage();
 const guide=base+"tools/recitation-studio/";let stage="initial";
 const cacheProof=async overlay=>({controller:await p.evaluate(()=>navigator.serviceWorker.controller?.state||null),html:await cachedDigest(p,base+studio),script:await cachedDigest(p,base+script),online:await p.evaluate(()=>navigator.onLine),overlay});
 async function onlineVisit(overlay){
  productOverlay=overlay;stage=overlay?"candidate online":"old online";
  await p.goto(base+studio,{waitUntil:"load"});await expectPassage(p,0,0);
  assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),overlay?strictPolicy:oldPolicy);
  assert.equal(await cachedDigest(p,base+studio),sha(overlay?rawCandidate:rawBase));
  assert.equal(await cachedDigest(p,base+script),expectedScript);await waitWorker(p,old.version);
 }
 async function offlineOpen(overlay){
  // Independent direct navigation from a distinct online guide document,
  // not a retry of the previously failed baseline reload.
  await p.goto(guide,{waitUntil:"load"});await waitWorker(p,old.version);
  const before=await cacheProof(overlay),delivered=served.length,failStart=failedSockets.length;
  assert.equal(before.controller,"activated");assert.equal(before.html,sha(overlay?rawCandidate:rawBase));assert.equal(before.script,expectedScript);
  stage=(overlay?"candidate ":"old ")+diagnostic;
  if(diagnostic==="offline-explicit")await context.setOffline(true);else serverFailure=true;
  try{
   const response=await p.goto(base+studio,{waitUntil:"load"});assert(response?.ok());
   assert.equal(served.length,delivered,"no successful loopback responses while unavailable");
   const after=await cacheProof(overlay);assert.equal(after.controller,"activated");assert.equal(after.html,before.html);assert.equal(after.script,before.script);
   if(diagnostic==="offline-explicit")assert.equal(after.online,false,"browser offline signal");
   else assert(failedSockets.slice(failStart).includes(new URL(base+studio).pathname),"actual server connection dropped for studio");
   assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),overlay?strictPolicy:oldPolicy);
   assert.equal(await p.locator('script[src="'+scriptSrc+'"]').getAttribute("integrity"),overlay?sri:null);
   await checkControls(p);await assertNoCSP(p);
   console.log(JSON.stringify({stage,method:diagnostic,overlay,before,after,successfulResponses:served.length-delivered,failedSockets:failedSockets.slice(failStart),fromServiceWorker:response.fromServiceWorker()}));
  }catch(error){
   console.log(JSON.stringify({stage,method:diagnostic,overlay,before,successfulResponses:served.length-delivered,failedSockets:failedSockets.slice(failStart),error:String(error.message).slice(0,300),fullQualification:false}));throw error;
  }finally{if(diagnostic==="offline-explicit")await context.setOffline(false);else serverFailure=false}
 }
 try{
  productOverlay=false;await p.goto(guide,{waitUntil:"load"});await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload({waitUntil:"load"});await waitWorker(p,old.version);
  await onlineVisit(false);await offlineOpen(false);
  // Candidate opens only after old control passes the same independent method.
  await onlineVisit(true);await offlineOpen(true);
  assert.deepEqual(offScope,[]);return {diagnostic,engine,oldAndCandidate:true,fullQualification:false,priorOfflineReloadFailure:"unresolved; not rerun",scope:diagnostic==="offline-socket"?"network-unreachable not OS/browser offline":"explicit browser offline navigation not reload"};
 }finally{await context.close()}
}
try{
 const result=diagnostic==="favicon-pair"?await firefoxPair():await webkitOffline();
 assert.deepEqual(denied,[]);console.log(JSON.stringify({diagnosticOnly:true,browser:browser.version(),base:COMMIT,candidateBlob,...result}));
}finally{await browser.close();await new Promise(r=>server.close(r));}
