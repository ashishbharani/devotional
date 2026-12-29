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
const out=resolve("work/panchang-decoration-causal"),prefix="/devotional/";
mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex");
function load(root,manifestFile,pin,commit,run,count){
 const bytes=readFileSync(manifestFile),manifest=JSON.parse(bytes);
 assert.equal(sha(bytes),pin);assert.equal(manifest.context.commit,commit);assert.equal(manifest.context.run,run);
 assert.equal(Object.keys(manifest.files).length,count);
 return {root:resolve(root),manifest};
}
const live=load(baseDir,baseManifest,"50fc0a1815ebf38a54b68719de51aca17bcc2341a11c79c4c03d95f6c4ebe660","274acb6b512ad096f2a2e7b79af7f927e211d2e8","52564902785",9102);
assert.equal(live.manifest.context.attempt,"1");assert.equal(live.manifest.dirs.length,7124);
const cssPath="stylesheets/hdc-home-room-cohesion.css",artSource="assets/living-light/9c861220c8d146bc.webp",gitBlob=b=>createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex");
const signedCSS=readFileSync(resolve(live.root,cssPath)),overlayCSS=readFileSync(overlayFile);
assert.equal(gitBlob(signedCSS),"aadcfb73d02c5145e8eba536ff6be4f3a9f5b1ed");assert.equal(gitBlob(overlayCSS),"70e8a8efaef0692516cc1097597884752ac84fb3");
assert.equal(signedCSS.length,11610);assert.equal(overlayCSS.length,12993);assert(overlayCSS.subarray(0,signedCSS.length).equals(signedCSS));assert.equal(overlayCSS.length-signedCSS.length,1383);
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
 const context=await step(tag,"context-open",()=>browser.newContext({viewport:{width:profile.width,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block",javaScriptEnabled:!profile.noJS}));holder.context=context;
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
  return {gallery:gr,widths:[g.scrollWidth,g.clientWidth],galleryStyle:style(g),wash:wash?{count:g.querySelectorAll(":scope > .scene-wash").length,aria:wash.getAttribute("aria-hidden"),inline:wash.getAttribute("style"),rect:rel(wash),style:style(wash),pseudo:style(wash,"::before")}:null,overflow,content,hits,viewport:[innerWidth,innerHeight],documentWidth:[document.documentElement.scrollWidth,document.documentElement.clientWidth],visibility:document.visibilityState};
 });
}
async function capture(x,tag,label){
 const s=await step(tag,label+"-state",()=>state(x));console.log("GEOMETRY",tag,label,JSON.stringify(s));
 const b=await step(tag,label+"-screenshot",()=>x.gallery.screenshot({animations:"disabled",timeout:12000}),15000);
 writeFileSync(resolve(out,tag+"-"+label+".png"),b);return {s,b};
}
async function styleArm(x,tag,label,css){
 const node=await step(tag,label+"-style",()=>x.page.addStyleTag({content:css}));
 try{if(x.overlay&&label==="bounded-replica")await step(tag,"bounded-art-reach",()=>positionForPaint(x.art,tag+"-bounded"),15000);return await capture(x,tag,label);}finally{await step(tag,label+"-restore-style",()=>node.evaluate(e=>e.remove()));}
}
const wash="#panchang .gallery.panorama.sky > .scene-wash";
const bounded=wash+"{inset:0;overflow:clip;background-image:none;filter:none}"+wash+'::before{content:"";position:absolute;inset:-28px;background-image:var(--echo);background-size:cover;background-position:65% 46%;filter:blur(35px) saturate(.75);pointer-events:none}';
async function geometryArm(host,tag,profile){
 const browser=await step(tag,"browser-launch",launch,30000);const holder={};try{
 const x=await open(browser,tag,host,profile,holder);x.overlay=host===overlayHost;
 const original=await capture(x,tag,"original");
 const hidden=await styleArm(x,tag,"wash-hidden",wash+"{display:none!important}");
 const back=await capture(x,tag,"restored");
 const inset=await styleArm(x,tag,"inset-zero",wash+"{inset:0!important}");
 const back2=await capture(x,tag,"restored-after-inset");
 const boundedResult=await styleArm(x,tag,"bounded-replica",bounded);
 const back3=await capture(x,tag,"final-restored");
 const finalSource=await step(tag,"source-recheck",()=>waitRenderer(x.page,profile),35000);
 const record={tag,profile,original:original.s,hidden:hidden.s,back:back.s,inset:inset.s,back2:back2.s,bounded:boundedResult.s,back3:back3.s,paint:{hidden:diff(original.b,hidden.b),restored:diff(original.b,back.b),inset:diff(original.b,inset.b),restored2:diff(original.b,back2.b),bounded:diff(original.b,boundedResult.b),restored3:diff(original.b,back3.b)},source:x.source,finalSource};
 records.push(record);writeFileSync(resolve(out,"causal-receipts.json"),JSON.stringify({records,failures},null,2));console.log("CAUSAL_RECEIPT",tag,JSON.stringify(record));
 assert.deepEqual(finalSource,x.source);assert.deepEqual(x.errors,[]);
 const sameContent=a=>assert.deepEqual(a.s.content,original.s.content,tag+" art, copy, exact labels/links/geometry unaffected");
 for(const a of [hidden,back,inset,back2,boundedResult,back3])sameContent(a);
 assert(original.s.wash&&original.s.wash.count===1&&original.s.wash.aria==="true");
 if(profile.width>860){
  assert.equal(original.s.widths[0]-original.s.widths[1],28);assert.deepEqual(original.s.wash.style.inset,["-28px","-28px","-28px","-28px"]);
  assert.equal(hidden.s.widths[0],hidden.s.widths[1]);assert.equal(inset.s.widths[0],inset.s.widths[1]);
  assert.equal(boundedResult.s.widths[0],boundedResult.s.widths[1]);assert.equal(boundedResult.s.wash.style.overflow[0],"clip");
  assert(record.paint.hidden.changed>0,"Decoration actually contributes paint; cannot remove");
  assert.equal(record.paint.bounded.changed,0,"Exact same-design optical parity is required");
 }else{assert.equal(original.s.wash.style.display,"none");assert.equal(original.s.widths[0],original.s.widths[1]);assert.deepEqual(original.s.widths,boundedResult.s.widths);assert.equal(record.paint.bounded.changed,0);}
 for(const a of [back,back2,back3])assert.deepEqual(a.s.widths,original.s.widths);
 for(const k of ["restored","restored2","restored3"])assert.equal(record.paint[k].changed,0,"Original raw raster restored");
 if(host===overlayHost){assert(boundedResult.s.hits.every(h=>h.valid),"Candidate art hitpoint integrity");assert.equal(boundedResult.s.documentWidth[0],boundedResult.s.documentWidth[1]);}
 }finally{
  if(holder.context)await step(tag,"context-close",()=>holder.context.close(),10000).catch(()=>{});
  await step(tag,"browser-close",()=>browser.close(),10000).catch(()=>{});
 }
}
async function noJSArm(host,tag){
 const browser=await step(tag,"browser-launch",launch,30000);const holder={};try{
 const x=await open(browser,tag,host,{width:390,noJS:true},holder);
 const s=await step(tag,"noJS-state",()=>state(x));console.log("NOJS_STATE",tag,JSON.stringify(s));
 let hitpoints=null;try{hitpoints=await step(tag,"noJS-nine-hitpoints",()=>positionForPaint(x.art,tag),12000)}catch(e){failures.push({tag,gate:"nine-hitpoints",error:String(e)});}
 const b=await step(tag,"noJS-art-screenshot",()=>x.art.screenshot({animations:"disabled",timeout:10000}),12000);writeFileSync(resolve(out,tag+"-art.png"),b);
 const g=await step(tag,"noJS-gallery-screenshot",()=>x.gallery.screenshot({animations:"disabled",timeout:10000}),12000);writeFileSync(resolve(out,tag+"-gallery.png"),g);
 const aria=await step(tag,"noJS-ARIA",()=>x.gallery.ariaSnapshot(),12000);
 const link=x.gallery.getByRole("link",{name:"Open today’s Panchang",exact:true});
 await step(tag,"noJS-native-link-focus",async()=>{await link.focus({timeout:5000});assert(await link.evaluate(e=>document.activeElement===e));},12000);
 const rec={tag,s,hitpoints,aria,source:x.source,artHash:digest(b),galleryHash:digest(g)};records.push(rec);
 console.log("NOJS_RECEIPT",tag,JSON.stringify(rec));assert.equal(s.wash,null);assert.equal(s.widths[0],s.widths[1]);assert.equal(s.content.imageFit.objectFit,"contain");assert.equal(aria.split(stock).length-1,1);assert.equal(aria.split(placeText).length-1,1);assert(x.source.decodedSHA256);assert.deepEqual(x.errors,[]);
 // Full candidate noJS overlap gate, not weakened; baseline remains comparison.
 if(host===overlayHost){const [ax,ay,aw,ah]=s.content.art,[cx,cy,cw,ch]=s.content.copy;assert.equal(Math.max(0,Math.min(ax+aw,cx+cw)-Math.max(ax,cx))*Math.max(0,Math.min(ay+ah,cy+ch)-Math.max(ay,cy)),0);assert(hitpoints&&hitpoints.hits.every(h=>h.valid));}
 }finally{
  if(holder.context)await step(tag,"context-close",()=>holder.context.close(),10000).catch(()=>{});
  await step(tag,"browser-close",()=>browser.close(),10000).catch(()=>{});
 }
}
async function checked(tag,fn){try{await fn()}catch(e){failures.push({tag,error:String(e)});console.log("DIAGNOSTIC_FAIL",tag,String(e));}finally{writeFileSync(resolve(out,"causal-receipts.json"),JSON.stringify({records,failures,stageReceipts},null,2));}}
try{
 // Put real noJS arms first and bound every operation independently.
 await checked("nojs-live",()=>noJSArm(baseHost,"nojs-live"));
 await checked("nojs-overlay",()=>noJSArm(overlayHost,"nojs-overlay"));
 const profiles=[{name:"861-normal",width:861},{name:"861-synthetic-stock",width:861,synthetic:true,label:stock,lang:"en"},{name:"861-synthetic-hi",width:861,synthetic:true,label:hi,lang:"hi"},{name:"861-synthetic-ml",width:861,synthetic:true,label:ml,lang:"ml"},{name:"861-app-largest",width:861,appLargest:true},{name:"860-control",width:860}];
 for(const profile of profiles)for(const [which,host] of [["live",baseHost],["overlay",overlayHost]])await checked(profile.name+"-"+which,()=>geometryArm(host,profile.name+"-"+which,profile));
 assert.deepEqual([...baseHost.errors,...overlayHost.errors],[],"Signed source file contract");
}finally{writeFileSync(resolve(out,"causal-receipts.json"),JSON.stringify({records,failures,stageReceipts},null,2));await Promise.all([baseHost,overlayHost].map(h=>new Promise(r=>h.server.close(r))));}
assert.equal(records.length,14);assert.deepEqual(failures,[]);assert(stageReceipts.every(r=>r.ok),"All operations closed without timeouts");
