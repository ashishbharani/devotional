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
const captureBoxes=new WeakMap();
async function measureRect(x){
 const rect=await x.art.boundingBox(),offset=await x.p.evaluate(()=>({x:scrollX,y:scrollY,dpr:devicePixelRatio}));
 assert(rect&&rect.width>0&&rect.height>0,"full figure rectangle");
 assert.equal(offset.dpr,1,"exact CSS-pixel coordinate witness");
 return {x:rect.x+offset.x,y:rect.y+offset.y,width:rect.width,height:rect.height};
}
function screenshotBounds(rect){
 // Playwright 1.62.1 screenshotter.ts and helper.ts use an integer enclosure
 // of both document-coordinate endpoints, not rounding the width in isolation.
 const left=Math.floor(rect.x+.001),top=Math.floor(rect.y+.001);
 return {left,top,width:Math.ceil(rect.x+rect.width-.001)-left,height:Math.ceil(rect.y+rect.height-.001)-top};
}
async function capture(x,name){
 await x.p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const before=await measureRect(x);
 const b=await x.art.screenshot({animations:"disabled"});writeFileSync(resolve(output,name+".png"),b);
 const after=await measureRect(x),bounds=screenshotBounds(before);
 const png={width:b.readUInt32BE(16),height:b.readUInt32BE(20)};
 const evidence={before,after,bounds,png};captureBoxes.set(b,evidence);
 console.log("RAW full figure screenshot",JSON.stringify({name,...evidence}));
 return b;
}
function verifiedScreenshotRect(bytes,geometry,band){
 const e=captureBoxes.get(bytes);assert(e,"exact capture geometry");
 assert.deepEqual(e.after,e.before,"document figure bounds stable before/after full screenshot");
 assert.deepEqual([e.before.width,e.before.height],geometry,"actual figure geometry matches original witness");
 assert.deepEqual(e.png,{width:e.bounds.width,height:e.bounds.height},"Playwright exact integer document-coordinate rectangle");
 const spec=fadeSpecs[band];
 // Compact/tablet: rows wholly preceding the first non-transparent stop
 // must stay exact. Wide: columns wholly past the transparent final stop
 // must stay exact. The row/column physically intersecting the stop is inside.
 const cutoff=spec.axis==="y"?Math.floor(e.before.y+e.before.height*spec.fraction)-e.bounds.top:Math.ceil(e.before.x+e.before.width*spec.fraction)-e.bounds.left;
 return {width:e.png.width,height:e.png.height,axis:spec.axis,cutoff};
}
const fadeSpecs={
 compact:{selector:"html:not([data-clear]) #darshan .temple-shot::after",keys:["--darshan-season-fade-mid","--darshan-season-fade-end"],axis:"y",fraction:.83},
 tablet:{selector:"#darshan .temple-shot::after",keys:["--darshan-season-tablet-light","--darshan-season-tablet-mid","--darshan-season-tablet-end"],axis:"y",fraction:.76},
 wide:{selector:"#darshan .temple-shot::after",keys:["--darshan-season-wide-near","--darshan-season-wide-mid","--darshan-season-wide-far"],axis:"x",fraction:.53}
};
const bandFor=width=>width<=620?"compact":width<=860?"tablet":"wide";
async function fadeState(x){
 return x.art.evaluate((figure,specs)=>{
  const mode=matchMedia("(max-width:620px)").matches?"compact":matchMedia("(max-width:860px)").matches?"tablet":"wide";
  const matches=Object.fromEntries(Object.keys(specs).map(key=>[key,[]]));
  const visit=(rules,active=true,parents=[])=>{
   for(const rule of rules){
    if(rule.type===CSSRule.STYLE_RULE){
     for(const [key,spec] of Object.entries(specs)){
      if(rule.selectorText===spec.selector&&rule.style.getPropertyValue("background").includes(spec.keys[0])){
       const values=spec.keys.map(k=>rule.style.getPropertyValue(k).trim());
       matches[key].push({active,parents,values,computed:spec.keys.map(k=>getComputedStyle(figure,"::after").getPropertyValue(k).trim()),valid:values.every(v=>!v||CSS.supports("color",v))});
      }
     }
    }else if(rule.type===CSSRule.MEDIA_RULE)visit(rule.cssRules,active&&matchMedia(rule.conditionText).matches,[...parents,rule.conditionText]);
    else if(rule.type===CSSRule.SUPPORTS_RULE)visit(rule.cssRules,active&&CSS.supports(rule.conditionText),[...parents,rule.conditionText]);
   }
  };
  for(const owner of document.querySelectorAll("head > style"))if(owner.sheet&&!owner.sheet.disabled)visit(owner.sheet.cssRules);
  const keys=Object.values(specs).flatMap(spec=>spec.keys);
  return {mode,width:innerWidth,season:figure.dataset.heroSeason??null,rules:matches,inline:keys.map(k=>figure.style.getPropertyValue(k)),extraLayer:!!figure.querySelector(":scope > .darshan-season-fade"),pointer:getComputedStyle(figure,"::after").pointerEvents};
 },fadeSpecs);
}
async function assertFadeScope(x,active){
 const state=await fadeState(x);
 assert.equal(state.mode,bandFor(state.width),"exact compact/tablet/wide band");
 assert(state.inline.every(v=>v===""),"no seasonal figure inline properties");
 assert.equal(state.extraLayer,false,"no replacement paint layer");assert.equal(state.pointer,"none","decorative pseudo does not intercept taps");
 for(const [key,rules] of Object.entries(state.rules)){
  assert.equal(rules.length,1,"unique static seasonal rule "+key);
  const rule=rules[0],selected=active&&key===state.mode;
  assert(rule.valid,"actual valid CSS color values");
  if(selected){assert(rule.active,"selected actual media rule is applicable");assert(rule.values.every(Boolean),"active rule has its exact stop variables");assert.deepEqual(rule.computed,rule.values,"actual computed pseudo receives selected rule variables");}
  else assert(rule.values.every(v=>v===""),"no stale variables on neutral or inactive rule "+key);
 }
 return state;
}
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
async function rawPixels(page,original,seasonal,geometry,band){
 // Decode the complete PNGs, no cropping, no threshold and no alpha ambiguity.
 // Exact permitted region follows the original gradient: compact bottom 17%,
 // tablet bottom 24%, wide left 53%. Completely outside pixels must match.
 const originalRect=verifiedScreenshotRect(original,geometry,band),seasonalRect=verifiedScreenshotRect(seasonal,geometry,band);
 assert.deepEqual(seasonalRect,originalRect,"same original/active full-figure screenshot coordinates");
 return page.evaluate(async ({original,seasonal,rect})=>{
  async function decode(encoded){
   const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
   const bitmap=await createImageBitmap(new Blob([bytes],{type:"image/png"}),{colorSpaceConversion:"none",premultiplyAlpha:"none"});
   const c=document.createElement("canvas");c.width=bitmap.width;c.height=bitmap.height;
   const ctx=c.getContext("2d",{willReadFrequently:true,colorSpace:"srgb"});ctx.drawImage(bitmap,0,0);bitmap.close();
   return {width:c.width,height:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};
  }
  const [a,b]=await Promise.all([decode(original),decode(seasonal)]);
  if(a.width!==b.width||a.height!==b.height)throw Error("different full-PNG dimensions");
  if(a.width!==rect.width||a.height!==rect.height)throw Error("exact integer screenshot rectangle mismatch");
  // Compare every pixel wholly outside the selected existing CSS gradient.
  // The integer document-coordinate screenshot origin is already verified.
  const cutoff=rect.cutoff;
  let changed=0,outside=0,nonopaque=0,minX=a.width,minY=a.height,maxX=-1,maxY=-1,maxDelta=0;
  for(let i=0;i<a.data.length;i+=4){
   if(a.data[i+3]!==255||b.data[i+3]!==255)nonopaque++;
   const d=Math.max(Math.abs(a.data[i]-b.data[i]),Math.abs(a.data[i+1]-b.data[i+1]),Math.abs(a.data[i+2]-b.data[i+2]),Math.abs(a.data[i+3]-b.data[i+3]));
   if(!d)continue;
   const x=(i/4)%a.width,y=Math.floor(i/4/a.width);
   changed++;if(rect.axis==="y"?y<cutoff:x>=cutoff)outside++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);maxDelta=Math.max(maxDelta,d);
  }
  return {width:a.width,height:a.height,axis:rect.axis,cutoff,changed,outside,nonopaque,bbox:changed?[minX,minY,maxX,maxY]:null,maxDelta};
 },{original:original.toString("base64"),seasonal:seasonal.toString("base64"),rect:originalRect});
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
async function waitActive(x,season,tag){
 try{await x.p.waitForFunction(([s,id])=>document.querySelector(s)?.dataset.heroSeason===id,[selector,season]);}
 catch(error){
  console.log("SEASON ACTIVATION FAILED",JSON.stringify({tag,state:await fadeState(x),errors:x.errors,requests:x.requests}));
  await capture(x,tag+"-activation-failure-current");throw error;
 }
}
async function resizedRaw(after,before,season){
 for(const width of [768,1024,390]){
  const tag="darshan-390-shishira-resize-"+width;
  await Promise.all([after.p.setViewportSize({width,height:920}),before.p.setViewportSize({width,height:920})]);
  // Width change is real CSS media evaluation. Wait for the actual selected
  // pseudo custom-property to be computed, no fixed sleep.
  const band=bandFor(width),key=fadeSpecs[band].keys[0];
  try{await after.p.waitForFunction(({selector,key,season})=>{
   const figure=document.querySelector(selector);return figure?.dataset.heroSeason===season&&getComputedStyle(figure,"::after").getPropertyValue(key).trim()!=="";
  },{selector,key,season});}
  catch(error){console.log("RESIZE SEASON FAILED",JSON.stringify({tag,state:await fadeState(after)}));await capture(after,tag+"-activation-failure-current");throw error;}
  await assertFadeScope(after,true);
  const original=await capture(before,tag+"-raw-original"),seasonal=await capture(after,tag+"-raw-seasonal");
  const origGeom=await darshanGeometry(before),activeGeom=await darshanGeometry(after);
  assert.deepEqual(activeGeom.geometry,origGeom.geometry,"resized active exact geometry");
  assert.notEqual(activeGeom.background,origGeom.background,"resized actual computed gradient changes");
  await switchNeutral(after,true,room,"neutral");await assertFadeScope(after,false);
  const neutral=await capture(after,tag+"-raw-neutral");assert.deepEqual(await darshanGeometry(after),origGeom,"resized neutral exact computed geometry");
  await switchNeutral(after,false,room,season);await assertFadeScope(after,true);
  const repeat=await capture(after,tag+"-raw-repeat");
  const geometry=origGeom.geometry.figure,rects=[original,seasonal,neutral,repeat].map(b=>verifiedScreenshotRect(b,geometry,band));
  for(const r of rects)assert.deepEqual(r,rects[0],"resized exact full-figure coordinates");
  const pixels=await rawPixels(after.p,original,seasonal,geometry,band),facts={tag,neutral:original.equals(neutral),repeat:seasonal.equals(repeat),pixels};
  receipts.push(facts);writeFileSync(resolve(output,"three-band-css-rule-focused-receipt.json"),JSON.stringify(receipts,null,2));console.log(JSON.stringify(facts));
  assert(facts.neutral&&facts.repeat,"resized exact neutral and deterministic active replay");
  assert(pixels.changed>0&&pixels.outside===0&&pixels.nonopaque===0,"resized actual bounded visible seasonal effect, not computed state alone");
 }
}
try{
 for(const [width,date,season] of [[320,"2026-01-28T12:30:00+05:30","shishira"],[390,"2026-01-28T12:30:00+05:30","shishira"],[768,"2026-01-28T12:30:00+05:30","shishira"],[1024,"2026-01-28T12:30:00+05:30","shishira"],[1440,"2026-01-28T12:30:00+05:30","shishira"],[390,"2026-07-28T12:30:00+05:30","varsha"],[1440,"2026-07-28T12:30:00+05:30","varsha"]]){
  const tag="darshan-"+width+"-"+season;
  const [after,before,fresh]=await Promise.all([open(candidate,path,selector,canvas,width,date,true),open(baseline,path,selector,canvas,width,date,false),open(candidate,path,selector,canvas,width,date,true,true)]);
  await waitActive(after,season,tag);
  try{await fresh.p.waitForFunction(s=>{const e=document.querySelector(s);return window.__seasonVisualHelperRan&&(e?.dataset.heroSeason==="neutral"||(e&&!e.hasAttribute("data-hero-season")));},selector);}
  catch(error){console.log("FRESH NEUTRAL FAILED",JSON.stringify({tag,state:await fadeState(fresh),errors:fresh.errors,requests:fresh.requests}));await capture(fresh,tag+"-fresh-failure-current");throw error;}
  const original=await capture(before,tag+"-raw-original"),freshNeutral=await capture(fresh,tag+"-raw-fresh-neutral"),seasonal=await capture(after,tag+"-raw-seasonal");
  const originalGeometry=await darshanGeometry(before),freshGeometry=await darshanGeometry(fresh),seasonalGeometry=await darshanGeometry(after);
  const freshRule=await assertFadeScope(fresh,false),seasonalRule=await assertFadeScope(after,true);
  assert.deepEqual(freshGeometry,originalGeometry,"fresh neutral exact geometry and computed fade");
  await switchNeutral(after,true,room,"neutral");
  const neutral=await capture(after,tag+"-raw-neutral"),neutralGeometry=await darshanGeometry(after),neutralRule=await assertFadeScope(after,false);
  assert.equal(neutralGeometry.background,originalGeometry.background,"neutral computed fade exact");
  assert.notEqual(seasonalGeometry.background,neutralGeometry.background,"seasonal computed fade changes");
  assert.deepEqual(neutralGeometry.geometry,originalGeometry.geometry,"neutral artwork and control geometry exact");
  assert.deepEqual(seasonalGeometry.geometry,originalGeometry.geometry,"seasonal artwork and control geometry exact");
  await switchNeutral(after,false,room,season);
  const repeat=await capture(after,tag+"-raw-repeat");
  assert.deepEqual(await darshanGeometry(after),seasonalGeometry,"seasonal repeat geometry exact");
  assert.deepEqual(await assertFadeScope(after,true),seasonalRule,"repeat exact rule scope and colors");
  const geometry=originalGeometry.geometry.figure;
  const band=bandFor(width),allRects=[original,freshNeutral,neutral,seasonal,repeat].map(bytes=>verifiedScreenshotRect(bytes,geometry,band));
  for(const rect of allRects)assert.deepEqual(rect,allRects[0],"full original/neutral/active/repeat dimensions and cutoff agree");
  const pixels=await rawPixels(after.p,original,seasonal,geometry,band);
  const exact390=tag==="darshan-390-shishira"?{original:pinMatch(original,pinned390.original),fresh:pinMatch(freshNeutral,pinned390.original),neutral:pinMatch(neutral,pinned390.original),seasonal:pinMatch(seasonal,pinned390.seasonal),repeat:pinMatch(repeat,pinned390.seasonal),wrongDynamic:pinMatch(neutral,pinned390.previouslyWrongDynamic)}:null;
  const facts={tag,originalFresh:original.equals(freshNeutral),originalDynamic:original.equals(neutral),seasonalChanged:!seasonal.equals(neutral),seasonalRepeat:seasonal.equals(repeat),raw:{original:sha256(original),fresh:sha256(freshNeutral),neutral:sha256(neutral),seasonal:sha256(seasonal),repeat:sha256(repeat)},pixels,exact390,scope:{freshRule,seasonalRule,neutralRule}};
  // Preserve the immutable raw observations even if one comparison fails.
  receipts.push(facts);writeFileSync(resolve(output,"three-band-css-rule-focused-receipt.json"),JSON.stringify(receipts,null,2));console.log(JSON.stringify(facts));
  assert(facts.originalFresh,"fresh neutral full-figure bytes");
  assert(facts.originalDynamic,"same-page neutral full-figure bytes");
  assert(facts.seasonalChanged&&facts.seasonalRepeat,"seasonal change and deterministic replay");
  assert.equal(pixels.nonopaque,0,"full PNGs must be opaque for exact channel comparison");
  assert(pixels.changed>0,"actual seasonal difference");assert.equal(pixels.outside,0,"zero changed pixels outside bottom fade");
  if(exact390){assert.deepEqual(exact390,{original:true,fresh:true,neutral:true,seasonal:true,repeat:true,wrongDynamic:false},"pinned exact old original/seasonal bytes; previous wrong dynamic bytes forbidden");assert.deepEqual({...pixels,cutoff:null},{width:374,height:212,axis:"y",cutoff:null,changed:4126,outside:0,nonopaque:0,bbox:[5,176,368,210],maxDelta:1},"pinned verified intended old pixel extent; exact cutoff independently derived from capture coordinates");}
  if(tag==="darshan-390-shishira")await resizedRaw(after,before,season);
  const [baseClear,newClear]=await Promise.all([clearMode(before),clearMode(after)]);
  assert.deepEqual(newClear,baseClear,"clear-mode original computed pseudo and geometry exact");
  await assertFadeScope(after,false);
  const [clearBefore,clearAfter]=await Promise.all([capture(before,tag+"-clear-original"),capture(after,tag+"-clear-candidate")]);
  assert(clearBefore.equals(clearAfter),"actual clear-mode full-figure pixels exact");
  for(const x of [after,before,fresh]){assert.deepEqual(x.errors,[],"runtime errors");await x.p.close();}
  // Test static fallback for one date per viewport, no JavaScript or style injection.
  if(season==="shishira"){
   const [staticBefore,staticAfter]=await Promise.all([noJS(baseline,width,tag+"-nojs-original",false),noJS(candidate,width,tag+"-nojs-candidate",false)]);
   assert.equal(staticBefore.background,staticAfter.background,"no-JS original computed gradient exact");
   assert(staticBefore.bytes.equals(staticAfter.bytes),"no-JS full-figure pixels exact");
  }
 }
 console.log("PASS all seven focused raw profiles at five widths, three same-page viewport transitions, clear modes and five static no-JS profiles; full 144-profile release gate remains mandatory");
}finally{await browser.close();await Promise.all([candidate,baseline].map(x=>new Promise(r=>x.server.close(r))));}
