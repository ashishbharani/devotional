/* Isolated before/after seasonal hero visual qualification. Run against
   actual strict Living Light candidate and exact pre-season build artifacts.
   Control uses the exact prior palette override; independent outline arm follows exact control pins;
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
async function waitActive(x,season,tag){
 try{await x.p.waitForFunction(([s,id])=>document.querySelector(s)?.dataset.heroSeason===id,[selector,season]);}
 catch(error){
  console.log("SEASON ACTIVATION FAILED",JSON.stringify({tag,state:await fadeState(x),errors:x.errors,requests:x.requests}));
  await capture(x,tag+"-activation-failure-current");throw error;
 }
}

// Actual-artwork 320px diagnosis only. Existing raw qualification remains untouched.
const pinned320={original:{bytes:107821,sha256:"3558d6de5d6a60bd8bf5bac9af3a38e1b381ba255086e1dfda0026b9bd08175f"},seasonal:{bytes:107848,sha256:"fe3ea0e6cd0b9ff45b664a96deb6462ef3bea195b8f42f374687e2b4739fa6e8"},wrongNeutral:{bytes:107809,sha256:"420737eb11b84a3c79814daf99677227dfaf319cb20e4a2403def3a0ed91b7bf"}};
const exactRect={x:8.203125,y:175.859375,width:303.59375,height:170.859375};
const identity={baseline:"0e947cee32a6c68addcdc0a44b84f82567dbae92",candidate:"f60ad49bbb887d0bdf3437d547c94d4155c9d0c0",priorArtifact:18037530202,browser:browser.version(),classification:"not-proven"};
function record(){writeFileSync(resolve(output,"actual-outline-diagnostic-receipt.json"),JSON.stringify({identity,receipts},null,2));}
function pin(b,k){assert(pinMatch(b,pinned320[k]),"exact immutable earlier "+k+" raw PNG");assert.deepEqual(captureBoxes.get(b).before,exactRect,"exact previous full capture rectangle");}
function extent(p,expected){assert.deepEqual(p,expected);}
const activeExpected={width:304,height:172,axis:"y",cutoff:142,changed:2690,outside:0,nonopaque:0,bbox:[5,143,298,171],maxDelta:1};
const wrongExpected={width:304,height:172,axis:"y",cutoff:142,changed:56,outside:56,nonopaque:0,bbox:[0,0,303,11],maxDelta:24};
const zeroExpected={width:304,height:172,axis:"y",cutoff:142,changed:0,outside:0,nonopaque:0,bbox:null,maxDelta:0};
const date="2026-01-28T12:30:00+05:30",width=320,season="shishira",band=bandFor(width);
async function freshNeutralReady(x){await x.p.waitForFunction(s=>{const e=document.querySelector(s);return window.__seasonVisualHelperRan&&(e?.dataset.heroSeason==="neutral"||(e&&!e.hasAttribute("data-hero-season")));},selector);}
async function clipState(x){return x.art.evaluate(figure=>{const e=figure.closest(".sanctuary"),s=getComputedStyle(e);return {style:e.getAttribute("style"),outline:e.style.getPropertyValue("outline"),outlinePriority:e.style.getPropertyPriority("outline"),computed:{isolation:s.isolation,overflow:s.overflow,border:s.borderTopWidth,radius:s.borderTopLeftRadius,outline:s.outline},rect:e.getBoundingClientRect().toJSON()};});}
try{
 assert.equal(identity.browser,"151.0.7922.34","same exact browser as prior raw qualification");
 const [after,before,fresh]=await Promise.all([open(candidate,path,selector,canvas,width,date,true),open(baseline,path,selector,canvas,width,date,false),open(candidate,path,selector,canvas,width,date,true,true)]);
 await waitActive(after,season,"control");await freshNeutralReady(fresh);
 const original=await capture(before,"control-raw-original"),freshNeutral=await capture(fresh,"control-raw-fresh-neutral"),active=await capture(after,"control-raw-seasonal");
 const originalGeometry=await darshanGeometry(before),freshGeometry=await darshanGeometry(fresh),activeGeometry=await darshanGeometry(after);
 const freshRule=await assertFadeScope(fresh,false),activeRule=await assertFadeScope(after,true);
 assert.deepEqual(freshGeometry,originalGeometry);
 await switchNeutral(after,true,room,"neutral");
 const wrongNeutral=await capture(after,"control-raw-neutral"),wrongGeometry=await darshanGeometry(after),wrongRule=await assertFadeScope(after,false);
 assert.equal(wrongGeometry.background,originalGeometry.background);assert.notEqual(activeGeometry.background,wrongGeometry.background);
 assert.deepEqual(wrongGeometry.geometry,originalGeometry.geometry);assert.deepEqual(activeGeometry.geometry,originalGeometry.geometry);
 await switchNeutral(after,false,room,season);const replay=await capture(after,"control-raw-repeat");
 assert.deepEqual(await darshanGeometry(after),activeGeometry);assert.deepEqual(await assertFadeScope(after,true),activeRule);
 const geometry=originalGeometry.geometry.figure;
 const activePixels=await rawPixels(after.p,original,active,geometry,band),wrongPixels=await rawPixels(after.p,original,wrongNeutral,geometry,band),replayPixels=await rawPixels(after.p,active,replay,geometry,band);
 const control={tag:"control",hashes:{original:sha256(original),freshNeutral:sha256(freshNeutral),active:sha256(active),wrongNeutral:sha256(wrongNeutral),replay:sha256(replay)},activePixels,wrongPixels,replayPixels,geometry:{originalGeometry,freshGeometry,activeGeometry,wrongGeometry},scope:{freshRule,activeRule,wrongRule},clip:await clipState(after)};
 receipts.push(control);record();console.log("EXACT CONTROL",JSON.stringify(control));
 pin(original,"original");pin(freshNeutral,"original");pin(active,"seasonal");pin(wrongNeutral,"wrongNeutral");pin(replay,"seasonal");
 assert(original.equals(freshNeutral));assert(!original.equals(wrongNeutral));assert(active.equals(replay));
 extent(activePixels,activeExpected);extent(wrongPixels,wrongExpected);extent(replayPixels,zeroExpected);
 for(const x of [after,before,fresh]){assert.deepEqual(x.errors,[]);await x.p.close();}
 identity.controlReproduced=true;record();
 // Independent arm: exact same active and wrong neutral must precede intervention.
 const arm=await open(candidate,path,selector,canvas,width,date,true);await waitActive(arm,season,"outline");
 const armActive=await capture(arm,"outline-raw-seasonal");const armActiveGeom=await darshanGeometry(arm);
 assert.deepEqual(await assertFadeScope(arm,true),activeRule);assert.deepEqual(armActiveGeom,activeGeometry);
 await switchNeutral(arm,true,room,"neutral");const armWrong=await capture(arm,"outline-raw-neutral-before");
 const armWrongGeom=await darshanGeometry(arm);assert.deepEqual(await assertFadeScope(arm,false),wrongRule);assert.deepEqual(armWrongGeom,wrongGeometry);
 const preClip=await clipState(arm);
 const prePixels=await rawPixels(arm.p,original,armWrong,geometry,band);
 receipts.push({tag:"outline-before",hashes:{active:sha256(armActive),neutral:sha256(armWrong)},prePixels,preClip});record();
 pin(armActive,"seasonal");pin(armWrong,"wrongNeutral");extent(prePixels,wrongExpected);
 assert.equal(preClip.outline,"","diagnostic must not overwrite an existing inline outline");
 // Precisely the synthetic intervention, no frame hidden, no transform/reflow
 // change and no product source mutation. Preserve all raw observations.
 await arm.art.evaluate(figure=>{const e=figure.closest(".sanctuary");e.style.outline="1px solid transparent";void e.offsetWidth;e.style.removeProperty("outline");});
 const corrected=await capture(arm,"outline-raw-neutral-after"),correctedGeom=await darshanGeometry(arm),postClip=await clipState(arm),correctedScope=await assertFadeScope(arm,false);
 assert.deepEqual(correctedGeom,wrongGeometry);assert.deepEqual(correctedScope,wrongRule);
 assert.deepEqual(postClip.computed,preClip.computed);assert.deepEqual(postClip.rect,preClip.rect);assert.equal(postClip.outline,preClip.outline);assert.equal(postClip.outlinePriority,preClip.outlinePriority);
 await switchNeutral(arm,false,room,season);const armReplay=await capture(arm,"outline-raw-repeat");assert.deepEqual(await darshanGeometry(arm),activeGeometry);assert.deepEqual(await assertFadeScope(arm,true),activeRule);
 const correctedPixels=await rawPixels(arm.p,original,corrected,geometry,band),armReplayPixels=await rawPixels(arm.p,active,armReplay,geometry,band);
 const result={tag:"outline-after",hashes:{neutral:sha256(corrected),replay:sha256(armReplay)},correctedPixels,armReplayPixels,preClip,postClip,geometry:correctedGeom,scope:correctedScope,neutralExact:original.equals(corrected),activeRepeat:active.equals(armReplay)};
 receipts.push(result);record();console.log("OUTLINE RESULT",JSON.stringify(result));
 assert.deepEqual(arm.errors,[]);await arm.p.close();
 pin(corrected,"original");pin(armReplay,"seasonal");extent(correctedPixels,zeroExpected);extent(armReplayPixels,zeroExpected);
 assert(result.neutralExact&&result.activeRepeat);
 identity.classification="actual-320-pixel-hypothesis-only";record();console.log("ACTUAL 320 DIAGNOSTIC HYPOTHESIS ONLY: exact neutral and active replay; no product patch or release qualification");
}finally{record();await browser.close();await Promise.all([candidate,baseline].map(x=>new Promise(r=>x.server.close(r))));}
