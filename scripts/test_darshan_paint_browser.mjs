import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream,statSync,readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve,sep,extname} from "node:path";
import {chromium} from "playwright";
const roots={baseline:resolve(process.env.HDC_DARSHAN_BASELINE_SITE),candidate:resolve("site")};
const report=resolve("work/darshan-paint-focus");
mkdirSync(report,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex");
const plate="assets/living-light/c143acafc1a27244.webp";
for(const root of Object.values(roots))assert.equal(sha(readFileSync(resolve(root,plate))),"c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574");
const mime={".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://localhost"),m=/^\/(?<kind>baseline|candidate)\/devotional\/(?<path>.*)$/.exec(u.pathname);
 if(!m)return res.writeHead(404).end();
 const root=roots[m.groups.kind],rel=decodeURIComponent(m.groups.path),file=resolve(root,!rel||rel.endsWith("/")?rel+"index.html":rel);
 if(!file.startsWith(root+sep))return res.writeHead(404).end();
 try{if(!statSync(file).isFile())return res.writeHead(404).end()}catch{return res.writeHead(404).end()}
 res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream"});createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.HDC_CHROME||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const profiles=[320,360,390,414,430,600,621,760,820,821,1024,1280,1363,1440,1536,1920,2560].map(w=>({name:"soft-"+w,w,h:w<650?900:1080,theme:"soft"}));
profiles.push({name:"landscape",w:844,h:390,theme:"soft",landscape:true},{name:"dark-390",w:390,h:900,theme:"dark"},{name:"dark-1280",w:1280,h:1080,theme:"dark"},{name:"largest-320",w:320,h:900,theme:"soft",text:2},{name:"clear-390",w:390,h:900,theme:"soft",clear:true},{name:"forced-390",w:390,h:900,theme:"soft",forced:true},{name:"reduced-390",w:390,h:900,theme:"soft",reduced:true},{name:"nojs-390",w:390,h:900,theme:"soft",nojs:true});
const results=[], failures=[];
function metric(a,b){
 assert.equal(a.length,b.length);let n=0,sum=0,x=0,y=0,xx=0,yy=0,xy=0;
 for(let i=0;i<a.length;i++){if(i%4===3)continue;const u=a[i],v=b[i];n++;sum+=Math.abs(u-v);x+=u;y+=v;xx+=u*u;yy+=v*v;xy+=u*v}
 return {mae:sum/n,corr:(n*xy-x*y)/Math.sqrt((n*xx-x*x)*(n*yy-y*y)),samples:n};
}
async function open(kind,p){
 const base=origin+"/"+kind+"/devotional/";
 const ctx=await browser.newContext({viewport:{width:p.w,height:p.h},screen:{width:p.w,height:p.h},deviceScaleFactor:1,hasTouch:p.w<=760||!!p.landscape,isMobile:p.w<=760||!!p.landscape,serviceWorkers:"block",colorScheme:p.theme==="dark"?"dark":"light",forcedColors:p.forced?"active":"none",reducedMotion:p.reduced?"reduce":"no-preference",javaScriptEnabled:!p.nojs});
 try{
 await ctx.route("**/*",r=>r.request().url().startsWith(base)&&r.request().resourceType()!=="media"&&!/\.(mp3|mp4|ogg|wav|opus|m4a|flac|webm)(\?|$)/i.test(r.request().url())?r.continue():r.abort());
 if(!p.nojs)await ctx.addInitScript(p=>{
  if(p.theme==="dark")localStorage.setItem("dhc-blend-display","dark");
  if(p.text||p.clear)localStorage.setItem("abp-a11y",JSON.stringify({...(p.text?{text:p.text}:{}),...(p.clear?{contrast:true}:{})}));
 },p);
 const page=await ctx.newPage(); if(!p.nojs)await page.clock.setFixedTime(new Date("2026-12-28T12:00:00Z"));
 await page.goto(base+"#darshan",{waitUntil:"load"});
 await page.locator("#darshan #shrine-plate").waitFor({state:"visible"});
 if(!p.nojs)await page.waitForFunction(()=>document.documentElement.dataset.tone==="midnight"&&document.documentElement.dataset.roomActive==="darshan");
 await page.evaluate(async()=>{const img=document.getElementById("shrine-plate");await img.decode();await document.fonts.ready;window.scrollTo(0,0)});
 await page.waitForTimeout(2200);
 return {page,ctx,base};
 }catch(error){await ctx.close();throw error;}
}
async function capture(o,kind,p,suffix="direct"){
 const {page}=o;
 // Visual crop is explicitly derived from the actual original image geometry, not from a cropped screenshot.
 const get=()=>page.evaluate(()=>{
  const root=document.documentElement,el=s=>document.querySelector(s),r=e=>{const q=e.getBoundingClientRect();return{x:q.x,y:q.y,w:q.width,h:q.height}}, cs=e=>getComputedStyle(e);
  let img=el("#shrine-plate"),shell=el("#darshan > .atlas-room-shell"),frame=el("#darshan .relief-stage"),sanc=el("#darshan .sanctuary"),copy=el("#darshan .temple-copy");
  return {viewport:{w:innerWidth,h:innerHeight,scroll:document.documentElement.scrollWidth},image:{...r(img),nw:img.naturalWidth,nh:img.naturalHeight,complete:img.complete,src:img.currentSrc,opacity:cs(img).opacity,fit:cs(img).objectFit,position:cs(img).objectPosition},shell:{count:document.querySelectorAll("#darshan > .atlas-room-shell").length,visibility:cs(shell).visibility,display:cs(shell).display,z:cs(shell).zIndex,pointer:cs(shell).pointerEvents,aria:shell.getAttribute("aria-hidden"),descendants:[...shell.querySelectorAll("*")].map(e=>cs(e).visibility)},frame:{...r(frame),visibility:cs(frame).visibility,display:cs(frame).display},sanctuary:{...r(sanc),radius:cs(sanc).borderRadius,background:cs(sanc).backgroundImage},copy:{...r(copy),color:cs(copy).color},bell:{visibility:cs(el("#original-bell")).visibility},attrs:{light:root.hasAttribute("data-light"),clear:root.hasAttribute("data-clear"),comfort:root.getAttribute("data-comfort"),room:root.getAttribute("data-room-active")},controls:[...document.querySelectorAll("#darshan .temple-copy .action")].filter(e=>!e.hidden&&r(e).h>0).map(e=>({id:e.id,text:e.textContent.trim(),...r(e),color:cs(e).color,href:e.getAttribute("href")}))};
 });
 let g=await get();
 if(g.image.y+g.image.h*.38>g.viewport.h||g.image.y+g.image.h*.18<0){
  await page.evaluate(()=>document.getElementById("shrine-plate").scrollIntoView({block:"start",behavior:"instant"}));
  await page.waitForTimeout(200);g=await get();
 }
 const png=await page.screenshot({path:resolve(report,p.name+"-"+kind+"-"+suffix+".png"),scale:"css"});
 assert(g.image.complete&&g.image.nw===1672&&g.image.nh===941&&g.image.opacity==="1");
 assert(Math.abs(g.image.w/g.image.h-1672/941)<.015,"original image native aspect");
 assert(g.image.src.endsWith("/"+plate));assert.equal(g.shell.count,1);assert.equal(g.shell.aria,"true");assert.equal(g.shell.pointer,"none");
 assert.equal(g.bell.visibility,"hidden","idle bell canvas is not an artwork mask");
 assert(g.sanctuary.radius!=="0px","rounded original shrine frame");
 assert(g.viewport.scroll<=g.viewport.w+1,"no horizontal overflow");
 for(const c of g.controls)assert(c.h>=43.5&&c.w>=43.5,"visible button touch target "+c.text);
 if(kind==="candidate"){assert(g.shell.visibility==="hidden"||g.shell.display==="none","only Darshan direct decorative backdrop disabled");assert(g.shell.descendants.every(v=>v==="hidden")||g.shell.display==="none");}
 // Exact normalized crop within Ganesha's face and head, away from text, corner, bell overlay and lower fade.
 let crop={x:Math.ceil(g.image.x+g.image.w*.64),y:Math.ceil(g.image.y+g.image.h*.17),right:Math.floor(g.image.x+g.image.w*.82),bottom:Math.floor(g.image.y+g.image.h*.39)};
 crop.w=crop.right-crop.x;crop.h=crop.bottom-crop.y;
 assert(crop.x>=0&&crop.y>=0&&crop.right<=g.viewport.w&&crop.bottom<=g.viewport.h&&crop.w>=30&&crop.h>=20,"crop within actual viewport "+JSON.stringify({g,crop}));
 const data=await page.evaluate(async({b,crop,g})=>{
  const shot=new Image();shot.src="data:image/png;base64,"+b;await shot.decode();
  const image=document.getElementById("shrine-plate"),cv=document.createElement("canvas");cv.width=crop.w;cv.height=crop.h;const ctx=cv.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(shot,crop.x,crop.y,crop.w,crop.h,0,0,crop.w,crop.h);
  const screen=Array.from(ctx.getImageData(0,0,crop.w,crop.h).data);
  ctx.clearRect(0,0,crop.w,crop.h);ctx.drawImage(image,(crop.x-g.image.x)*g.image.nw/g.image.w,(crop.y-g.image.y)*g.image.nh/g.image.h,crop.w*g.image.nw/g.image.w,crop.h*g.image.nh/g.image.h,0,0,crop.w,crop.h);
  const reference=Array.from(ctx.getImageData(0,0,crop.w,crop.h).data);
  return {screen,reference,ss:[shot.naturalWidth,shot.naturalHeight]};
 },{b:png.toString("base64"),crop,g});
 assert.deepEqual(data.ss,[g.viewport.w,g.viewport.h]);const metrics=metric(data.screen,data.reference);
 return{kind,profile:p.name,suffix,crop,normalized:[.64,.17,.82,.39],metrics,g,sha:sha(png)};
}
function acceptable(m){return Number.isFinite(m.corr)&&m.mae<=10&&m.corr>=.97}
function gate(base,cand){
 assert(acceptable(cand.metrics),"candidate doesn't match visible source: "+JSON.stringify(cand.metrics));
 if(acceptable(base.metrics)){
  assert(cand.metrics.mae<=base.metrics.mae+2&&cand.metrics.corr>=base.metrics.corr-.02,"renderer baseline already paints; candidate must not regress source match");
  return "baseline already paints (no reproduction)";
 }
 assert(cand.metrics.mae<=base.metrics.mae*.5&&cand.metrics.corr>base.metrics.corr,"affected renderer must materially improve source match");
 return "baseline rendering failure reproduced and recovered";
}
try{
 for(const p of profiles){
  let old,now;
  try{
   old=await open("baseline",p);now=await open("candidate",p);
   const base=await capture(old,"baseline",p),cand=await capture(now,"candidate",p);
   const delta=Object.fromEntries(["x","y","w","h"].map(k=>[k,cand.g.image[k]-base.g.image[k]]));
   assert(Object.values(delta).every(v=>Math.abs(v)<=1),"image geometry regression "+JSON.stringify(delta));
   assert.deepEqual([cand.g.frame.w,cand.g.frame.h,cand.g.sanctuary.radius],[base.g.frame.w,base.g.frame.h,base.g.sanctuary.radius],"original frame geometry unchanged");
   assert.equal(cand.g.frame.visibility,base.g.frame.visibility);assert.equal(cand.g.frame.display,base.g.frame.display);
   let classification=gate(base,cand);results.push({profile:p,base,cand,classification});
   if(["soft-390","soft-1280"].includes(p.name)){
    // Exercise actual navigation and return; no local mutation of CSS or product.
    await now.page.locator('header.taskbar a.brand').click();await now.page.waitForFunction(()=>document.documentElement.dataset.roomActive==="welcome");
    await now.page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Darshan",exact:true}).click();
    await now.page.waitForFunction(()=>document.documentElement.dataset.roomActive==="darshan");await now.page.waitForTimeout(2200);
    const replay=await capture(now,"candidate",p,"replay");assert(acceptable(replay.metrics),"Darshan return cannot become blank");
    results.at(-1).replay=replay;
    for(const room of ["find","library","reader","panchang"]){
     await now.page.goto(now.base+"#"+room,{waitUntil:"load"});
     await now.page.waitForFunction(room=>document.documentElement.dataset.roomActive===room,room);
     const shell=await now.page.locator("#"+room+" > .atlas-room-shell").evaluate(e=>({visibility:getComputedStyle(e).visibility,display:getComputedStyle(e).display}));
     assert.equal(shell.visibility,"visible","other room decoration untouched "+room);
    }
   }
   console.log(p.name,classification,base.metrics,cand.metrics);
  }catch(e){failures.push({profile:p.name,error:String(e.stack||e)});console.error(p.name,e);}
  finally{await old?.ctx.close();await now?.ctx.close();writeFileSync(resolve(report,"paint-results.json"),JSON.stringify({browser:browser.version(),profiles,results,failures},null,2));}
 }
 assert.equal(failures.length,0,"Darshan focused profile failures: "+failures.map(x=>x.profile).join(","));
}finally{await browser.close();server.close();}
