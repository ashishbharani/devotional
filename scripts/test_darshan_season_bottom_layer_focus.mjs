/* Isolated before/after seasonal hero visual qualification. Run against
   actual strict Living Light candidate and exact pre-season build artifacts.
   Only the existing neutral palette override; no diagnostic repaint;
   all renderer source, assets and day/astronomical state remain real. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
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

// Focused implementation qualification, no repaint manipulation/crop/tolerance.
// Raw full-figure data is the authority. Compare the 390px shishira original
// and seasonal bytes independently with previously captured 18027332540.
const room=["darshan","#darshan","#darshan .temple-shot",null];
const [name,path,selector,canvas]=room;
const receipts=[];
const sha256=b=>createHash("sha256").update(b).digest("hex");
// Exact original GitHub Actions ZIP 18027332540, SHA256
// 3a02c4e05f0954637f96ed229c6f65e5bf6eec0e0b9dd40705b102a89833f2a6.
// Per-image byte hashes independently extracted from all five raw PNGs;
// the known 56-corner mismatch is recorded, never used as acceptable neutral.
const pinned390={
 original:{bytes:155208,sha256:"d5ca309b11387a083c368498bc65b5384810e82a7bf66f829e3ec92753cbb5f5"},
 seasonal:{bytes:155210,sha256:"977ed087d9d300b347e7c86b776dec993b28339ebf898a06188970cd6d8fe514"},
 previouslyWrongDynamic:{bytes:155215,sha256:"110af46501d837d8023f55767e75b49f6e2f828fc732d7fea4ef0cb5d3af7225"}
};
const pinMatch=(b,p)=>b.length===p.bytes&&sha256(b)===p.sha256;
async function rawPixels(page,original,seasonal,geometry){
 // Decode the complete PNGs, no cropping, no threshold and no alpha ambiguity.
 // The fade starts at 83% of the figure; the row crossing that exact edge
 // may contain fractional pixel coverage, all completely preceding rows must match.
 return page.evaluate(async ({original,seasonal,geometry})=>{
  async function decode(encoded){
   const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
   const bitmap=await createImageBitmap(new Blob([bytes],{type:"image/png"}),{colorSpaceConversion:"none",premultiplyAlpha:"none"});
   const c=document.createElement("canvas");c.width=bitmap.width;c.height=bitmap.height;
   const ctx=c.getContext("2d",{willReadFrequently:true,colorSpace:"srgb"});ctx.drawImage(bitmap,0,0);bitmap.close();
   return {width:c.width,height:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};
  }
  const [a,b]=await Promise.all([decode(original),decode(seasonal)]);
  if(a.width!==b.width||a.height!==b.height)throw Error("different full-PNG dimensions");
  if(Math.abs(a.width-geometry[0])>1||Math.abs(a.height-geometry[1])>1)throw Error("screenshot/figure dimension mismatch");
  // Use strict intersection of each screenshot row with the intended bottom
  // clip. floor accounts for the one physical row crossing the CSS cutoff,
  // not a discrepancy tolerance; each preceding pixel is compared exactly.
  const cutoff=Math.floor(a.height*.83);
  let changed=0,outside=0,nonopaque=0,minX=a.width,minY=a.height,maxX=-1,maxY=-1,maxDelta=0;
  for(let i=0;i<a.data.length;i+=4){
   if(a.data[i+3]!==255||b.data[i+3]!==255)nonopaque++;
   const d=Math.max(Math.abs(a.data[i]-b.data[i]),Math.abs(a.data[i+1]-b.data[i+1]),Math.abs(a.data[i+2]-b.data[i+2]),Math.abs(a.data[i+3]-b.data[i+3]));
   if(!d)continue;
   const x=(i/4)%a.width,y=Math.floor(i/4/a.width);
   changed++;if(y<cutoff)outside++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);maxDelta=Math.max(maxDelta,d);
  }
  return {width:a.width,height:a.height,cutoff,changed,outside,nonopaque,bbox:changed?[minX,minY,maxX,maxY]:null,maxDelta};
 },{original:original.toString("base64"),seasonal:seasonal.toString("base64"),geometry});
}
async function clearMode(x){
 await x.p.locator("#screen-comfort").click();
 await x.p.locator("#contrast-toggle").click();
 await x.p.waitForFunction(()=>document.documentElement.hasAttribute("data-clear"));
 await x.p.keyboard.press("Escape");
 await x.p.waitForFunction(()=>!document.getElementById("screen-comfort-dialog").open);
 await x.p.waitForFunction(s=>!document.querySelector(s).hasAttribute("data-hero-season"),selector);
 const evidence=await x.art.evaluate(figure=>{
  const s=getComputedStyle(figure,"::after"),layer=figure.querySelector(":scope > .darshan-season-fade");
  return {pseudo:s.backgroundImage,geometry:[s.position,s.top,s.right,s.bottom,s.left,s.pointerEvents,s.zIndex],layerHidden:!layer||getComputedStyle(layer).display==="none"};
 });
 assert(evidence.layerHidden,"clear mode uses only original pseudo");
 return evidence;
}
async function noJS(host,width,label,hasNewLayer){
 const p=await browser.newPage({viewport:{width,height:920},reducedMotion:"reduce",serviceWorkers:"block",deviceScaleFactor:1,javaScriptEnabled:false});
 try{
  await p.route("**/*",r=>r.request().url().startsWith(host.base)?r.continue():r.abort());
  await p.goto(host.base+path,{waitUntil:"load"});
  const art=p.locator(selector);await art.scrollIntoViewIfNeeded();
  const e=await art.evaluate(figure=>{
   const layer=figure.querySelector(":scope > .darshan-season-fade"),css=layer?getComputedStyle(layer):getComputedStyle(figure,"::after");
   return {layer:!!layer,attr:layer?.getAttribute("style")??null,background:css.backgroundImage,pointer:css.pointerEvents,visible:css.display!=="none",clear:document.documentElement.hasAttribute("data-clear")};
  });
  assert.equal(e.layer,hasNewLayer);assert.equal(e.attr,null);assert.equal(e.pointer,"none");assert.equal(e.visible,true);assert.equal(e.clear,false);
  const bytes=await art.screenshot({animations:"disabled"});writeFileSync(resolve(output,label+".png"),bytes);return {bytes,background:e.background};
 }finally{await p.close();}
}
try{
 for(const [width,date,season] of [[320,"2026-01-28T12:30:00+05:30","shishira"],[390,"2026-01-28T12:30:00+05:30","shishira"],[1440,"2026-01-28T12:30:00+05:30","shishira"],[390,"2026-07-28T12:30:00+05:30","varsha"],[1440,"2026-07-28T12:30:00+05:30","varsha"]]){
  const tag="darshan-"+width+"-"+season;
  const [after,before,fresh]=await Promise.all([open(candidate,path,selector,canvas,width,date,true),open(baseline,path,selector,canvas,width,date,false),open(candidate,path,selector,canvas,width,date,true,true)]);
  await after.p.waitForFunction(([s,id])=>document.querySelector(s)?.dataset.heroSeason===id,[selector,season]);
  await fresh.p.waitForFunction(s=>{const e=document.querySelector(s);return window.__seasonVisualHelperRan&&(e?.dataset.heroSeason==="neutral"||(e&&!e.hasAttribute("data-hero-season")));},selector);
  const original=await capture(before,tag+"-raw-original"),freshNeutral=await capture(fresh,tag+"-raw-fresh-neutral"),seasonal=await capture(after,tag+"-raw-seasonal");
  const originalGeometry=await darshanGeometry(before),freshGeometry=await darshanGeometry(fresh),seasonalGeometry=await darshanGeometry(after);
  assert.deepEqual(freshGeometry,originalGeometry,"fresh neutral exact geometry and computed fade");
  await switchNeutral(after,true,room,"neutral");
  const neutral=await capture(after,tag+"-raw-neutral"),neutralGeometry=await darshanGeometry(after);
  assert.equal(neutralGeometry.background,originalGeometry.background,"neutral computed fade exact");
  assert.notEqual(seasonalGeometry.background,neutralGeometry.background,"seasonal computed fade changes");
  assert.deepEqual(neutralGeometry.geometry,originalGeometry.geometry,"neutral artwork and control geometry exact");
  assert.deepEqual(seasonalGeometry.geometry,originalGeometry.geometry,"seasonal artwork and control geometry exact");
  await switchNeutral(after,false,room,season);
  const repeat=await capture(after,tag+"-raw-repeat");
  assert.deepEqual(await darshanGeometry(after),seasonalGeometry,"seasonal repeat geometry exact");
  const pixels=await rawPixels(after.p,original,seasonal,originalGeometry.geometry.figure);
  const exact390=tag==="darshan-390-shishira"?{original:pinMatch(original,pinned390.original),fresh:pinMatch(freshNeutral,pinned390.original),neutral:pinMatch(neutral,pinned390.original),seasonal:pinMatch(seasonal,pinned390.seasonal),repeat:pinMatch(repeat,pinned390.seasonal),wrongDynamic:pinMatch(neutral,pinned390.previouslyWrongDynamic)}:null;
  const facts={tag,originalFresh:original.equals(freshNeutral),originalDynamic:original.equals(neutral),seasonalChanged:!seasonal.equals(neutral),seasonalRepeat:seasonal.equals(repeat),raw:{original:sha256(original),fresh:sha256(freshNeutral),neutral:sha256(neutral),seasonal:sha256(seasonal),repeat:sha256(repeat)},pixels,exact390};
  // Preserve the immutable raw observations even if one comparison fails.
  receipts.push(facts);writeFileSync(resolve(output,"bottom-layer-focused-receipt.json"),JSON.stringify(receipts,null,2));console.log(JSON.stringify(facts));
  assert(facts.originalFresh,"fresh neutral full-figure bytes");
  assert(facts.originalDynamic,"same-page neutral full-figure bytes");
  assert(facts.seasonalChanged&&facts.seasonalRepeat,"seasonal change and deterministic replay");
  assert.equal(pixels.nonopaque,0,"full PNGs must be opaque for exact channel comparison");
  assert(pixels.changed>0,"actual seasonal difference");assert.equal(pixels.outside,0,"zero changed pixels outside bottom fade");
  if(exact390){assert.deepEqual(exact390,{original:true,fresh:true,neutral:true,seasonal:true,repeat:true,wrongDynamic:false},"pinned exact old original/seasonal bytes; previous wrong dynamic bytes forbidden");assert.deepEqual(pixels,{width:374,height:212,cutoff:175,changed:4126,outside:0,nonopaque:0,bbox:[5,176,368,210],maxDelta:1},"pinned verified intended old pixel extent");}
  const [baseClear,newClear]=await Promise.all([clearMode(before),clearMode(after)]);
  assert.deepEqual(newClear,baseClear,"clear-mode original computed pseudo and geometry exact");
  const [clearBefore,clearAfter]=await Promise.all([capture(before,tag+"-clear-original"),capture(after,tag+"-clear-candidate")]);
  assert(clearBefore.equals(clearAfter),"actual clear-mode full-figure pixels exact");
  for(const x of [after,before,fresh]){assert.deepEqual(x.errors,[],"runtime errors");await x.p.close();}
  // Test static fallback for one date per viewport, no JavaScript or style injection.
  if(season==="shishira"){
   const [staticBefore,staticAfter]=await Promise.all([noJS(baseline,width,tag+"-nojs-original",false),noJS(candidate,width,tag+"-nojs-candidate",true)]);
   assert.equal(staticBefore.background,staticAfter.background,"no-JS original computed gradient exact");
   assert(staticBefore.bytes.equals(staticAfter.bytes),"no-JS full-figure pixels exact");
  }
 }
 console.log("PASS all five focused raw profiles, clear modes and three static no-JS profiles; full 144-profile release gate remains mandatory");
}finally{await browser.close();await Promise.all([candidate,baseline].map(x=>new Promise(r=>x.server.close(r))));}
