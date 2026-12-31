/* Test-only exact artifact weather proof. Production sources are never edited. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer,request as httpRequest} from "node:http";
import {createRequire} from "node:module";
import {createReadStream,statSync,mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {inflateSync} from "node:zlib";
import {chromium} from "playwright";
assert(process.env.HDC_SEASON_BASELINE_SITE_DIR,"exact restored live artifact required");
const out=resolve("work/season-home-seam"),prefix="/devotional/";
mkdirSync(out,{recursive:true});
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"};
const media=/\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$/i;
const mediaAccept=value=>/(?:^|[\s,;])(?:audio|video)\//i.test(String(value||""));
const mediaDestination=value=>/^(?:audio|video|track|media)$/i.test(String(value||""));
function rejectedMedia(path,accept,destination){let decoded;try{decoded=decodeURIComponent(path);}catch{return true;}return media.test(decoded)||mediaAccept(accept)||mediaDestination(destination);}
for(const [path,accept,dest,expected]of [
 ["/x.MP3","","",true],["/x.aiff","","",true],["/x.mpga","","",true],["/x.ogv","","",true],["/x%2Em4b","","",true],["/x.m3u8","","",true],["/x.mpd","","",true],["/x.ttml","","",true],["/asset","audio/*","",true],["/asset","application/json, video/mp4;q=0.8","",true],["/asset","","media",true],["/asset","","track",true],["/image.webp","image/webp","image",false],["/find","text/html","document",false],["/script.js","*/*","script",false]
])assert.equal(rejectedMedia(path,accept,dest),expected);
function localMediaRoute(host,route){const req=route.request(),u=new URL(req.url()),h=req.headers(),local=u.origin===new URL(host.base).origin&&u.protocol==="http:"&&u.pathname.startsWith(prefix);return local&&!rejectedMedia(u.pathname,h.accept,req.resourceType())&&!mediaDestination(h["sec-fetch-dest"])?route.continue():route.abort();}
const overlay = new Map();
for(const [path,sha] of Object.entries({
 "javascripts/hdc-seasonal-layer.mjs":"e505796547c330f0d26fd58ac8e5129d0de7c4b7",
 "assets/panchang/hero-season-state.mjs":"8f4df6993ac5e58e446e4e0ae6eaafec7cf65139",
 "stylesheets/hdc-seasonal-layer.css":"4241b338949790ba3acf47b066f8d5a2134cbb1d"
})){
 const b=readFileSync(resolve("scripts/season-seam-fixture",path));
 assert.equal(createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex"),sha);overlay.set(path,b);
}
async function host(dir,{rewriteSitemap=true}={}){
 let root=resolve(dir);const server=createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||rejectedMedia(u.pathname,req.headers.accept,req.headers["sec-fetch-dest"]))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice(prefix.length));if(overlay.has(p)){res.writeHead(200,{"Content-Type":types[extname(p)]});return res.end(overlay.get(p));} const f=resolve(root,!p||p.endsWith("/")?p+"index.html":p);
  try{if(!f.startsWith(root+sep)||!statSync(f).isFile())throw Error();}catch{return res.writeHead(404).end();}
  res.writeHead(200,{"Content-Type":types[extname(f)]||"application/octet-stream"});
  // Material instant-navigation indexes the actual served origin and port.
  // Only the test server rewrites sitemap origin; both exact artifacts remain unchanged.
  if(rewriteSitemap&&p==="sitemap.xml"){res.end(readFileSync(f,"utf8").replaceAll("https://ashishbharani.github.io/devotional/","http://127.0.0.1:"+server.address().port+prefix));return;}
  createReadStream(f).pipe(res);
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));return {server,base:"http://127.0.0.1:"+server.address().port+prefix,setRoot:dir=>{root=resolve(dir)}};
}
const baseline=await host(process.env.HDC_SEASON_BASELINE_SITE_DIR);
baseline.root=resolve(process.env.HDC_SEASON_BASELINE_SITE_DIR);
baseline.manifest=JSON.parse(readFileSync(process.env.HDC_BASELINE_MANIFEST,"utf8"));
assert.equal(createHash("sha256").update(readFileSync(process.env.HDC_BASELINE_MANIFEST)).digest("hex"),"87f50beb4b0ef3c8f585634bb66e5384e8149cd89b10256f7f9b64d97584e5be");
assert.deepEqual(baseline.manifest.context,{commit:"412193c05621bdec476d66fefd1da97c47cc4f84",run:"52818904567",attempt:"1"});
assert.equal(Object.keys(baseline.manifest.files).length,9106);
assert.equal(baseline.manifest.dirs.length,7128);
for(const p of overlay.keys()) assert(!baseline.manifest.files[p],"never shadow an existing signed resource");
// Home is the literal approved installer replacement AFTER the ordinary
// Material bundle is built. Bind the signed actual Home link to its exact
// standalone stylesheet, not the unrelated inner-page CSS bundle.
function signedRead(path){
 const e=baseline.manifest.files[path];assert(e,"missing signed path "+path);
 const bytes=readFileSync(resolve(baseline.root,path));
 assert.equal(bytes.length,e.size);assert.equal(createHash("sha256").update(bytes).digest("hex"),e.sha256);
 return bytes;
}
const cohesionPath="stylesheets/hdc-home-room-cohesion.css",cohesion=signedRead(cohesionPath),html=signedRead("index.html").toString("utf8");
assert.equal(createHash("sha1").update("blob "+cohesion.length+"\0").update(cohesion).digest("hex"),"4d59fc5448f5da83c31756625f75d4cff5fb7bde");
assert.equal(html.split("<link rel=stylesheet href=stylesheets/hdc-home-room-cohesion.css>").length-1,1);
const desktopLiteral="html[data-tone]:not([data-clear]) #welcome .ghat-home-frame figure::after{background:linear-gradient(270deg,var(--room-seam),transparent 17%),linear-gradient(0deg,var(--room-seam),transparent 6% 94%,var(--room-seam))}";
const mobileLiteral='html[data-tone]:not([data-clear]) #welcome figure::after,html[data-tone]:not([data-clear]) #reader .reader-lamp-scene::before{content:"";position:absolute;inset:0;z-index:4;pointer-events:none;background:linear-gradient(0deg,var(--room-seam),transparent 16%)}';
for(const literal of [desktopLiteral,mobileLiteral])assert.equal(cohesion.toString("utf8").split(literal).length-1,1);
const seamStylePath=prefix+cohesionPath;
console.log("SIGNED_HOME_SEAM_SOURCE",JSON.stringify({path:cohesionPath,sha256:baseline.manifest.files[cohesionPath].sha256,bytes:cohesion.length,homeSHA256:baseline.manifest.files["index.html"].sha256,exactStandaloneLink:true}));
const browser=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"},args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
assert.equal(browser.version(),"151.0.7922.34","Original locked engine for every visual/pixel/route scene gate");
function png(buf){
 assert.equal(buf.subarray(1,4).toString(),"PNG");let w,h,depth,type,interlace,parts=[];
 for(let k=8;k<buf.length;){let n=buf.readUInt32BE(k),id=buf.subarray(k+4,k+8).toString(),a=buf.subarray(k+8,k+8+n);k+=12+n;
  if(id==="IHDR"){w=a.readUInt32BE(0);h=a.readUInt32BE(4);depth=a[8];type=a[9];interlace=a[12];}
  if(id==="IDAT")parts.push(a);
 }
 assert.equal(depth,8);assert.equal(interlace,0);assert.ok(type===2||type===6,"RGB/RGBA PNG");
 const channels=type===2?3:4,stride=w*channels,raw=inflateSync(Buffer.concat(parts)),data=Buffer.alloc(h*stride);
 assert.equal(raw.length,(stride+1)*h);
 function paeth(a,b,c){let p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
 for(let y=0;y<h;y++){let f=raw[y*(stride+1)];assert.ok(f<=4);for(let x=0;x<stride;x++){
  let i=y*stride+x,a=x>=channels?data[i-channels]:0,b=y?data[i-stride]:0,c=y&&x>=channels?data[i-stride-channels]:0;
  data[i]=(raw[y*(stride+1)+1+x]+(f===1?a:f===2?b:f===3?((a+b)>>1):f===4?paeth(a,b,c):0))&255;
 }}return {w,h,channels,data};
}
const pixelSHA=b=>createHash("sha256").update(png(b).data).digest("hex");
function diff(a,b,zones=null){
 a=png(a);b=png(b);assert.deepEqual([a.w,a.h,a.channels],[b.w,b.h,b.channels],"art rectangle and PNG format");
 let changed=0,outside=0,max=0;const {w,h,channels}=a;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=0,k=(y*w+x)*channels;for(let i=0;i<channels;i++)m=Math.max(m,Math.abs(a.data[k+i]-b.data[k+i]));
  if(!m)continue;changed++;max=Math.max(max,m);
  if(zones&&!zones.some(([l,t,r,b])=>x>=l-2&&x<=r+2&&y>=t-2&&y<=b+2))outside++;
 }return {changed,outside,max,w,h};
}
const evidence=[],checks=[],caseFailures=[];
function check(label,fn,detail={}){try{fn();checks.push({label,ok:true,detail});return true;}catch(e){checks.push({label,ok:false,detail,error:e.message});console.error("STRICT_CHECK_FAILED",label,e.message);return false;}}
async function runCase(tag,fn){try{await fn();}catch(e){caseFailures.push({tag,error:e.message});console.error("CASE_FAILED",tag,e.message);}}
const backendSession=await browser.newBrowserCDPSession();const gpu=await backendSession.send("SystemInfo.getInfo");const backend={devices:gpu.gpu.devices.map(d=>({vendorString:d.vendorString,deviceString:d.deviceString})),renderer:gpu.gpu.auxAttributes?.glRenderer,vendor:gpu.gpu.auxAttributes?.glVendor,version:gpu.gpu.auxAttributes?.glVersion,features:gpu.gpu.featureStatus};await backendSession.detach();console.log("RENDER_BACKEND",JSON.stringify(backend));
async function open(host,path,width,date,reduced="reduce"){
 const context=await browser.newContext({viewport:{width,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:reduced,serviceWorkers:"block"});
 const page=await context.newPage(),errors=[],requests=[];page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>requests.push(r.url()));
 await context.route("**/*",r=>localMediaRoute(host,r));
 await page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse(date+"T12:00:00Z"));
 
 await page.goto(host.base+path,{waitUntil:"domcontentloaded"});
 return {page,context,errors,requests};
}
async function ready(x,selector){
 let art=x.page.locator(selector).first();await art.waitFor({state:"visible",timeout:30000});await art.scrollIntoViewIfNeeded();
 await x.page.evaluate(async s=>{await document.fonts.ready;const f=document.querySelector(s);for(const i of f?.querySelectorAll("img")||[]){if(i.decode)await i.decode().catch(()=>{});}},selector);
 // Fixed readiness observation: direct calendar's source canvas can settle
 // after scrolling. No retries or tolerance; two control frames must match.
 await x.page.waitForTimeout(1800);return art;
}
async function assertHomeNeutralReady(x,date,host){
 const selector="#welcome .ghat-home-frame > figure",instant=new Date(date+"T12:00:00Z").toISOString();
 await x.page.waitForFunction(({selector,instant})=>{const f=document.querySelector(selector),note=f?.closest(".ghat-home-frame")?.querySelector(".hdc-moon-phase-note"),grade=f?.querySelector(".hdc-sky-grade-canvas"),moon=f?.querySelector(".hdc-moon-phase-canvas"),imgs=[...(f?.querySelectorAll("img")||[])];return document.fonts.status==="loaded"&&imgs.length>0&&imgs.every(i=>i.complete&&i.naturalWidth>0)&&note?.dataset.moonInstant===instant&&grade&&!grade.hidden&&grade.width>0&&grade.height>0&&moon&&moon.width>0&&moon.height>0;},{selector,instant},{timeout:15000});
 const state=()=>x.page.evaluate(s=>{const f=document.querySelector(s),r=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};return {figure:r(f),scroll:[scrollX,scrollY],images:[...f.querySelectorAll("img")].map(i=>[i.currentSrc||i.src,i.naturalWidth,i.naturalHeight,...r(i)]),canvas:[...f.querySelectorAll("canvas")].map(c=>[c.className,c.hidden,c.width,c.height,...r(c)]),phase:{...f.closest(".ghat-home-frame").querySelector(".hdc-moon-phase-note").dataset},weather:document.querySelectorAll(".hdc-season-layer").length,running:f.querySelectorAll(".hdc-hero-light[data-running]").length,visible:document.visibilityState};},selector);
 const first=await state();await x.page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const second=await state();assert.deepEqual(first,second,"Exact Home neutral renderer state stable across two completed frames");assert.equal(second.weather,0);assert.equal(second.running,0);assert.equal(second.visible,"visible");
 const sourceWitness=second.images.map(([src,w,h])=>{const u=new URL(src),key=u.pathname.slice(prefix.length),entry=host.manifest.files[key];assert.equal(u.origin,new URL(host.base).origin);assert(u.pathname.startsWith(prefix)&&entry);const bytes=readFileSync(resolve(host.root,key));const sha256=createHash("sha256").update(bytes).digest("hex");assert.equal(bytes.length,entry.size);assert.equal(sha256,entry.sha256);return {key,w,h,sha256,size:bytes.length};});
 const imageRequests=await x.page.evaluate(()=>performance.getEntriesByType("resource").filter(e=>new URL(e.name).origin===location.origin&&/\.(?:webp|png|jpg)$/i.test(new URL(e.name).pathname)).map(e=>({path:new URL(e.name).pathname,complete:e.responseEnd>0,encoded:e.encodedBodySize})));console.log("HOME_NEUTRAL_READY",JSON.stringify({date,figure:second.figure,canvas:second.canvas,phase:second.phase,sourceWitness,imageRequests}));
 return {state,stable:second};
}
async function snap(art,name){let b=await art.screenshot({animations:"disabled"});writeFileSync(resolve(out,name+".png"),b);return b;}

