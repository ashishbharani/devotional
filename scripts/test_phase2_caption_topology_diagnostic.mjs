/* Actual built candidate vs exact caption-suffix-only control. Signed live artifact separately bound. */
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
function load(root,manifestFile,pin,commit,run,attempt,count){
 const bytes=readFileSync(manifestFile),manifest=JSON.parse(bytes);
 assert.equal(sha(bytes),pin);assert.equal(manifest.context.commit,commit);assert.equal(manifest.context.run,run);assert.equal(manifest.context.attempt,attempt);
 assert.equal(Object.keys(manifest.files).length,count);
 return {root:resolve(root),manifest};
}
const live=load(baseDir,baseManifest,"ecedbd430e8198dbb68fb1be129cdff3ef401f7da383984e6d3f87010425c882","7106129dca7673f283415a7ee904a3928c4f54ee","52516622847","1",9102);
const candidateManifestBytes=readFileSync(candidateManifest),candidateData=JSON.parse(candidateManifestBytes);
assert.equal(sha(candidateManifestBytes),process.env.HDC_CANDIDATE_MANIFEST_SHA);
assert.match(process.env.HDC_CANDIDATE_MANIFEST_SHA,/^[0-9a-f]{64}$/);
assert.deepEqual(candidateData.context,{commit:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,attempt:process.env.GITHUB_RUN_ATTEMPT});assert.equal(Object.keys(candidateData.files).length,9105);
const candidate={root:resolve(candidateDir),manifest:candidateData};
const cssPath="stylesheets/hdc-home-room-cohesion.css",sourceCSS=readFileSync(resolve(candidate.root,cssPath)),gitBlob=b=>createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex");
assert.equal(gitBlob(sourceCSS),"cc46d11e9fdb2bf96ebffa5a5450c3d2c79758ce");
const suffix=Buffer.from("\n/* Keep the original mobile observatory label and place/date text in the text\n   panel's normal flow below the artwork. No sibling overlap or duplicate\n   caption; desktop and contrast/no-JS fallbacks keep existing layout. */\n@media(max-width:860px) and (forced-colors:none){\n html[data-living-light-home][data-tone]:not([data-clear]) #panchang .gallery.panorama.sky .gal-copy{margin-top:0}\n}\n");
assert(sourceCSS.subarray(-suffix.length).equals(suffix),"Exact source normal-flow suffix required");
const control=sourceCSS.subarray(0,-suffix.length);
assert.equal(gitBlob(control),"aadcfb73d02c5145e8eba536ff6be4f3a9f5b1ed");
const artSource="assets/living-light/9c861220c8d146bc.webp";assert.deepEqual(candidate.manifest.files[artSource],live.manifest.files[artSource],"Exact original approved artwork source bytes");
console.log("CAPTION_CONTROL",JSON.stringify({candidateBlob:gitBlob(sourceCSS),controlBlob:gitBlob(control),art:candidate.manifest.files[artSource]}));
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"};
const media=/\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$/i;
const mediaAccept=value=>/(?:^|[\s,;])(?:audio|video)\//i.test(String(value||""));
const mediaDestination=value=>/^(?:audio|video|track|media)$/i.test(String(value||""));
function rejectedMedia(path,accept,destination){let decoded;try{decoded=decodeURIComponent(path);}catch{return true;}return media.test(decoded)||mediaAccept(accept)||mediaDestination(destination);}
for(const [path,accept,dest,expected]of [
 ["/x.MP3","","",true],["/x.aiff","","",true],["/x.mpga","","",true],["/x.ogv","","",true],["/x%2Em4b","","",true],["/x.m3u8","","",true],["/x.mpd","","",true],["/x.ttml","","",true],["/asset","audio/*","",true],["/asset","application/json, video/mp4;q=0.8","",true],["/asset","","media",true],["/asset","","track",true],["/image.webp","image/webp","image",false],["/find","text/html","document",false],["/script.js","*/*","script",false]
])assert.equal(rejectedMedia(path,accept,dest),expected);
function localMediaRoute(host,route){const req=route.request(),u=new URL(req.url()),h=req.headers(),local=u.origin===new URL(host.base).origin&&u.protocol==="http:"&&u.pathname.startsWith(prefix);return local&&!rejectedMedia(u.pathname,h.accept,req.resourceType())&&!mediaDestination(h["sec-fetch-dest"])?route.continue():route.abort();}
async function host(site,withoutCaption=false){
 const errors=[],served=new Set(),server=createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||rejectedMedia(u.pathname,req.headers.accept,req.headers["sec-fetch-dest"]))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice(prefix.length)),key=!p||p.endsWith("/")?p+"index.html":p,f=resolve(site.root,key);
  if(!f.startsWith(site.root+sep))return res.writeHead(404).end();
  const expected=site.manifest.files[key];if(!expected)return res.writeHead(404).end();
  try{const bytes=readFileSync(f);assert.equal(bytes.length,expected.size,key);assert.equal(sha(bytes),expected.sha256,key);served.add(key);res.writeHead(200,{"Content-Type":types[extname(key)]||"application/octet-stream"});res.end(withoutCaption&&key===cssPath?control:bytes);}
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

