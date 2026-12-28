/* Compiled production hero regression: only approved rooms, timed gates and static fallback. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream,statSync,readFileSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const build=resolve(process.env.HDC_SITE_DIR||"site"),prefix="/devotional/";
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webmanifest":"application/manifest+json"};
let quietCacheProbe=false;const quietCacheTransfers=[];
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://localhost");if(!u.pathname.startsWith(prefix))return res.writeHead(404).end();
 const p=u.pathname.slice(prefix.length),f=resolve(build,!p||p.endsWith("/")?p+"index.html":p);
 try{if(!f.startsWith(build+sep)||!statSync(f).isFile())throw Error();}catch{return res.writeHead(404).end()}
 const headers={"Content-Type":types[extname(f)]||"application/octet-stream"},stream=createReadStream(f);
 if(quietCacheProbe&&/^assets\/images\/royal-home\/quiet-ghat(?:-960)?\.webp$/.test(p)){
  headers["Cache-Control"]="public, max-age=600";headers["Content-Length"]=String(statSync(f).size);
  let bytes=0;stream.on("data",chunk=>{bytes+=chunk.length;});
  res.on("finish",()=>quietCacheTransfers.push({path:p,bytes,status:res.statusCode}));
 }
 res.writeHead(200,headers);stream.pipe(res);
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
 // Actual source-texture pixels, not a CSS animation-name assertion. Only the
 // cloud clock is controlled in the test response; the approved shaders and
 // all before/after region checks still run in a real WebGL framebuffer.
 for(const [path,width] of [["#welcome",390],["welcome/",1440]]){
  for(const [time,expected,noon] of [["12:30","matched-quiet",true],["19:30","aarti",false],["22:00","matched-quiet",false]]){
   const z=await page(path,{viewport:{width,height:920}});
   await z.p.addInitScript(time=>{const D=Date,stamp=D.parse("2026-12-24T"+time+":00+05:30");window.Date=class extends D{constructor(...a){super(...(a.length?a:[stamp]))}static now(){return stamp}};Object.defineProperty(navigator,"hardwareConcurrency",{get:()=>8});const c=navigator.connection;if(c){Object.defineProperty(c,"saveData",{get:()=>false});Object.defineProperty(c,"effectiveType",{get:()=>"4g"});}},time);
   await z.p.route("**/hdc-home-hero-motion.js",async r=>{
    const response=await r.fetch(),src=await response.text();
    const clock="if(cloudPhase)gl.uniform1f(cloudPhase,(cloudClock%28)*tau/28);";
    const draw="gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return !gl.isContextLost()&&gl.getError()===gl.NO_ERROR;},";
    assert.equal(src.split(clock).length,2,"exact independent cloud clock");
    assert.equal(src.split(draw).length,2,"exact framebuffer draw entry");
    const probe=`if(cloudPhase&&window.__cloudRequest&&scene===window.__cloudRequest.expected&&!!noonTexture===window.__cloudRequest.noon&&window.__cloudRequest.token!==window.__cloudFrame?.token){
      const grab=(x0,x1,y0,y1)=>{
       const x=Math.floor(canvas.width*x0),y=Math.floor(canvas.height*(1-y1));
       const w=Math.floor(canvas.width*x1)-x,h=Math.floor(canvas.height*(1-y0))-y;
       const b=new Uint8Array(w*h*4);gl.readPixels(x,y,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);
       return {w,h,rgba:Array.from(b)};
      };
      window.__cloudFrame={token:window.__cloudRequest.token,scene,noon:!!noonTexture,
        sky:grab(.67,.89,.19,.34),pinned:grab(.15,.28,.18,.30),error:gl.getError()};
     }`;
    await r.fulfill({response,body:src.replace(clock,"if(cloudPhase)gl.uniform1f(cloudPhase,((window.__cloudRequest?.time??cloudClock)%28)*tau/28);") .replace(draw,"gl.drawArrays(gl.TRIANGLE_STRIP,0,4);const valid=!gl.isContextLost()&&gl.getError()===gl.NO_ERROR;if(!valid)return false;"+probe+"return valid;},")});
   });
   await z.start();
   const art=z.p.locator(path==="#welcome"?"#welcome .ghat-home-frame figure":".dhc-ghat-welcome figure");
   await art.scrollIntoViewIfNeeded();
   await z.p.waitForFunction(()=>Array.from(document.querySelectorAll(".hdc-moon-phase-note")).some(e=>e.dataset.moonInstant===new Date().toISOString()));
   await z.p.waitForFunction(()=>!!document.querySelector(".hdc-hero-light[data-running] .hdc-river-texture-canvas:not([hidden])"));
   async function capture(time,token){
    // Permit the approved asset(s) to finish loading before capturing.
    await z.p.evaluate(([time,token,expected,noon])=>window.__cloudRequest={time,token,expected,noon},[time,token,expected,noon]);
    await z.p.waitForFunction(([token,expected,noon])=>window.__cloudFrame?.token===token&&window.__cloudFrame.scene===expected&&window.__cloudFrame.noon===noon,[token,expected,noon]);
    return z.p.evaluate(()=>window.__cloudFrame);
   }
   const a=await capture(0,1),b=await capture(7,2);
   assert.equal(a.error,0);assert.equal(b.error,0);
   const metrics=(p,q)=>{
    assert.equal(p.w,q.w);assert.equal(p.h,q.h);assert(p.w*p.h>=100);
    let changed=0,mae=0,alpha=0;
    for(let i=0;i<p.rgba.length;i+=4){
     let max=0;alpha+=Math.min(p.rgba[i+3],q.rgba[i+3]);
     for(let k=0;k<3;k++){
      // Premultiplied displayed overlay contribution; transparent RGB does
      // not count as visible motion in the protected region.
      const diff=Math.abs(p.rgba[i+k]*p.rgba[i+3]-q.rgba[i+k]*q.rgba[i+3])/255;
      mae+=diff;max=Math.max(max,diff);
     }
     if(max>=2)changed++;
    }
    return {fraction:changed/(p.w*p.h),mae:mae/(3*p.w*p.h),coverage:alpha/(255*p.w*p.h)};
   };
   const sky=metrics(a.sky,b.sky),pin=metrics(a.pinned,b.pinned);
   assert(sky.coverage>.8&&sky.mae>.40&&sky.fraction>.03,JSON.stringify({path,width,time,sky}));
   assert.equal(pin.coverage,0,JSON.stringify({path,width,time,pin}));assert.equal(pin.mae,0);
   // Exact source art stays stationary; existing accessibility policy must
   // stop the actual detailed renderer, not merely fade the cloud pixels.
   await z.p.emulateMedia({reducedMotion:"reduce"});
   await z.p.waitForFunction(()=>!document.querySelector(".hdc-hero-light[data-running]"));
   await z.done();
  }
 }
 // Actual WebGL context loss and restoration: native art must remain visible
 // while resource handles are invalid. The recovered canvas must be a new,
 // successfully rendered generation, not the restored context's stale objects.
 for(const [path,width] of [["#welcome",390],["welcome/",1440]]){
  const z=await page(path,{viewport:{width,height:920}});
  await z.p.addInitScript(()=>{
   Object.defineProperty(navigator,"hardwareConcurrency",{get:()=>8});
   const ActualDate=Date;window.testClock=ActualDate.parse("2026-12-23T04:00:00+05:30");
   window.Date=class extends ActualDate{constructor(...a){super(...(a.length?a:[window.testClock]))}static now(){return window.testClock}};
   window.__seasonTrace=[];
   window.__seasonRecord=(kind,reason,before,after,t,tempo,kept)=>{
    if(kind!=="river"||!after)return;
    window.__seasonTrace.push({reason,before,after,t,tempo,kept});
    if(window.__seasonTrace.length>500)window.__seasonTrace.shift();
   };
  });
  // Observe the actual committed render timeline, with a one-time controlled
  // staged-draw failure (after real WebGL draw, before canvas replacement).
  // Neither the production code nor existing six pixel-mask probes are bypassed.
  await z.p.route("**/javascripts/hdc-home-hero-motion.js",async route=>{
   const response=await route.fetch(),source=await response.text();
   const current="if(good){slot.state=state?{...state}:null;slot.timeline=slot.texture.cloudTimeline();";
   const staged="slot.texture=texture;slot.key=key;slot.state=state?{...state}:null;slot.timeline=texture.cloudTimeline();";
   const draw="valid=!!texture&&texture.draw(t,state);";
   for(const a of [current,staged,draw])assert.equal(source.split(a).length,2,"exact seasonal lifecycle probe anchor");
   await route.fulfill({response,body:source
    .replace(current,'if(good){window.__seasonRecord(kind,"active",slot.timeline,slot.texture.cloudTimeline(),t,state?.season?.cloudTempo||1,true);slot.state=state?{...state}:null;slot.timeline=slot.texture.cloudTimeline();')
    .replace(staged,'window.__seasonRecord(kind,"stage",slot.timeline,texture.cloudTimeline(),t,state?.season?.cloudTempo||1,true);'+staged)
    .replace(draw,draw+'if(kind==="river"&&valid&&slot.timeline&&window.__seasonFailStage){window.__seasonFailStage=false;window.__seasonRecord(kind,"failed",slot.timeline,texture.cloudTimeline(),t,state?.season?.cloudTempo||1,!!safelyRetain&&!canvas.hidden);valid=false;}')});
  });
  await z.start();
  const art=z.p.locator(path==="#welcome"?"#welcome .ghat-home-frame figure":".dhc-ghat-welcome figure");
  await art.scrollIntoViewIfNeeded();
  await z.p.waitForFunction(()=>!!document.querySelector(".hdc-sky-grade-canvas:not([hidden])")&&!!document.querySelector(".hdc-river-texture-canvas:not([hidden])"));
  await z.p.waitForFunction(()=>window.__seasonTrace.some(f=>f.before?.seasonal&&f.t>0.18&&Math.abs(f.tempo-1)>.01));
  const continuous=f=>{
   assert(f.before?.seasonal&&Math.abs(f.tempo-1)>.01,"non-neutral season clock required");
   assert(f.t>=f.before.previous,"no animation-session restart during staged recovery");
   const expected=(f.before.clock+(f.t-f.before.previous)*f.tempo)%28;
   assert(Math.abs(f.after.clock-expected)<1e-8,JSON.stringify({path,width,f,expected}));
   assert.equal(f.after.previous,f.t);
  };
  const beforeLoss=await z.p.evaluate(()=>window.__seasonTrace.length);

  await z.p.evaluate(()=>{
   const canvas=document.querySelector(".hdc-sky-grade-canvas:not([hidden])");
   const gl=canvas.getContext("webgl"),ext=gl.getExtension("WEBGL_lose_context");
   if(!ext)throw Error("WebGL context loss fixture unavailable");
   window.__homeLostCanvas=canvas;window.__homeLoss=ext;window.__homeDidLose=false;
   canvas.addEventListener("webglcontextlost",()=>window.__homeDidLose=true,{once:true});
   ext.loseContext();
  });
  await z.p.waitForFunction(()=>window.__homeDidLose&&document.querySelector(".hdc-sky-grade-canvas")?.hidden&&document.querySelector(".hdc-river-texture-canvas")?.hidden);
  assert.equal(await art.locator("img").first().evaluate(i=>i.naturalWidth>0&&i.getClientRects().length>0),true,"native source art retained");
  await z.p.evaluate(()=>window.__homeLoss.restoreContext());
  await z.p.waitForFunction(()=>{const next=document.querySelector(".hdc-sky-grade-canvas");return next&&next!==window.__homeLostCanvas&&!next.hidden&&!!document.querySelector(".hdc-river-texture-canvas:not([hidden])");});
  assert.equal(await art.locator(".hdc-sky-grade-canvas").count(),1);
  assert.equal(await art.locator(".hdc-river-texture-canvas").count(),1);
  await z.p.waitForFunction(n=>window.__seasonTrace.slice(n).some(f=>f.reason==="stage"&&f.before?.seasonal),beforeLoss);
  const recovered=await z.p.evaluate(n=>window.__seasonTrace.slice(n).find(f=>f.reason==="stage"&&f.before?.seasonal),beforeLoss);
  continuous(recovered);
  // Normal resize should retain the old valid generation until replacement.
  await z.p.setViewportSize({width:width===390?430:1280,height:920});
  await z.p.waitForFunction(()=>!!document.querySelector(".hdc-sky-grade-canvas:not([hidden])")&&!!document.querySelector(".hdc-river-texture-canvas:not([hidden])"));
  // A further width change forces a fresh stage. Inject one honest failure;
  // its private clock must not replace the previous committed timeline.
  await z.p.evaluate(()=>{window.__seasonFailStage=true;window.__seasonTrace=[];});
  await z.p.setViewportSize({width:width===390?500:700,height:920});
  await art.scrollIntoViewIfNeeded();
  await z.p.waitForFunction(()=>{const a=window.__seasonTrace,i=a.findIndex(f=>f.reason==="failed");return i>=0&&a.slice(i+1).some(f=>f.reason==="stage");});
  const replay=await z.p.evaluate(()=>{const a=window.__seasonTrace,i=a.findIndex(f=>f.reason==="failed");return {failed:a[i],recovered:a.slice(i+1).find(f=>f.reason==="stage")};});
  assert(replay.failed.kept,"last valid canvas remained visible during staged failure");
  assert.deepEqual(replay.recovered.before,replay.failed.before,"failed stage did not commit its private clock");
  continuous(replay.failed);continuous(replay.recovered);
  await z.p.emulateMedia({reducedMotion:"reduce"});
  await z.p.waitForFunction(()=>!document.querySelector(".hdc-hero-light[data-running]"));
  await z.done();
 }
 const noGl=await page("#welcome");
 await noGl.p.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   if(type==="webgl"||type==="experimental-webgl")return null;
   return get.call(this,type,...args);
  };
 });
 await noGl.start();const fallback=noGl.p.locator("#welcome .ghat-home-frame figure");
 await fallback.scrollIntoViewIfNeeded();
 await noGl.p.waitForFunction(()=>document.querySelector(".hdc-sky-grade-canvas")?.hidden&&document.querySelector(".hdc-moon-phase-note")?.dataset.moonInstant);
 assert.equal(await fallback.locator("img").first().evaluate(i=>i.naturalWidth>0&&i.getClientRects().length>0),true);
 assert.equal(await fallback.locator(".hdc-river-texture-canvas:not([hidden])").count(),0);
 await noGl.done();
 // Actual isolated foreground flame framebuffer. The existing day/night,
 // six Cloud masks, Aarti windows and graphics recovery profiles above remain.
 for(const [path,width,time,mode] of [
  ["#welcome",390,"04:00","lit"],
  ["welcome/",1440,"07:25","lit"],
  ["#welcome",390,"12:15","unlit"],
  ["welcome/",1440,"19:30","aarti"],
  ["#welcome",390,"21:15","lit"],
  ["#welcome",390,"04:00","no-webgl"]
 ]){
  const z=await page(path,{viewport:{width,height:920}});
  await z.p.addInitScript(({time,mode})=>{
   Object.defineProperty(navigator,"hardwareConcurrency",{get:()=>8});
   const ActualDate=Date;window.testClock=ActualDate.parse("2026-12-23T"+time+":00+05:30");
   window.Date=class extends ActualDate{constructor(...a){super(...(a.length?a:[window.testClock]))}static now(){return window.testClock}};
   if(mode==="no-webgl"){
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==="webgl"||type==="experimental-webgl")return null;return get.call(this,type,...args)};
   }
  },{time,mode});
  // Measure the actual dedicated draw only: take the 2D framebuffer before
  // and after it. Water, moving visitors and clouds cannot create a false pass.
  await z.p.route("**/javascripts/hdc-home-hero-motion.js",async route=>{
   const response=await route.fetch(),source=await response.text();
   const marker="foregroundDiyas(record,t);";
   assert.equal(source.split(marker).length,2,"exact foreground diya draw entry");
   const probe=`const req=window.__diyaRequest,sky=record.phase?.sky;
    const nozzle=!!record.gradeTexture?.noonReady&&!record.gradeCanvas?.hidden;
    const displayed=record.quietImage?.naturalWidth?record.quietImage:record.image,displayAsset=displayed?.currentSrc||displayed?.src||"";
     const displayDecoded=displayed?.complete&&displayed.naturalWidth>0&&displayed.naturalHeight>0&&/\\/quiet-ghat(?:-960)?\\.webp(?:$|\\?)/.test(displayAsset);
     // No source decode is required for an intentionally unlit noon frame.
     const canonical=req?.mode==="unlit"?null:foregroundDiyaSource(record);
     const source=canonical?.img||displayed,asset=canonical?.asset||displayAsset;
     const decoded=req?.mode==="unlit"?displayDecoded:!!canonical;
     const ready=decoded&&sky&&((req?.mode==="unlit"&&nozzle&&sky.highDay>.99)||(req?.mode==="aarti"&&record.activeAarti&&sky.ritualActive&&!record.gradeCanvas?.hidden)||(req?.mode==="no-webgl"&&record.gradeCanvas?.hidden)||(req?.mode==="lit"&&!record.gradeCanvas?.hidden));
    if(req&&ready&&record.scene==="welcome"&&window.__diyaFrame?.token!==req.token){
     const before=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     const started=performance.now();foregroundDiyas(record,req.time);const cost=performance.now()-started;
     const after=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     const lamps=foregroundDiyaROIs.map(([cx,top,wick,rx])=>({cx,top,wick,rx,changed:0,max:0,total:0}));
     let exterior=0;
     for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
      const i=(y*canvas.width+x)*4,delta=Math.max(...[0,1,2,3].map(k=>Math.abs(after[i+k]-before[i+k])));
      if(!delta)continue;
      const u=(x+.5)/canvas.width,v=(y+.5)/canvas.height;
      const local=lamps.filter(l=>{const h=l.wick-l.top;return Math.abs(u-l.cx)<=l.rx*1.65+1/canvas.width&&v>=l.top-h*.23-1/canvas.height&&v<=l.wick+.004+1/canvas.height;});
      if(!local.length){exterior++;continue}
      for(const l of local){if(delta>=2)l.changed++;l.max=Math.max(l.max,delta);l.total+=delta;}
     }
     window.__diyaFrame={token:req.token,mode:req.mode,lamps,exterior,cost,nozzle,sky:sky.name,highDay:sky.highDay,ritual:!!sky.ritualActive,source:record.diyaSprites?.length||0,asset,width:source.naturalWidth,height:source.naturalHeight,quiet:record.quietImage===source,displayWidth:displayed.naturalWidth,displayHeight:displayed.naturalHeight,standalone:source!==displayed,maskStats:record.__testDiyaMaskStats||[]};
    }else foregroundDiyas(record,t);`;
   const maskMarker="if(weight<80||peak<240)continue;",catchMarker="}catch{} // A missing/tainted image remains its untouched static original.";
    assert.equal(source.split(maskMarker).length,2);assert.equal(source.split(catchMarker).length,2);
    const instrumented=source.replace(maskMarker,"(record.__testDiyaMaskStats??=[]).push({asset:img.currentSrc||img.src,cx,weight,peak,accepted:weight>=80&&peak>=240});"+maskMarker)
     .replace(catchMarker,"}catch(error){(record.__testDiyaMaskStats??=[]).push({asset:img.currentSrc||img.src,cx,error:String(error)});} // Evidence only.");
    await route.fulfill({response,body:instrumented.replace(marker,probe)});
  });
  await z.start();const art=z.p.locator(path==="#welcome"?"#welcome .ghat-home-frame figure":".dhc-ghat-welcome figure");
  await art.scrollIntoViewIfNeeded();
  await z.p.waitForFunction(()=>!!document.querySelector(".hdc-hero-light[data-running]")&&!!document.querySelector(".hdc-moon-phase-note")?.dataset.moonInstant);
  async function capture(time,token){
   await z.p.evaluate(([time,token,mode])=>window.__diyaRequest={time,token,mode},[time,token,mode]);
   await z.p.waitForFunction(token=>window.__diyaFrame?.token===token,token);
   return z.p.evaluate(()=>window.__diyaFrame);
  }
  const frames=[await capture(.11,1),await capture(.37,2),await capture(.68,3)];
  for(const f of frames){
   assert.equal(f.exterior,0,JSON.stringify({path,width,time,f}));
   assert(f.cost<12,JSON.stringify({path,width,time,cost:f.cost}));
   if(mode==="unlit"){assert(f.nozzle&&f.highDay>.99);assert(f.lamps.every(l=>l.changed===0&&l.total===0));}
   else {assert.equal(f.source,3,JSON.stringify({path,width,time,f}));const expectedSize=/\/quiet-ghat-960\.webp(?:$|\?)/.test(f.asset)?[959,540]:[1672,941];assert.deepEqual([f.width,f.height],expectedSize,JSON.stringify(f));assert(f.lamps.every(l=>l.changed>=3&&l.max>=15),JSON.stringify({path,width,time,f}));}
  }
  if(mode!=="unlit")for(let i=0;i<3;i++)assert(new Set(frames.map(f=>f.lamps[i].total)).size>=2,"each actual diya changes independently over time");
  if(mode==="aarti")assert(frames.every(f=>f.ritual));
  await z.p.emulateMedia({reducedMotion:"reduce"});
  await z.p.waitForFunction(()=>!document.querySelector(".hdc-hero-light[data-running]"));
  await z.done();
 }
 // Normal browser-cache qualification: no Playwright routing (routing
 // disables Chromium HTTP cache). This local fixture serves the exact two
 // approved quiet assets with an explicit normal freshness window; report
 // only the actual completed server transfers, not a claim about CDN headers.
 quietCacheProbe=true;
 const cacheBrowser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined,args:["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"]});
 try{
  const c=await cacheBrowser.newContext({viewport:{width:390,height:900},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:"block"});
  await c.addInitScript(()=>{
   const D=Date,stamp=D.parse("2026-12-24T04:00:00+05:30");window.Date=class extends D{constructor(...a){super(...(a.length?a:[stamp]))}static now(){return stamp}};
   Object.defineProperty(navigator,"hardwareConcurrency",{get:()=>8});
   const connection=navigator.connection;if(connection){Object.defineProperty(connection,"saveData",{get:()=>false});Object.defineProperty(connection,"effectiveType",{get:()=>"4g"});}
  });
  const home=await c.newPage(),errors=[];home.on("pageerror",e=>errors.push(e.message));
  async function visibleFlames(p,path){
   const art=p.locator(path==="#welcome"?"#welcome .ghat-home-frame figure":".dhc-ghat-welcome figure");
   await art.scrollIntoViewIfNeeded();
   const display=await art.locator('img').first().evaluate(async img=>{
    await img.decode();return {asset:img.currentSrc||img.src,width:img.naturalWidth,height:img.naturalHeight};
   });
   assert(/\/royal-home\/quiet-ghat(?:-960)?\.webp(?:$|\?)/.test(display.asset),JSON.stringify(display));
   await art.locator(".hdc-hero-light[data-running] .hdc-scene-motion-canvas").waitFor({state:"visible"});
   await p.waitForFunction(selector=>{
    const canvas=document.querySelector(selector),ctx=canvas?.getContext("2d");
    if(!ctx||!canvas.width||!canvas.height)return false;
    const {width:w,height:h}=canvas,rois=[[.185,.872,.903,.009],[.206,.853,.881,.008],[.223,.834,.859,.007]];
    return rois.every(([cx,top,wick,rx])=>{
     const x=Math.max(0,Math.floor((cx-rx)*w)),y=Math.max(0,Math.floor(top*h));
     const rw=Math.max(1,Math.ceil(2*rx*w)),rh=Math.max(1,Math.ceil((wick-top)*h));
     const d=ctx.getImageData(x,y,rw,rh).data;let warm=0;
     for(let i=0;i<d.length;i+=4)if(d[i+3]>10&&d[i]>145&&d[i]>d[i+2]+8)warm++;
     return warm>=3;
    });
   },path==="#welcome"?"#welcome .ghat-home-frame figure .hdc-scene-motion-canvas":".dhc-ghat-welcome figure .hdc-scene-motion-canvas",{timeout:30000});
   const timing=await p.evaluate(asset=>performance.getEntriesByName(asset,"resource").map(e=>({transferSize:e.transferSize,encodedBodySize:e.encodedBodySize,decodedBodySize:e.decodedBodySize})),display.asset);
   assert(timing.length>0,"Normal resource timing unavailable for "+display.asset);
   assert(timing.some(e=>e.encodedBodySize>0),"No actual encoded body size for "+display.asset);
   return {display,timing};
  }
  await home.goto(base+"#welcome",{waitUntil:"domcontentloaded"});
  const cold=await visibleFlames(home,"#welcome");
  assert(/\/quiet-ghat-960\.webp$/.test(cold.display.asset)&&cold.display.width<959,"Cold mobile profile must exercise actual density-adjusted source: "+JSON.stringify(cold));
  assert(cold.timing.some(e=>e.transferSize>0),"Cold asset network transfer must be observed");
  const compact="assets/images/royal-home/quiet-ghat-960.webp",full="assets/images/royal-home/quiet-ghat.webp";
  const countFor=path=>quietCacheTransfers.filter(e=>e.path===path).length;
  assert.equal(countFor(compact),1,JSON.stringify(quietCacheTransfers));
  await home.setViewportSize({width:1440,height:920});
  const wider=await visibleFlames(home,"#welcome");
  await home.setViewportSize({width:390,height:900});
  const returned=await visibleFlames(home,"#welcome");
  const other=await c.newPage();other.on("pageerror",e=>errors.push(e.message));
  await other.goto(base+"welcome/",{waitUntil:"domcontentloaded"});
  const warm=await visibleFlames(other,"welcome/");
  assert.equal(countFor(compact),1,"Compact URL transferred again on warm normal navigation: "+JSON.stringify(quietCacheTransfers));
  assert(countFor(full)<=1,"Full URL transferred repeatedly: "+JSON.stringify(quietCacheTransfers));
  assert(quietCacheTransfers.every(e=>[compact,full].includes(e.path)&&e.status===200&&e.bytes===statSync(resolve(build,e.path)).size&&e.bytes>0),JSON.stringify(quietCacheTransfers));
  assert.deepEqual(errors,[]);
  console.log("Native diya normal-cache actual transfer evidence:",JSON.stringify({cold,wider,returned,warm,serverTransfers:quietCacheTransfers}));
  await c.close();count++;
 }finally{await cacheBrowser.close();quietCacheProbe=false;}
 // Install from an unrelated direct page; only the compact quiet artwork may
 // be in the versioned shell. Visit Welcome online and verify lazy sky cache.
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"allow",reducedMotion:"reduce"});
 const wp=await c.newPage();
 await wp.goto(base+"about/",{waitUntil:"domcontentloaded"});
 await wp.evaluate(()=>navigator.serviceWorker.ready);
 await wp.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const demand=["javascripts/hdc-home-hero-loader.js","javascripts/hdc-home-hero-motion.js","stylesheets/hdc-home-hero-motion.css","assets/panchang/hero-sky-state.mjs","assets/panchang/hero-season-state.mjs","javascripts/hdc-find-hero-loader.js","javascripts/hdc-find-hero-motion.js","stylesheets/hdc-find-hero-motion.css","assets/images/dhc-find-hero-960.webp",...["quiet-ghat","evening-aarti","ghat-puja","ghat-activities","noon-ghat"].flatMap(n=>["","-960"].map(v=>"assets/images/royal-home/"+n+v+".webp"))].filter(p=>!p.endsWith("quiet-ghat-960.webp"));
 // The unrelated About page must not precache any newly approved optional room assets.
 demand.push("javascripts/hdc-library-hero-loader.js","javascripts/hdc-library-hero-motion.js","stylesheets/hdc-library-hero-motion.css","javascripts/hdc-tools-chamber-loader.js","javascripts/hdc-tools-chamber-motion.js","assets/images/royal-vedic-chamber.webp","assets/images/royal-vedic-chamber-960.webp");
 const cached=async path=>wp.evaluate(async url=>Boolean(await caches.match(url)),base+path);
 for(const path of demand)assert.equal(await cached(path),false,"cold optional cache: "+path);
 assert.equal(await cached("assets/images/royal-home/quiet-ghat-960.webp"),true);
 await wp.goto(base+"welcome/",{waitUntil:"domcontentloaded"});
 await wp.locator(".dhc-ghat-welcome figure").scrollIntoViewIfNeeded();
 await wp.waitForFunction(()=>!!document.querySelector(".hdc-moon-phase-note")?.dataset.moonInstant);
 await wp.waitForFunction(async url=>Boolean(await caches.match(url)),base+"assets/panchang/hero-sky-state.mjs");
 await wp.waitForFunction(async url=>Boolean(await caches.match(url)),base+"assets/panchang/hero-season-state.mjs");
 const names=await wp.evaluate(()=>caches.keys());
 assert(names.some(n=>n.startsWith("udhc-runtime-")));
 await c.close();count++;
 console.log("Approved Home/Find compiled scope, timed gates, static and data-saving checks passed:",count);
}finally{await browser.close();server.close()}