const selector="#welcome .ghat-home-frame > figure", date="2027-08-01", id="welcome", direct=false, arms={};
function coordinateDiff(a,b){const A=png(a),B=png(b);assert.deepEqual([A.w,A.h,A.channels],[B.w,B.h,B.channels]);let minX=A.w,minY=A.h,maxX=-1,maxY=-1,rows=new Array(A.h).fill(0);for(let y=0;y<A.h;y++)for(let x=0;x<A.w;x++){let k=(y*A.w+x)*A.channels;let m=0;for(let i=0;i<A.channels;i++)m=Math.max(m,Math.abs(A.data[k+i]-B.data[k+i]));if(m){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);rows[y]++;}}return {...diff(a,b),bbox:maxX<0?null:[minX,minY,maxX,maxY],rows};}
async function arm(width,off,ordinal,after,a){
 const tag="home-"+width+"-"+ordinal+"-"+(off?"bottom-off":"unchanged");
 const rec={tag,width,off,ordinal};evidence.push(rec);
  const state=await assertHomeNeutralReady(after,date,baseline);
  rec.startState=state.stable;
  const original=await snap(a,tag+"-original"),control=await snap(a,tag+"-original-control");
  rec.originalPair=coordinateDiff(original,control);check(tag+" original exact repeat",()=>assert.equal(rec.originalPair.changed,0));
  // Use a uniquely matched existing same-origin CSSStyleRule. Do not attach a
  // new stylesheet, change art or alter any other CSS declaration.
  const pseudo=await after.page.evaluate(({selector,width,off,seamStylePath})=>{
    const f=document.querySelector(selector),target=width>=900?
      "html[data-tone]:not([data-clear]) #welcome .ghat-home-frame figure::after":
      "html[data-tone]:not([data-clear]) #welcome figure::after,html[data-tone]:not([data-clear]) #reader .reader-lamp-scene::before";
    const norm=v=>v.replace(/\s*,\s*/g,",");
    const found=[];
    function walk(rules,conditions=[]){for(const r of rules){if(r.selectorText&&norm(r.selectorText)===norm(target))found.push({rule:r,conditions});if(r.cssRules&&(!(r instanceof CSSMediaRule)||matchMedia(r.conditionText).matches))walk(r.cssRules,[...conditions,r.conditionText||r.constructor.name]);}}
    const sheets=[...document.styleSheets].filter(s=>s.href&&new URL(s.href).origin===location.origin&&new URL(s.href).pathname===seamStylePath);
    assertLocal(sheets.length===1,"signed standalone sheet count "+sheets.length);walk(sheets[0].cssRules);assertLocal(found.length===1,"active matching rule count "+found.length);
    // The exact source uses a shorthand containing var(). CSSOM may leave
    // pending-substitution longhands empty; bind/set the actual shorthand.
    function assertLocal(v,msg){if(!v)throw Error(msg||"Exact original seam computed rule mismatch");}
    const {rule,conditions}=found[0];assertLocal(width>=900?conditions.length===1&&/min-width:\s*900px/.test(conditions[0]):conditions.length===0,"active rule ancestry mismatch: "+JSON.stringify(conditions));const before=rule.style.cssText,originalImage=rule.style.getPropertyValue("background"),priority=rule.style.getPropertyPriority("background");
    const expected=width>=900?"linear-gradient(270deg,var(--room-seam),transparent 17%),linear-gradient(0deg,var(--room-seam),transparent 6% 94%,var(--room-seam))":"linear-gradient(0deg,var(--room-seam),transparent 16%)";
    const squash=s=>s.replace(/\s+/g,"");
    assertLocal(squash(originalImage)===squash(expected),"specified shorthand mismatch: "+JSON.stringify({cssText:before,background:originalImage,backgroundImage:rule.style.getPropertyValue("background-image"),expected}));
    const fields=["content","position","inset","zIndex","pointerEvents","backgroundColor","backgroundSize","backgroundPosition","backgroundRepeat","opacity","transform","mixBlendMode","filter","maskImage","clipPath"];
    const vals=()=>{const c=getComputedStyle(f,"::after");return Object.fromEntries(fields.map(k=>[k,c[k]]));};
    const original=vals(),originalComputed=getComputedStyle(f,"::after").backgroundImage;
    assertLocal(originalComputed.includes(width>=900?"94%":"16%")&&originalComputed.startsWith(width>=900?"linear-gradient(270deg":"linear-gradient(0deg"),"computed gradient mismatch: "+originalComputed);
    if(off)rule.style.setProperty("background",width>=900?"linear-gradient(270deg,var(--room-seam),transparent 17%),linear-gradient(0deg,transparent 0 94%,var(--room-seam))":"linear-gradient(0deg,transparent,transparent 16%)",priority);
    else rule.style.setProperty("background",originalImage,priority);
    const after=vals(),afterComputed=getComputedStyle(f,"::after").backgroundImage;
    assertLocal(JSON.stringify(original)===JSON.stringify(after),"unrelated computed fields changed: "+JSON.stringify({original,after}));assertLocal(off?afterComputed!==originalComputed:afterComputed===originalComputed,"actual computed gradient did not follow condition: "+JSON.stringify({originalComputed,afterComputed,off}));
    window.__restoreSeam=()=>{rule.style.cssText=before;return {restored:getComputedStyle(f,"::after").backgroundImage,original:originalComputed,fields:vals()};};
    return {target,conditions,sheet:sheets[0].href,before,originalImage,originalComputed,afterComputed,fields:original};
  },{selector,width,off,seamStylePath});
  rec.pseudo=pseudo;
  const neutral=await snap(a,tag+"-neutral"),neutralControl=await snap(a,tag+"-neutral-control");
  rec.neutralPair=coordinateDiff(neutral,neutralControl);check(tag+" exact arm neutral repeat",()=>assert.equal(rec.neutralPair.changed,0));
  rec.neutralDelta=coordinateDiff(original,neutral);
  check(tag+" neutral delta confined to intended bottom gradient",()=>{if(off){assert(rec.neutralDelta.changed>0);assert(rec.neutralDelta.bbox[1]>=Math.floor(rec.neutralDelta.h*(width>=900?.94:.84)));}else assert.equal(rec.neutralDelta.changed,0);});
  const geometry=await after.page.evaluate(async ([id,selector,direct,date])=>{
   const {SCENES,paintSeasonLayer}=await import("/devotional/javascripts/hdc-seasonal-layer.mjs");
   const {getHeroSeasonState}=await import("/devotional/assets/panchang/hero-season-state.mjs");
   const data=SCENES.find(x=>x.id===id&&!!x.direct===direct),f=document.querySelector(selector),fr=f.getBoundingClientRect();assertLocal(!!data);
   function assertLocal(v){if(!v)throw Error("Missing exact source mask");}
   let r=fr;
   if(data.background){const css=getComputedStyle(f);assertLocal(css.backgroundSize==="contain"&&css.backgroundPosition==="50% 50%"&&css.backgroundImage.includes(data.background));const scale=Math.min(r.width/620,r.height/413),w=620*scale,h=413*scale;r={left:r.left+(r.width-w)/2,top:r.top+(r.height-h)/2,width:w,height:h};}
   else if(!data.figure){const img=f.querySelector("img");assertLocal(img?.naturalWidth);if(data.native)assertLocal(img.naturalWidth===data.native[0]&&img.naturalHeight===data.native[1]);r=img.getBoundingClientRect();}
   const [l,t,rr,bb]=data.mask,q={left:r.left+r.width*l,top:r.top+r.height*t,width:r.width*(rr-l),height:r.height*(bb-t)};
   const p=f.parentElement,pr=p.getBoundingClientRect(),portal=data.portal||getComputedStyle(p).position==="static",cv=document.createElement("canvas");
   cv.className="hdc-season-layer";cv.dataset.scene=id;cv.setAttribute("aria-hidden","true");cv.toggleAttribute("data-portal",!!portal);
   // Controlled painter under reduced motion to freeze original scene. Only
   // test canvas display is overridden; no source style/asset/renderer changes.
   cv.style.setProperty("display","block","important");
   Object.assign(cv.style,{left:(portal?q.left:q.left-pr.left-p.clientLeft+p.scrollLeft)+"px",top:(portal?q.top:q.top-pr.top-p.clientTop+p.scrollTop)+"px",width:q.width+"px",height:q.height+"px"});
   const scale=Math.min(1,1100/q.width,700/q.height);cv.width=Math.max(1,Math.round(q.width*scale));cv.height=Math.max(1,Math.round(q.height*scale));(portal?document.body:p).append(cv);
   assertLocal(getComputedStyle(cv).pointerEvents==="none");
   const s=getHeroSeasonState(new Date(date+"T12:00:00Z"),{latitude:28.61,longitude:77.21,timezone:"Asia/Kolkata"});
   const homeZones=[[.50,.075,.67,.25],[.89,.065,.975,.37],[.835,.805,.98,.955]],actual=cv.getBoundingClientRect();
   if(id==="welcome"){
    assertLocal(JSON.stringify(data.mask)===JSON.stringify([.50,.065,.98,.955]));
    assertLocal(actual.left>=fr.left+fr.width*.50-1&&actual.top>=fr.top+fr.height*.065-1);
    assertLocal(actual.right<=fr.left+fr.width*.98+1&&actual.bottom<=fr.top+fr.height*.955+1);
    assertLocal(actual.top>fr.top+2);
   }
   // Exact hosted isolated diagnosis 52357218610 reproduced the default
   // readback observer effect; production-display context is never read.
   // Separate CPU backing witness is explicit from FIRST context creation.
   let backingCanvas=null,backingCtx=null;
   if(id==="welcome"){
    backingCanvas=document.createElement("canvas");backingCanvas.width=cv.width;backingCanvas.height=cv.height;
    backingCtx=backingCanvas.getContext("2d",{willReadFrequently:true});assertLocal(backingCtx?.getContextAttributes().willReadFrequently===true);
   }
   window.__testSeasonPhase=async phase=>{
    const ctx=cv.getContext("2d");paintSeasonLayer(ctx,cv.width,cv.height,id,s,phase);
    if(id!=="welcome")return null;
    paintSeasonLayer(backingCtx,backingCanvas.width,backingCanvas.height,id,s,phase);
    const pixels=backingCtx.getImageData(0,0,backingCanvas.width,backingCanvas.height).data,epsX=(rr-l)/cv.width,epsY=(bb-t)/cv.height;
    let painted=0,outside=0;
    for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++)if(pixels[(y*cv.width+x)*4+3]){
     painted++;const u=l+(x+.5)*epsX,v=t+(y+.5)*epsY;
     if(!homeZones.some(([x0,y0,x1,y1])=>u>=x0-epsX&&u<=x1+epsX&&v>=y0-epsY&&v<=y1+epsY))outside++;
    }
    assertLocal(painted>0&&outside===0);
    const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",pixels))).map(n=>n.toString(16).padStart(2,"0")).join("");
    return {painted,outside,sha256};
   };
   const firstBacking=await window.__testSeasonPhase(0);
   return {zones:id==="welcome"?homeZones.map(([l,t,r,b])=>[l*fr.width,t*fr.height,r*fr.width,b*fr.height]):[[q.left-fr.left,q.top-fr.top,q.left-fr.left+q.width,q.top-fr.top+q.height]],physical:[actual.left-fr.left,actual.top-fr.top,actual.width,actual.height],firstBacking};
  },[id,selector,direct,date]);

  const first=await snap(a,tag+"-active");const nextBacking=await after.page.evaluate(()=>window.__testSeasonPhase(1));const next=await snap(a,tag+"-next");const repeatBacking=await after.page.evaluate(()=>window.__testSeasonPhase(0));const repeat=await snap(a,tag+"-repeat");
  await after.page.evaluate(()=>{const nodes=document.querySelectorAll(".hdc-season-layer");if(nodes.length!==1)throw Error("Unexpected weather layer count");nodes[0].remove();delete window.__testSeasonPhase;});
  const restored=await snap(a,tag+"-restored"),active=diff(neutral,first,geometry.zones),motion=diff(first,next,geometry.zones);
  rec.active=active;rec.motion=motion;rec.replay=coordinateDiff(first,repeat);rec.restored=coordinateDiff(neutral,restored);rec.geometry=geometry;rec.nextBacking=nextBacking;rec.repeatBacking=repeatBacking;rec.activeMap=coordinateDiff(neutral,first);rec.motionMap=coordinateDiff(first,next);
  check(tag+" active original mask exact",()=>assert(active.changed>0&&active.outside===0));check(tag+" temporal original mask exact",()=>assert(motion.changed>0&&motion.outside===0));
  check(tag+" exact phase replay",()=>assert.equal(rec.replay.changed,0));check(tag+" exact neutral restore",()=>assert.equal(rec.restored.changed,0));
  check(tag+" exact CPU backing replay and temporal change",()=>{assert.deepEqual(geometry.firstBacking,repeatBacking);assert.notEqual(geometry.firstBacking.sha256,nextBacking.sha256);});
  const pseudoRestored=await after.page.evaluate(()=>{const s=window.__restoreSeam();delete window.__restoreSeam;return s;});
  rec.pseudoRestore=pseudoRestored;const final=await snap(a,tag+"-seam-restored");rec.final=coordinateDiff(original,final);
  check(tag+" original pseudo state and pixels restored",()=>{assert.equal(pseudoRestored.original,pseudoRestored.restored);assert.deepEqual(pseudoRestored.fields,pseudo.fields);assert.equal(rec.final.changed,0);});
  rec.state=await state.state();check(tag+" original renderer state restored",()=>assert.deepEqual(rec.state,state.stable));
  check(tag+" no external/media or runtime errors",()=>{assert.deepEqual(after.errors,[]);for(const u of after.requests.map(v=>new URL(v))){assert(u.origin===new URL(baseline.base).origin&&!rejectedMedia(u.pathname,"",""));}});
  arms[tag]={original,first,next,repeat,rec};
}
// Same document, same viewport, same context. A-B-A checks recurrence and
// independently fails if baseline pixels ever drift. No renderer readback,
// smoothing, normalization, mask widening, selection or relaxed threshold.
async function sameDocument(width){
 const after=await open(baseline,"#welcome",width,date);let navigations=0;
 try{
  await after.page.bringToFront();
  after.page.on("framenavigated",f=>{if(f===after.page.mainFrame())navigations++;});
  // Import/load the exact historical fixture only once for this document.
  await after.page.evaluate(async()=>{const link=document.createElement("link");link.rel="stylesheet";link.href="/devotional/stylesheets/hdc-seasonal-layer.css";link.dataset.hdcSeasonStyle="";await new Promise((r,j)=>{link.onload=r;link.onerror=j;document.head.append(link);});await import("/devotional/javascripts/hdc-seasonal-layer.mjs");});
  const a=await ready(after,selector);
  await arm(width,false,1,after,a);
  await arm(width,true,2,after,a);
  await arm(width,false,3,after,a);
  check("same-document "+width+" no main-frame navigation",()=>assert.equal(navigations,0),{navigations});
  const first=arms["home-"+width+"-1-unchanged"],middle=arms["home-"+width+"-2-bottom-off"],last=arms["home-"+width+"-3-unchanged"];
  check("cross-arm "+width+" original exact and same CPU backing",()=>{
   assert(first&&middle&&last);
   for(const other of [middle,last]){
    assert.equal(diff(first.original,other.original).changed,0);
    assert.deepEqual(first.rec.startState,other.rec.startState);
    assert.equal(first.rec.pseudo.originalComputed,other.rec.pseudo.originalComputed);
    assert.deepEqual(first.rec.pseudo.fields,other.rec.pseudo.fields);
    assert.deepEqual(first.rec.pseudo.conditions,other.rec.pseudo.conditions);
    assert.deepEqual(first.rec.geometry,other.rec.geometry);
    assert.deepEqual(first.rec.nextBacking,other.rec.nextBacking);
   }
   for(const capture of ["first","next","repeat"])assert.equal(diff(first[capture],last[capture]).changed,0,"unchanged arm exact phase recurrence "+capture);
   assert.deepEqual(first.rec.activeMap,last.rec.activeMap);
   assert.deepEqual(first.rec.motionMap,last.rec.motionMap);
  },{firstMiddle:coordinateDiff(first.original,middle.original),firstLast:coordinateDiff(first.original,last.original)});
 }finally{await after.context.close();}
}
try{
 for(const width of [1440,390])await runCase("same-document-home-"+width,()=>sameDocument(width));
}finally{
 writeFileSync(resolve(out,"receipt.json"),JSON.stringify({backend,checks,caseFailures,evidence},null,2));
 await browser.close();await new Promise(r=>baseline.server.close(r));
}
assert.equal(caseFailures.length,0);assert(checks.every(c=>c.ok),"diagnostic strict failures retained; not release acceptance");