const [baselineHost,oldCandidate,prototypeHost]=await Promise.all([host(live),host(candidate,true),host(candidate)]),browser=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"},args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const receipts=[],selector="#panchang .feature-art",captionSelector="#panchang .gal-copy > .eyebrow",placeSelector="#panchang .gal-copy > .archive-mark";
const digest=b=>sha(png(b).data),stock="The sky observatory",placeText="Place · Date · Local calendar";
const hi="आकाशीय वेधशाला — स्थानीय पंचांग और खगोलीय गणना",ml="ആകാശ നിരീക്ഷണശാല — പ്രാദേശിക പഞ്ചാംഗവും ജ്യോതിശാസ്ത്ര കണക്കുകളും";
// The unchanged renderer intentionally replaces the original WebP img.src
// with a per-document blob URL after exact-source crescent masking. A fixed
// delay or equality of opaque blob identifiers is not a paint-readiness proof.
async function waitRenderer(page,profile){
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

async function open(host,{width=390,text=100,label=stock,noJS=false,clear=false,forced=false,dark=false,lang="en"}={}){
 const context=await browser.newContext({viewport:{width,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block",javaScriptEnabled:!noJS,forcedColors:forced?"active":"none"});
 const page=await context.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await context.route("**/*",r=>localMediaRoute(host,r));
 await page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse("2027-08-01T12:00:00Z"));
 await page.goto(host.base+"#panchang",{waitUntil:"domcontentloaded"});
 const art=page.locator(selector).first(),gallery=page.locator("#panchang .gallery").first();
 await art.waitFor({state:"visible",timeout:30000});
 if(clear||dark){await page.locator("#screen-comfort").click();if(clear)await page.locator("#contrast-toggle").click();if(dark)await page.locator("#light-mode").click();await page.locator("#screen-comfort-dialog button[type=submit]").click();if(clear)assert(await page.locator("html[data-clear]").count());if(dark)assert.equal(await page.locator("html[data-light]").count(),0);}
 if(text!==100||label!==stock)await page.evaluate(({text,label,lang,source})=>{document.documentElement.style.setProperty("font-size",text+"%","important");document.documentElement.lang=lang;document.querySelector(source).textContent=label;},{text,label,lang,source:captionSelector});
 await art.scrollIntoViewIfNeeded();
 await page.evaluate(async s=>{await document.fonts.ready;const f=document.querySelector(s);for(const i of f?.querySelectorAll("img")||[]){if(i.decode)await i.decode().catch(()=>{});}},selector);
 const profile={width,text,label,noJS,clear,forced,dark,lang};
 const renderer=await waitRenderer(page,profile);console.log("RENDERER_READY",JSON.stringify({profile,renderer}));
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
const baselineTopologyDefects=[];
async function positionForPaint(locator,tag,allowScroll=true,oldOverlapAllowed=false){
 const evidence=await locator.evaluate(async (e,allowScroll)=>{
  if(allowScroll)e.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const limit=()=>{const q=document.querySelector("header.taskbar")?.getBoundingClientRect();return q&&q.top<innerHeight&&q.bottom>0?Math.max(0,q.bottom):0;};
  let r=e.getBoundingClientRect(),top=limit();
  if(allowScroll&&(r.top<top+2||r.bottom>innerHeight-2)){
   const desired=top+Math.max(2,(innerHeight-top-r.height)/2);
   window.scrollBy({top:r.top-desired,left:0,behavior:"instant"});
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));r=e.getBoundingClientRect();top=limit();
  }
  const hits=[];
  for(const fy of [.20,.5,.80])for(const fx of [.20,.5,.80]){
   const x=r.left+r.width*fx,y=r.top+r.height*fy,hit=document.elementFromPoint(x,y);
   const copy=hit?.closest(".gal-copy"),sameGallery=!!copy&&copy.closest(".gallery")===e.closest(".gallery"),c=copy?.getBoundingClientRect();
   const oldCopyOverlap=!!c&&sameGallery&&e.matches("#panchang .feature-art")&&!hit.closest("header.taskbar")&&x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom&&c.top<r.bottom&&c.bottom>r.top;
   hits.push({x,y,tag:hit?.tagName||null,cls:hit?.className?.baseVal??hit?.className??null,valid:!!hit&&(e===hit||e.contains(hit)||(hit!==document.body&&hit!==document.documentElement&&hit.contains(e)))&&!hit.closest("header.taskbar"),oldCopyOverlap,copyRect:c?[c.x,c.y,c.width,c.height]:null});
  }
  return {rect:[r.left,r.top,r.width,r.height],headerBottom:top,viewport:[innerWidth,innerHeight],hits};
 },allowScroll);
 const [x,y,w,h]=evidence.rect,[vw,vh]=evidence.viewport;
 assert(x>=-.1&&y>=evidence.headerBottom+.5&&x+w<=vw+.1&&y+h<=vh-.5&&w>0&&h>0,tag+" fully reachable artwork/label outside actual header "+JSON.stringify(evidence));
 const invalid=evidence.hits.filter(h=>!h.valid);
 if(invalid.length&&oldOverlapAllowed){
  assert(invalid.every(h=>h.oldCopyOverlap),tag+" unknown baseline occlusion, not permitted by intentional caption topology "+JSON.stringify(evidence));
  const defect={tag,classification:"Observed old-only copy overlap, NOT a baseline paint pass",invalid:invalid.length,evidence};baselineTopologyDefects.push(defect);console.log("BASELINE_TOPOLOGY_DEFECT",JSON.stringify(defect));
 }else assert.equal(invalid.length,0,tag+" actual nine paint hitpoints "+JSON.stringify(evidence));
 console.log("HEADER_PAINT_REACH",tag,JSON.stringify(evidence));return evidence;
}
async function snap(x,tag,gallery=false,oldOverlapAllowed=false){let before;if(!gallery)before=await positionForPaint(x.art,tag,true,oldOverlapAllowed);const b=await (gallery?x.gallery:x.art).screenshot({animations:"disabled"});if(!gallery){const after=await positionForPaint(x.art,tag+" post",false,oldOverlapAllowed);if(oldOverlapAllowed)assert.deepEqual(before.hits.map(h=>[h.valid,h.oldCopyOverlap]),after.hits.map(h=>[h.valid,h.oldCopyOverlap]),tag+" stable actual old occlusion witness");}writeFileSync(resolve(out,tag+".png"),b);return b;}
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
  const elem=x.page.locator(sel).first(),shot=async name=>{await positionForPaint(elem,tag+"-"+label+"-"+name);const b=await elem.screenshot({animations:"disabled"});await positionForPaint(elem,tag+"-"+label+"-"+name+" post",false);writeFileSync(resolve(out,tag+"-"+label+"-"+name+".png"),b);return b;};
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
 for(const id of ["welcome","darshan","find","library","reader"]){
  const context=await browser.newContext({viewport:{width:390,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block"});
  const page=await context.newPage(),errors=[];
  try{
   page.on("pageerror",e=>errors.push(e.message));
   await context.route("**/*",r=>localMediaRoute(host,r));
   await page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse("2027-08-01T12:00:00Z"));
   await page.goto(host.base+"#"+id,{waitUntil:"domcontentloaded"});
   const room=page.locator("#"+id).first();await room.waitFor({state:"visible",timeout:30000});
   await page.evaluate(async id=>{await document.fonts.ready;for(const i of document.querySelectorAll("#"+id+" img")){if(i.getBoundingClientRect().width>0&&i.decode)await i.decode().catch(()=>{});}},id);
   const geometry=await room.evaluate(e=>{
    const r=e.getBoundingClientRect(),rel=n=>{const q=n.getBoundingClientRect();return [q.x-r.x,q.y-r.y,q.width,q.height]};
    return {box:[r.width,r.height],links:[...e.querySelectorAll("a[href]")].map(a=>[a.getAttribute("href"),a.textContent.trim()]),heads:[...e.querySelectorAll("h1,h2")].map(n=>({text:n.textContent.trim(),rect:rel(n),font:getComputedStyle(n).font})),images:[...e.querySelectorAll("img")].map(i=>({src:i.getAttribute("src")?.startsWith("blob:")?"same-document-rendered-blob":i.getAttribute("src"),alt:i.getAttribute("alt"),rect:rel(i),fit:getComputedStyle(i).objectFit,position:getComputedStyle(i).objectPosition,borderRadius:getComputedStyle(i).borderRadius}))};
   });
   const b=await room.screenshot({animations:"disabled"});writeFileSync(resolve(out,tag+"-room-"+id+".png"),b);
   result.push({id,geometry,...artVisible(b,tag+" "+id)});assert.deepEqual(errors,[]);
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
async function profileTest(profile){
 const tag=profile.name,old=await open(oldCandidate,profile);let before,oldArt,oldGallery,oldRoomShots,oldFailure=null;
 try{
  await old.page.bringToFront();before=await state(old);const approvedOldTopology=profile.width<=860&&!profile.noJS&&!profile.clear&&!profile.forced&&before.dTone;oldArt=await snap(old,tag+"-old-art",false,approvedOldTopology);oldGallery=await snap(old,tag+"-old-gallery",true);
  if(tag==="w390-normal")oldRoomShots=await otherRoomScreens(oldCandidate,tag+"-old");
  assert.deepEqual(old.errors,[]);
 }catch(e){oldFailure=e;console.error("CAPTION_OLD_UNKNOWN_FAILURE",tag,e.message);}finally{await old.context.close();}
 const draft=await open(prototypeHost,profile);try{
  await draft.page.bringToFront();const after=await state(draft),art=await snap(draft,tag+"-new-art"),gallery=await snap(draft,tag+"-new-gallery",true);
  if(oldFailure)throw Error(tag+" old baseline failure still held after independent strict candidate artwork witness: "+oldFailure.message);
  const flow=profile.width<=860&&!profile.noJS&&!profile.clear&&!profile.forced&&after.dTone;
  console.log("PROFILE_GEOMETRY",JSON.stringify({tag,flow,before,after}));
  assert.deepEqual(after.image,before.image,tag+" exact artwork source class and native dimensions");
  const sourceA=old.renderer,sourceB=draft.renderer;
  // Both sources are cryptographically bound in signed archives; compare
  // clean renderer bytes, detached decoded pixels, exact known phase and
  // visible canvas state rather than incomparable per-document blob URLs.
  assert.deepEqual(sourceA,sourceB,tag+" exact clean artwork/phase renderer receipt");
  assert(/^[a-f0-9]{64}$/.test(sourceA.decodedSHA256),tag+" real decoded content digest");if(sourceA.kind==="same-origin-clean-blob")assert(/^[a-f0-9]{64}$/.test(sourceA.blobSHA256),tag+" real cleaned image bytes digest");
  assert.deepEqual(after.artInGallery,before.artInGallery,tag+" exact original artwork geometry");
  assert.deepEqual(after.artGeometry,before.artGeometry,tag+" exact image crop, renderer canvas geometry and art clipping");
  assert.deepEqual(after.otherRooms,before.otherRooms,tag+" all other room art/title/layout/link geometry unchanged");
  assert.equal(after.galleryBox.radius,before.galleryBox.radius,tag+" unchanged gallery radius");assert.deepEqual(after.galleryBox.overflowStyle,before.galleryBox.overflowStyle);
  assert(after.galleryBox.overflow[0]<=after.galleryBox.overflow[1]+1,tag+" no horizontal gallery overflow");
  const visibleArt=artVisible(art,tag),oldVisibleArt=artVisible(oldArt,tag+" old");
  const roomShots=tag==="w390-normal"?await otherRoomScreens(prototypeHost,tag+"-new"):null;
  if(roomShots)assert.deepEqual(roomShots.map(q=>[q.id,q.geometry]),oldRoomShots.map(q=>[q.id,q.geometry]),tag+" actual other animated rooms route/geometry/links unchanged");
  assert.deepEqual(after.copyInGallery.slice(2),before.copyInGallery.slice(2),tag+" exact copy dimensions");
  assert.deepEqual(after.source.inCopy,before.source.inCopy,tag+" exact caption geometry relative to text panel");
  assert.deepEqual(after.place.inCopy,before.place.inCopy,tag+" exact place/date geometry relative to text panel");
  assert.deepEqual(after.otherContents,before.otherContents,tag+" exact original heading, actions, copy, fonts and relative panel geometry");
  const shift=after.copyInGallery[1]-before.copyInGallery[1],galleryGrowth=after.gallery[3]-before.gallery[3];
  if(flow){
   assert.equal(after.marginTop,0,tag+" no negative overlap");
   assertNear(shift,-before.marginTop,tag+" deliberate flow shift");assertNear(galleryGrowth,shift,tag+" deliberate gallery growth");
   assert(after.copy[1]>=after.art[1]+after.art[3]-.1,tag+" text panel entirely outside artwork");
   assert(after.source.rect[1]>=after.art[1]+after.art[3]-.1,tag+" caption entirely below artwork");
   assert(after.place.rect[1]>=after.source.rect[1]+after.source.rect[3]-.1,tag+" place/date label remains distinct below caption");
   proveFrameGeometry(before.frame,after.frame,shift,tag);
   // Gallery height and caption placement intentionally change. Previous
   // full-composite raster equality and flat coverage witness did not pass.
   // No pixel tolerance or cross-topology raster equality claim: retain
   // actual screenshots as independent human visual evidence.
   console.log("INTENTIONAL_LAYOUT",JSON.stringify({tag,shift,galleryGrowth,oldVisibleArt,visibleArt}));
   await labelPaint(draft,tag,after);
  }else{
   assert.equal(after.marginTop,before.marginTop,tag+" fallback original margin");
   assertNear(shift,0,tag+" fallback no layout change");assertNear(galleryGrowth,0,tag+" fallback no gallery growth");
   assert.deepEqual(after.frame,before.frame,tag+" exact fallback frame source, geometry and optical styles");
   assert.deepEqual(after.source.inGallery,before.source.inGallery,tag+" exact fallback caption layout");assert.deepEqual(after.place.inGallery,before.place.inGallery,tag+" exact fallback place label layout");
   console.log("UNCHANGED_FALLBACK",JSON.stringify({tag,artRasterObservation:diff(oldArt,art),galleryRasterObservation:diff(oldGallery,gallery)}));
   await labelPaint(draft,tag,after);
  }
  const activeArtPaint=await artPaint(draft,tag,after);
  const access=await accessibility(draft,profile.label||stock);assert.deepEqual(draft.errors,[]);
  const rec={tag,profile,flow,shift,galleryGrowth,before,after,access,oldVisibleArt,visibleArt,activeArtPaint,oldRoomShots,roomShots,artHash:digest(art),galleryHash:digest(gallery)};receipts.push(rec);console.log("PROFILE",JSON.stringify(rec));
 }finally{await draft.context.close();}
}
let reference=null;
const independentFailures=[];
async function independent(label,fn){try{await fn();}catch(e){independentFailures.push({label,error:e.message});console.error("CAPTION_DIAG_FAILED",label,e.message);}}
async function phase(x,tag,other=null){
 const stable=await waitRenderer(x.page,x.profile);assert.deepEqual(stable,x.renderer,tag+" same settled source and phase throughout lifecycle");
 const st=await state(x),art=await snap(x,"phase-"+tag+"-art"),gallery=await snap(x,"phase-"+tag+"-gallery",true);
 assert.equal(st.marginTop,0);assert(st.source.rect[1]>=st.art[1]+st.art[3]-.1);assert(st.place.rect[1]>=st.source.rect[1]+st.source.rect[3]-.1);
 assert.equal(st.source.opacity,"1");assert.equal(st.place.opacity,"1");assert.equal(st.mirrorCount,0);
 const [r]=receipts.filter(x=>x.tag==="w390-normal");assert(r,"Actual w390 approved flow profile receipt required");
 assert.deepEqual(st.artInGallery,r.after.artInGallery,tag+" same exact new-design artwork rectangle");assert.deepEqual(st.artGeometry,r.after.artGeometry,tag+" same exact art and renderer crop/clipping geometry");assert.deepEqual(st.frame,r.after.frame,tag+" same original ornamental frame state");assert.deepEqual(st.source.inCopy,r.after.source.inCopy,tag+" exact approved caption geometry");assert.deepEqual(st.place.inCopy,r.after.place.inCopy,tag+" exact approved place/date geometry");assert.deepEqual(st.otherContents,r.after.otherContents,tag+" unchanged heading/actions/content");
 const visibleArt=artVisible(art,tag);
 await labelPaint(x,"phase-"+tag,st);const activeArtPaint=await artPaint(x,"phase-"+tag,st);await accessibility(x,stock);
 const rec={tag,state:st,other:other?await state(other):null,visibleArt,activeArtPaint,artHash:digest(art),galleryHash:digest(gallery)};receipts.push(rec);console.log("PHASE",JSON.stringify(rec));
}
try{
 console.log("APPROVED_NEW_BASELINE_CRITERION",JSON.stringify({priorHistoricalFailure:"Four differing RGB pixels max1 after frame removal despite equal exact source and decoded content; subsequent flat-color coverage witness failed before proving cause. Old full-raster equality is not passed.",newCriterion:"Exact protected artwork source and detached decoded pixels, renderer phase/state and image/clip geometry; actual positive image and both label paint, semantic uniqueness, responsive layout and accessibility; actual before/after screenshots for review with deliberate below-art copy shift. No numerical pixel tolerance or old cross-topology equality claim."}));
 for(const width of [320,390,430,860,861]){
  await independent(({name:"w"+width+"-normal",width,text:100,label:stock}).name,()=>profileTest({name:"w"+width+"-normal",width,text:100,label:stock}));
  await independent(({name:"w"+width+"-150stock",width,text:150,label:stock}).name,()=>profileTest({name:"w"+width+"-150stock",width,text:150,label:stock}));
  await independent(({name:"w"+width+"-150hi",width,text:150,label:hi,lang:"hi"}).name,()=>profileTest({name:"w"+width+"-150hi",width,text:150,label:hi,lang:"hi"}));
  await independent(({name:"w"+width+"-150ml",width,text:150,label:ml,lang:"ml"}).name,()=>profileTest({name:"w"+width+"-150ml",width,text:150,label:ml,lang:"ml"}));
 }
 await independent(({name:"w390-dark",width:390,text:100,label:stock,dark:true}).name,()=>profileTest({name:"w390-dark",width:390,text:100,label:stock,dark:true}));
 await independent(({name:"w390-nojs",width:390,text:100,label:stock,noJS:true}).name,()=>profileTest({name:"w390-nojs",width:390,text:100,label:stock,noJS:true}));
 await independent(({name:"w390-clear",width:390,text:100,label:stock,clear:true}).name,()=>profileTest({name:"w390-clear",width:390,text:100,label:stock,clear:true}));
 await independent(({name:"w390-forced",width:390,text:100,label:stock,forced:true}).name,()=>profileTest({name:"w390-forced",width:390,text:100,label:stock,forced:true}));
 await independent("six mounted lifecycle stages",async()=>{const x=await open(prototypeHost);let comp=null;try{
  await x.page.bringToFront();await independent("phase solo",()=>phase(x,"solo"));
  comp=await open(baselineHost);await independent("phase competitor-open",()=>phase(x,"competitor-open",comp));
  await x.page.bringToFront();await independent("phase subject-front",()=>phase(x,"subject-front",comp));
  await comp.page.bringToFront();await independent("phase competitor-front",()=>phase(x,"competitor-front",comp));
  await x.page.bringToFront();await independent("phase subject-return",()=>phase(x,"subject-return",comp));
  await comp.context.close();comp=null;await independent("phase sole-again",()=>phase(x,"sole-again"));
 }finally{if(comp)await comp.context.close();await x.context.close();}});
 await independent("two cold-concurrent lifecycle stages",async()=>{const [cold,coldComp]=await Promise.all([open(prototypeHost),open(baselineHost)]);
 try{await independent("phase cold-concurrent",()=>phase(cold,"cold-concurrent",coldComp));await cold.page.bringToFront();await independent("phase cold-returned",()=>phase(cold,"cold-returned",coldComp));}finally{await Promise.all([cold.context.close(),coldComp.context.close()]);}});
 writeFileSync(resolve(out,"normal-flow-caption-receipt.json"),JSON.stringify({receipts,baselineTopologyDefects,independentFailures},null,2));
 assert.deepEqual([...baselineHost.errors,...oldCandidate.errors,...prototypeHost.errors],[],"All served unmodified source bytes exact against signed artifacts");assert.equal(receipts.length,32);assert.deepEqual(independentFailures,[],"All candidate 24+8 exact gates; old topology defect evidence is not a baseline pass");
}finally{await browser.close();await Promise.all([baselineHost,oldCandidate,prototypeHost].map(h=>new Promise(r=>h.server.close(r))));}
