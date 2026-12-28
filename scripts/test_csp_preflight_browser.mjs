import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,stat} from "node:fs/promises";
import {resolve,sep,extname} from "node:path";
import {chromium} from "playwright";
// Private local compatibility harness, never a deployed site policy.
// Exact current-main generated hashes from verified immutable artifact 18034807322.
const groups={
  "material": [
    "sha256-+rHdFfCO2fF48vuB3zF1+Jsl9PGZN61w1MUwwBBiuzg=",
    "sha256-/8wPdzX9q0NNJXyA5lzsLojXFpkeaXVxhbfkUOQaWy8=",
    "sha256-/K9p2JtEqCycL2fSbEonMakkteWpAHv57x2wndLqMNo=",
    "sha256-/nhm8p50KJxvwWLggwJ1OF8Xgq5W/b3iKECITLASfOg=",
    "sha256-0GFu787/AB2fAMyxux7Dp8eiOR0gFInKosPAeAkszqQ=",
    "sha256-DrEMJJ29sL7vIloQzly+VUGMxKcBTMII+OfW7Y8AkG4=",
    "sha256-Pi5FgO17CezL0W32yzsAH/vl5ZwL9zwGWFr4UORngH0=",
    "sha256-R6QAiGbHUYQHe1uKKd5diM8jOpDBBVRx5uZFSQ2tjVI=",
    "sha256-V+5uXAQq6L9KQPv087F3hhJELKYc6rtcD2RyVMgZumI=",
    "sha256-kno+7u9JUimPvdQtqKvSbmk3CTM8EhWUOPm4P5ePiHM="
  ],
  "home": [
    "sha256-6nWT+j2EJj77hhA1eyvQK+nSK3OQCUyhJQ+niwwjhAU=",
    "sha256-lnQbHzQWGaqfshmw6Qzf1TaPvdHUK9ALrPCb7dBI9ag=",
    "sha256-tJyWah5sdadf/p38aQVwl2VuvshHJwHI15KjozkYeSs=",
    "sha256-vWCiV0u13onPRn+LaZeoLp+Mnxl4S2vzjVE2G80ustU="
  ],
  "recitation": [
    "sha256-/K8x7bfZKbYlYKCkN1Q0MSVXTdRzVcPmfzPbtfCrLss="
  ],
  "style": {
    "material": [
      "sha256-7/ixEaJogtpKLTQRus/dTpTt1zQeCNr2oKTgXSLNLi8=",
      "sha256-871xACX7uqH1JRWTeK6R7ibaQsV2Y/wtzWWF7qretj8=",
      "sha256-Fe2AjKlkEKb71KVUqqcfgQg8qtrJSHrkYZHFN12NcOk=",
      "sha256-WQZrc6bgPQDvY4cXU/mrZj3aiZsQGs7aRB/a8OyE0Io=",
      "sha256-XGJwG1rHnSdizYYlsEiRd7y0S/hU2lX8LFzxtIklG+Y=",
      "sha256-ho59ooVbbqRkSZi+JcdtP/q8qcZpYLagOy6MmPu8UkQ="
    ],
    "home": [
      "sha256-0I55T1Lb0ZH6iKPwpZVO2AvOMpDYa49XP0OkXnAbJug=",
      "sha256-CFi5kdbUSGMICi45uKrZL+wbz06joOCApslRscCaEK0=",
      "sha256-CkrdhETTXJAU434tzG0+K1uUwMHMjJHXxFeKMW4Kd2Q=",
      "sha256-OJ/WqLEg44fHxYM16q1OeWQERf8NKg/ap8sirwVdx2Y=",
      "sha256-RZ35BSPyoAeZGYP7LPBySnVV49v4/TeZ0/5VTfShh10=",
      "sha256-a2dcIoEGGlCbx4BCS+nFs8a8ray99pVLFRR+8U/EHcI=",
      "sha256-e1hb08elN7mGTDvzCouyldCCrzVUaCWXDVwa+MqgmkU=",
      "sha256-fdTcsciFIetlEygp+FSXXsn2bJlql+Gd/Q8kirw0i68=",
      "sha256-lpA6dEI92feDCvq3Nze8a4Q8aYZS46oTQhNcKEDTPSs=",
      "sha256-s+v/O9E1NWg3iX92wfEAFRkvC+n+a6+AQBVUFhDmOGY=",
      "sha256-vuaYxd/ir19bj+8Q1M5H1RQsjM1hvT860f9iFEh8dck=",
      "sha256-wuEaT+Nt+LY8CUl88xxboVqPHopJ0ujhAvoa+Sje2bw=",
      "sha256-xkkFqusy/CdspEXMqvy8HVUsctQFVpFepRy+LIHBUVc="
    ],
    "recitation": [
      "sha256-1CS1cj2UbPE+0t/FUz7/k3EHODNgvuHJxQPdEct8SHg="
    ]
  }
};
assert.equal(groups.material.length,10);assert.equal(groups.home.length,4);assert.equal(groups.recitation.length,1);
const root=resolve(process.env.HDC_SITE_DIR||"site");
const studio="assets/scripture-companion/recitation-studio.html";
const script="javascripts/hdc-recitation-studio-fcaf31edb7d929b6.js";
const candidateHTML=await readFile(resolve(root,studio),"utf8");assert(candidateHTML.includes('src="../../'+script+'"'),"recitation externalization candidate required");
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".css":"text/css",".xml":"text/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
function policy(group){
 const inline=group==="recitation"?[]:groups[group]||[];
 const style=groups.style[group]||[];
 const quoted=a=>a.map(x=>"'"+x+"'").join(" ");
 // Strict guest-only probe deliberately does not approve external auth,
 // feedback, location providers, broad unsafe-inline, or unsafe-eval.
 const rec=group==="recitation";
 return [
  "default-src 'none'","base-uri 'self'","object-src 'none'","form-action 'self'","frame-ancestors 'none'",
  "script-src 'self' "+quoted(inline),"script-src-attr 'none'",
  "style-src 'self' "+quoted(style),"style-src-elem 'self' "+quoted(style),"style-src-attr 'none'",
  "font-src 'self'","img-src "+(rec?"'none'":"'self' data:"),
  "media-src "+(rec?"'none'":"'self'"),"manifest-src "+(rec?"'none'":"'self'"),
  "connect-src "+(rec?"'none'":"'self'"),"worker-src "+(rec?"'none'":"'self'"),"frame-src 'none'"
 ].map(x=>x.trim()).join("; ");
}
const denied=[]; const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,"http://127.0.0.1");if(!u.pathname.startsWith("/devotional/"))return res.writeHead(404).end();
 let p=decodeURIComponent(u.pathname.slice(12));if(/\.(?:mp3|wav|ogg|aac|m4a|flac)(?:$|\?)/i.test(p)){denied.push("media");return res.writeHead(403).end();}
 let f=resolve(root,p);if(f!==root&&!f.startsWith(root+sep))return res.writeHead(403).end();
 if((await stat(f)).isDirectory()){f=resolve(f,"index.html");p+=(p.endsWith("/")||p===""?"":"/")+"index.html";}
 const ext=extname(f),headers={"Content-Type":mime[ext]||"application/octet-stream","Cache-Control":"no-store"};
 if(ext===".html"){
  const group=p==="index.html"?"home":p===studio?"recitation":p==="full-site-tools.html"?"alias":"material";
  const enforce=u.searchParams.get("csp-mode")==="enforce-recitation";
  assert(!enforce||group==="recitation","enforcement preflight restricted to isolated recitation");
  headers[enforce?"Content-Security-Policy":"Content-Security-Policy-Report-Only"]=policy(group);
 }
 res.writeHead(200,headers).end(await readFile(f));
}catch{return res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+server.address().port+"/devotional/";
const browser=await chromium.launch(),records=[];
function safeTarget(value){try{const u=new URL(value);return u.origin===new URL(base).origin?u.pathname:u.origin;}catch{return ["inline","eval","wasm-eval","data","blob"].includes(value)?value:"other";}}
async function open(route,mode){
 const c=await browser.newContext({viewport:{width:390,height:850},reducedMotion:"reduce",serviceWorkers:"block"});
 const blocked=[];await c.route("**/*",r=>{const url=r.request().url();if(url.startsWith(base))return r.continue();blocked.push(safeTarget(url));return r.abort();});
 const p=await c.newPage();const errors=[];p.on("pageerror",e=>errors.push(e.name||"Error"));
 // No report-uri or report-to, no violation sample, query, token, or user data.
 await p.addInitScript(()=>{const safe=v=>{try{const u=new URL(v,location.href);return u.origin===location.origin?u.pathname:u.origin;}catch{return ["inline","eval","wasm-eval","data","blob"].includes(v)?v:"other";}};window.__cspPrivate=[];addEventListener("securitypolicyviolation",e=>window.__cspPrivate.push({directive:e.effectiveDirective,blocked:["inline","eval","wasm-eval","data","blob"].includes(e.blockedURI)?e.blockedURI:safe(e.blockedURI),source:safe(e.sourceFile||location.href),line:e.lineNumber,disposition:e.disposition}));});
 const response=await p.goto(base+route+(mode==="enforce"?"?csp-mode=enforce-recitation":""),{waitUntil:"load"});
 assert(response?.ok());const headers=response.headers();assert(headers[mode==="enforce"?"content-security-policy":"content-security-policy-report-only"]);
 await p.locator("h1").first().waitFor();return {p,c,blocked,errors,route,mode};
}
async function finish(x){await x.p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const events=await x.p.evaluate(()=>window.__cspPrivate);records.push({mode:x.mode,route:x.route,events,blocked:[...new Set(x.blocked)],errors:x.errors});await x.c.close();return events;}
const recitationBook=JSON.parse(candidateHTML.match(/<script type="application\/json" id="book">([\s\S]*?)<\/script>/)[1]);
async function recitation(x){
 const p=x.p,chapter=p.locator("#chapter"),verse=p.locator("#verse");
 await chapter.waitFor({state:"visible"});await verse.waitFor({state:"visible"});
 await chapter.locator("option").first().waitFor({state:"attached"});await verse.locator("option").first().waitFor({state:"attached"});
 const rows=select=>select.locator("option").evaluateAll(els=>els.map(e=>({value:e.value,text:e.textContent,selected:e.selected})));
 const expect=async v=>{
  assert.deepEqual(await rows(chapter),recitationBook.chapters.map((c,i)=>({value:String(i),text:"Chapter "+c.number,selected:i===0})));
  assert.deepEqual(await rows(verse),recitationBook.chapters[0].passages.map((_,i)=>({value:String(i),text:"Verse "+(i+1),selected:i===v})));
  assert.equal(await chapter.inputValue(),"0");assert.equal(await verse.inputValue(),String(v));
  assert.equal(await p.locator("#passage").textContent(),recitationBook.chapters[0].passages[v].label);
  assert.equal(await p.locator("#text").textContent(),recitationBook.chapters[0].passages[v].text);
 };
 assert.equal(await p.locator("#chapter option").count(),18);assert.match(await p.locator("#passage").textContent(),/1\.1$/);await expect(0);
 await p.locator("#count").click();assert.equal(await p.locator("#progress").textContent(),"1 of 3 recitations");
 await p.locator("#reset").click();assert.equal(await p.locator("#progress").textContent(),"0 of 3 recitations");
 await p.locator("#larger").click();assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--verse").trim()),"1.85rem");
 await p.locator("#next").click();assert.match(await p.locator("#passage").textContent(),/1\.2$/);assert(await p.locator("#passage").evaluate(e=>document.activeElement===e));await expect(1);
}
try{
 // First collect strict intended guest violations across representative live
 // page families, never advance broad enforcement from this test alone.
 for(const route of ["","find/","library/","reader/","panchang/","tools/","legal/security/"]){
  const x=await open(route,"report-only");
  if(route==="find/"){const top=x.p.locator(".abp-pager__top");assert.equal(await top.count(),1);await top.scrollIntoViewIfNeeded();await top.click();}
  await finish(x);
 }
 const report=await open(studio,"report-only");await recitation(report);const reportEvents=await finish(report);
 assert.deepEqual(reportEvents,[],"standalone candidate report-only must have no violations");
 const enforce=await open(studio,"enforce");await recitation(enforce);const enforceEvents=await finish(enforce);
 assert.deepEqual(enforceEvents,[],"standalone candidate actual enforcing policy zero violations");
 assert.deepEqual(records.filter(x=>x.route===studio).flatMap(x=>[...x.blocked,...x.errors]),[]);
 assert.deepEqual(denied,[],"no audio requested");
 console.log("CSP PREFLIGHT: standalone policy tested locally; Material/home report-only remains diagnostic, NOT release qualification",JSON.stringify({records,groups:{material:10,home:4,recitation:0},guard:"no report upload, no real feedback/auth, no cross-origin request"}));
}finally{await browser.close();await new Promise(r=>server.close(r));}
