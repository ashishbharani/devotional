/* Isolated before/after seasonal hero visual qualification. Run against
   actual strict Living Light candidate and exact pre-season build artifacts.
   One diagnostic paint witness and the neutral palette override;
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
async function open(host,path,selector,canvas,width,date,candidateMode,initialNeutral=false){
 const p=await browser.newPage({viewport:{width,height:920},reducedMotion:"reduce",serviceWorkers:"block",deviceScaleFactor:1});
 const errors=[],requests=[];p.on("pageerror",e=>errors.push(e.message));p.on("request",r=>requests.push(r.url()));
 await p.route("**/*",r=>r.request().url().startsWith(host.base)?r.continue():r.abort());
 await p.addInitScript(stamp=>{
  const D=Date;window.Date=class extends D{constructor(...a){super(...(a.length?a:[stamp]))}static now(){return stamp}};
  Object.defineProperty(navigator,"hardwareConcurrency",{get:()=>8});const c=navigator.connection;
  if(c){Object.defineProperty(c,"saveData",{get:()=>false});Object.defineProperty(c,"effectiveType",{get:()=>"4g"});}
 },Date.parse(date));
 if(initialNeutral)await p.addInitScript(()=>{window.__seasonVisualNeutral=true;});
 if(candidateMode){
  await p.route("**/hero-season-state.mjs",async r=>{
   const response=await r.fetch(),src=await response.text(),mark="export function getHeroSeasonState(";
   assert.equal(src.split(mark).length,2,"exact seasonal helper export");
   await r.fulfill({response,body:src.replace(mark,"function actualHeroSeasonState(")+
    '\nexport function getHeroSeasonState(instant,where){window.__seasonVisualHelperRan=true;return window.__seasonVisualNeutral?{scheme:"neutral",id:"neutral",sky:[1,1,1],ambient:[1,1,1],cloudTempo:1,illustrative:true}:actualHeroSeasonState(instant,where);}\n'});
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
  const fade=getComputedStyle(figure,"::after"),base=figure.getBoundingClientRect(),room=figure.closest("#darshan");
  const box=e=>{const r=e.getBoundingClientRect();return [r.x-base.x,r.y-base.y,r.width,r.height];};
  return {background:fade.backgroundImage,geometry:{position:fade.position,pointerEvents:fade.pointerEvents,top:fade.top,right:fade.right,bottom:fade.bottom,left:fade.left,zIndex:fade.zIndex,figure:[base.width,base.height],layers:[...figure.querySelectorAll("#shrine-plate,#original-bell,.flame-field,.petal-layer")].map(e=>({key:e.id||e.className,box:box(e),zIndex:getComputedStyle(e).zIndex})),controls:box(room.querySelector(".ritual-controls"))}};
 });
}
async function switchNeutral(x,enabled,room,expected){
 await x.p.evaluate(v=>{window.__seasonVisualNeutral=v;dispatchEvent(new Event("abp:panchang-settings-change"));},enabled);
 await x.p.waitForFunction(([s,id,allowAbsent])=>{const e=document.querySelector(s);return e?.dataset.heroSeason===id||(allowAbsent&&e&&!e.hasAttribute("data-hero-season"));},[room[2],expected,room[0]==="darshan"&&enabled]);
}

