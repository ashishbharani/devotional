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
  if(time==="08:00"||time==="12:30"||time==="19:30"||time==="21:05"){
   await z.p.waitForFunction(()=>document.querySelector(".hdc-moon-phase-note")?.dataset.illustrativeStars!==undefined);
   const starCount=Number(await z.p.locator(".hdc-moon-phase-note").first().getAttribute("data-illustrative-stars"));
   if(time==="08:00"||time==="12:30")assert.equal(starCount,0,"no daylight stars");
   else{
    assert(starCount>3&&starCount<=78,"restrained actual night star field");
    // No pale blurred synthetic daytime wisp over the source night sky.
    await z.p.waitForFunction(()=>{const canvas=document.querySelector(".hdc-season-layer[data-scene='welcome']");if(!canvas)return false;
     const data=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;let sky=0,fog=0;
     for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){const a=data[(y*canvas.width+x)*4+3];if(y<canvas.height*.4)sky=Math.max(sky,a);if(y>canvas.height*.8)fog=Math.max(fog,a);}return sky===0&&fog>0;});
   }
  }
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
    const clock="if(cloudPhase)gl.uniform1f(cloudPhase,(t%28)*tau/28);";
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
        sky:grab(.67,.89,.19,.34),leftSky:grab(.477,.552,.154,.275),
        upperSky:grab(.595,.940,.020,.105),lowerSky:grab(.68,.94,.377,.435),
        rightSky:grab(.929,.978,.17,.35),pinned:grab(.15,.28,.18,.30),error:gl.getError()};
     }`;
    await r.fulfill({response,body:src.replace(clock,"if(cloudPhase)gl.uniform1f(cloudPhase,((window.__cloudRequest?.time??t)%28)*tau/28);") .replace(draw,"gl.drawArrays(gl.TRIANGLE_STRIP,0,4);const valid=!gl.isContextLost()&&gl.getError()===gl.NO_ERROR;if(!valid)return false;"+probe+"return valid;},")});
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
   // The formerly stationary left, upper, lower and right cloud bands
   // must also move on the actual hosted browser route and both layouts.
   for(const name of ["leftSky","upperSky","lowerSky","rightSky"]){
    const m=metrics(a[name],b[name]);
    assert(m.coverage>.65&&m.mae>.20&&m.fraction>.02,JSON.stringify({path,width,time,name,m}));
   }
   assert.equal(pin.coverage,0,JSON.stringify({path,width,time,pin}));assert.equal(pin.mae,0);
   // Exact source art stays stationary; existing accessibility policy must
   // stop the actual detailed renderer, not merely fade the cloud pixels.
   await z.p.emulateMedia({reducedMotion:"reduce"});
   await z.p.waitForFunction(()=>!document.querySelector(".hdc-hero-light[data-running]"));
   await z.done();
  }
 }
 // Native source/destination water registration. Compile the exact approved
 // shader factory on a disposable local document; exclude activity, daylight
 // micro-ripples, flames and clouds from these lower-shore alpha witnesses.
 {
  const z=await page("__water-registration-proof/");
  await z.p.route(base+"__water-registration-proof/",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><meta charset=utf-8><title>Water registration proof</title>"}));
  await z.start();
  const source=readFileSync(resolve(build,"javascripts/hdc-home-hero-motion.js"),"utf8");
  const first=source.indexOf(" function buildSceneTexture("),last=source.indexOf(" // Presentation and resource ownership",first);
  assert(first>=0&&last>first,"exact source shader factory boundaries");
  const result=await z.p.evaluate(async({factory,base})=>{
   const buildSceneTexture=new Function("const tau=Math.PI*2;"+factory+";return buildSceneTexture;")();
   const load=name=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=base+"assets/images/royal-home/"+name+"-960.webp";});
   const [quiet,aarti]=await Promise.all(["quiet-ghat","evening-aarti"].map(load));
   const result=[];
   for(const [scene,points] of [
     ["welcome",[[748,491],[773,507],[802,526],[821,539]]],
     ["matched-quiet",[[754,489],[776,508],[789,526],[757,490]]],
     ["aarti",[[760,490],[778,508],[789,525],[761,490]]]
   ]){
    const canvas=document.createElement("canvas");canvas.width=960;canvas.height=540;
    const texture=buildSceneTexture(canvas,scene==="aarti"?aarti:quiet,scene,quiet);
    if(!texture)throw Error("Water shader unavailable "+scene);
    const gl=canvas.getContext("webgl"),alphas=[],open=[];
    for(let i=0;i<points.length;i++){
     if(!texture.draw(i,{grade:[.7,.8,.9],cloudGrade:[1,1,1],suppressSun:1,reflectionKeep:0,highDay:0,ritualActive:false,bathers:false,boats:false,puja:false,gatherProgress:0}))throw Error("Water draw failed "+scene);
     const [x,y]=points[i],sample=new Uint8Array(4),deep=new Uint8Array(4);
     // Probe points are at least .004 source UV inside the protected shore;
     // before the correction they contributed alpha 57–137 to the overlay.
     gl.readPixels(x,539-y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,sample);
     gl.readPixels(910,539-410,1,1,gl.RGBA,gl.UNSIGNED_BYTE,deep);
     if(gl.getError()!==gl.NO_ERROR)throw Error("Water readback error");
     alphas.push(sample[3]);open.push(Array.from(deep));
    }
    result.push({scene,alphas,open});
    texture.dispose();gl.getExtension("WEBGL_lose_context")?.loseContext();
   }
   return result;
  },{factory:source.slice(first,last),base});
  assert.equal(result.length,3);
  for(const {scene,alphas,open} of result){
   assert.equal(alphas.length,4);
   assert(alphas.every(a=>a<=2),JSON.stringify({scene,alphas,reason:"protected source sample entered water overlay"}));
   assert(open.every(r=>r[3]>=245)&&new Set(open.map(r=>r.slice(0,3).join(","))).size>=2,JSON.stringify({scene,open,reason:"deep water must remain visibly animated"}));
  }
  console.log("PASS native water source registration: 12 protected samples transparent; all three open-water motions preserved");
  // Inspect the actual boat layer on the same shader, not a hand-drawn path:
  // change only its final output in this disposable diagnostic document.
  const factory=source.slice(first,last);
  // Isolate sky alpha from the independent foliage/river/ritual overlays;
  // native proof that structures and horizon remain pinned while all
  // five visible sky bands are animated in the three registered scenes.
  let cloudFactory=factory;
  for(const [out,replacement] of [
   ["gl_FragColor=vec4(mix(river,sky,step(mask,skyMask)),total*.98);","gl_FragColor=vec4(sky,skyMask);"],
   ["gl_FragColor=vec4(mix(moving,act.rgb,act.a),max(movement,max(cover,act.a)));","gl_FragColor=vec4(sky,skyMask);"],
   ["gl_FragColor=vec4(mix(scene,act.rgb,act.a),max(movement,max(cover,act.a)));","gl_FragColor=vec4(aartiBase(cloud.xy),cloud.z);"]
  ]){assert.equal(cloudFactory.split(out).length,2,"exact cloud output witness");cloudFactory=cloudFactory.replace(out,replacement);}
  const cloudExtent=await z.p.evaluate(async({factory,base})=>{
   const buildSceneTexture=new Function("const tau=Math.PI*2;"+factory+";return buildSceneTexture;")();
   const load=name=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=base+"assets/images/royal-home/"+name+"-960.webp";});
   const [quiet,aarti,noon]=await Promise.all(["quiet-ghat","evening-aarti","noon-ghat"].map(load));
   const bounds={left:[.477,.552,.154,.275],upper:[.595,.940,.020,.105],central:[.67,.89,.19,.34],lower:[.68,.94,.377,.435],right:[.929,.978,.17,.35]};
   const pins=[[375,75],[455,25],[426,183],[518,203],[584,250],[655,268],[850,280],[935,285],[805,335],[300,330]],results=[];
   for(const [scene,highDay] of [["welcome",0],["matched-quiet",1],["aarti",0]]){
    const c=document.createElement("canvas");c.width=960;c.height=540;
    const t=buildSceneTexture(c,scene==="aarti"?aarti:quiet,scene,quiet,null,null,noon);
    if(!t)throw Error("Cloud shader missing "+scene);
    const gl=c.getContext("webgl"),frames=[],state={grade:highDay?[1.07,1.15,1.20]:[.62,.74,.86],cloudGrade:[1,1,1],suppressSun:1,reflectionKeep:0,highDay,ritualActive:false,bathers:false,boats:false,puja:false,gatherProgress:0,nightSky:0};
    for(const phase of [0,7,14,21]){if(!t.draw(phase,state))throw Error("Cloud shader draw failed");const a=new Uint8Array(960*540*4);gl.readPixels(0,0,960,540,gl.RGBA,gl.UNSIGNED_BYTE,a);if(gl.getError()!==gl.NO_ERROR)throw Error("Cloud framebuffer readback");frames.push(a);}
    const metrics={};for(const [name,[x0,x1,y0,y1]] of Object.entries(bounds)){
     let n=0,coverage=0,changed=0,mae=0;const a=frames[1],b=frames[3];
     for(let y=Math.floor(y0*540);y<Math.floor(y1*540);y++)for(let x=Math.floor(x0*960);x<Math.floor(x1*960);x++){
      const i=((539-y)*960+x)*4;coverage+=Math.min(a[i+3],b[i+3])/255;n++;let d=0;
      for(let k=0;k<3;k++){const q=Math.abs(a[i+k]*a[i+3]-b[i+k]*b[i+3])/255;d=Math.max(d,q);mae+=q;}changed+=d>=2;
     }metrics[name]={coverage:coverage/n,fraction:changed/n,mae:mae/(3*n)};
    }
    const protectedAlpha=pins.map(([x,y])=>Math.max(...frames.map(a=>a[((539-y)*960+x)*4+3])));
    results.push({scene,metrics,protectedAlpha});t.dispose();gl.getExtension("WEBGL_lose_context")?.loseContext();
   }return results;
  },{factory:cloudFactory,base});
  for(const row of cloudExtent){assert.equal(row.protectedAlpha.length,10);assert(row.protectedAlpha.every(a=>a<=2),JSON.stringify(row));for(const m of Object.values(row.metrics))assert(m.coverage>.65&&m.fraction>.025&&m.mae>.25,JSON.stringify(row));}
  console.log("PASS native five-region cloud extent and 30 protected skyline witnesses");
  // The earlier renderer left a stationary band below the distant bank.
  // Verify expanded open water and the independent Aarti smoke without
  // counting unrelated sky, boats, lamp or crowd animation as motion.
  let riverFactory=factory;
  for(const [out,replacement] of [
   ["gl_FragColor=vec4(mix(river,sky,step(mask,skyMask)),total*.98);","gl_FragColor=vec4(river,mask);"],
   ["gl_FragColor=vec4(mix(moving,act.rgb,act.a),max(movement,max(cover,act.a)));","gl_FragColor=vec4(river,mask);"],
   ["gl_FragColor=vec4(mix(scene,act.rgb,act.a),max(movement,max(cover,act.a)));","gl_FragColor=vec4(river,mask);"]
  ]){assert.equal(riverFactory.split(out).length,2);riverFactory=riverFactory.replace(out,replacement);}
  const smokeOut="gl_FragColor=applyAartiSmoke(gl_FragColor,p);";
  assert.equal(factory.split(smokeOut).length,2);
  const smokeFactory=factory.replace(smokeOut,"gl_FragColor=applyAartiSmoke(vec4(0.),p);");
  const airWater=await z.p.evaluate(async({riverFactory,smokeFactory,base})=>{
   const load=n=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=base+"assets/images/royal-home/"+n+"-960.webp";});
   const [quiet,aarti,noon]=await Promise.all(["quiet-ghat","evening-aarti","noon-ghat"].map(load));
   const out=[],waterBoxes={farRight:[.915,.975,.577,.600],middleFar:[.70,.79,.588,.608],openRight:[.92,.97,.80,.93]},plumeBoxes={first:[.375,.438,.335,.428],second:[.449,.503,.397,.478],third:[.486,.534,.44,.507],fourth:[.542,.586,.477,.536]};
   for(const type of ["water","smoke"]){
    const buildSceneTexture=new Function("const tau=Math.PI*2;"+(type==="water"?riverFactory:smokeFactory)+";return buildSceneTexture;")();
    for(const scene of type==="water"?["welcome","matched-quiet","aarti"]:["aarti"]){
     const c=document.createElement("canvas");c.width=960;c.height=540;
     const t=buildSceneTexture(c,scene==="aarti"?aarti:quiet,scene,quiet,null,null,noon);if(!t)throw Error("Air/water shader compile");
     const gl=c.getContext("webgl"),state={grade:[.70,.78,.86],cloudGrade:[1,1,1],suppressSun:1,reflectionKeep:0,highDay:0,ritualActive:type==="smoke",bathers:false,boats:false,puja:false,gatherProgress:0,nightSky:0};
     const frames=[];for(const time of [0,2,4,6,8]){if(!t.draw(time,state))throw Error("Air/water shader draw");const a=new Uint8Array(960*540*4);gl.readPixels(0,0,960,540,gl.RGBA,gl.UNSIGNED_BYTE,a);if(gl.getError()!==gl.NO_ERROR)throw Error("Air/water read");frames.push(a);}
     const metrics={};for(const [n,[x0,x1,y0,y1]] of Object.entries(type==="smoke"?plumeBoxes:waterBoxes)){
      let npx=0,max=0,sum=0,change=0;
      for(let y=Math.floor(y0*540);y<Math.floor(y1*540);y++)for(let x=Math.floor(x0*960);x<Math.floor(x1*960);x++){
       const i=((539-y)*960+x)*4;npx++;max=Math.max(max,...frames.map(a=>a[i+3]));sum+=Math.min(frames[0][i+3],frames[1][i+3])/255;
       let d=0;for(let k=0;k<4;k++){const vals=frames.map(a=>k===3?a[i+k]:a[i+k]*a[i+3]/255);d=Math.max(d,Math.max(...vals)-Math.min(...vals));}change+=d>=2;
      }metrics[n]={maxAlpha:max,coverage:sum/npx,changed:change/npx};
     }
     const pins=(type==="smoke"?[[300,50],[100,250],[750,150],[850,350],[880,500]]:[[820,320],[810,320],[955,290],[700,280],[300,300],[400,400],[740,520]]).map(([x,y])=>Math.max(...frames.map(a=>a[((539-y)*960+x)*4+3])));
     let disabledMax=0;if(type==="smoke"){t.draw(4,{...state,ritualActive:false});const a=new Uint8Array(960*540*4);gl.readPixels(0,0,960,540,gl.RGBA,gl.UNSIGNED_BYTE,a);for(let i=3;i<a.length;i+=4)disabledMax=Math.max(disabledMax,a[i]);}
     out.push({type,scene,metrics,pins,disabledMax});t.dispose();gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
   }return out;
  },{riverFactory,smokeFactory,base});
  assert.equal(airWater.length,4);
  for(const r of airWater){
   assert(r.pins.every(a=>a<=2),JSON.stringify(r));
   if(r.type==="water")assert(Object.values(r.metrics).every(m=>m.coverage>.35&&m.changed>.03),JSON.stringify(r));
   else assert(r.disabledMax===0&&Object.values(r.metrics).every(m=>m.maxAlpha>=12&&m.changed>.025),JSON.stringify(r));
  }
  console.log("PASS native expanded far-river coverage, protected boat/shore points and four Aarti smoke plumes");
  const output="gl_FragColor=vec4(mix(moving,act.rgb,act.a),max(movement,max(cover,act.a)));";
  assert.equal(factory.split(output).length,2,"exact matched-quiet output for isolated boat diagnostic");
  const boatResult=await z.p.evaluate(async({factory,base})=>{
   const buildSceneTexture=new Function("const tau=Math.PI*2;"+factory+";return buildSceneTexture;")();
   const load=name=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=base+"assets/images/royal-home/"+name+"-960.webp";});
   const [quiet,activity,noon]=await Promise.all(["quiet-ghat","ghat-activities","noon-ghat"].map(load));
   const results=[];
   for(const highDay of [0,1]){
    const canvas=document.createElement("canvas");canvas.width=960;canvas.height=540;
    const texture=buildSceneTexture(canvas,quiet,"matched-quiet",quiet,activity,null,noon);
    if(!texture||!texture.noonReady||!texture.draw(0,{grade:[.7,.8,.9],cloudGrade:[1,1,1],suppressSun:1,reflectionKeep:0,highDay,ritualActive:false,bathers:false,boats:true,puja:false,gatherProgress:0}))throw Error("boat layer draw failed");
    const gl=canvas.getContext("webgl"),read=points=>points.map(([x,y])=>{
     const rgba=new Uint8Array(4);gl.readPixels(x,539-y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
     if(gl.getError()!==gl.NO_ERROR)throw Error("boat readback failed");
     return Array.from(rgba);
    });
    // Each of three original boat footprints contains quiet-water witnesses
    // with source RGB distance <.01 and subject witnesses with distance >.32.
    results.push({highDay,background:read([[677,335],[861,374],[929,316]]),subject:read([[725,340],[849,369],[919,321]])});
    texture.dispose();gl.getExtension("WEBGL_lose_context")?.loseContext();
   }
   return results;
  },{factory:factory.replace(output,"gl_FragColor=vec4(act.rgb,act.a);"),base});
  assert.equal(boatResult.length,2);
  for(const {highDay,background,subject} of boatResult){
   assert(background.every(r=>r[3]<=2),JSON.stringify({highDay,background,reason:"boat patch must not carry unrelated water"}));
   assert(subject.every(r=>r[3]>=245),JSON.stringify({highDay,subject,reason:"painted boat subject must remain visible"}));
  }
  console.log("PASS native boat source matte: six background samples removed, six boat subject samples retained in daylight and dusk");
  // Actual original artwork: independent gestures and a deep-night-only
  // chromatic correction. Check framebuffer regions, not CSS animation names.
  const refinement=await z.p.evaluate(async({factory,base})=>{
   const buildSceneTexture=new Function("const tau=Math.PI*2;"+factory+";return buildSceneTexture;")();
   const load=name=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=base+"assets/images/royal-home/"+name+"-960.webp";});
   const [quiet,puja,noon]=await Promise.all(["quiet-ghat","ghat-puja","noon-ghat"].map(load));
   const canvas=document.createElement("canvas");canvas.width=960;canvas.height=540;
   const texture=buildSceneTexture(canvas,quiet,"matched-quiet-static",quiet,null,puja,noon);
   if(!texture)throw Error("Refinement shader missing");
   const gl=canvas.getContext("webgl"),state={grade:[.36,.47,.69],cloudGrade:[1,1,1],suppressSun:1,reflectionKeep:0,highDay:0,ritualActive:false,bathers:false,boats:false,puja:false,gatherProgress:0,nightSky:0};
   function render(t,override){if(!texture.draw(t,{...state,...override}))throw Error("Refinement draw failed");const bytes=new Uint8Array(960*540*4);gl.readPixels(0,0,960,540,gl.RGBA,gl.UNSIGNED_BYTE,bytes);if(gl.getError()!==gl.NO_ERROR)throw Error("Refinement readback failed");return bytes;}
   function changes(a,b,region){let changed=0,outside=0,warm=0,afterWarm=0;for(let y=0;y<540;y++)for(let x=0;x<960;x++){const i=((539-y)*960+x)*4;const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));if(d>1){changed++;if(!region(x,y))outside++;}if(x>=610&&x<895&&y>=120&&y<260){warm+=a[i]-a[i+2];afterWarm+=b[i]-b[i+2];}}return {changed,outside,warm,afterWarm};}
   const before=render(0,{}),night=render(0,{nightSky:1});
   const nightResult=changes(before,night,(x,y)=>x>=450&&y<=291);
   const prayer={grade:[1.07,1.15,1.2],highDay:1,puja:true},original=render(0,prayer);
   const motion=[2,4,6].map(t=>changes(original,render(t,prayer),(x,y)=>x>=105&&x<=450&&y>=210&&y<=410));
   texture.dispose();gl.getExtension("WEBGL_lose_context")?.loseContext();
   return {nightResult,motion};
  },{factory,base});
  assert(refinement.nightResult.changed>1000&&refinement.nightResult.outside===0&&refinement.nightResult.afterWarm<refinement.nightResult.warm,JSON.stringify(refinement));
  assert(refinement.motion.every(r=>r.changed>100&&r.outside===0),JSON.stringify(refinement));
  console.log("PASS native deep-night cloud colour and pinned independent devotional activity");
  // A hard clip left visible rectangular cloud/fog boundaries on actual
  // homepage previews. All weather must taper INSIDE the inspected zones,
  // without escaping to the devotees, celestial corridor or protected boats.
  const weather=await z.p.evaluate(async base=>{
   const {paintSeasonLayer}=await import(base+"javascripts/hdc-seasonal-layer.mjs");
   const {getHeroSeasonState}=await import(base+"assets/panchang/hero-season-state.mjs");
   const location={latitude:28.61,longitude:77.21,timezone:"Asia/Kolkata"};
   const dates=["2027-01-28","2027-04-01","2027-06-01","2027-08-01","2027-10-01","2027-12-01"];
   const zones=[[.50,.075,.67,.25],[.89,.065,.975,.37],[.835,.805,.98,.955]],results=[];
   for(const [w,h] of [[335,350],[421,440],[620,646]])for(const date of dates){
    const state=getHeroSeasonState(new Date(date+"T12:00:00Z"),location);
    const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    for(const t of [0,1.7,3.3,7.1,11.8]){
     paintSeasonLayer(ctx,w,h,"welcome",state,t);const pixels=ctx.getImageData(0,0,w,h).data;
     const edge=[0,0,0],interior=[0,0,0];let outside=0;
     for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const a=pixels[(y*w+x)*4+3];if(!a)continue;
      const u=.5+(x+.5)/w*.48,v=.065+(y+.5)/h*.89;
      const index=zones.findIndex(q=>u>=q[0]-.0008&&u<=q[2]+.0008&&v>=q[1]-.0013&&v<=q[3]+.0013);
      if(index<0){outside=Math.max(outside,a);continue;}
      const [x0,y0,x1,y1]=zones[index];
      const d=Math.min((u-x0)*w/.48,(x1-u)*w/.48,(v-y0)*h/.89,(y1-v)*h/.89);
      if(d<=1.5)edge[index]=Math.max(edge[index],a);else if(d>=4)interior[index]=Math.max(interior[index],a);
     }
     results.push({season:state.id,w,h,t,edge,interior,outside});
    }
   }return results;
  },base);
  assert.equal(weather.length,90);
  assert.equal(new Set(weather.map(r=>r.season)).size,6);
  for(const r of weather){assert(r.edge.every(a=>a<=2)&&r.outside===0&&r.interior.some(a=>a>0),JSON.stringify(r));}
  assert(weather.filter(r=>r.season==="shishira").every(r=>r.interior[2]>0),"winter fog remains visible");
  assert(weather.filter(r=>r.season==="varsha").every(r=>r.interior[0]>0&&r.interior[1]>0),"monsoon sky motion remains visible");
  console.log("PASS 90 native seasonal boundary frames: feathered visible weather, no spill beyond approved regions");
  await z.done();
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
  });
  await z.start();
  const art=z.p.locator(path==="#welcome"?"#welcome .ghat-home-frame figure":".dhc-ghat-welcome figure");
  await art.scrollIntoViewIfNeeded();
  await z.p.waitForFunction(()=>!!document.querySelector(".hdc-sky-grade-canvas:not([hidden])")&&!!document.querySelector(".hdc-river-texture-canvas:not([hidden])"));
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
  // Normal resize should retain the old valid generation until replacement.
  await z.p.setViewportSize({width:width===390?430:1280,height:920});
  await z.p.waitForFunction(()=>!!document.querySelector(".hdc-sky-grade-canvas:not([hidden])")&&!!document.querySelector(".hdc-river-texture-canvas:not([hidden])"));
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
