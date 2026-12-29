import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {readFile,stat} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium,firefox,webkit} from "playwright";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
assert.equal(require("playwright/package.json").version,"1.64.0");assert.equal(require("playwright-core/package.json").version,"1.64.0");
const engine=process.env.HDC_BROWSER;assert(["chromium","firefox","webkit"].includes(engine));const browserType={chromium,firefox,webkit}[engine];
const COMMIT="4f4433659efa75ef853c48337513352d9791fb20";const baseBlob="e059ab2ae57c972179065f503b9041e2d0fd77a0",candidateBlob="eca052f4d0e7a2c1672c1cb60c7b81ebddf7990f";
const gitBlob=b=>createHash("sha1").update(Buffer.from("blob "+b.length+"\0")).update(b).digest("hex");
const baseline=resolve(process.env.HDC_CSP_SITE);const invRaw=await readFile(process.env.HDC_CSP_INVENTORY);
assert.equal(createHash("sha256").update(invRaw).digest("hex"),process.env.HDC_CSP_INVENTORY_SHA);const inventory=JSON.parse(invRaw);assert.equal(inventory.commit,COMMIT);assert.equal(Object.keys(inventory.files).length,9102);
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
let productOverlay=false,phase="initial";const served=[];const denied=[];const offScope=[];
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".css":"text/css",".xml":"text/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,"http://127.0.0.1");if(!u.pathname.startsWith("/devotional/"))return res.writeHead(404).end();
 const p=decodeURIComponent(u.pathname.slice(12));if(/\.(?:mp3|wav|ogg|oga|opus|m4a|aac|flac|mp4|webm|m4v|mov|vtt|srt)$/i.test(p)){denied.push(p);return res.writeHead(403).end();}
 let f=resolve(baseline,p);if(f!==baseline&&!f.startsWith(baseline+sep))return res.writeHead(403).end();
 if((await stat(f)).isDirectory())f=resolve(f,"index.html");
 const input=await readFile(f),relative=f.slice(baseline.length+1).split(sep).join("/");assert.equal(sha(input),inventory.files[relative],relative);const bytes=productOverlay&&relative===studio?prospective:input;served.push({path:relative,sha:sha(bytes),root:productOverlay?"candidate-overlay":"old"});
 return res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream","Cache-Control":"no-store"}).end(bytes);
}catch{return res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+server.address().port+"/devotional/";
const browser=await browserType.launch({...(engine==="chromium"?{args:["--disable-background-networking","--disable-dev-shm-usage"]}:{}),proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"}});assert.equal(engine,"webkit");assert.equal(browser.version(),"27.2");const receipt={engine,browser:browser.version(),base:COMMIT,candidateBlob,script:expectedScript,book:expectedBook,ids:idsHash,version:old.version,profiles:[]};
async function safeContext(options={}){const c=await browser.newContext(options);await c.route("**/*",r=>{const url=r.request().url();if(url.startsWith(base))return r.continue();const u=new URL(url);offScope.push({phase,overlay:productOverlay,origin:u.origin,path:u.pathname,method:r.request().method(),resource:r.request().resourceType(),navigation:r.request().isNavigationRequest()});return r.abort();});
 await c.addInitScript(()=>{
  window.__studioCSP=[];window.__studioTimeline=[];
  const stamp=()=>({at:performance.now(),timeOrigin:performance.timeOrigin});
  const describe=t=>({tag:t?.tagName||null,id:t?.id||null,style:t?.getAttribute?.("style")??null});
  for(const event of ["click","input","change","keydown","focusin"])document.addEventListener(event,e=>window.__studioTimeline.push({kind:"native",event,...stamp(),target:describe(e.target),trusted:e.isTrusted,key:e.key??null}),true);
  new MutationObserver(records=>{for(const m of records)window.__studioTimeline.push({kind:"style",...stamp(),target:describe(m.target),oldValue:m.oldValue});}).observe(document,{subtree:true,attributes:true,attributeFilter:["style"],attributeOldValue:true});
  addEventListener("securitypolicyviolation",e=>{
   window.__studioCSP.push({directive:e.effectiveDirective,disposition:e.disposition,blocked:e.blockedURI});
   window.__studioTimeline.push({kind:"csp",...stamp(),directive:e.effectiveDirective,disposition:e.disposition,blocked:e.blockedURI,sourceFile:e.sourceFile,line:e.lineNumber,column:e.columnNumber,sample:e.sample,target:describe(e.target),rootStyle:document.documentElement?.getAttribute("style")??null});
  });
 });return c;}
async function reportCSP(p,label){await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const observed=await p.evaluate(()=>({events:window.__studioCSP,timeline:window.__studioTimeline}));console.log("Exact CSP action trace",JSON.stringify({label,phase,overlay:productOverlay,...observed}));return observed.events;}
async function assertNoCSP(p){await reportCSP(p,"strict gate");assert.deepEqual(await p.evaluate(()=>window.__studioCSP),[],"valid standalone use must not violate its actual meta policy");}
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
 const checkpoint=label=>p.evaluate(label=>window.__studioTimeline.push({kind:"checkpoint",label,at:performance.now(),rootStyle:document.documentElement?.getAttribute("style")??null}),label);
 const act=async id=>{await checkpoint("before "+id);await (touch?p.locator("#"+id).tap():p.locator("#"+id).click());await checkpoint("after "+id);};
 const choose=async(id,value)=>{await checkpoint("before "+id+"="+value);await p.locator("#"+id).selectOption(value);await checkpoint("after "+id+"="+value);};
 await checkpoint("initial controls");
 await p.locator("#chapter").waitFor({state:"visible"});await p.locator("#chapter option").first().waitFor({state:"attached"});assert.equal(await p.locator("#chapter option").count(),18);await expectPassage(p,0,0);assert(await p.locator("#prev").isDisabled());assert(!(await p.locator("#next").isDisabled()));
 for(const n of [1,2,3]){if(touch)await act("count");else {await checkpoint("before count keyboard "+n);await p.locator("#count").focus();await p.keyboard.press("Enter");await checkpoint("after count keyboard "+n);}assert.match(await p.locator("#progress").textContent(),new RegExp("^"+n+" of 3 recitations"));}
 assert(await p.locator("#count").isDisabled());assert(await p.locator("#reset").evaluate(e=>document.activeElement===e));
 await act("reset");assert.equal(await p.locator("#progress").textContent(),"0 of 3 recitations");assert(await p.locator("#count").evaluate(e=>document.activeElement===e));
 await choose("goal","5");await act("count");assert.equal(await p.locator("#progress").textContent(),"1 of 5 recitations");
 await choose("verse",String(book.chapters[0].passages.length-1));await expectPassage(p,0,46);assert.equal(await p.locator("#progress").textContent(),"0 of 5 recitations");
 await act("next");await expectPassage(p,1,0,true);await act("prev");await expectPassage(p,0,46,true);
 await choose("chapter","17");await choose("verse","77");await expectPassage(p,17,77);assert(await p.locator("#next").isDisabled());
 await choose("chapter","0");await expectPassage(p,0,0);assert(await p.locator("#prev").isDisabled());
 const size=()=>p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--verse").trim());
 for(let i=0;i<12&&!(await p.locator("#larger").isDisabled());i++)await act("larger");
 assert.equal(await size(),"3.3rem");await checkpoint("verified maximum 3.3rem");assert(await p.locator("#larger").isDisabled());
 for(let i=0;i<15&&!(await p.locator("#smaller").isDisabled());i++)await act("smaller");
 assert.equal(await size(),"1.2rem");await checkpoint("verified minimum 1.2rem");assert(await p.locator("#smaller").isDisabled());
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.equal(await p.locator("#book").evaluate(e=>e.textContent).then(sha),expectedBook);
}
async function cachedDigest(p,url){return p.evaluate(async url=>{const r=await caches.match(url);if(!r)return null;const b=await r.arrayBuffer();return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");},url);}
async function waitWorker(p,version){const observed=await p.evaluate(async({expected,base})=>{
 const registration=await navigator.serviceWorker.getRegistration();if(!registration||registration.scope!==base)throw Error("missing exact actual registration/scope");
 const deadline=performance.now()+120000;let last=null;
 while(performance.now()<deadline){
  const worker=navigator.serviceWorker.controller;
  if(!registration.installing&&!registration.waiting&&worker?.state==="activated"&&registration.active===worker){
   last=await new Promise(resolve=>{const channel=new MessageChannel();const done=v=>{clearTimeout(timer);channel.port1.close();resolve(v);};const timer=setTimeout(()=>done(null),200);channel.port1.onmessage=e=>done(e.data?.version||null);try{worker.postMessage({type:"hdc-reader-version"},[channel.port2]);}catch(_){done(null);}});
   const names=await caches.keys();if(last===expected&&names.includes("udhc-shell-"+expected)&&names.every(n=>!n.startsWith("udhc-")||n==="udhc-shell-"+expected||n==="udhc-runtime-"+expected))return last;
  }
  await new Promise(r=>setTimeout(r,50));
 }
 throw Error("actual controller did not activate expected version; last="+last);
},{expected:version,base});assert.equal(observed,version);}
try{
 productOverlay=false;phase="diagnostic unchanged baseline online controls 320";
 {const c=await safeContext({viewport:{width:320,height:900},hasTouch:false,isMobile:false,reducedMotion:"reduce",serviceWorkers:"block"});const p=await c.newPage();
  await p.goto(base+studio,{waitUntil:"load"});assert.equal(await p.locator('script[src="'+scriptSrc+'"]').getAttribute("integrity"),null);await checkControls(p,false);await reportCSP(p,"unchanged baseline; diagnostic only");await c.close();}
 productOverlay=true;phase="candidate online Find";
 {const c=await safeContext({viewport:{width:390,height:850},serviceWorkers:"block"});const p=await c.newPage(),start=served.length;await p.goto(base+"find/",{waitUntil:"load"});assert.equal(await p.locator('script[src$="'+script.split("/").at(-1)+'"]').count(),0);assert.equal(served.slice(start).filter(x=>x.path===script).length,0,"no unrelated Find network request");await c.close();}
 phase="candidate online controls";
 for(const [width,touch] of [[320,false],[390,true],[1440,false]]){
  const c=await safeContext({viewport:{width,height:900},hasTouch:touch,...(engine==="firefox"?{}:{isMobile:touch}),reducedMotion:"reduce",serviceWorkers:"block"});const p=await c.newPage();const errors=[];p.on("pageerror",e=>errors.push(String(e)));
  let executableResponse; p.on("response",r=>{if(r.url()===base+script)executableResponse=r;});
  await p.goto(base+studio,{waitUntil:"load"});assert.equal(await p.locator('script[src="'+scriptSrc+'"]').count(),1);assert.equal(await p.locator('script[src="'+scriptSrc+'"]').getAttribute('integrity'),sri);assert(executableResponse);assert.equal(sha(await executableResponse.body()),expectedScript);await checkControls(p,touch);await assertNoCSP(p);assert.deepEqual(errors,[]);receipt.profiles.push({width,touch,status:"pass"});await c.close();
 }
 phase="candidate policy negatives";await assertMetaEnforcement();
 // No-JS: exact pre-existing notice, empty controls and unchanged visible static content, no executable fetch.
 phase="paired noJS";const noJS=[];for(const overlay of [false,true]){productOverlay=overlay;const c=await safeContext({javaScriptEnabled:false,viewport:{width:320,height:900},serviceWorkers:"block"});const p=await c.newPage();const start=served.length;await p.goto(base+studio);assert(await p.locator("noscript").isVisible());assert.equal(await p.locator("#chapter option").count(),0);assert.equal(await p.locator("#verse option").count(),0);assert.equal(await p.locator("#text").textContent(),"");assert.equal(served.slice(start).filter(x=>x.path===script).length,0);noJS.push(await p.locator("main").innerText());await c.close();}
 assert.equal(noJS[0],noJS[1]);receipt.noJS="exact visible prior fallback preserved";
 // Two HTML changes do not affect shell version. Verify prior offline state,
 // network-first online refresh to exact new HTML, then exact new offline state.
 productOverlay=false;phase="old online worker";const c=await safeContext({viewport:{width:390,height:850},serviceWorkers:"allow"});const p=await c.newPage();
 await p.goto(base+"tools/recitation-studio/",{waitUntil:"load"});await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload({waitUntil:"load"});await waitWorker(p,old.version);
 assert.equal(await cachedDigest(p,base+studio),null);assert.equal(await cachedDigest(p,base+script),expectedScript);
 await p.goto(base+studio,{waitUntil:"load"});await expectPassage(p,0,0);assert.equal(await cachedDigest(p,base+studio),sha(rawBase));
 phase="old true offline reload";await c.setOffline(true);const offlineCount=served.length,oldOffline=await p.reload({waitUntil:"load"});assert(oldOffline?.ok());assert(oldOffline.fromServiceWorker());assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(served.length,offlineCount,"offline old document made no loopback requests");await waitWorker(p,old.version);await expectPassage(p,0,0);assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),oldPolicy);assert.equal(await cachedDigest(p,base+studio),sha(rawBase));assert.equal(await cachedDigest(p,base+script),expectedScript);
 async function directOffline(overlay){
  await c.setOffline(false);phase=(overlay?"candidate":"old")+" online guide before direct offline";
  await p.goto(base+"tools/recitation-studio/",{waitUntil:"load"});await waitWorker(p,old.version);
  const cached=sha(overlay?rawCandidate:rawBase);assert.equal(await cachedDigest(p,base+studio),cached);assert.equal(await cachedDigest(p,base+script),expectedScript);
  phase=(overlay?"candidate":"old")+" true offline direct";const count=served.length;
  await c.setOffline(true);const response=await p.goto(base+studio,{waitUntil:"load"});assert(response?.ok());assert(response.fromServiceWorker());assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(served.length,count);await waitWorker(p,old.version);
  assert.equal(await cachedDigest(p,base+studio),cached);assert.equal(await cachedDigest(p,base+script),expectedScript);
  assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),overlay?strictPolicy:oldPolicy);assert.equal(await p.locator('script[src="'+scriptSrc+'"]').getAttribute("integrity"),overlay?sri:null);await checkControls(p);await assertNoCSP(p);
  console.log("PASS true WebKit offline direct navigation",JSON.stringify({overlay,fromServiceWorker:response.fromServiceWorker(),html:cached,script:expectedScript,networkResponses:served.length-count,online:false}));
 }
 await directOffline(false);await c.setOffline(false);productOverlay=true;phase="candidate online exact refresh";
 await p.reload({waitUntil:"load"});await expectPassage(p,0,0);assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content"),strictPolicy);assert.equal(await cachedDigest(p,base+studio),sha(rawCandidate));await waitWorker(p,old.version);
 phase="candidate true offline reload";await c.setOffline(true);let offlineScript;p.on("response",r=>{if(r.url()===base+script)offlineScript=r;});
 const offlineCountNew=served.length,currentOffline=await p.reload({waitUntil:"load"});assert(currentOffline?.ok());assert(currentOffline.fromServiceWorker());assert(offlineScript?.fromServiceWorker());assert.equal(await p.evaluate(()=>navigator.onLine),false);await waitWorker(p,old.version);assert.equal(served.length,offlineCountNew,"offline candidate made no loopback requests");assert.equal(await cachedDigest(p,base+script),expectedScript);assert.equal(await cachedDigest(p,base+studio),sha(rawCandidate));if(offlineScript)assert.equal(sha(await offlineScript.body()),expectedScript);receipt.workerResponseSignal={html:currentOffline.fromServiceWorker(),script:offlineScript?.fromServiceWorker()??null};assert.equal(await p.locator('script[src="'+scriptSrc+'"]').getAttribute("integrity"),sri);await checkControls(p);await assertNoCSP(p);await directOffline(true);await c.setOffline(false);
 receipt.offline="old cached HTML retained while offline; exact candidate online refresh and subsequent offline HTML/script verified under unchanged real worker";await c.close();
 assert.deepEqual(denied,[],"no audio fetch attempted");assert.deepEqual(offScope,[],"no off-project guest request");console.log("PASS immutable actual candidate meta/SRI, 701 IDs, browser controls, noJS and network-first offline transition",JSON.stringify(receipt));
}finally{console.log("Exact blocked off-scope requests",JSON.stringify(offScope));await browser.close();await new Promise(r=>server.close(r));}
