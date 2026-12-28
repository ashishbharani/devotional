/* Isolated before/after seasonal hero visual qualification. Run against
   actual strict Living Light candidate and exact pre-season build artifacts.
   The only test substitution is a neutral palette override in the helper;
   all renderer source, assets and day/astronomical state remain real. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream,statSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
assert(process.env.HDC_SEASON_BASELINE_SITE_DIR,"Exact pre-season Living Light artifact required for pixel parity");
const output=resolve(process.env.HDC_SEASON_SCREENSHOTS||"work/hero-season-visual");
mkdirSync(output,{recursive:true});
const prefix="/devotional/";
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json"};
async function host(root){
 const build=resolve(root),server=createServer((req,res)=>{
  const url=new URL(req.url,"http://localhost");if(!url.pathname.startsWith(prefix))return res.writeHead(404).end();
  const p=url.pathname.slice(prefix.length),f=resolve(build,!p||p.endsWith("/")?p+"index.html":p);
  try{if(!f.startsWith(build+sep)||!statSync(f).isFile())throw Error();}catch{return res.writeHead(404).end();}
  res.writeHead(200,{"Content-Type":types[extname(f)]||"application/octet-stream"});createReadStream(f).pipe(res);
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));return {server,base:"http://127.0.0.1:"+server.address().port+prefix};
}
const [candidate,baseline]=await Promise.all([host(process.env.HDC_SITE_DIR||"site"),host(process.env.HDC_SEASON_BASELINE_SITE_DIR)]);
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const dates=process.env.HDC_SEASON_VISUAL_ALL==="1"?
 [["shishira","01"],["vasanta","03"],["grishma","05"],["varsha","07"],["sharada","09"],["hemanta","11"]]:
 [["varsha","07"]];
const rooms=[
 ["home","#welcome","#welcome .ghat-home-frame figure",".hdc-sky-grade-canvas"],
 ["darshan","#darshan","#darshan .temple-shot",null],
 ["find","#find","#find .feature-art",".hdc-find-hero-grade"],
 ["library","#library","#library .feature-art",".hdc-library-hero-grade"],
 ["reader","#reader","#reader .reader-lamp-scene",".hdc-reader-light-canvas"],
 ["panchang","#panchang","#panchang .feature-art",".hdc-sky-grade-canvas"],
 ["tools","tools/",".dhc-chamber-art",".hdc-chamber-grade"]
];
if(process.env.HDC_SEASON_VISUAL_DIRECT==="1")rooms.push(
 ["welcome-direct","welcome/",".dhc-ghat-welcome figure",".hdc-sky-grade-canvas"],
 ["find-direct","find/",".sc-room-gateway.sc-room-discovery .sc-rail-art",".hdc-find-hero-grade"],
 ["library-direct","library/",".sc-room-gateway.sc-room-library .sc-rail-art",".hdc-library-hero-grade"],
 ["reader-direct","reader/",".sc-reader-hub-hero .reader-lamp-scene",".hdc-reader-light-canvas"],
 ["panchang-direct","panchang/",".sc-room-gateway.sc-room-calendar .sc-rail-art",".hdc-sky-grade-canvas"]
);
async function open(host,path,selector,canvas,width,date,candidateMode){
 const p=await browser.newPage({viewport:{width,height:920},reducedMotion:"reduce",serviceWorkers:"block",deviceScaleFactor:1});
 const errors=[],requests=[];p.on("pageerror",e=>errors.push(e.message));p.on("request",r=>requests.push(r.url()));
 await p.route("**/*",r=>r.request().url().startsWith(host.base)?r.continue():r.abort());
 await p.addInitScript(stamp=>{
  const D=Date;window.Date=class extends D{constructor(...a){super(...(a.length?a:[stamp]))}static now(){return stamp}};
  Object.defineProperty(navigator,"hardwareConcurrency",{get:()=>8});const c=navigator.connection;
  if(c){Object.defineProperty(c,"saveData",{get:()=>false});Object.defineProperty(c,"effectiveType",{get:()=>"4g"});}
 },Date.parse(date));
 if(candidateMode){
  await p.route("**/hero-season-state.mjs",async r=>{
   const response=await r.fetch(),src=await response.text(),mark="export function getHeroSeasonState(";
   assert.equal(src.split(mark).length,2,"exact seasonal helper export");
   await r.fulfill({response,body:src.replace(mark,"function actualHeroSeasonState(")+
    '\nexport function getHeroSeasonState(instant,where){return window.__seasonVisualNeutral?{scheme:"neutral",id:"neutral",sky:[1,1,1],ambient:[1,1,1],cloudTempo:1,illustrative:true}:actualHeroSeasonState(instant,where);}\n'});
  });
 }
 await p.goto(host.base+path,{waitUntil:"domcontentloaded"});const art=p.locator(selector);
 await art.scrollIntoViewIfNeeded();
 if(canvas)await art.locator(canvas).waitFor({state:"visible",timeout:30000});
 await p.evaluate(()=>document.fonts.ready);
 return {p,art,errors,requests};
}
async function capture(x,name){await x.p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const b=await x.art.screenshot({animations:"disabled"});writeFileSync(resolve(output,name+".png"),b);return b;}
async function darshanGeometry(x){
 return x.art.evaluate(figure=>{
  const layer=figure.querySelector(":scope > .darshan-season-fade"),fade=layer?getComputedStyle(layer):getComputedStyle(figure,"::after"),base=figure.getBoundingClientRect(),room=figure.closest("#darshan");
  if(layer){
   // Exact original decoration position/size/stack order is still compared.
   // In the new implementation only the actual visible lower 17% paints.
   const r=layer.getBoundingClientRect(),clip=fade.clipPath;
   if(layer.parentElement!==figure||layer!==figure.lastElementChild||layer.getAttribute("aria-hidden")!=="true"
      ||fade.display!=="block"||fade.contain!=="paint"||fade.pointerEvents!=="none"||fade.zIndex!=="auto"
      ||!/^inset\(83% (?:0px|0)(?: (?:0px|0)){0,2}\)$/.test(clip)
      ||r.x!==base.x||r.y!==base.y||r.width!==base.width||r.height!==base.height
      ||getComputedStyle(figure,"::after").backgroundImage!=="none")throw Error("Darshan isolated decorative layer geometry/stack/clip/hit scope");
  }
  const box=e=>{const r=e.getBoundingClientRect();return [r.x-base.x,r.y-base.y,r.width,r.height];};
  return {background:fade.backgroundImage,geometry:{position:fade.position,pointerEvents:fade.pointerEvents,top:fade.top,right:fade.right,bottom:fade.bottom,left:fade.left,zIndex:fade.zIndex,figure:[base.width,base.height],layers:[...figure.querySelectorAll("#shrine-plate,#original-bell,.flame-field,.petal-layer")].map(e=>({key:e.id||e.className,box:box(e),zIndex:getComputedStyle(e).zIndex})),controls:box(room.querySelector(".ritual-controls"))}};
 });
}
async function switchNeutral(x,enabled,room,expected){
 await x.p.evaluate(v=>{window.__seasonVisualNeutral=v;dispatchEvent(new Event("abp:panchang-settings-change"));},enabled);
 await x.p.waitForFunction(([s,id,allowAbsent])=>{const e=document.querySelector(s);return e?.dataset.heroSeason===id||(allowAbsent&&e&&!e.hasAttribute("data-hero-season"));},[room[2],expected,room[0]==="darshan"&&enabled]);
}
try{
 for(const [season,month] of dates)for(const width of [390,1440])for(const room of rooms){
  const [name,path,selector,canvas]=room;
  const date="2026-"+month+"-28T12:30:00+05:30",tag=name+"-"+width+"-"+season;
  const [after,before]=await Promise.all([open(candidate,path,selector,canvas,width,date,true),open(baseline,path,selector,canvas,width,date,false)]);
  await after.p.waitForFunction(([s,id])=>document.querySelector(s)?.dataset.heroSeason===id,[selector,season]);
  const seasonal=await capture(after,tag+"-seasonal"),original=await capture(before,tag+"-original");
  const darshanSeason=name==="darshan"?await darshanGeometry(after):null,darshanOriginal=darshanSeason?await darshanGeometry(before):null;
  await switchNeutral(after,true,room,"neutral");const neutral=await capture(after,tag+"-neutral");
  if(darshanSeason){
   const darshanNeutral=await darshanGeometry(after);
   assert.equal(darshanNeutral.background,darshanOriginal.background,tag+" exact neutral computed fade");
   assert.notEqual(darshanSeason.background,darshanNeutral.background,tag+" active fade changes");
   assert.equal(darshanNeutral.geometry.pointerEvents,"none",tag+" decorative fade never intercepts taps");
   assert.deepEqual(darshanSeason.geometry,darshanOriginal.geometry,tag+" seasonal art, diya, bell and control geometry unchanged");
   assert.deepEqual(darshanNeutral.geometry,darshanOriginal.geometry,tag+" neutral geometry unchanged");
  }
  assert(original.equals(neutral),tag+" neutral palette must preserve exact pre-season pixels");
  assert(!seasonal.equals(neutral),tag+" seasonal effect must produce a visible changed artwork");
  await switchNeutral(after,false,room,season);assert(seasonal.equals(await capture(after,tag+"-repeat")),tag+" repeat selected season must be stable");
  if(darshanSeason)assert.deepEqual(await darshanGeometry(after),darshanSeason,tag+" repeat exact computed fade and geometry");
  assert.deepEqual(after.errors,[],tag+" runtime errors");assert.deepEqual(before.errors,[],tag+" baseline errors");
  assert.equal(await after.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  assert(!after.requests.some(u=>/weather|geolocation/i.test(u)),tag+" no weather or geolocation endpoint");
  await after.p.close();await before.p.close();console.log("PASS",tag,"original/neutral exact pixels, actual seasonal variation, stable replay");
 }
}finally{await browser.close();await Promise.all([candidate,baseline].map(x=>new Promise(r=>x.server.close(r))));}
