import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {readFile,stat} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {chromium} from "playwright";
const site=resolve(process.env.HDC_CSP_SITE),invRaw=await readFile(process.env.HDC_CSP_INVENTORY);
const sha=b=>createHash("sha256").update(b).digest("hex");
assert.equal(sha(invRaw),process.env.HDC_CSP_INVENTORY_SHA);
const inv=JSON.parse(invRaw);assert.equal(inv.commit,"4f4433659efa75ef853c48337513352d9791fb20");assert.equal(Object.keys(inv.files).length,9102);
const upstream="assets/javascripts/bundle.d7400e89.min.js",bundle="assets/javascripts/bundle.hdc-lazy-ba99cc3802519483.min.js";
const before='h(document.body,"click").pipe(Pe(e),b(([a,c])=>hi(a,c)),m(({href:a})=>new URL(a)),le())';
const after=before.replace("Pe(e)","te(e)");
const original=await readFile(resolve(site,upstream));assert.equal(sha(original),"f288ab99e197c406766aea4581ba6e902d7d0e28c013bdd3cd3fab6cc77fb7c8");assert.equal(sha(original),inv.files[upstream]);assert.equal(original.toString().split(before).length,2);
const published=await readFile(resolve(site,bundle));assert.equal(sha(published),inv.files[bundle]);assert.equal(sha(published).slice(0,16),"ba99cc3802519483");assert.equal(published.toString().split(before).length,2);
const patched=Buffer.from(published.toString().replace(before,after));assert.equal(patched.toString().replace(after,before),published.toString());assert.notEqual(sha(patched),sha(published));
let overlay=false;const socket=[],off=[];
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".css":"text/css",".xml":"application/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
const server=createServer(async(req,res)=>{socket.push(req.url);try{const u=new URL(req.url,"http://127.0.0.1");if(!u.pathname.startsWith("/devotional/"))return res.writeHead(403).end();const path=decodeURIComponent(u.pathname.slice(12));if(/\.(mp3|wav|ogg|oga|opus|aac|m4a|flac|mp4|webm|vtt|srt)$/i.test(path))return res.writeHead(403).end();let f=resolve(site,path);if(f!==site&&!f.startsWith(site+sep))return res.writeHead(403).end();if((await stat(f)).isDirectory())f=resolve(f,"index.html");const rel=f.slice(site.length+1),bytes=await readFile(f);assert.equal(sha(bytes),inv.files[rel],rel);return res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream","Cache-Control":"no-store"}).end(overlay&&rel===bundle?patched:bytes);}catch{return res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+server.address().port+"/devotional/",season=base+"tools/seasonal-practice/";
const browser=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"}});
async function context(held=false,js=true){
 const c=await browser.newContext({viewport:{width:1440,height:850},javaScriptEnabled:js,serviceWorkers:"block"});
 let release,arrived;const barrier=new Promise(r=>release=r),seen=new Promise(r=>arrived=r);let first=true;
 await c.route("**/*",async r=>{const u=r.request().url();if(!u.startsWith(base)){off.push(u);return r.abort();}if(held&&first&&u===base+"sitemap.xml"){first=false;arrived();await barrier;}return r.continue();});
 if(js)await c.addInitScript(()=>{const events=[];window.__trace=events;const record=(kind,e)=>events.push({kind,t:performance.now(),hash:location.hash,active:document.activeElement?.id||document.activeElement?.getAttribute("href")||document.activeElement?.tagName,trusted:e?.isTrusted,articleSame:window.__article===document.querySelector("main article")});for(const k of ["popstate","hashchange","pageshow"])window.addEventListener(k,e=>record(k,e));for(const k of ["keydown","click","focusin","focusout"])document.addEventListener(k,e=>record(k,e),true);window.__mark=k=>record(k);});
 const p=await c.newPage();return {c,p,release,seen};
}
async function enter(p,id){const nav=p.getByRole("navigation",{name:"Jump to a season"}),link=nav.getByRole("link",{name:new RegExp("^"+id+" ·","i")});assert.equal(new URL(await link.getAttribute("href"),p.url()).hash,"#"+id);await link.focus();assert(await link.evaluate(e=>e===document.activeElement));await p.keyboard.press("Enter");await p.waitForURL(u=>u.hash==="#"+id,{waitUntil:"commit",timeout:4000});await p.waitForFunction(id=>document.activeElement===document.querySelector("main article h2#"+CSS.escape(id))&&document.activeElement.isConnected,id,{timeout:4000});}
async function trace(p){return p.evaluate(()=>({hash:location.hash,active:document.activeElement?.id||document.activeElement?.getAttribute("href"),same:window.__article===document.querySelector("main article"),events:window.__trace}));}
async function delayed(candidate){
 overlay=candidate;const {c,p,release,seen}=await context(true);try{
 await p.goto(season,{waitUntil:"domcontentloaded"});await Promise.race([seen,new Promise((_,j)=>setTimeout(()=>j(Error("sitemap request was not intercepted")),10000))]);
 await p.evaluate(()=>{window.__article=document.querySelector("main article");window.document$?.subscribe?.(()=>window.__mark("document$"));window.__mark("held sitemap ready");});
 await enter(p,"shishira");const nav=p.getByRole("navigation",{name:"Jump to a season"}),v=nav.getByRole("link",{name:/^vasanta ·/i});await v.focus();assert(await v.evaluate(e=>e===document.activeElement));const beforeRelease=await trace(p);
 const fetched=p.waitForResponse(r=>r.url()===base+"sitemap.xml");release();assert((await fetched).ok());await p.waitForLoadState("networkidle",{timeout:10000});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const afterRelease=await trace(p);console.log("Exact delayed sitemap trace",JSON.stringify({candidate,beforeRelease,afterRelease}));
 if(!candidate){assert(!afterRelease.same||afterRelease.active!==beforeRelease.active,"baseline retained-click race not reproduced; stop, no causal claim");return;}
 assert(afterRelease.same);assert.equal(afterRelease.hash,"#shishira");assert.equal(afterRelease.active,beforeRelease.active);assert.equal(afterRelease.events.filter(x=>x.kind==="popstate").length,beforeRelease.events.filter(x=>x.kind==="popstate").length);
 await p.keyboard.press("Enter");await p.waitForURL(u=>u.hash==="#vasanta",{waitUntil:"commit",timeout:4000});await p.waitForFunction(()=>document.activeElement===document.querySelector("main article h2#vasanta"),null,{timeout:4000});await p.goBack();await p.waitForURL(u=>u.hash==="#shishira");await p.goForward();await p.waitForURL(u=>u.hash==="#vasanta");await p.getByRole("navigation",{name:"Jump to a season"}).getByRole("link",{name:/^grishma ·/i}).click();await p.waitForURL(u=>u.hash==="#grishma");assert(await p.locator("h2#grishma").evaluate(e=>e.isConnected));
 }finally{release();await c.close();}}
try{
 await delayed(false);await delayed(true);
 // Readiness before and after real cross-page link, and native no-JS/deep-link cases.
 overlay=true;
 // A cold cross-page action while sitemap is withheld must remain native rather
 // than being replayed later. Release only when the real navigation commits.
 {const {c,p,release,seen}=await context(true);try{await p.goto(base+"hindu-calendar/",{waitUntil:"domcontentloaded"});await Promise.race([seen,new Promise((_,j)=>setTimeout(()=>j(Error("cold entrance sitemap request missing")),10000))]);const oldOrigin=await p.evaluate(()=>performance.timeOrigin);await p.getByRole("link",{name:"Browse practices by season",exact:true}).press("Enter",{noWaitAfter:true});await p.waitForURL(season,{waitUntil:"commit",timeout:10000});release();await p.getByRole("heading",{name:"Seasonal Practice Calendar",level:1}).waitFor({state:"visible"});assert.notEqual(await p.evaluate(()=>performance.timeOrigin),oldOrigin);await enter(p,"shishira");}finally{release();await c.close();}}
 for(const js of [true,false]){const {c,p}=await context(false,js);try{await p.goto(base+"hindu-calendar/");await p.getByRole("link",{name:"Browse practices by season",exact:true}).press("Enter");await p.waitForURL(season);for(const id of ["shishira","vasanta","grishma","varsha","sharada","hemanta"])await enter(p,id);await p.goto(season+"#festival-journeys");assert.equal(await p.locator("h2#festival-journeys").count(),1);await p.getByRole("link",{name:/published puja time references/}).press("Enter");await p.waitForURL(base+"panchang/");await p.getByRole("link",{name:"Read festival stories and regional traditions"}).press("Enter");await p.waitForURL(season+"#festival-journeys");}finally{await c.close();}}
 assert.deepEqual(off,[]);assert(socket.every(x=>x.startsWith("/devotional/")));console.log("PASS exact delayed sitemap causal old/new overlay and original native/instant route checks",JSON.stringify({oldBundle:sha(published),candidate:sha(patched)}));
}finally{await browser.close();await new Promise(r=>server.close(r));}
