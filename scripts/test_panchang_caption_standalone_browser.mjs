/* Standalone CSS-only actual strict build vs current signed #331. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,writeFileSync,mkdirSync,statSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {createHash} from "node:crypto";
import {inflateSync} from "node:zlib";
import {chromium} from "playwright";
const [baseDir,baseManifest,candidateDir,candidateManifest]=process.argv.slice(2);
assert(baseDir&&baseManifest&&candidateDir&&candidateManifest);
const out=resolve("work/panchang-normal-flow-caption-diagnostic"),prefix="/devotional/";
mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex");
function load(root,manifestFile,pin,commit,run,count){
 const bytes=readFileSync(manifestFile),manifest=JSON.parse(bytes);
 assert.equal(sha(bytes),pin);assert.equal(manifest.context.commit,commit);assert.equal(manifest.context.run,run);
 assert.equal(Object.keys(manifest.files).length,count);
 return {root:resolve(root),manifest};
}
const live=load(baseDir,baseManifest,"33b9713d7f6203cc629b06a6427d185a01ef2e759154823e2a8de595bb4734d1","122c3af80979414c6c916a39c0df2fa1f86123e0","52598805809",9102);
assert.equal(live.manifest.context.attempt,"1");
const candidateData=JSON.parse(readFileSync(candidateManifest)),candidate={root:resolve(candidateDir),manifest:candidateData};
assert.equal(Object.keys(candidate.manifest.files).length,9102);
const cssPath="stylesheets/hdc-home-room-cohesion.css",gitBlob=b=>createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex");
const beforeCSS=readFileSync(resolve(live.root,cssPath)),afterCSS=readFileSync(resolve(candidate.root,cssPath));
assert.equal(gitBlob(beforeCSS),"aadcfb73d02c5145e8eba536ff6be4f3a9f5b1ed");assert.equal(gitBlob(afterCSS),"b94e981e6dd4c48890e0016842a3663bf697b6d7");
assert.equal(afterCSS.length-beforeCSS.length,2013);assert(afterCSS.subarray(0,beforeCSS.length).equals(beforeCSS));
const artSource="assets/living-light/9c861220c8d146bc.webp";assert.deepEqual(candidate.manifest.files[artSource],live.manifest.files[artSource]);
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"};
const media=/\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$/i;
const mediaAccept=value=>/(?:^|[\s,;])(?:(?:audio|video)\/|application\/(?:dash\+xml|vnd\.apple\.mpegurl|x-mpegurl))/i.test(String(value||""));
const mediaDestination=value=>/^(?:audio|video|track|media)$/i.test(String(value||""));
function rejectedMedia(path,accept,destination){let decoded;try{decoded=decodeURIComponent(path);}catch{return true;}return media.test(decoded)||mediaAccept(accept)||mediaDestination(destination);}
for(const [path,accept,dest,expected]of [
 ["/x.MP3","","",true],["/x.aiff","","",true],["/x.mpga","","",true],["/x.ogv","","",true],["/x%2Em4b","","",true],["/x.m3u8","","",true],["/x.mpd","","",true],["/x.ttml","","",true],["/asset","audio/*","",true],["/asset","application/json, video/mp4;q=0.8","",true],["/asset","","media",true],["/asset","","track",true],["/image.webp","image/webp","image",false],["/find","text/html","document",false],["/script.js","*/*","script",false]
])assert.equal(rejectedMedia(path,accept,dest),expected);
function localMediaRoute(host,route){const req=route.request(),u=new URL(req.url()),h=req.headers(),local=u.origin===new URL(host.base).origin&&u.protocol==="http:"&&u.pathname.startsWith(prefix);return req.method()==="GET"&&local&&!rejectedMedia(u.pathname,h.accept,req.resourceType())&&!mediaDestination(h["sec-fetch-dest"])?route.continue():route.abort();}
async function host(site){
 const errors=[],served=new Set(),server=createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||rejectedMedia(u.pathname,req.headers.accept,req.headers["sec-fetch-dest"]))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice(prefix.length)),key=!p||p.endsWith("/")?p+"index.html":p,f=resolve(site.root,key);
  if(!f.startsWith(site.root+sep))return res.writeHead(404).end();
  const expected=site.manifest.files[key];if(!expected)return res.writeHead(404).end();
  try{const bytes=readFileSync(f);assert.equal(bytes.length,expected.size,key);assert.equal(sha(bytes),expected.sha256,key);served.add(key);res.writeHead(200,{"Content-Type":types[extname(key)]||"application/octet-stream"});res.end(bytes);}
  catch(e){errors.push({key,message:e.message});res.writeHead(409).end("Unexpected changed source request");}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));return{server,base:"http://127.0.0.1:"+server.address().port+prefix,errors,served};
}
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

