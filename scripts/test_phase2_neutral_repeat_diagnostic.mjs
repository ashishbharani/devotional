/* Exact two-artifact neutral repeat diagnostic; never alter source, canvases or geometry. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {createReadStream,statSync,mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {inflateSync} from "node:zlib";
import {chromium} from "playwright";
assert(process.env.HDC_SEASON_BASELINE_SITE_DIR,"exact restored live artifact required");
const out=resolve("work/phase2-neutral-repeat-diagnostic"),prefix="/devotional/";
mkdirSync(out,{recursive:true});
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"};
const media=/\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$/i;
const mediaAccept=value=>/(?:^|[\s,;])(?:audio|video)\//i.test(String(value||""));
const mediaDestination=value=>/^(?:audio|video|track|media)$/i.test(String(value||""));
function rejectedMedia(path,accept,destination){let decoded;try{decoded=decodeURIComponent(path);}catch{return true;}return media.test(decoded)||mediaAccept(accept)||mediaDestination(destination);}
for(const [path,accept,dest,expected]of [
 ["/x.MP3","","",true],["/x.aiff","","",true],["/x.mpga","","",true],["/x.ogv","","",true],["/x%2Em4b","","",true],["/x.m3u8","","",true],["/x.mpd","","",true],["/x.ttml","","",true],["/asset","audio/*","",true],["/asset","application/json, video/mp4;q=0.8","",true],["/asset","","media",true],["/asset","","track",true],["/image.webp","image/webp","image",false],["/find","text/html","document",false],["/script.js","*/*","script",false]
])assert.equal(rejectedMedia(path,accept,dest),expected);
async function host(dir,{rewriteSitemap=true}={}){
 let root=resolve(dir);const server=createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||rejectedMedia(u.pathname,req.headers.accept,req.headers["sec-fetch-dest"]))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice(prefix.length)),f=resolve(root,!p||p.endsWith("/")?p+"index.html":p);
  try{if(!f.startsWith(root+sep)||!statSync(f).isFile())throw Error();}catch{return res.writeHead(404).end();}
  res.writeHead(200,{"Content-Type":types[extname(f)]||"application/octet-stream"});
  // Material instant-navigation indexes the actual served origin and port.
  // Only the test server rewrites sitemap origin; both exact artifacts remain unchanged.
  if(rewriteSitemap&&p==="sitemap.xml"){res.end(readFileSync(f,"utf8").replaceAll("https://ashishbharani.github.io/devotional/","http://127.0.0.1:"+server.address().port+prefix));return;}
  createReadStream(f).pipe(res);
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));return {server,base:"http://127.0.0.1:"+server.address().port+prefix,setRoot:dir=>{root=resolve(dir)}};
}
assert(process.env.HDC_CANDIDATE_MANIFEST&&process.env.HDC_BASELINE_MANIFEST);
const [candidate,baseline]=await Promise.all([host("site"),host(process.env.HDC_SEASON_BASELINE_SITE_DIR)]);
Object.assign(candidate,{root:resolve("site"),manifest:process.env.HDC_CANDIDATE_MANIFEST});Object.assign(baseline,{root:resolve(process.env.HDC_SEASON_BASELINE_SITE_DIR),manifest:process.env.HDC_BASELINE_MANIFEST});
const browser=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"},args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const modulePath="javascripts/hdc-seasonal-layer.mjs";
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
function diff(a,b,zones=null){
 a=png(a);b=png(b);assert.deepEqual([a.w,a.h,a.channels],[b.w,b.h,b.channels],"art rectangle and PNG format");
 let changed=0,outside=0,max=0;const {w,h,channels}=a;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=0,k=(y*w+x)*channels;for(let i=0;i<channels;i++)m=Math.max(m,Math.abs(a.data[k+i]-b.data[k+i]));
  if(!m)continue;changed++;max=Math.max(max,m);
  if(zones&&!zones.some(([l,t,r,b])=>x>=l-2&&x<=r+2&&y>=t-2&&y<=b+2))outside++;
 }return {changed,outside,max,w,h};
}
const evidence=[];
async function open(host,path,width,date,reduced="reduce"){
 const context=await browser.newContext({viewport:{width,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:reduced,serviceWorkers:"block"});
 const page=await context.newPage(),errors=[],requests=[];page.on("pageerror",e=>errors.push(e.name||"Error"));
 const origin=new URL(host.base).origin;
 await context.route("**/*",r=>{const req=r.request(),u=new URL(req.url()),headers=req.headers(),blockedMedia=rejectedMedia(u.pathname,headers.accept,req.resourceType())||mediaDestination(headers["sec-fetch-dest"]),local=u.origin===origin&&u.protocol==="http:"&&u.pathname.startsWith(prefix);requests.push({local,kind:req.resourceType(),blockedMedia,path:local?u.pathname:null});return local&&!blockedMedia?r.continue():r.abort();});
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
async function snap(art,name){let b=await art.screenshot({animations:"disabled"});writeFileSync(resolve(out,name+".png"),b);return b;}

const selector="#welcome .ghat-home-frame > figure",date="2027-08-01";
const traces=[],checks=[],captures={};
const digest=b=>createHash("sha256").update(b).digest("hex");
const pixelDigest=b=>digest(png(b).data);
function fullDifference(a,b){
 const aa=png(a),bb=png(b);
 if(JSON.stringify([aa.w,aa.h,aa.channels])!==JSON.stringify([bb.w,bb.h,bb.channels]))return {dimensionsMismatch:true,firstDimensions:[aa.w,aa.h,aa.channels],nextDimensions:[bb.w,bb.h,bb.channels],first:pixelDigest(a),next:pixelDigest(b),changed:null,coordinates:[]};
 const changed=[];
 for(let y=0;y<aa.h;y++)for(let x=0;x<aa.w;x++){
  const k=(y*aa.w+x)*aa.channels,first=Array.from(aa.data.subarray(k,k+aa.channels)),next=Array.from(bb.data.subarray(k,k+bb.channels));
  if(first.some((v,i)=>v!==next[i]))changed.push({x,y,first,next});
 }
 return {width:aa.w,height:aa.h,channels:aa.channels,first:pixelDigest(a),next:pixelDigest(b),changed:changed.length,coordinates:changed};
}
async function state(x,tag){
 const observed=await x.page.evaluate(s=>{
  const f=document.querySelector(s),q=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {tag:e.tagName,cls:e.className?.baseVal??e.className,rect:[r.x,r.y,r.width,r.height],client:[e.clientWidth,e.clientHeight],radius:c.borderRadius,clip:c.clipPath,mask:c.maskImage,overflow:[c.overflowX,c.overflowY],transform:c.transform,filter:c.filter,opacity:c.opacity,isolation:c.isolation,position:c.position,z:c.zIndex,visibility:c.visibility,display:c.display,hidden:e.hidden,dataset:{...e.dataset}}};
  const evidence={visible:document.visibilityState,focused:document.hasFocus(),fontStatus:document.fonts.status,viewport:[innerWidth,innerHeight,devicePixelRatio],scroll:[scrollX,scrollY],reduced:matchMedia("(prefers-reduced-motion: reduce)").matches,date:new Date().toISOString(),figure:q(f),ancestors:[],images:[],canvases:[],phase:[],weather:document.querySelectorAll(".hdc-season-layer").length,running:f.querySelectorAll(".hdc-hero-light[data-running]").length};
  for(let e=f.parentElement;e&&e!==document.documentElement;e=e.parentElement)evidence.ancestors.push(q(e));
  for(const i of f.querySelectorAll("img")){let url=new URL(i.currentSrc||i.src,location.href);evidence.images.push({...q(i),source:url.protocol==="blob:"?"same-origin-blob":url.pathname,native:[i.naturalWidth,i.naturalHeight],complete:i.complete,fit:getComputedStyle(i).objectFit,position:getComputedStyle(i).objectPosition});}
  for(const c of f.querySelectorAll("canvas"))evidence.canvases.push({...q(c),backing:[c.width,c.height]});
  for(const p of f.closest(".ghat-home-frame").querySelectorAll(".hdc-moon-phase-note"))evidence.phase.push({text:p.textContent.trim(),dataset:{...p.dataset}});
  return evidence;
 },selector);
 const manifest=JSON.parse(readFileSync(x.manifest,"utf8"));
 for(const image of observed.images){
  if(!image.source.startsWith(prefix)){image.sourceWitness=null;continue;}
  const key=image.source.slice(prefix.length),expected=manifest.files[key];
  assert(expected,"Image source must exist in exact restored manifest: "+key);
  const bytes=readFileSync(resolve(x.root,key));assert.equal(bytes.length,expected.size);assert.equal(digest(bytes),expected.sha256);
  image.sourceWitness={key,sha256:expected.sha256,size:expected.size};
 }
 traces.push({tag,observed});console.log("STATE",tag,JSON.stringify(observed));return observed;
}
function addCheck(tag,ok,detail={}){checks.push({tag,ok,detail});console.log("CHECK",tag,JSON.stringify({ok,detail}));}
function checkRaster(tag,a,b){let result=fullDifference(a,b);addCheck(tag,result.changed===0,{...result,coordinates:result.coordinates.slice(0,16)});writeFileSync(resolve(out,tag+"-all-differences.json"),JSON.stringify(result));}
async function runArm(name,host,kind){
 let x=await open(host,"#welcome",390,date);Object.assign(x,{root:host.root,manifest:host.manifest});let art,first,second;
 try{
  await x.page.bringToFront();art=await ready(x,selector);
  if(kind==="A"){
   // Exact original fixed-readiness action sequence, no added observations
   // between the two locator captures. Collect read-only state afterwards.
   assert.equal(await x.page.evaluate(()=>document.visibilityState),"visible");
   first=await snap(art,name+"-first");second=await snap(art,name+"-second");
   await state(x,name+"-after-original-pair");
  }else{
   // Actual scientific/source readiness; fixed bounded observation, no
   // pixel-based waiting or selecting samples. Never read production canvas.
   try{
    await x.page.waitForFunction(s=>{
     const f=document.querySelector(s),note=f?.closest(".ghat-home-frame")?.querySelector(".hdc-moon-phase-note"),grade=f?.querySelector(".hdc-sky-grade-canvas"),moon=f?.querySelector(".hdc-moon-phase-canvas"),imgs=[...(f?.querySelectorAll("img")||[])];
     return document.fonts.status==="loaded"&&imgs.length>0&&imgs.every(i=>i.complete&&i.naturalWidth>0)&&note?.dataset.moonInstant==="2027-08-01T12:00:00.000Z"&&grade&&!grade.hidden&&grade.width>0&&grade.height>0&&moon&&moon.width>0&&moon.height>0;
    },selector,{timeout:15000});
    addCheck(name+"-explicit-ready",true);
   }catch(e){addCheck(name+"-explicit-ready",false,{error:String(e)});}
   const pre=await state(x,name+"-frame-a");
   await x.page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const settled=await state(x,name+"-frame-b");
   addCheck(name+"-frame-stable",JSON.stringify(pre)===JSON.stringify(settled));
   first=await snap(art,name+"-first");const post=await state(x,name+"-after-first");
   second=await snap(art,name+"-second");const last=await state(x,name+"-after-second");
   addCheck(name+"-capture-geometry-stable",JSON.stringify(settled)===JSON.stringify(post)&&JSON.stringify(post)===JSON.stringify(last));
  }
  captures[name]={first,second};
  checkRaster(name+"-locator-repeat",first,second);
  const observed=await state(x,name+"-pre-viewport-corroboration");
  addCheck(name+"-reduced-and-no-running",observed.reduced&&observed.visible==="visible"&&observed.weather===0&&observed.running===0);
  // Independent whole viewport raw PNG pair after the exact original locator
  // sequence. No crop or replacement of the strict locator comparison.
  for(const k of ["viewport-first","viewport-second"]){const b=await x.page.screenshot({animations:"disabled"});writeFileSync(resolve(out,name+"-"+k+".png"),b);captures[name][k]=b;}
  checkRaster(name+"-viewport-repeat",captures[name]["viewport-first"],captures[name]["viewport-second"]);
  addCheck(name+"-runtime",x.errors.length===0,{errors:x.errors,requests:x.requests});
 }catch(e){addCheck(name+"-arm-complete",false,{error:String(e)});}
 finally{await x.context.close();}
}
try{
 // Fixed order. Always run ALL four arms, even if earlier controls fail.
 for(const kind of ["A","B"]){await runArm(kind+"-signed-live",baseline,kind);await runArm(kind+"-candidate",candidate,kind);}
 for(const kind of ["A","B"]){
  const l=captures[kind+"-signed-live"],c=captures[kind+"-candidate"];
  if(!l||!c){addCheck(kind+"-cross-capture-complete",false);continue;}
  checkRaster(kind+"-cross-original-first",l.first,c.first);
  checkRaster(kind+"-cross-original-second",l.second,c.second);
 }
 writeFileSync(resolve(out,"diagnostic-receipt.json"),JSON.stringify({checks,traces},null,2));
 assert(checks.every(c=>c.ok),"One or more fixed predeclared exact raster/renderer controls failed; evidence retained. No qualification or tolerance.");
}finally{await browser.close();await Promise.all([candidate,baseline].map(x=>new Promise(r=>x.server.close(r))));}
