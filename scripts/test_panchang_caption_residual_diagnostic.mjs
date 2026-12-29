/* Focused no-build causal diagnostic; signed archive plus exact already built CSS overlay. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,writeFileSync,mkdirSync,statSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {createHash} from "node:crypto";
import {inflateSync} from "node:zlib";
import {chromium} from "playwright";
const [baseDir,baseManifest,overlayFile]=process.argv.slice(2);
assert(baseDir&&baseManifest&&overlayFile);
const out=resolve("work/panchang-residual-replay"),prefix="/devotional/";
mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex");
function load(root,manifestFile,pin,commit,run,count){
 const bytes=readFileSync(manifestFile),manifest=JSON.parse(bytes);
 assert.equal(sha(bytes),pin);assert.equal(manifest.context.commit,commit);assert.equal(manifest.context.run,run);
 assert.equal(Object.keys(manifest.files).length,count);
 return {root:resolve(root),manifest};
}
const live=load(baseDir,baseManifest,"33b9713d7f6203cc629b06a6427d185a01ef2e759154823e2a8de595bb4734d1","122c3af80979414c6c916a39c0df2fa1f86123e0","52598805809",9102);
assert.equal(live.manifest.context.attempt,"1");assert.equal(live.manifest.dirs.length,7124);
const cssPath="stylesheets/hdc-home-room-cohesion.css",artSource="assets/living-light/9c861220c8d146bc.webp",gitBlob=b=>createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex");
const signedCSS=readFileSync(resolve(live.root,cssPath)),overlayCSS=readFileSync(overlayFile);
assert.equal(gitBlob(signedCSS),"aadcfb73d02c5145e8eba536ff6be4f3a9f5b1ed");assert.equal(gitBlob(overlayCSS),"b94e981e6dd4c48890e0016842a3663bf697b6d7");
assert.equal(signedCSS.length,11610);assert.equal(overlayCSS.length,13623);assert(overlayCSS.subarray(0,signedCSS.length).equals(signedCSS));assert.equal(overlayCSS.length-signedCSS.length,2013);
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"};
const media=/\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|opus|aac|m4a|m4b|flac|aif|aiff|aifc|au|snd|ac3|eac3|amr|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$/i;
const mediaAccept=value=>/(?:^|[\s,;])(?:(?:audio|video)\/|application\/(?:dash\+xml|vnd\.apple\.mpegurl|x-mpegurl))/i.test(String(value||""));
const mediaDestination=value=>/^(?:audio|video|track|media)$/i.test(String(value||""));
function rejectedMedia(path,accept,destination){let decoded;try{decoded=decodeURIComponent(path);}catch{return true;}return media.test(decoded)||mediaAccept(accept)||mediaDestination(destination);}
for(const [path,accept,dest,expected]of [
 ["/x.MP3","","",true],["/x.aiff","","",true],["/x.mpga","","",true],["/x.ogv","","",true],["/x%2Em4b","","",true],["/x.m3u8","","",true],["/x.mpd","","",true],["/x.ttml","","",true],["/asset","audio/*","",true],["/asset","application/json, video/mp4;q=0.8","",true],["/asset","","media",true],["/asset","","track",true],["/image.webp","image/webp","image",false],["/find","text/html","document",false],["/script.js","*/*","script",false]
])assert.equal(rejectedMedia(path,accept,dest),expected);
function localMediaRoute(host,route){const req=route.request(),u=new URL(req.url()),h=req.headers(),local=u.origin===new URL(host.base).origin&&u.protocol==="http:"&&u.pathname.startsWith(prefix);return req.method()==="GET"&&local&&!rejectedMedia(u.pathname,h.accept,req.resourceType())&&!mediaDestination(h["sec-fetch-dest"])?route.continue():route.abort();}
async function host(site,overlay=false){
 const errors=[],served=new Set(),server=createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||rejectedMedia(u.pathname,req.headers.accept,req.headers["sec-fetch-dest"]))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice(prefix.length)),key=!p||p.endsWith("/")?p+"index.html":p,f=resolve(site.root,key);
  if(!f.startsWith(site.root+sep))return res.writeHead(404).end();
  const expected=site.manifest.files[key];if(!expected)return res.writeHead(404).end();
  try{const bytes=readFileSync(f);assert.equal(bytes.length,expected.size,key);assert.equal(sha(bytes),expected.sha256,key);served.add(key);res.writeHead(200,{"Content-Type":types[extname(key)]||"application/octet-stream"});res.end(overlay&&key===cssPath?overlayCSS:bytes);}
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
const baseHost=await host(live),overlayHost=await host(live,true);
const failures=[],stageReceipts=[],records=[];
async function step(tag,name,operation,limit=20000){
 console.log("STAGE_START",tag,name,limit);const started=Date.now();let timer;
 try{const value=await Promise.race([Promise.resolve().then(operation),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("STAGE_TIMEOUT "+tag+" "+name)),limit)})]);stageReceipts.push({tag,name,ok:true,ms:Date.now()-started});console.log("STAGE_PASS",tag,name,Date.now()-started);return value;}
 catch(e){stageReceipts.push({tag,name,ok:false,ms:Date.now()-started,error:String(e)});console.log("STAGE_FAIL",tag,name,String(e));throw e;}finally{clearTimeout(timer);writeFileSync(resolve(out,"stages.json"),JSON.stringify(stageReceipts,null,2));}
}
const launch=()=>chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"},args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
async function open(browser,tag,host,profile,holder){
 const context=await step(tag,"context-open",()=>browser.newContext({viewport:{width:profile.width,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block",javaScriptEnabled:!profile.noJS,forcedColors:profile.forced?"active":"none"}));holder.context=context;
 const page=await step(tag,"page-open",()=>context.newPage());const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await step(tag,"route-guard",()=>context.route("**/*",r=>localMediaRoute(host,r)));
 if(!profile.noJS)await step(tag,"fixed-clock",()=>page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse("2027-08-01T12:00:00Z")));
 await step(tag,"goto",()=>page.goto(host.base+"#panchang",{waitUntil:"domcontentloaded",timeout:15000}));
 const art=page.locator(selector).first(),gallery=page.locator("#panchang .gallery").first();
 await step(tag,"art-visible",()=>art.waitFor({state:"visible",timeout:15000}));
 if(profile.appLargest)await step(tag,"actual-app-largest",async()=>{await page.locator("#screen-comfort").click({timeout:5000});await page.locator('input[name="comfort-size"][value="largest"]').check({timeout:5000});await page.locator("#screen-comfort-dialog button[type=submit]").click({timeout:5000});assert.equal(await page.locator("html").getAttribute("data-comfort"),"largest");});
 if(profile.synthetic)await step(tag,"synthetic-150",()=>page.evaluate(({label,lang})=>{document.documentElement.style.setProperty("font-size","150%","important");document.documentElement.lang=lang;document.querySelector("#panchang .gal-copy > .eyebrow").textContent=label;},{label:profile.label,lang:profile.lang}));
 await step(tag,"scroll-art",()=>art.scrollIntoViewIfNeeded({timeout:10000}));
 if(!profile.noJS)await step(tag,"fonts-and-decode",()=>page.evaluate(async s=>{await document.fonts.ready;for(const i of document.querySelector(s)?.querySelectorAll("img")||[])if(i.decode)await i.decode();},selector));
 const source=await step(tag,"exact-renderer-source",()=>waitRenderer(page,profile),35000);
 console.log("SOURCE_RECEIPT",tag,JSON.stringify(source));return {context,page,art,gallery,errors,profile,source};
}
async function state(x){
 return x.page.evaluate(()=>{
  const g=document.querySelector("#panchang .gallery"),wash=g.querySelector(":scope > .scene-wash"),art=g.querySelector(".feature-art"),copy=g.querySelector(".gal-copy"),image=art.querySelector("img");
  const r=e=>{const b=e.getBoundingClientRect();return[b.x,b.y,b.width,b.height]},gr=r(g),rel=e=>{const z=r(e);return[z[0]-gr[0],z[1]-gr[1],z[2],z[3]]};
  const style=(e,pseudo=null)=>{const c=getComputedStyle(e,pseudo);return {display:c.display,position:c.position,inset:[c.top,c.right,c.bottom,c.left],overflow:[c.overflowX,c.overflowY],opacity:c.opacity,z:c.zIndex,pointer:c.pointerEvents,backgroundImage:c.backgroundImage,backgroundSize:c.backgroundSize,backgroundPosition:c.backgroundPosition,filter:c.filter,content:c.content,objectFit:c.objectFit,objectPosition:c.objectPosition,visibility:c.visibility}};
  const overflow=[];for(const e of g.querySelectorAll("*")){const z=rel(e);if(!e.getClientRects().length)continue;if(z[0]+z[2]>gr[2]+1||z[0]<-1||e.scrollWidth>e.clientWidth+1)overflow.push({tag:e.tagName,cls:e.className?.baseVal??e.className,rect:z,scroll:[e.scrollWidth,e.clientWidth],aria:e.getAttribute("aria-hidden"),style:style(e)});}
  const children=[...g.children].filter(e=>e!==wash).map(e=>({tag:e.tagName,cls:e.className?.baseVal??e.className,rect:rel(e),style:style(e),scroll:[e.scrollWidth,e.clientWidth]}));
  const content={art:rel(art),copy:rel(copy),img:rel(image),natural:[image.naturalWidth,image.naturalHeight],imageFit:style(image),labels:[...copy.querySelectorAll(".eyebrow,.archive-mark,h1,p,a,button")].map(e=>({rect:rel(e),text:e.textContent.trim(),href:e.getAttribute("href"),aria:e.getAttribute("aria-hidden"),style:style(e),scroll:[e.scrollWidth,e.clientWidth]})),children};
  let hits=[];const b=art.getBoundingClientRect();for(const fy of [.2,.5,.8])for(const fx of [.2,.5,.8]){const px=b.left+b.width*fx,py=b.top+b.height*fy,hit=document.elementFromPoint(px,py);hits.push({x:px,y:py,tag:hit?.tagName,cls:hit?.className?.baseVal??hit?.className,valid:!!hit&&(hit===art||art.contains(hit)||(hit!==document.body&&hit!==document.documentElement&&hit.contains(art)))&&!hit.closest("header.taskbar")});}
  return {copyMargin:getComputedStyle(copy).marginTop,copyGrid:[getComputedStyle(copy).gridColumn,getComputedStyle(copy).gridRow],overlapVariable:getComputedStyle(g).getPropertyValue("--overlap"),root:{tone:document.documentElement.getAttribute("data-tone"),clear:document.documentElement.hasAttribute("data-clear"),forced:matchMedia("(forced-colors:active)").matches},gallery:gr,widths:[g.scrollWidth,g.clientWidth],galleryStyle:style(g),wash:wash?{count:g.querySelectorAll(":scope > .scene-wash").length,aria:wash.getAttribute("aria-hidden"),inline:wash.getAttribute("style"),rect:rel(wash),style:style(wash),pseudo:style(wash,"::before")}:null,overflow,content,hits,viewport:[innerWidth,innerHeight],documentWidth:[document.documentElement.scrollWidth,document.documentElement.clientWidth],visibility:document.visibilityState};
 });
}
async function capture(x,tag,label){
 const s=await step(tag,label+"-state",()=>state(x));console.log("GEOMETRY",tag,label,JSON.stringify({widths:s.widths,gallery:s.gallery,art:s.content.art,copy:s.content.copy,wash:s.wash?.rect}));
 const b=await step(tag,label+"-screenshot",()=>x.gallery.screenshot({animations:"disabled",timeout:12000}),15000);
 writeFileSync(resolve(out,tag+"-"+label+".png"),b);return {s,b};
}
async function styleArm(x,tag,label,css){
 const node=await step(tag,label+"-style",()=>x.page.addStyleTag({content:css}));
 try{if(x.overlay&&label==="bounded-replica")await step(tag,"bounded-art-reach",()=>positionForPaint(x.art,tag+"-bounded"),15000);return await capture(x,tag,label);}finally{await step(tag,label+"-restore-style",()=>node.evaluate(e=>e.remove()));}
}
const wash="html[data-living-light-home][data-tone] #panchang .gallery.panorama.sky > .scene-wash";
const bounded=wash+"{inset:0;overflow:clip;background-image:none;filter:none}"+wash+'::before{content:"";position:absolute;inset:-28px;background-image:var(--echo);background-size:cover;background-position:65% 46%;filter:blur(35px) saturate(.75);pointer-events:none}';
function intersection(a,b){return Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));}
async function withFresh(host,tag,profile,fn){
 const browser=await step(tag,"browser-launch",launch,30000),holder={};
 try{const x=await open(browser,tag,host,profile,holder);await fn(x);}
 finally{try{if(holder.context)await step(tag,"context-close",()=>holder.context.close(),10000);}finally{await step(tag,"browser-close",()=>browser.close(),10000);}}
}
async function addSyncStyle(x,tag,css,id="hdc-test-only-paint-style"){
 return step(tag,"sync-style-insert",()=>x.page.evaluate(({css,id})=>{if(document.getElementById(id))throw Error("Duplicate test style");const s=document.createElement("style");s.id=id;s.textContent=css;document.head.append(s);return s.textContent;},{css,id}),8000);
}
async function removeSyncStyle(x,tag,id="hdc-test-only-paint-style"){await step(tag,"sync-style-remove",()=>x.page.evaluate(id=>{const s=document.getElementById(id);if(!s)throw Error("Test style missing");s.remove();return !document.getElementById(id);},id),8000);}
async function fixedTriplet(x,tag,locator,css,verify){
 await step(tag,"position",()=>positionForPaint(locator,tag),15000);
 const pos=()=>locator.evaluate(e=>{const r=e.getBoundingClientRect(),q=document.querySelector("header.taskbar")?.getBoundingClientRect();return {scroll:[scrollX,scrollY],rect:[r.x,r.y,r.width,r.height],header:q?[q.x,q.y,q.width,q.height]:null,viewport:[innerWidth,innerHeight]};});
 await step(tag,"alignment-screenshot",()=>locator.screenshot({animations:"disabled",timeout:12000}),15000);
 const anchor=await step(tag,"alignment-state",pos);
 async function shot(label){
  await step(tag,label+"-scroll",()=>x.page.evaluate(([xx,yy])=>window.scrollTo({left:xx,top:yy,behavior:"instant"}),anchor.scroll));
  const before=await step(tag,label+"-pre-position",pos);assert.deepEqual(before,anchor,tag+" exact matched viewport before screenshot");
  const b=await step(tag,label+"-screenshot",()=>locator.screenshot({animations:"disabled",timeout:12000}),15000);
  const after=await step(tag,label+"-post-position",pos);assert.deepEqual(after,anchor,tag+" exact matched viewport after screenshot");
  writeFileSync(resolve(out,tag+"-"+label+".png"),b);return b;
 }
 const before=await shot("visible");assert.equal(await addSyncStyle(x,tag,css),css);let hidden;
 try{await step(tag,"verify-actual-style",verify);hidden=await shot("hidden");}finally{await removeSyncStyle(x,tag);}
 const after=await shot("restored"),result={anchor,paint:diff(before,hidden),replay:diff(after,hidden),restored:diff(before,after)};
 console.log("FIXED_PAINT",tag,JSON.stringify(result));assert(result.paint.changed>0&&result.replay.changed>0,"Actual paint before/after restoration");assert.equal(result.restored.changed,0,"Exact matched-position raw restoration");return result;
}
async function noJS(host,tag){await withFresh(host,tag,{width:390,noJS:true},async x=>{
 const before=await state(x);assert.equal(before.widths[0],before.widths[1]);assert.equal(intersection(before.content.art,before.content.copy),0);assert.deepEqual(x.source.native,[1536,1024]);assert.equal(before.wash,null);
 const paint=[];
 for(const [name,sel] of [["caption",captionSelector],["place",placeSelector]]){
  const loc=x.page.locator(sel);const css=sel+"{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}";
  paint.push(await fixedTriplet(x,tag+"-"+name,loc,css,async()=>assert(await loc.evaluate(e=>getComputedStyle(e).color==="rgba(0, 0, 0, 0)"&&getComputedStyle(e).textShadow==="none"))));
 }
 const artPaint=await fixedTriplet(x,tag+"-art",x.art,selector+" img{visibility:hidden!important}",async()=>assert(await x.art.locator("img").evaluate(e=>getComputedStyle(e).visibility==="hidden")));
 const aria=await step(tag,"actual-noJS-ARIA",()=>x.gallery.ariaSnapshot(),10000);assert.equal(aria.split(stock).length-1,1);assert.equal(aria.split(placeText).length-1,1);
 const link=x.gallery.getByRole("link",{name:"Open today’s Panchang",exact:true});await step(tag,"native-link-focus",async()=>{await link.focus({timeout:5000});assert(await link.evaluate(e=>document.activeElement===e));});
 const after=await state(x),source=await waitRenderer(x.page,x.profile);assert.deepEqual(source,x.source);assert.deepEqual(after.content,before.content);assert.deepEqual(x.errors,[]);records.push({tag,before,after,source,paint,artPaint,aria});
});}
async function forced(host,tag){await withFresh(host,tag,{width:390,forced:true},async x=>{
 const original=await capture(x,tag,"forced-original"),ov=intersection(original.s.content.art,original.s.content.copy);
 assert.equal(original.s.root.forced,true);assert(ov>0,"Actual forced-color baseline overlap must be reproduced, not assumed");console.log("FORCED_CAUSE",tag,JSON.stringify({overlap:ov,margin:original.s.copyMargin,grid:original.s.copyGrid,overlapVariable:original.s.overlapVariable,art:original.s.content.art,copy:original.s.content.copy,root:original.s.root}));
 const css="@media(max-width:860px) and (forced-colors:active){html[data-living-light-home] #panchang .gallery.panorama.sky .gal-copy{margin-top:0}}";
 assert.equal(await addSyncStyle(x,tag,css,"hdc-test-only-forced-flow"),css);let candidate,aria,paint=[];
 try{
  candidate=await capture(x,tag,"forced-flow-prototype");
  assert.equal(candidate.s.copyMargin,"0px");assert.equal(intersection(candidate.s.content.art,candidate.s.content.copy),0);
  assert(candidate.s.content.copy[1]>=candidate.s.content.art[1]+candidate.s.content.art[3]-.1);assert.deepEqual(candidate.s.content.img,original.s.content.img);assert.deepEqual(candidate.s.content.natural,original.s.content.natural);
  assert.equal(candidate.s.widths[0],candidate.s.widths[1]);await positionForPaint(x.art,tag+"-forced-art");
  for(const sel of [captionSelector,placeSelector])await positionForPaint(x.page.locator(sel),tag+"-forced-label");
  aria=await x.gallery.ariaSnapshot();assert.equal(aria.split(stock).length-1,1);assert.equal(aria.split(placeText).length-1,1);
  const link=x.gallery.getByRole("link",{name:"Open today’s Panchang",exact:true});await link.focus({timeout:5000});assert(await link.evaluate(e=>document.activeElement===e));
  for(const [name,sel] of [["caption",captionSelector],["place",placeSelector]]){const loc=x.page.locator(sel);paint.push(await fixedTriplet(x,tag+"-"+name,loc,sel+"{opacity:0!important}",async()=>assert(await loc.evaluate(e=>getComputedStyle(e).opacity==="0"))));}
  paint.push(await fixedTriplet(x,tag+"-art",x.art,selector+" img{visibility:hidden!important}",async()=>assert(await x.art.locator("img").evaluate(e=>getComputedStyle(e).visibility==="hidden"))));
  const source=await waitRenderer(x.page,x.profile);assert.deepEqual(source,x.source);
 }finally{await removeSyncStyle(x,tag,"hdc-test-only-forced-flow");}
 const restored=await capture(x,tag,"forced-restored");assert.deepEqual(restored.s.content,original.s.content);assert.equal(intersection(restored.s.content.art,restored.s.content.copy),ov);
 records.push({tag,original:original.s,candidate:candidate.s,restored:restored.s,aria,source:x.source,oldOverlap:ov,newOverlap:intersection(candidate.s.content.art,candidate.s.content.copy),paint,restorationRasterObservation:diff(original.b,restored.b)});
});}
async function optical(host,tag,profile){await withFresh(host,tag,profile,async x=>{
 await positionForPaint(x.art,tag+"-art-reach");
 const original=await state(x);assert.equal(original.widths[0],original.widths[1]);assert.equal(intersection(original.content.art,original.content.copy),0);
 await x.gallery.scrollIntoViewIfNeeded({timeout:10000});const calibration=await x.gallery.screenshot({animations:"disabled",timeout:12000});writeFileSync(resolve(out,tag+"-alignment.png"),calibration);
 const pos=()=>x.page.evaluate(()=>{const g=document.querySelector("#panchang .gallery"),h=document.querySelector("header.taskbar"),r=e=>{const q=e.getBoundingClientRect();return[q.x,q.y,q.width,q.height]};return{scroll:[scrollX,scrollY],gallery:r(g),header:r(h),viewport:[innerWidth,innerHeight]};}),anchor=await pos();
 async function take(label){await x.page.evaluate(([xx,yy])=>window.scrollTo({left:xx,top:yy,behavior:"instant"}),anchor.scroll);assert.deepEqual(await pos(),anchor);const b=await x.gallery.screenshot({animations:"disabled",timeout:12000});assert.deepEqual(await pos(),anchor);const s=await state(x);writeFileSync(resolve(out,tag+"-"+label+".png"),b);return{b,s};}
 const a=await take("bounded");assert.equal(a.s.wash.style.overflow[0],"clip");
 const css=wash+'{inset:-28px;overflow:visible;background-image:var(--echo);filter:blur(35px) saturate(.75)}'+wash+'::before{content:none}';
 assert.equal(await addSyncStyle(x,tag,css),css);let b;
 try{b=await take("unbounded-control");assert.deepEqual(b.s.wash.style.inset,["-28px","-28px","-28px","-28px"]);assert.equal(b.s.wash.style.overflow[0],"visible");assert.equal(b.s.widths[0]-b.s.widths[1],28);}finally{await removeSyncStyle(x,tag);}
 const c=await take("restored");assert.deepEqual(c.s.widths,a.s.widths);for(const s of [b.s,c.s])assert.deepEqual(s.content,a.s.content);
 const raw={oldToNew:diff(a.b,b.b),restored:diff(a.b,c.b)};records.push({tag,anchor,a:a.s,b:b.s,c:c.s,raw,source:x.source});console.log("MATCHED_OPTICAL",tag,JSON.stringify(raw));assert.equal(raw.oldToNew.changed,0);assert.equal(raw.restored.changed,0);
 const source=await waitRenderer(x.page,x.profile);assert.deepEqual(source,x.source);
});}
async function roomProbe(host,id,tag){
 const browser=await step(tag,"room-browser-launch",launch,30000);let context;
 try{
 context=await step(tag,"room-context-open",()=>browser.newContext({viewport:{width:390,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block"}));
 const page=await step(tag,"room-page-open",()=>context.newPage()),errors=[];page.on("pageerror",e=>errors.push(e.message));await context.route("**/*",r=>localMediaRoute(host,r));
 await page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse("2027-08-01T12:00:00Z"));
 await step(tag,"room-route",()=>page.goto(id==="tools"?host.base+"tools/":host.base+"#"+id,{waitUntil:"domcontentloaded",timeout:15000}));
 const room=page.locator(id==="tools"?"main":"#"+id).first(),artSel={welcome:"#welcome .ghat-home-frame figure",darshan:"#darshan .temple-shot",find:"#find .feature-art",library:"#library .feature-art",reader:"#reader .reader-lamp-scene",tools:".dhc-chamber-art"}[id];const art=page.locator(artSel).first();
 await step(tag,"room-visible",()=>room.waitFor({state:"visible",timeout:15000}));await step(tag,"art-intersection",()=>art.scrollIntoViewIfNeeded({timeout:10000}));
 await step(tag,"room-exact-phase",()=>page.waitForFunction(({id,artSel})=>{const a=document.querySelector(artSel),i=a?.querySelector("img"),d=a?.dataset;if(!i?.complete||!i.naturalWidth)return false;if(id!=="tools"&&document.documentElement.dataset.roomActive!==id)return false;
 if(id==="welcome"){const n=document.querySelector("#welcome .hdc-moon-phase-note")?.dataset;return n?.moonInstant==="2027-08-01T12:00:00.000Z"&&n.bathers==="false"&&n.roamingBoats==="true"&&n.puja==="true"&&n.eveningAarti==="false"&&n.gathering==="false";}
 if(id==="tools")return d.chamberSky&&d.chamberMoving==="false"&&a.querySelector(".dhc-chamber-grade:not([hidden])");
 if(id==="reader")return d.readerLight&&d.readerRender&&a.querySelector(".hdc-reader-light-canvas:not([hidden])");
 if(id==="find")return d.findSky&&d.findRender&&a.querySelector(".hdc-find-hero-grade:not([hidden])");
 if(id==="library")return d.librarySky&&d.libraryRender&&a.querySelector(".hdc-library-hero-grade:not([hidden])");
 return id==="darshan";},{id,artSel},{timeout:30000}),35000);
 await step(tag,"room-fonts-all-visible-decode",()=>page.evaluate(async s=>{await document.fonts.ready;for(const i of document.querySelectorAll(s+" img"))if(i.getBoundingClientRect().width>0&&i.getBoundingClientRect().height>0)await i.decode();},id==="tools"?"main":"#"+id),30000);
 const measure=()=>room.evaluate(e=>{const r=e.getBoundingClientRect(),rel=n=>{const q=n.getBoundingClientRect();return [q.x-r.x,q.y-r.y,q.width,q.height]};
 const local=s=>{if(typeof s!=="string")return s;if(s.startsWith("blob:"))return "same-document-rendered-blob";if(s.startsWith(location.origin+"/")){const u=new URL(s);if(u.origin!==location.origin)throw Error("Wrong local URL");return "{own-origin}"+u.pathname+u.search+u.hash;}return s;};
 return {box:[r.width,r.height],links:[...e.querySelectorAll("a[href]")].map(a=>[local(a.getAttribute("href")),a.textContent.trim()]),heads:[...e.querySelectorAll("h1,h2")].map(n=>({text:n.textContent.trim(),rect:rel(n),font:getComputedStyle(n).font})),images:[...e.querySelectorAll("img")].map(i=>({src:local(i.getAttribute("src")),alt:i.getAttribute("alt"),rect:rel(i),natural:[i.naturalWidth,i.naturalHeight],complete:i.complete,fit:getComputedStyle(i).objectFit,position:getComputedStyle(i).objectPosition,borderRadius:getComputedStyle(i).borderRadius})),canvases:[...e.querySelectorAll("canvas")].map(c=>({class:c.className,rect:rel(c),backing:[c.width,c.height],hidden:c.hidden,visibility:getComputedStyle(c).visibility}))};});
 const phase=()=>art.evaluate(async a=>{const i=a.querySelector("img"),src=i.currentSrc||i.src,url=new URL(src),c=document.createElement("canvas");c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext("2d",{willReadFrequently:true}).drawImage(i,0,0);
 const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b))).map(n=>n.toString(16).padStart(2,"0")).join("");
 const decoded=await hash(c.getContext("2d").getImageData(0,0,c.width,c.height).data);let blob=null;if(url.protocol==="blob:"){if(url.origin!==location.origin)throw Error("Nonlocal blob");blob=await hash(await(await fetch(src)).arrayBuffer());}
 return{dataset:{...a.dataset},source:url.protocol==="blob:"?"same-origin-derived-blob":url.origin===location.origin?url.pathname+url.search+url.hash:src,native:[i.naturalWidth,i.naturalHeight],decoded,blob};});
 const state1=await step(tag,"room-geometry-a",measure);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const state2=await step(tag,"room-geometry-b",measure);assert.deepEqual(state1,state2,tag+" two stable frames");
 const sourceBefore=await step(tag,"room-source-before",phase),shot=await step(tag,"room-raw-screenshot",()=>room.screenshot({animations:"disabled",timeout:12000}),15000);writeFileSync(resolve(out,tag+".png"),shot);const state3=await measure(),sourceAfter=await phase();assert.deepEqual(state3,state2,tag+" actual post-capture geometry");assert.deepEqual(sourceAfter,sourceBefore,tag+" exact post-capture source/phase");assert.deepEqual(errors,[]);
 const ret={id,tag,geometry:state3,phase:sourceAfter,raster:digest(shot)};console.log("ROOM_READY",tag,JSON.stringify({box:state3.box,source:sourceAfter.source,phase:sourceAfter.dataset,raster:ret.raster}));return ret;
 }finally{try{if(context)await step(tag,"room-context-close",()=>context.close(),10000);}finally{await step(tag,"room-browser-close",()=>browser.close(),10000);}}
}
async function checked(tag,fn){try{await fn()}catch(e){failures.push({tag,error:String(e)});console.log("DIAGNOSTIC_FAIL",tag,String(e).slice(0,1000));}finally{writeFileSync(resolve(out,"residual-receipts.json"),JSON.stringify({records,failures,stageReceipts},null,2));}}
try{
 for(const [label,host] of [["live",baseHost],["overlay",overlayHost]])await checked("nojs-"+label,()=>noJS(host,"nojs-"+label));
 for(const [label,host] of [["live",baseHost],["overlay",overlayHost]])await checked("forced-"+label,()=>forced(host,"forced-"+label));
 for(const profile of [{name:"861-normal",width:861},{name:"861-synthetic-stock",width:861,synthetic:true,label:stock,lang:"en"},{name:"861-synthetic-hi",width:861,synthetic:true,label:hi,lang:"hi"},{name:"861-synthetic-ml",width:861,synthetic:true,label:ml,lang:"ml"},{name:"861-app-largest",width:861,appLargest:true}])await checked(profile.name,()=>optical(overlayHost,profile.name,profile));
 for(const id of ["welcome","darshan","find","library","reader","tools"])await checked("room-"+id,async()=>{const a=await roomProbe(baseHost,id,"live-room-"+id),b=await roomProbe(overlayHost,id,"overlay-room-"+id);records.push({tag:"room-"+id,a,b});assert.deepEqual(a.geometry,b.geometry,"All actual room geometry and exact relative source/link paths");assert.deepEqual(a.phase,b.phase,"Actual matched room source and phase");});
 assert.deepEqual([...baseHost.errors,...overlayHost.errors],[],"Every received file matched signed inventory except exact pinned overlay");
}finally{writeFileSync(resolve(out,"residual-receipts.json"),JSON.stringify({records,failures,stageReceipts},null,2));await Promise.all([baseHost,overlayHost].map(h=>new Promise(r=>h.server.close(r))));}
assert.deepEqual(failures,[]);assert.equal(records.length,15);assert(stageReceipts.every(r=>r.ok));