const [baselineHost,prototypeHost]=await Promise.all([host(live),host(candidate)]),launch=()=>chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"},args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}),browser=await launch();
const receipts=[],selector="#panchang .feature-art",captionSelector="#panchang .gal-copy > .eyebrow",placeSelector="#panchang .gal-copy > .archive-mark";
const digest=b=>sha(png(b).data),stock="The sky observatory",placeText="Place · Date · Local calendar";
const hi="आकाशीय वेधशाला — स्थानीय पंचांग और खगोलीय गणना",ml="ആകാശ നിരീക്ഷണശാല — പ്രാദേശിക പഞ്ചാംഗവും ജ്യോതിശാസ്ത്ര കണക്കുകളും";
// The unchanged renderer intentionally replaces the original WebP img.src
// with a per-document blob URL after exact-source crescent masking. A fixed
// delay or equality of opaque blob identifiers is not a paint-readiness proof.
async function waitRenderer(page,profile){
 if(profile.noJS){const image=page.locator(selector+" img");await image.waitFor({state:"visible"});let r;for(let i=0;i<100;i++){r=await image.evaluate(e=>({complete:e.complete,native:[e.naturalWidth,e.naturalHeight],source:new URL(e.currentSrc||e.src).pathname}));if(r.complete&&r.native.every(Boolean))break;await page.waitForTimeout(100);}assert.deepEqual(r.native,[1536,1024]);assert.equal(r.source,"/devotional/"+artSource);const data=await image.evaluate(e=>{const c=document.createElement("canvas");c.width=e.naturalWidth;c.height=e.naturalHeight;c.getContext("2d",{willReadFrequently:true}).drawImage(e,0,0);return c.toDataURL("image/png").split(",")[1]});return {kind:"signed-original",native:r.native,decodedSHA256:sha(png(Buffer.from(data,"base64")).data)};}

 const expectedInstant="2027-08-01T12:00:00.000Z",staticMode=profile.noJS||profile.forced;
 await page.waitForFunction(({staticMode,expectedInstant})=>{
  const f=document.querySelector("#panchang .feature-art"),i=f?.querySelector("img"),p=document.querySelector("#panchang .hdc-moon-phase-note"),moon=f?.querySelector(".hdc-moon-phase-canvas");
  if(!i?.complete||i.naturalWidth!==1536||i.naturalHeight!==1024)return false;
  const u=new URL(i.currentSrc||i.src);
  if(staticMode)return u.protocol!=="blob:"&&u.origin===location.origin&&u.pathname==="/devotional/assets/living-light/9c861220c8d146bc.webp"&&(!moon||moon.hidden||getComputedStyle(moon).display==="none");
  return u.protocol==="blob:"&&u.origin===location.origin&&p?.dataset.moonInstant===expectedInstant&&p.dataset.moonPhase==="Waning crescent"&&Number.isFinite(Number(p.dataset.moonFraction))&&
   (Number(p.dataset.moonFraction)*100).toFixed(1)==="1.3"&&p.dataset.skyState==="Daylight"&&Number.isFinite(Number(p.dataset.sunProjectedY))&&Number.isFinite(Number(p.dataset.moonProjectedY))&&
   p.textContent.includes("Delhi, India (site default)")&&p.textContent.includes("17:30")&&moon&&!moon.hidden&&moon.width>0&&moon.height>0;
 },{staticMode,expectedInstant},{timeout:30000});
 return page.evaluate(async({staticMode,expectedInstant})=>{
  const f=document.querySelector("#panchang .feature-art"),i=f.querySelector("img"),p=document.querySelector("#panchang .hdc-moon-phase-note"),moon=f.querySelector(".hdc-moon-phase-canvas"),grade=f.querySelector(".hdc-sky-grade-canvas");
  const src=i.currentSrc||i.src;await i.decode();
  const read=()=>({source:src===i.currentSrc||src===i.src,phase:p?{...p.dataset}:null,phaseText:p?.textContent.trim()||null,moon:moon?[moon.hidden,moon.width,moon.height,getComputedStyle(moon).display]:null,grade:grade?[grade.hidden,grade.width,grade.height,grade.dataset.skyBackend||null,getComputedStyle(grade).display]:null});
  const a=read();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const b=read();
  if(JSON.stringify(a)!==JSON.stringify(b)||!b.source)throw Error("Renderer source/phase/canvas readiness changed across actual completed animation frames");
  const url=new URL(src);let blobSHA256=null,decodedSHA256=null,blobFetchError=null;
  const hash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data))).map(n=>n.toString(16).padStart(2,"0")).join("");
  // Exact detached decoded pixels also required for static/no-JS/forced paths.
  const c=document.createElement("canvas");c.width=i.naturalWidth;c.height=i.naturalHeight;
  const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(i,0,0);
  decodedSHA256=await hash(ctx.getImageData(0,0,c.width,c.height).data);
  if(!staticMode){
   if(url.protocol!=="blob:"||url.origin!==location.origin)throw Error("Only same-document clean artwork blob permitted");
   const response=await fetch(src);if(!response.ok)throw Error("Local blob unavailable");blobSHA256=await hash(await response.arrayBuffer());
  }
  if((i.currentSrc||i.src)!==src)throw Error("Artwork source changed during detached proof");
  return {kind:staticMode?"signed-original":"same-origin-clean-blob",native:[i.naturalWidth,i.naturalHeight],phase:b.phase,phaseText:b.phaseText,moon:b.moon,grade:b.grade,blobSHA256,decodedSHA256,blobFetchError};
 },{staticMode,expectedInstant});
}

