/* Compiled production hero regression: only approved rooms, timed gates and static fallback. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream,statSync,readFileSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const build=resolve(process.env.HDC_SITE_DIR||"site"),prefix="/devotional/";
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webmanifest":"application/manifest+json"};
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://localhost");if(!u.pathname.startsWith(prefix))return res.writeHead(404).end();
 const p=u.pathname.slice(prefix.length),f=resolve(build,!p||p.endsWith("/")?p+"index.html":p);
 try{if(!f.startsWith(build+sep)||!statSync(f).isFile())throw Error();}catch{return res.writeHead(404).end()}
 res.writeHead(200,{"Content-Type":types[extname(f)]||"application/octet-stream"});createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+prefix;
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const note=".hdc-moon-phase-note",hero="/(?:hdc-home-hero|hdc-find-hero|hero-sky-state|royal-home\/(?:ghat-activities|ghat-puja|evening-aarti|noon-ghat))/";
const optional=new RegExp(hero.slice(1,-1));
let count=0;
async function page(path,opts={}){
 const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block",...opts});
 const requests=[],errors=[];
 p.on("request",r=>requests.push(r.url()));p.on("pageerror",e=>errors.push(e.message));
 await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
 return {p,requests,errors,async start(){await p.goto(base+path,{waitUntil:"domcontentloaded"});},async done(){assert.deepEqual(errors,[]);await p.close();count++}};
}
try{
 const src=readFileSync(resolve(build,"index.html"),"utf8");assert(Buffer.byteLength(src)<=190000);
 const worker=readFileSync(resolve(build,"sw.js"),"utf8");
 assert(worker.includes('url.pathname.endsWith("/assets/panchang/hero-sky-state.mjs")'));
 for(const path of ["#darshan","#library","#reader","#panchang","library/","reader/","panchang/","tools/"]){
  const x=await page(path);await x.start();await x.p.waitForTimeout(600);assert(!x.requests.some(u=>["#reader","reader/","#panchang","panchang/","#library","library/","tools/"].includes(path)?optional.test(u)&&!u.endsWith("/hero-sky-state.mjs"):optional.test(u)),path+" loaded unrelated Home/Find optional hero");
  const libraryTraffic=x.requests.some(u=>/hdc-library-hero-(?:loader|motion)|hdc-library-hero-motion\.css/.test(u));
  const toolsTraffic=x.requests.some(u=>/hdc-tools-chamber-(?:loader|motion)|royal-vedic-chamber(?:-960)?\.webp/.test(u));
  assert(!libraryTraffic||["#library","library/"].includes(path),path+" loaded unrelated Library hero");
  assert(!toolsTraffic||path==="tools/",path+" loaded unrelated Tools hero");
  await x.done();
 }
 const x=await page("#welcome",{reducedMotion:"reduce"});
 await x.p.addInitScript(()=>{const ActualDate=Date;window.testClock=ActualDate.parse("2026-12-23T04:59:00+05:30");window.Date=class extends ActualDate{constructor(...a){super(...(a.length?a:[window.testClock]))}static now(){return window.testClock}}});
 await x.start();await x.p.locator("#welcome .ghat-home-frame figure").scrollIntoViewIfNeeded();
 const cases=[["04:59",0,0,0,0,0],["05:00",1,0,1,0,0],["07:00",1,1,1,0,0],["13:00",0,1,1,0,0],["18:00",0,1,1,0,1],["18:30",0,1,1,0,1],["18:45",0,1,0,0,1],["18:59",0,1,0,0,1],["19:00",0,1,0,1,0],["20:59",0,1,0,1,0],["21:00",0,0,0,0,0]];
 for(const [time,...flags] of cases){
  const stamp=Date.parse("2026-12-23T"+time+":00+05:30");
  await x.p.evaluate(t=>{window.testClock=t;dispatchEvent(new Event("abp:panchang-settings-change"))},stamp);
  await x.p.waitForFunction(([stamp,flags])=>{const d=document.querySelector(".hdc-moon-phase-note")?.dataset;return d?.moonInstant===new Date(stamp).toISOString()&&["bathers","roamingBoats","puja","eveningAarti","gathering"].every((k,i)=>d[k]===String(!!flags[i]));},[stamp,flags]);
 }
 assert.equal(await x.p.locator(".hdc-hero-light[data-running]").count(),0);await x.done();
 for(const path of ["#find","find/"]){
  const y=await page(path);
  await y.p.addInitScript(()=>Object.defineProperty(navigator,"hardwareConcurrency",{get:()=>8}));
  await y.start();await y.p.locator(path==="#find"?"#find .feature-art":".sc-room-gateway.sc-room-discovery .sc-rail-art").scrollIntoViewIfNeeded();
  await y.p.waitForFunction(()=>!!document.querySelector("[data-find-hero]")?.dataset.findSky&&!document.querySelector(".hdc-find-hero-grade")?.hidden&&!document.querySelector(".hdc-find-hero-dial")?.hidden);
  const geometry=await y.p.locator('[data-find-hero]').evaluate(el=>{const g=el.querySelector('.hdc-find-hero-grade'),d=el.querySelector('.hdc-find-hero-dial'),r=g.getBoundingClientRect(),q=d.getBoundingClientRect();return {fraction:d.width*d.height/(g.width*g.height),fit:q.left>=r.left-1&&q.top>=r.top-1&&q.right<=r.right+1&&q.bottom<=r.bottom+1};});
  assert(geometry.fit&&geometry.fraction>0&&geometry.fraction<.28,"approved localized Find dial crop stays within fixed source grade");
  assert(!y.requests.some(u=>/hdc-home-hero|evening-aarti|ghat-activities|ghat-puja|noon-ghat/.test(u)));await y.done();
 }
 for(const path of ["#find","find/"]){
  const y=await page(path);await y.p.addInitScript(()=>Object.defineProperty(navigator,"connection",{get:()=>({saveData:true,effectiveType:"4g",addEventListener(){}})}));await y.start();await y.p.locator(path==="#find"?"#find .feature-art":".sc-room-gateway.sc-room-discovery .sc-rail-art").scrollIntoViewIfNeeded();await y.p.waitForTimeout(700);assert(!y.requests.some(u=>/hdc-find-hero-motion|hero-sky-state/.test(u)));await y.done();
 }
 // Low-data or forced-colors guests retain only the approved quiet original;
 // the normal/reduced-motion sky calculation remains independently tested above.
 for(const [path,width,mode] of [["#welcome",390,"saveData"],["welcome/",1440,"saveData"],["#welcome",390,"2g"],["welcome/",1440,"2g"],["#welcome",390,"forced"],["welcome/",1440,"forced"]]){
  const y=await page(path,{viewport:{width,height:920},forcedColors:mode==="forced"?"active":"none"});
  if(mode!=="forced")await y.p.addInitScript(mode=>Object.defineProperty(navigator,"connection",{get:()=>({saveData:mode==="saveData",effectiveType:mode==="2g"?"2g":"4g",addEventListener(){}})}),mode);
  await y.start();
  const art=y.p.locator(path==="#welcome"?"#welcome .ghat-home-frame figure":".dhc-ghat-welcome figure");
  await art.waitFor({state:"attached"});if(await art.isVisible())await art.scrollIntoViewIfNeeded();await y.p.waitForTimeout(900);
  await y.p.waitForFunction(()=>Array.from(document.querySelectorAll('img[src$="quiet-ghat-960.webp"]')).some(i=>i.naturalWidth>0));
  assert(!y.requests.some(u=>/hdc-home-hero-motion|hero-sky-state|panchang-engine\.mjs|royal-home\/(?:ghat-activities|ghat-puja|evening-aarti|noon-ghat)/.test(u)),path+" "+mode+" optional traffic");
  assert.equal(await art.locator("canvas").count(),0,path+" "+mode+" unwanted graphic");
  await y.done();
 }
 const direct=await page("welcome/",{javaScriptEnabled:false});await direct.start();assert.equal(await direct.p.locator('img[src$="quiet-ghat-960.webp"]').count(),1);await direct.done();
 // The approved optical layer may run only at actual scheduled night Aarti.
 // Instrument the exact compiled function entry in the test response only.
 for(const time of ["08:00","12:30","18:30","19:30","21:05"]){
  const z=await page("#welcome",{viewport:{width:390,height:900},hasTouch:true,isMobile:true});
  await z.p.addInitScript(time=>{const D=Date,stamp=D.parse("2026-12-24T"+time+":00+05:30");window.Date=class extends D{constructor(...a){super(...(a.length?a:[stamp]))}static now(){return stamp}};Object.defineProperty(navigator,"hardwareConcurrency",{get:()=>8});const c=navigator.connection;window.testNet="4g";if(c){Object.defineProperty(c,"saveData",{get:()=>false});Object.defineProperty(c,"effectiveType",{get:()=>window.testNet});}},time);
  await z.p.route("**/hdc-home-hero-motion.js",async r=>{const response=await r.fetch(),src=await response.text(),marker="const ctx=record.ctx,parts=prepareOptical(record);";assert.equal(src.split(marker).length,2,"exact optical probe target");await r.fulfill({response,body:src.replace(marker,marker+"window.__opticalProbe=(window.__opticalProbe||0)+1;")});});
  await z.start();const art=z.p.locator("#welcome .ghat-home-frame figure");await art.scrollIntoViewIfNeeded();
  await z.p.waitForFunction(()=>[...document.querySelectorAll(".hdc-moon-phase-note")].some(e=>e.dataset.moonInstant===new Date().toISOString()));
  await z.p.waitForFunction(()=>!!document.querySelector("#welcome .ghat-home-frame figure [data-running]"));await z.p.waitForTimeout(400);
  const probe=await z.p.evaluate(()=>window.__opticalProbe||0);
  const noonTraffic=z.requests.filter(u=>/royal-home\/noon-ghat(?:-960)?\.webp$/.test(u));
  if(time==="12:30")assert.equal(noonTraffic.length,1,"one compact daylight request at noon");
  if(time==="19:30"||time==="21:05")assert.equal(noonTraffic.length,0,"night should not request daylight art");

  if(time==="19:30"){
   assert(probe>0,"actual Aarti source optics must animate");
   await z.p.evaluate(()=>{window.testNet="2g";navigator.connection.dispatchEvent(new Event("change"));});await z.p.waitForFunction(()=>!document.querySelector("#welcome .ghat-home-frame figure [data-running]"));
   const paused=await z.p.evaluate(()=>window.__opticalProbe||0);await z.p.waitForTimeout(300);assert.equal(await z.p.evaluate(()=>window.__opticalProbe||0),paused);
   await z.p.evaluate(()=>{window.testNet="4g";navigator.connection.dispatchEvent(new Event("change"));});await z.p.waitForFunction(n=>(window.__opticalProbe||0)>n,paused);
  }else assert.equal(probe,0,time+" must not activate Aarti optics");
  await z.done();
 }
 // Install from an unrelated direct page; only the compact quiet artwork may
 // be in the versioned shell. Visit Welcome online and verify lazy sky cache.
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"allow",reducedMotion:"reduce"});
 const wp=await c.newPage();
 await wp.goto(base+"about/",{waitUntil:"domcontentloaded"});
 await wp.evaluate(()=>navigator.serviceWorker.ready);
 await wp.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const demand=["javascripts/hdc-home-hero-loader.js","javascripts/hdc-home-hero-motion.js","stylesheets/hdc-home-hero-motion.css","assets/panchang/hero-sky-state.mjs","javascripts/hdc-find-hero-loader.js","javascripts/hdc-find-hero-motion.js","stylesheets/hdc-find-hero-motion.css","assets/images/dhc-find-hero-960.webp",...["quiet-ghat","evening-aarti","ghat-puja","ghat-activities","noon-ghat"].flatMap(n=>["","-960"].map(v=>"assets/images/royal-home/"+n+v+".webp"))].filter(p=>!p.endsWith("quiet-ghat-960.webp"));
 // The unrelated About page must not precache any newly approved optional room assets.
 demand.push("javascripts/hdc-library-hero-loader.js","javascripts/hdc-library-hero-motion.js","stylesheets/hdc-library-hero-motion.css","javascripts/hdc-tools-chamber-loader.js","javascripts/hdc-tools-chamber-motion.js","assets/images/royal-vedic-chamber.webp","assets/images/royal-vedic-chamber-960.webp");
 const cached=async path=>wp.evaluate(async url=>Boolean(await caches.match(url)),base+path);
 for(const path of demand)assert.equal(await cached(path),false,"cold optional cache: "+path);
 assert.equal(await cached("assets/images/royal-home/quiet-ghat-960.webp"),true);
 await wp.goto(base+"welcome/",{waitUntil:"domcontentloaded"});
 await wp.locator(".dhc-ghat-welcome figure").scrollIntoViewIfNeeded();
 await wp.waitForFunction(()=>!!document.querySelector(".hdc-moon-phase-note")?.dataset.moonInstant);
 await wp.waitForFunction(async url=>Boolean(await caches.match(url)),base+"assets/panchang/hero-sky-state.mjs");
 const names=await wp.evaluate(()=>caches.keys());
 assert(names.some(n=>n.startsWith("udhc-runtime-")));
 await c.close();count++;
 console.log("Approved Home/Find compiled scope, timed gates, static and data-saving checks passed:",count);
}finally{await browser.close();server.close()}
