import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const server=spawn(process.execPath,["scripts/serve_header_preview.mjs"],{env:{...process.env,HDC_PREVIEW_PORT:"0"},stdio:["ignore","pipe","inherit"]});
const base=await new Promise((resolve,reject)=>{server.stdout.once("data",data=>resolve(String(data).match(/http:\/\/\S+/)?.[0]));server.once("error",reject)});
const browser=await chromium.launch(process.env.HDC_CHROME?{executablePath:process.env.HDC_CHROME}:{});
const palette=["#e7cba4","#ae8c62","#e7cba4","#ae8c62","#594633"];
const setClock=()=>{const D=Date;window.testTime=D.parse("2026-12-23T12:00:00+05:30");window.Date=class extends D{constructor(...v){super(...(v.length?v:[window.testTime]))}static now(){return window.testTime}}};
function luminance(rgb){return rgb.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0)}
const rgb=s=>s.startsWith("#")?s.slice(1).match(/../g).map(x=>parseInt(x,16)):(s.match(/\d+/g)||[]).slice(0,3).map(Number);
const contrast=(a,b)=>{const x=luminance(rgb(a)),y=luminance(rgb(b));return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
try{
 for(const [width,mode,kind] of [[320,"light","nojs"],[390,"light","save-data"],[390,"light","normal"],[768,"light","reduce"],[1024,"light","reduce"],[1440,"light","normal"],[390,"dark","reduce"],[1440,"dark","reduce"]]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",javaScriptEnabled:kind!=="nojs",reducedMotion:kind==="reduce"?"reduce":"no-preference"});
  await context.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await context.newPage(),requests=[],errors=[];p.on("request",r=>requests.push(r.url()));p.on("pageerror",e=>errors.push(e.message));
  if(kind!=="nojs"){await p.addInitScript(setClock);await p.addInitScript(v=>localStorage.setItem("dhc-blend-display",v),mode)}
  if(kind==="save-data")await p.addInitScript(()=>Object.defineProperty(navigator,"connection",{get:()=>({saveData:true,effectiveType:"4g",addEventListener(){}})}));
  await p.goto(base+"tools/");
  const art=p.locator(".dhc-chamber-art");await art.scrollIntoViewIfNeeded();await art.locator("img").evaluate(e=>e.decode());
  const dynamic=kind!=="nojs"&&kind!=="save-data";
  if(dynamic)await p.waitForFunction(()=>!!document.querySelector(".dhc-chamber-art")?.dataset.chamberSky);
  const info=await p.evaluate(()=>{const q=s=>document.querySelector(s),cs=s=>getComputedStyle(q(s)),rect=s=>q(s).getBoundingClientRect(),hero=rect(".dhc-chamber-art img");
   return {overflow:document.documentElement.scrollWidth-innerWidth,groups:document.querySelectorAll(".dhc-tools-group").length,links:document.querySelectorAll(".dhc-tools-group a").length,inputs:document.querySelectorAll("input").length,forms:document.querySelectorAll("form").length,
    min:Math.min(...[...document.querySelectorAll(".dhc-tools-group a")].map(x=>x.getBoundingClientRect().height)),cta:rect(".dhc-tools-chamber nav a").height,scheme:document.body.dataset.mdColorScheme,ratio:hero.width/hero.height,fit:cs(".dhc-chamber-art img").objectFit,
    scene:cs(".dhc-tools-chamber").getPropertyValue("--chamber-scene").trim(),title:cs(".dhc-tools-chamber h1").color,copy:cs(".dhc-tools-intro p").color,frame:cs(".dhc-tools-chamber").borderColor,
    stops:[...document.querySelectorAll(".dhc-room-joinery .j-corner.nw stop")].map(x=>x.getAttribute("stop-color")),moving:q(".dhc-chamber-art").dataset.chamberMoving,canvas:!!q(".dhc-chamber-grade:not([hidden])")};
  });
  assert.equal(info.overflow,0);assert.equal(info.groups,5);assert.equal(info.links,37);assert.equal(info.inputs,7);assert.equal(info.forms,3);
  assert(info.min>=44&&info.cta>=44);assert(Math.abs(info.ratio-1672/941)<.015);assert.equal(info.fit,"contain");
  assert.deepEqual(info.stops,palette);assert.equal(info.frame,"rgb(174, 140, 98)");assert(contrast(info.title,info.scene)>=4.5&&contrast(info.copy,info.scene)>=4.5);
  if(kind!=="nojs")assert.equal(info.scheme,"abp-"+mode);
  if(!dynamic){assert(!info.canvas);assert(!requests.some(u=>/hdc-tools-chamber-motion|hero-sky-state/.test(u)))}
  if(kind==="reduce")assert.equal(info.moving,"false");
  if(kind==="normal"&&width===1440){await p.evaluate(()=>{window.testTime=Date.parse("2026-12-23T22:00:00+05:30");dispatchEvent(new Event("abp:panchang-settings-change"))});await p.waitForFunction(()=>document.querySelector(".dhc-chamber-art")?.dataset.chamberSky==="Night")}
  await p.locator("#help-me-choose summary").press("Enter");assert(await p.locator("#help-me-choose").evaluate(e=>e.open));await p.locator("#dhc-tools-query").fill("Hanuman Chalisa");
  assert.equal(await p.locator("#dhc-tools-query").evaluate(e=>e.form.getAttribute("action")),"../find/");
  assert.deepEqual(errors,[]);await context.close();console.log("PASS Tools frame & controls",width,mode,kind);
 }
 // Independently exercise dynamic motion policy; the approved image and
 // controls stay fixed and no optional module is loaded for a cold static guest.
 for(const kind of ["dynamic","2g","forced","gentle","3g"]){
  const ctx=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:"block",forcedColors:kind==="forced"?"active":"none"});
  try{
   await ctx.route("**/*",r=>r.request().url().startsWith(base)&&r.request().resourceType()!=="media"?r.continue():r.abort());
   const p=await ctx.newPage(),requests=[],errors=[];p.on("request",r=>requests.push(r.url()));p.on("pageerror",e=>errors.push(e.message));
   await p.addInitScript(kind=>{Object.defineProperty(navigator,"hardwareConcurrency",{get:()=>8});const c=new EventTarget();c.saveData=false;c.effectiveType=kind==="2g"?"2g":kind==="3g"?"3g":"4g";Object.defineProperty(navigator,"connection",{get:()=>c});window.conn=c;if(kind==="gentle")addEventListener("DOMContentLoaded",()=>document.documentElement.setAttribute("data-gentle-motion",""));},kind);
   await p.goto(base+"tools/");const art=p.locator(".dhc-chamber-art");await art.waitFor({state:"attached"});if(await art.isVisible())await art.scrollIntoViewIfNeeded();
   if(kind==="2g"||kind==="forced"){await p.waitForTimeout(500);assert.equal(await art.locator("canvas").count(),0);assert(!requests.some(u=>/hdc-tools-chamber-motion|hero-sky-state/.test(u)));}
   else{
    await p.waitForFunction(()=>document.querySelector(".dhc-chamber-art")?.dataset.chamberSky&&!document.querySelector(".dhc-chamber-grade")?.hidden);
    assert.equal(await art.getAttribute("data-chamber-moving"),kind==="dynamic"?"true":"false");
    if(kind==="dynamic"){
     await p.evaluate(()=>{window.conn.effectiveType="2g";window.conn.dispatchEvent(new Event("change"));});await p.waitForFunction(()=>document.querySelector(".dhc-chamber-grade")?.hidden);
     await p.evaluate(()=>{window.conn.effectiveType="4g";window.conn.dispatchEvent(new Event("change"));});await p.waitForFunction(()=>!document.querySelector(".dhc-chamber-grade")?.hidden);
     await p.evaluate(()=>document.documentElement.setAttribute("data-gentle-motion",""));await p.waitForFunction(()=>document.querySelector(".dhc-chamber-art")?.dataset.chamberMoving==="false");
     await p.evaluate(()=>document.documentElement.removeAttribute("data-gentle-motion"));await p.waitForFunction(()=>document.querySelector(".dhc-chamber-art")?.dataset.chamberMoving==="true");
    }
   }
   assert.deepEqual(errors,[]);console.log("PASS Tools approved motion policy",kind);
  }finally{await ctx.close();}
 }
 // Render the five actual native Home rooms; compare frame finish tokens and
 // ensure no cold Tools artwork/runtime is loaded by these routes.
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block",reducedMotion:"reduce"});await context.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
 const page=await context.newPage(),requests=[];page.on("request",x=>requests.push(x.url()));
 await page.goto(base);assert.equal(await page.locator("#welcome .ghat-home-frame").evaluate(e=>getComputedStyle(e).borderColor),"rgb(174, 140, 98)");
 for(const r of ["darshan","find","library","reader","panchang"]){
  await page.goto(base+"#"+r);const panel=page.locator("#"+r+" .j-joinery").first();await panel.waitFor();
  const stops=await panel.locator(".j-corner.nw stop").evaluateAll(es=>es.map(x=>x.getAttribute("stop-color")));assert.deepEqual(stops,palette,r);
 }
 assert(!requests.some(u=>/royal-vedic-chamber|hdc-tools-chamber-(?:loader|motion)/.test(u)),"Tools assets must stay off other rooms");
 await context.close();console.log("PASS unified antique champagne-bronze frame on Home/Darshan/Find/Library/Reader/Panchang; Tools runtime scoped");
}finally{await browser.close();server.kill()}