async function open(host,{width=390,text=100,label=stock,noJS=false,clear=false,forced=false,dark=false,lang="en",appLargest=false}={},engine=browser,tag="lifecycle",holder={}){
 const stage=(name,op,limit)=>step(tag,name,op,limit);
 const context=await stage("context-open",()=>engine.newContext({viewport:{width,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block",javaScriptEnabled:!noJS,forcedColors:forced?"active":"none"}));holder.context=context;
 const page=await stage("page-open",()=>context.newPage()),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await stage("route-guard",()=>context.route("**/*",r=>localMediaRoute(host,r)));
 if(!noJS)await stage("clock",()=>page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse("2027-08-01T12:00:00Z")));
 await stage("goto",()=>page.goto(host.base+"#panchang",{waitUntil:"domcontentloaded",timeout:15000}));
 const art=page.locator(selector).first(),gallery=page.locator("#panchang .gallery").first();
 await stage("art-visible",()=>art.waitFor({state:"visible",timeout:15000}));
 if(clear||dark||appLargest)await stage("actual-screen-comfort",async()=>{await page.locator("#screen-comfort").click({timeout:5000});if(clear)await page.locator("#contrast-toggle").click({timeout:5000});if(appLargest)await page.locator('input[name="comfort-size"][value="largest"]').check({timeout:5000});if(dark)await page.locator("#light-mode").click({timeout:5000});await page.locator("#screen-comfort-dialog button[type=submit]").click({timeout:5000});if(clear)assert(await page.locator("html[data-clear]").count());if(appLargest)assert.equal(await page.locator("html").getAttribute("data-comfort"),"largest");if(dark)assert.equal(await page.locator("html[data-light]").count(),0);});
 if(text!==100||label!==stock)await stage("synthetic-font-and-label",()=>page.evaluate(({text,label,lang,source})=>{document.documentElement.style.setProperty("font-size",text+"%","important");document.documentElement.lang=lang;document.querySelector(source).textContent=label;},{text,label,lang,source:captionSelector}));
 await stage("scroll-art",()=>art.scrollIntoViewIfNeeded({timeout:10000}));
 if(!noJS)await stage("fonts-and-decode",()=>page.evaluate(async s=>{await document.fonts.ready;const f=document.querySelector(s);for(const i of f?.querySelectorAll("img")||[]){if(i.decode)await i.decode().catch(()=>{});}},selector));
 const profile={width,text,label,noJS,clear,forced,dark,lang,appLargest},renderer=await stage("exact-renderer-source",()=>waitRenderer(page,profile),35000);
 console.log("RENDERER_READY",JSON.stringify({profile,renderer}));
 return {context,page,art,gallery,errors,profile,renderer};
}
async function state(x){return x.page.evaluate(({caption,place})=>{
 const art=document.querySelector("#panchang .feature-art"),copy=document.querySelector("#panchang .gal-copy"),gallery=document.querySelector("#panchang .gallery"),original=document.querySelector(caption),mark=document.querySelector(place);
 const rect=e=>{const q=e.getBoundingClientRect();return [q.x,q.y,q.width,q.height]},rel=(e,container)=>{const a=rect(e),b=rect(container);return [a[0]-b[0],a[1]-b[1],a[2],a[3]]},style=e=>{const c=getComputedStyle(e);return {rect:rect(e),inCopy:rel(e,copy),inGallery:rel(e,gallery),display:c.display,visibility:c.visibility,opacity:c.opacity,pointer:c.pointerEvents,color:c.color,font:c.font,background:c.backgroundColor,shadow:c.boxShadow,textShadow:c.textShadow,text:e.textContent.trim(),ariaHidden:e.getAttribute("aria-hidden"),scroll:[e.scrollWidth,e.clientWidth]}};
 const cs=getComputedStyle(copy),frame=gallery.querySelector(".relief-stage.j-joinery"),image=art.querySelector("img");
 const frameStyle=e=>{const c=getComputedStyle(e),before=getComputedStyle(e,"::before"),after=getComputedStyle(e,"::after");return {position:c.position,z:c.zIndex,background:c.backgroundImage,filter:c.filter,pointer:c.pointerEvents,overflow:c.overflow,isolation:c.isolation,borderRadius:c.borderRadius,transform:c.transform,before:[before.content,before.backgroundImage,before.opacity],after:[after.content,after.backgroundImage,after.opacity]}};
 const frameState={markup:frame.outerHTML,rect:rel(frame,gallery),style:frameStyle(frame),rails:[...frame.querySelectorAll(".j-rail")].map(r=>({name:r.className,rect:rel(r,frame),style:frameStyle(r)}))};
 const displayGeometry=e=>{const c=getComputedStyle(e),raw=rect(e),clientRects=e.getClientRects().length,absent=clientRects===0;if(absent&&!raw.every(v=>v===0))throw Error("Absent CSS box must have literal zero viewport rect");return {boxPresent:!absent,clientRects,rect:absent?raw:rel(e,art),fit:c.objectFit,objectPosition:c.objectPosition,overflow:[c.overflowX,c.overflowY],borderRadius:c.borderRadius,clipPath:c.clipPath,maskImage:c.maskImage,display:c.display,opacity:c.opacity,visibility:c.visibility,transform:c.transform,filter:c.filter};};
 const artGeometry={figure:displayGeometry(art),image:displayGeometry(image),canvases:[...art.querySelectorAll("canvas")].map(e=>({class:e.className,width:e.width,height:e.height,...displayGeometry(e)}))};
 const galleryBox={overflow:[gallery.scrollWidth,gallery.clientWidth],radius:getComputedStyle(gallery).borderRadius,overflowStyle:[getComputedStyle(gallery).overflowX,getComputedStyle(gallery).overflowY]};
 const otherRooms=[...document.querySelectorAll("#main > [data-room],#main > section")].filter(e=>e.id&&e.id!=="panchang").map(e=>{
  const c=getComputedStyle(e),r=rect(e);
  return {id:e.id,box:r.slice(2),display:c.display,overflow:[c.overflowX,c.overflowY],links:[...e.querySelectorAll("a[href]")].map(a=>[a.getAttribute("href"),a.textContent.trim()]),images:[...e.querySelectorAll("img")].map(i=>({src:i.getAttribute("src")?.startsWith("blob:")?"same-document-rendered-blob":i.getAttribute("src"),alt:i.getAttribute("alt"),rect:rel(i,e),fit:getComputedStyle(i).objectFit,position:getComputedStyle(i).objectPosition,borderRadius:getComputedStyle(i).borderRadius})),headings:[...e.querySelectorAll("h1,h2")].map(h=>({text:h.textContent.trim(),rect:rel(h,e),font:getComputedStyle(h).font}))};
 });
 return {frame:frameState,artGeometry,galleryBox,otherRooms,image:{kind:new URL(image.currentSrc||image.src).protocol==="blob:"?"same-origin-clean-blob":"signed-original",natural:[image.naturalWidth,image.naturalHeight]},visibility:document.visibilityState,focus:document.hasFocus(),rootFont:getComputedStyle(document.documentElement).fontSize,dTone:document.documentElement.hasAttribute("data-tone"),clear:document.documentElement.hasAttribute("data-clear"),forced:matchMedia("(forced-colors:active)").matches,art:rect(art),artInGallery:rel(art,gallery),copy:rect(copy),copyInGallery:rel(copy,gallery),marginTop:parseFloat(cs.marginTop),gallery:rect(gallery),source:style(original),place:style(mark),otherContents:[...copy.children].filter(e=>e!==original&&e!==mark).map(e=>({tag:e.tagName,cls:e.className,rect:rel(e,copy),text:e.textContent.trim(),font:getComputedStyle(e).font,color:getComputedStyle(e).color})),mirrorCount:document.querySelectorAll(".hdc-panchang-art-caption").length,seasonLayers:document.querySelectorAll(".hdc-season-layer").length};
 },{caption:captionSelector,place:placeSelector});}
async function positionForPaint(locator,tag,allowScroll=true){
 if(allowScroll){await locator.evaluate(e=>e.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));await locator.page().waitForTimeout(80);await locator.evaluate(e=>{const q=document.querySelector("header.taskbar")?.getBoundingClientRect(),r=e.getBoundingClientRect(),top=q&&q.top<innerHeight&&q.bottom>0?Math.max(0,q.bottom):0;if(r.top<top+2||r.bottom>innerHeight-2)window.scrollBy({top:r.top-(top+Math.max(2,(innerHeight-top-r.height)/2)),left:0,behavior:"instant"})});await locator.page().waitForTimeout(80);}
 const evidence=await locator.evaluate((e)=>{
  const q=document.querySelector("header.taskbar")?.getBoundingClientRect();const top=q&&q.top<innerHeight&&q.bottom>0?Math.max(0,q.bottom):0,r=e.getBoundingClientRect();
  const hits=[];
  for(const fy of [.20,.5,.80])for(const fx of [.20,.5,.80]){
   const x=r.left+r.width*fx,y=r.top+r.height*fy,hit=document.elementFromPoint(x,y);
   hits.push({x,y,tag:hit?.tagName||null,cls:hit?.className?.baseVal??hit?.className??null,valid:!!hit&&(e===hit||e.contains(hit)||(hit!==document.body&&hit!==document.documentElement&&hit.contains(e)))&&!hit.closest("header.taskbar")});
  }
  return {rect:[r.left,r.top,r.width,r.height],headerBottom:top,viewport:[innerWidth,innerHeight],hits};
 });
 console.log("ACTUAL_NINE_HITPOINTS",tag,JSON.stringify(evidence));
 const [x,y,w,h]=evidence.rect,[vw,vh]=evidence.viewport;
 assert(x>=-.1&&y>=evidence.headerBottom+.5&&x+w<=vw+.1&&y+h<=vh-.5&&w>0&&h>0,tag+" fully reachable artwork/label outside actual header "+JSON.stringify(evidence));
 assert(evidence.hits.every(h=>h.valid),tag+" actual nine paint hitpoints "+JSON.stringify(evidence));
 console.log("HEADER_PAINT_REACH",tag,JSON.stringify(evidence));return evidence;
}
async function snap(x,tag,gallery=false){if(!gallery)await positionForPaint(x.art,tag);const b=await (gallery?x.gallery:x.art).screenshot({animations:"disabled",timeout:12000});if(!gallery)await positionForPaint(x.art,tag+" post",false);writeFileSync(resolve(out,tag+".png"),b);return b;}
async function hide(x,tag,selectors,captureGallery=false){
 const style=await x.page.addStyleTag({content:selectors.join(",")+"{opacity:0!important}"});
 let b=await snap(x,tag,captureGallery);await style.evaluate(e=>e.remove());return b;
}
function proveFrameGeometry(a,b,shift,tag){
 assert.equal(a.markup,b.markup,tag+" exact ornamental source markup");
 assert.deepEqual(a.style,b.style,tag+" exact ornamental frame styling");
 assert.deepEqual(a.rect.slice(0,3),b.rect.slice(0,3),tag+" frame origin/width unchanged");
 assertNear(b.rect[3]-a.rect[3],shift,tag+" frame height follows intended gallery growth");
 assert.equal(a.rails.length,4);assert.equal(b.rails.length,4);
 for(let i=0;i<a.rails.length;i++){const x=a.rails[i],y=b.rails[i];assert.equal(x.name,y.name);assert.deepEqual(x.style,y.style,tag+" rail source optical styling unchanged");
  if(/east|west/.test(x.name)){assert.deepEqual(x.rect.slice(0,3),y.rect.slice(0,3),tag+" vertical rail position and width unchanged");assertNear(y.rect[3]-x.rect[3],shift,tag+" vertical rail height follows gallery");}
  else if(/south/.test(x.name)){assert.equal(x.rect[0],y.rect[0]);assert.deepEqual(x.rect.slice(2),y.rect.slice(2));assertNear(y.rect[1]-x.rect[1],shift,tag+" bottom rail follows intended gallery height");}
  else assert.deepEqual(x.rect,y.rect,tag+" top rail unchanged");
 }
}
function assertNear(a,b,label,tolerance=.1){assert(Math.abs(a-b)<=tolerance,label+" "+a+" vs "+b);}
// New-design acceptance: prove actual glyph/label paint, not whole-gallery
// compositing equality. Keep screenshots for direct visual review. The
// old four-pixel no-frame raster difference and failed flat coverage witness
// remain unresolved, not declared a passed check or mathematically attributed.
async function labelPaint(x,tag,st){
 for(const [label,sel,info] of [["caption",captionSelector,st.source],["place",placeSelector,st.place]]){
  const elem=x.page.locator(sel).first(),shot=async name=>{await positionForPaint(elem,tag+"-"+label+"-"+name);const b=await elem.screenshot({animations:"disabled",timeout:12000});await positionForPaint(elem,tag+"-"+label+"-"+name+" post",false);writeFileSync(resolve(out,tag+"-"+label+"-"+name+".png"),b);return b;};
  const visible=await shot("visible");
  const css=x.profile.forced?sel+"{opacity:0!important}":sel+"{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}";
  const style=await x.page.addStyleTag({content:css});let hidden;
  try{hidden=await shot("hidden");}finally{await style.evaluate(e=>e.remove());}
  const restored=await shot("restored"),paint=diff(visible,hidden),replay=diff(restored,hidden);
  assert(paint.changed>0&&replay.changed>0,tag+" actual "+label+" independent positive painted pixels both before and after restoration");
  const post=await state(x),p=label==="caption"?post.source:post.place;
  assert.deepEqual(p.inCopy,info.inCopy,tag+" exact "+label+" geometry restored");assert.equal(p.text,info.text);assert.equal(p.color,info.color);assert.equal(p.opacity,"1");assert.equal(p.visibility,"visible");
  console.log("LABEL_PAINT",JSON.stringify({tag,label,paint,replay,restoredComparison:diff(visible,restored),rect:info.inGallery,measurement:x.profile.forced?"hide label in forced colors":"hide glyph paint only"}));
 }
}
function artVisible(buf,tag){
 const p=png(buf),seen=new Set();let min=255,max=0;
 for(let i=0;i<p.data.length;i+=p.channels){const r=p.data[i],g=p.data[i+1],b=p.data[i+2];seen.add((r<<16)|(g<<8)|b);const l=(r*2126+g*7152+b*722)/10000;min=Math.min(min,l);max=Math.max(max,l);}
 // A blank, hidden or uniform rectangle cannot meet this witness. It does
 // not certify image identity by itself; exact source/decode/crop gates and
 // review of actual screenshots are also required.
 assert(seen.size>1&&max>min,tag+" non-uniform actual artwork paint");
 return {colours:seen.size,min,max,hash:digest(buf)};
}
async function artPaint(x,tag,expected){
 // Actual source/renderer layers must contribute visible paint; this is
 // independent of the exact source/decode/crop comparison. Restore all
 // original DOM styles without changing image source or animation state.
 const before=await snap(x,tag+"-paint-visible"),sel=selector+" img,"+selector+" canvas";
 const style=await x.page.addStyleTag({content:sel+"{visibility:hidden!important}"});let hidden;
 try{
  assert(await x.page.locator(sel).evaluateAll(es=>es.length>0&&es.every(e=>getComputedStyle(e).visibility==="hidden")),tag+" temporary image/renderer hide witness");
  hidden=await snap(x,tag+"-paint-hidden");
 }finally{await style.evaluate(e=>e.remove());}
 const restored=await snap(x,tag+"-paint-restored"),a=diff(before,hidden),b=diff(restored,hidden);
 assert(a.changed>0&&b.changed>0,tag+" actual visible artwork/renderer paint before and after restoration");
 const post=await state(x);assert.deepEqual(post.artGeometry,expected.artGeometry,tag+" exact artwork geometry/style restored after paint witness");
 console.log("ART_PAINT",JSON.stringify({tag,before:a,restored:b,sameDesignRasterObservation:diff(before,restored)}));
 return {before:a,restored:b};
}
async function otherRoomScreens(host,tag){
 // Rooms are hidden until their actual route activates. Never force display
 // or test hidden zero-sized rectangles as real artwork. Fresh contexts
 // preserve the same profile, freeze exact clock and block media/network.
 const result=[];
 for(const id of ["welcome","darshan","find","library","reader","tools"]){
  const context=await browser.newContext({viewport:{width:390,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block"});
  const page=await context.newPage(),errors=[];
  try{
   page.on("pageerror",e=>errors.push(e.message));
   await context.route("**/*",r=>localMediaRoute(host,r));
   await page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse("2027-08-01T12:00:00Z"));
   await page.goto(id==="tools"?host.base+"tools/":host.base+"#"+id,{waitUntil:"domcontentloaded"});
   const room=page.locator(id==="tools"?"main":"#"+id).first();await room.waitFor({state:"visible",timeout:30000});
   await page.evaluate(async id=>{await document.fonts.ready;for(const i of document.querySelectorAll((id==="tools"?"main":"#"+id)+" img")){if(i.getBoundingClientRect().width>0&&i.decode)await i.decode().catch(()=>{});}},id);
   const geometry=await room.evaluate(e=>{
    const r=e.getBoundingClientRect(),rel=n=>{const q=n.getBoundingClientRect();return [q.x-r.x,q.y-r.y,q.width,q.height]};
    return {box:[r.width,r.height],links:[...e.querySelectorAll("a[href]")].map(a=>[a.getAttribute("href"),a.textContent.trim()]),heads:[...e.querySelectorAll("h1,h2")].map(n=>({text:n.textContent.trim(),rect:rel(n),font:getComputedStyle(n).font})),images:[...e.querySelectorAll("img")].map(i=>({src:i.getAttribute("src")?.startsWith("blob:")?"same-document-rendered-blob":i.getAttribute("src"),alt:i.getAttribute("alt"),rect:rel(i),fit:getComputedStyle(i).objectFit,position:getComputedStyle(i).objectPosition,borderRadius:getComputedStyle(i).borderRadius}))};
   });
   const b=await room.screenshot({animations:"disabled",timeout:12000});writeFileSync(resolve(out,tag+"-room-"+id+".png"),b);
   console.log("OTHER_ROOM",JSON.stringify({tag,id,geometry}));result.push({id,geometry,...artVisible(b,tag+" "+id)});assert.deepEqual(errors,[]);
  }finally{await context.close();}
 }return result;
}
async function accessibility(x,label){
 const st=await state(x);assert.equal(st.mirrorCount,0,"Single semantic caption, no duplicate");
 for(const [s,text] of [[st.source,label],[st.place,placeText]]){assert.equal(s.text,text);assert.equal(s.ariaHidden,null);assert.equal(s.opacity,"1");assert.equal(s.visibility,"visible");assert(s.display!=="none");assert(s.scroll[0]<=s.scroll[1]+1,"Label not horizontally clipped");}
 const aria=await x.gallery.ariaSnapshot();assert.equal(aria.split(label).length-1,1,"Exactly one accessible caption");assert.equal(aria.split(placeText).length-1,1,"Exactly one accessible place/date label");assert(aria.includes("Your local Panchang"),"Original heading preserved");
 const action=x.gallery.getByRole("link",{name:"Open today’s Panchang",exact:true});await action.focus();assert(await action.evaluate(e=>document.activeElement===e),"Original link focus reachable");
 return st;
}
const failures=[],stageReceipts=[];
async function step(tag,name,operation,limit=20000){
 console.log("STAGE_START",tag,name,limit);const started=Date.now();let timer;
 try{const value=await Promise.race([Promise.resolve().then(operation),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("STAGE_TIMEOUT "+tag+" "+name)),limit)})]);stageReceipts.push({tag,name,ok:true,ms:Date.now()-started});console.log("STAGE_PASS",tag,name,Date.now()-started);return value;}
 catch(e){stageReceipts.push({tag,name,ok:false,ms:Date.now()-started,error:String(e)});console.log("STAGE_FAIL",tag,name,String(e));throw e;}finally{clearTimeout(timer);writeFileSync(resolve(out,"stages.json"),JSON.stringify(stageReceipts,null,2));}
}