// Diagnostic only: exact failed profile, no production source change and no release-pass claim.
const room=["darshan","#darshan","#darshan .temple-shot",null];
const [name,path,selector,canvas]=room,width=390,date="2026-01-28T12:30:00+05:30",season="shishira";
const receipt={profile:"darshan-390-shishira",diagnosticOnly:true};
async function paint(x){
 const before=await x.art.evaluate(e=>({style:e.getAttribute("style"),visibility:getComputedStyle(e).visibility}));
 await x.art.evaluate(async e=>{
  const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const previous=e.getAttribute("style");
  try{e.style.visibility="hidden";await tick();}
  finally{if(previous===null)e.removeAttribute("style");else e.setAttribute("style",previous);}
  await tick();
 });
 assert.deepEqual(await x.art.evaluate(e=>({style:e.getAttribute("style"),visibility:getComputedStyle(e).visibility})),before,"exact inline style and visible state restored");
}
async function repaintCapture(x,label){
 const before=await darshanGeometry(x);
 await paint(x);
 assert.deepEqual(await darshanGeometry(x),before,"paint witness preserves complete fade and geometry");
 return capture(x,label);
}
try{
 const [after,before,fresh]=await Promise.all([open(candidate,path,selector,canvas,width,date,true),open(baseline,path,selector,canvas,width,date,false),open(candidate,path,selector,canvas,width,date,true,true)]);
 await after.p.waitForFunction(([s,id])=>document.querySelector(s)?.dataset.heroSeason===id,[selector,season]);
 await fresh.p.waitForFunction(s=>{const e=document.querySelector(s);return window.__seasonVisualHelperRan&&(e?.dataset.heroSeason==="neutral"||(e&&!e.hasAttribute("data-hero-season")));},selector);
 // Ensure the actual async helper completed before the fresh neutral capture.
 await fresh.p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const seasonal=await capture(after,"raw-seasonal"),original=await capture(before,"raw-original"),freshNeutral=await capture(fresh,"raw-fresh-neutral");
 const originalGeometry=await darshanGeometry(before),seasonalGeometry=await darshanGeometry(after);
 assert.deepEqual(await darshanGeometry(fresh),originalGeometry,"fresh neutral exact computed fade and geometry");
 await switchNeutral(after,true,room,"neutral");
 const neutral=await capture(after,"raw-neutral");
 const neutralGeometry=await darshanGeometry(after);
 assert.equal(neutralGeometry.background,originalGeometry.background,"exact computed fade");
 assert.notEqual(seasonalGeometry.background,neutralGeometry.background,"active fade changes");
 assert.equal(neutralGeometry.geometry.pointerEvents,"none");
 assert.deepEqual(neutralGeometry.geometry,originalGeometry.geometry);
 assert.deepEqual(seasonalGeometry.geometry,originalGeometry.geometry);
 receipt.rawNeutralEqualsOriginal=original.equals(neutral);
 receipt.freshNeutralEqualsOriginal=original.equals(freshNeutral);
 receipt.rawSeasonalDiffers=!seasonal.equals(neutral);
 await switchNeutral(after,false,room,season);
 const repeat=await capture(after,"raw-repeat");
 receipt.rawRepeatMatches=seasonal.equals(repeat);
 // Match repaint lifecycle across both actual pages. Capture full unmasked figures.
 const normalizedOriginal=await repaintCapture(before,"normalized-original");
 const normalizedFresh=await repaintCapture(fresh,"normalized-fresh-neutral");
 const normalizedSeasonal=await repaintCapture(after,"normalized-seasonal");
 await switchNeutral(after,true,room,"neutral");
 const normalizedNeutral=await repaintCapture(after,"normalized-neutral");
 await switchNeutral(after,false,room,season);
 const normalizedRepeat=await repaintCapture(after,"normalized-repeat");
 receipt.normalizedFreshEqualsOriginal=normalizedFresh.equals(normalizedOriginal);
 receipt.normalizedNeutralEqualsOriginal=normalizedNeutral.equals(normalizedOriginal);
 receipt.normalizedSeasonalDiffers=!normalizedSeasonal.equals(normalizedNeutral);
 receipt.normalizedRepeatMatches=normalizedSeasonal.equals(normalizedRepeat);
 for(const x of [after,before,fresh])assert.deepEqual(x.errors,[],"runtime errors");
 writeFileSync(resolve(output,"diagnostic-receipt.json"),JSON.stringify(receipt,null,2));
 console.log(JSON.stringify(receipt));
 // Never convert a raw failure into a qualification success. Even matching
 // normalized screenshots merely support the diagnostic paint hypothesis.
 assert(receipt.rawNeutralEqualsOriginal,"original raw neutral pixel gate retained");
 assert(receipt.freshNeutralEqualsOriginal,"fresh initial neutral must preserve exact original");
 assert(receipt.rawSeasonalDiffers&&receipt.rawRepeatMatches,"raw seasonal variation and replay");
 assert(receipt.normalizedFreshEqualsOriginal&&receipt.normalizedNeutralEqualsOriginal&&receipt.normalizedSeasonalDiffers&&receipt.normalizedRepeatMatches,"matched repaint evidence");
}finally{await browser.close();await Promise.all([candidate,baseline].map(x=>new Promise(r=>x.server.close(r))));}