async function checked(label,f){try{await f();}catch(e){failures.push({label,message:String(e?.message||e)});console.log("GATE_FAIL",label,String(e));}}
async function opticalWash(x,tag){
 const p=x.page,wash="#panchang .gallery.panorama.sky > .scene-wash";
 const geometry=()=>p.evaluate(sel=>{const g=document.querySelector("#panchang .gallery"),w=document.querySelector(sel),header=document.querySelector("header.taskbar"),r=e=>{const q=e.getBoundingClientRect();return[q.x,q.y,q.width,q.height]},c=getComputedStyle(w),ps=getComputedStyle(w,"::before");return{scroll:[scrollX,scrollY],viewport:[innerWidth,innerHeight],gallery:r(g),header:r(header),widths:[g.scrollWidth,g.clientWidth],wash:{rect:r(w),aria:w.getAttribute("aria-hidden"),inset:[c.top,c.right,c.bottom,c.left],overflow:c.overflowX,opacity:c.opacity,z:c.zIndex,pointer:c.pointerEvents,background:c.backgroundImage,filter:c.filter,pseudo:[ps.content,ps.top,ps.right,ps.bottom,ps.left,ps.backgroundImage,ps.backgroundSize,ps.backgroundPosition,ps.filter]}}},wash);
 if(x.profile.width<861||x.profile.forced||x.profile.noJS){return null;}
 await x.gallery.scrollIntoViewIfNeeded({timeout:10000});const calibrationBefore=await geometry();const calibration=await x.gallery.screenshot({animations:"disabled",timeout:12000});const anchor=await geometry();writeFileSync(resolve(out,tag+"-optical-alignment-only.png"),calibration);console.log("OPTICAL_SCROLL_ALIGNMENT",tag,JSON.stringify({before:calibrationBefore,after:anchor}));
 const samePosition=(a,b)=>assert.deepEqual([a.scroll,a.viewport,a.gallery,a.header],[b.scroll,b.viewport,b.gallery,b.header],tag+" actual matching viewport and gallery position");
 const capture=async(label)=>{await p.evaluate(([xx,yy])=>window.scrollTo({left:xx,top:yy,behavior:"instant"}),anchor.scroll);await p.waitForTimeout(80);const before=await geometry();samePosition(before,anchor);
 const b=await x.gallery.screenshot({animations:"disabled",timeout:12000});const after=await geometry();samePosition(after,before);writeFileSync(resolve(out,tag+"-optical-"+label+".png"),b);return {before,after,b};};
 const original=await capture("bounded-live");
 assert.equal(original.before.widths[0],original.before.widths[1]);assert.equal(original.before.wash.aria,"true");assert.deepEqual(original.before.wash.inset,["0px","0px","0px","0px"]);assert.equal(original.before.wash.overflow,"clip");
 const style=await p.addStyleTag({content:wash+'{inset:-28px;overflow:visible;background-image:var(--echo);filter:blur(35px) saturate(.75)}'+wash+'::before{content:none}'});
 let unbounded;try{unbounded=await capture("unbounded-optical-control");assert.equal(unbounded.before.widths[0]-unbounded.before.widths[1],28);}finally{await style.evaluate(e=>e.remove());}
 const restored=await capture("bounded-restored");
 const proof={bounded:original.before,unbounded:unbounded.before,restored:restored.before,oldToNew:diff(original.b,unbounded.b),restoredPixels:diff(original.b,restored.b)};
 console.log("MATCHED_OPTICAL_WASH",tag,JSON.stringify(proof));assert.equal(proof.oldToNew.changed,0);assert.equal(proof.restoredPixels.changed,0);assert.deepEqual(restored.before,original.before);
 return proof;
}
async function profileTest(profile){
 const tag=profile.name,oldHolder={},oldEngine=await step(tag,"old-browser-launch",launch,30000);let old,before,oldArt,oldGallery,oldRenderer;
 try{old=await open(baselineHost,profile,oldEngine,tag+"-old",oldHolder);
  await step(tag,"old-front",()=>old.page.bringToFront());before=await step(tag,"old-state",()=>state(old));oldRenderer=old.renderer;
  oldArt=await step(tag,"old-art-screenshot",()=>old.art.screenshot({animations:"disabled",timeout:12000}),15000);oldGallery=await step(tag,"old-gallery-screenshot",()=>old.gallery.screenshot({animations:"disabled",timeout:12000}),15000);
  writeFileSync(resolve(out,tag+"-old-art.png"),oldArt);writeFileSync(resolve(out,tag+"-old-gallery.png"),oldGallery);
  console.log("OLD_GEOMETRY",JSON.stringify({tag,before,oldRenderer}));
  assert.deepEqual(old.errors,[]);
 }finally{try{if(oldHolder.context)await step(tag,"old-context-close",()=>oldHolder.context.close(),10000);}finally{await step(tag,"old-browser-close",()=>oldEngine.close(),10000);}}
 const draftHolder={},draftEngine=await step(tag,"candidate-browser-launch",launch,30000);let draft;try{draft=await open(prototypeHost,profile,draftEngine,tag+"-candidate",draftHolder);
  await step(tag,"candidate-front",()=>draft.page.bringToFront());const after=await step(tag,"candidate-state",()=>state(draft));
  console.log("PAIR_GEOMETRY",JSON.stringify({tag,profile,before,after,oldRenderer,newRenderer:draft.renderer}));
  assert.deepEqual(after.image,before.image,tag+" original source class and native dimensions");
  // Intentional desktop size changes may resize canvas only; source, decoded
  // pixels and exact phase semantics remain fixed.
  const src=x=>({kind:x.kind,native:x.native,phase:x.phase,phaseText:x.phaseText,blobSHA256:x.blobSHA256,decodedSHA256:x.decodedSHA256});
  assert.deepEqual(src(draft.renderer),src(oldRenderer));assert.match(draft.renderer.decodedSHA256,/^[a-f0-9]{64}$/);
  assert.deepEqual(after.otherRooms,before.otherRooms,tag+" untouched room static geometry/links");
  assert.equal(after.galleryBox.radius,before.galleryBox.radius);assert.deepEqual(after.galleryBox.overflowStyle,before.galleryBox.overflowStyle);
  assert(after.galleryBox.overflow[0]<=after.galleryBox.overflow[1]+1);
  assert.equal(after.artGeometry.image.fit,"contain");assert.equal(after.artGeometry.image.objectPosition,before.artGeometry.image.objectPosition);
  const im=after.artGeometry.image.rect;assert(im[2]>0&&im[3]>0);assert(Math.abs(im[2]/im[3]-1536/1024)<.01,"Native full image aspect");
  const art=await step(tag,"candidate-art-screenshot-and-nine-hitpoints",()=>snap(draft,tag+"-new-art"),30000),gallery=await step(tag,"candidate-gallery-screenshot",()=>snap(draft,tag+"-new-gallery",true),20000);
  const geom=after.art,copy=after.copy;
  const overlap=Math.max(0,Math.min(geom[0]+geom[2],copy[0]+copy[2])-Math.max(geom[0],copy[0]))*Math.max(0,Math.min(geom[1]+geom[3],copy[1]+copy[3])-Math.max(geom[1],copy[1]));
  assert.equal(overlap,0,tag+" no panel/art overlap");
  if(profile.width<=860&&!profile.forced&&(after.dTone||after.clear)){
   assert.equal(after.marginTop,0);assert(copy[1]>=geom[1]+geom[3]-.1);assert(after.source.rect[1]>=geom[1]+geom[3]-.1);assert(after.place.rect[1]>=after.source.rect[1]+after.source.rect[3]-.1);assert.deepEqual(after.artInGallery,before.artInGallery);assert.deepEqual(after.artGeometry,before.artGeometry);
   const shift=after.copyInGallery[1]-before.copyInGallery[1],growth=after.gallery[3]-before.gallery[3];
   assertNear(shift,-before.marginTop,tag+" exact deliberate flow shift");assertNear(growth,shift,tag+" exact intended gallery growth");proveFrameGeometry(before.frame,after.frame,shift,tag);
  }else if(profile.width>=861&&!profile.forced&&after.dTone){
   assert(copy[0]+copy[2]<=geom[0]+.1,tag+" separate desktop tracks");assert.equal(after.frame.markup,before.frame.markup);assert.deepEqual(after.frame.style,before.frame.style);
  }else {assert.deepEqual(after.artGeometry,before.artGeometry);assert.deepEqual(after.copyInGallery,before.copyInGallery);assert.deepEqual(after.frame,before.frame);}
  assert.equal(after.mirrorCount,0);assert.equal(after.seasonLayers,0);
  assert.deepEqual(after.otherContents.map(x=>[x.tag,x.cls,x.text,x.font,x.color]),before.otherContents.map(x=>[x.tag,x.cls,x.text,x.font,x.color]));
  const visibleArt=artVisible(art,tag);await step(tag,"candidate-two-label-paint",()=>labelPaint(draft,tag,after),70000);const activeArtPaint=await step(tag,"candidate-art-paint",()=>artPaint(draft,tag,after),60000);const access=await step(tag,"candidate-ARIA-and-focus",()=>accessibility(draft,profile.label||stock),20000);const washProof=await step(tag,"candidate-matched-optical-wash",()=>opticalWash(draft,tag),65000);
  assert.deepEqual(draft.errors,[]);receipts.push({tag,profile,visibleArt,activeArtPaint,access,washProof,artHash:digest(art),galleryHash:digest(gallery)});
 }finally{try{if(draftHolder.context)await step(tag,"candidate-context-close",()=>draftHolder.context.close(),10000);}finally{await step(tag,"candidate-browser-close",()=>draftEngine.close(),10000);}}
}
async function phase(x,tag,reference){
 const stable=await waitRenderer(x.page,x.profile);assert.deepEqual(stable,x.renderer,tag+" exact own source and phase");
 const st=await state(x);console.log("LIFECYCLE_GEOMETRY",JSON.stringify({tag,st}));
 assert.equal(st.marginTop,0);assert(st.copy[1]>=st.art[1]+st.art[3]-.1);assert.deepEqual(st.artInGallery,reference.artInGallery);assert.deepEqual(st.artGeometry,reference.artGeometry);assert.deepEqual(st.frame,reference.frame);assert.deepEqual(st.source.inCopy,reference.source.inCopy);assert.deepEqual(st.place.inCopy,reference.place.inCopy);assert.deepEqual(st.otherContents,reference.otherContents);
 const art=await snap(x,"phase-"+tag+"-art"),gallery=await snap(x,"phase-"+tag+"-gallery",true);const visibleArt=artVisible(art,tag);await labelPaint(x,"phase-"+tag,st);const activeArtPaint=await artPaint(x,"phase-"+tag,st);await accessibility(x,stock);receipts.push({tag,st,visibleArt,activeArtPaint,artHash:digest(art),galleryHash:digest(gallery)});
}
try{
 await checked("w390-nojs",()=>profileTest({name:"w390-nojs",width:390,text:100,label:stock,noJS:true}));
 for(const width of [320,390,430,860,861]){
  for(const p of [{name:"normal",text:100,label:stock},{name:"synthetic150stock",text:150,label:stock},{name:"synthetic150hi",text:150,label:hi,lang:"hi"},{name:"synthetic150ml",text:150,label:ml,lang:"ml"}])await checked("w"+width+"-"+p.name,()=>profileTest({...p,name:"w"+width+"-"+p.name,width}));
 }
 for(const p of [{name:"w390-dark",dark:true},{name:"w390-clear",clear:true},{name:"w390-forced",forced:true}])await checked(p.name,()=>profileTest({width:390,text:100,label:stock,...p}));
 for(const width of [320,390])for(const p of [{name:"clear-synthetic150stock",label:stock},{name:"clear-synthetic150ml",label:ml,lang:"ml"}])await checked("w"+width+"-"+p.name,()=>profileTest({...p,name:"w"+width+"-"+p.name,width,text:150,clear:true}));
 for(const width of [320,390,861])await checked("actual-app-largest-"+width,()=>profileTest({name:"actual-app-largest-"+width,width,appLargest:true,clear:width!==861,label:stock}));
 await checked("other animated rooms exact active retained routes",async()=>{const o=await otherRoomScreens(baselineHost,"old"),n=await otherRoomScreens(prototypeHost,"new");const a=o.map(q=>[q.id,q.geometry]),b=n.map(q=>[q.id,q.geometry]);console.log("OTHER_ROOMS_PAIR",JSON.stringify({old:a,new:b}));assert.deepEqual(a,b);});
 const reference=receipts.find(r=>r.tag==="w390-normal")?.access;
 if(reference){const x=await open(prototypeHost);let comp=null;try{
  await x.page.bringToFront();await checked("solo",()=>phase(x,"solo",reference));
  comp=await open(baselineHost);await checked("competitor-open",()=>phase(x,"competitor-open",reference));
  await x.page.bringToFront();await checked("subject-front",()=>phase(x,"subject-front",reference));
  await comp.page.bringToFront();await checked("competitor-front",()=>phase(x,"competitor-front",reference));
  await x.page.bringToFront();await checked("subject-return",()=>phase(x,"subject-return",reference));
  await comp.context.close();comp=null;await checked("sole-again",()=>phase(x,"sole-again",reference));
 }finally{if(comp)await comp.context.close();await x.context.close();}
 const [cold,coldComp]=await Promise.all([open(prototypeHost),open(baselineHost)]);
 try{await checked("cold-concurrent",()=>phase(cold,"cold-concurrent",reference));await cold.page.bringToFront();await checked("cold-returned",()=>phase(cold,"cold-returned",reference));}finally{await Promise.all([cold.context.close(),coldComp.context.close()]);}
 }else failures.push({label:"eight lifecycle phases",message:"Held: normal profile did not pass"});
 assert.deepEqual([...baselineHost.errors,...prototypeHost.errors],[],"every served file matched exact inventory");
}finally{writeFileSync(resolve(out,"caption-standalone-receipt.json"),JSON.stringify({receipts,failures,stageReceipts},null,2));await step("global","browser-close",()=>browser.close(),10000);await Promise.all([baselineHost,prototypeHost].map(h=>new Promise(r=>h.server.close(r))));}
assert.deepEqual(failures,[]);assert.equal(receipts.length,39);assert(stageReceipts.every(r=>r.ok));
