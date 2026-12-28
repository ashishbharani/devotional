/* Focused no-build diagnosis of exact Panchang mobile eyebrow composition. */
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
const live=load(baseDir,baseManifest,"d4624d9e4bd13c3339e0c8c98d4ff7ee57b1b1f8381ed76e29afc2f936cd0ac0","5aaec611328b362cb772a6d5a43f6a6982d30e09","52332483476",9100);
const candidate=load(candidateDir,candidateManifest,"fd751a89a4731593c6d4554f92a9411f8e5f024c9f55ca9c34dc6571c1814dbe","2eb3c025d63d39ab3bf4f72df19aa5035702f50d","52369190616",9104);
const cssPath="stylesheets/hdc-home-room-cohesion.css",sourceCSS=readFileSync(resolve(candidate.root,cssPath));
assert.equal(sha(sourceCSS),"2a809047d8f5e22468fb8ecf8734e275edcca6b78f3e8c8b156231e43de2a084");
assert(sourceCSS.toString().includes("@media(max-width:860px){html[data-living-light-home] #panchang .gallery.panorama.sky .gal-copy{isolation:isolate}}"));
// Source-level prototype changes exactly ONE archived stylesheet before page load.
const draftCSS="/* Section headings receive navigation focus, not a button-shaped outline. */\nhtml:not([data-clear]) #main [data-room] h1[tabindex=\"-1\"]:focus{outline:none}\nhtml:not([data-clear]) #main [data-room] h1[tabindex=\"-1\"]:focus-visible{position:relative}\nhtml:not([data-clear]) #main [data-room] h1[tabindex=\"-1\"]:focus-visible::after{content:\"\";position:absolute;inset-inline-start:-.6rem;inset-block-start:.18em;width:3px;height:.7em;border-radius:2px;background:#e7cba4;pointer-events:none}\nhtml[data-light]:not([data-clear]) :is(#welcome,#reader,#find,#library,#panchang) h1[tabindex=\"-1\"]:focus-visible::after{background:#70573e}\n/* Short, continuous edge joins; no art filters, cropping or canvas change. */\nhtml[data-tone]:not([data-clear]) :is(#welcome .ghat-home-frame,#reader .reader-threshold){--room-seam:#122641;--room-ink:#eef4fb;--room-muted:#d5e6fd;background:var(--room-seam)}\nhtml[data-tone][data-light]:not([data-clear]) :is(#welcome .ghat-home-frame,#reader .reader-threshold){--room-seam:#b4c3d4;--room-ink:#132b47;--room-muted:#28465f;background:var(--room-seam)}\nhtml[data-tone][data-light]:not([data-clear]) #welcome .ghat-home-copy{background:none}\nhtml[data-tone]:not([data-clear]) :is(#welcome .ghat-home-copy,#reader .reader-threshold-copy){background:none;color:var(--room-ink)}\nhtml[data-tone]:not([data-clear]) :is(#welcome .ghat-home-copy,#reader .reader-threshold-copy) :is(h1,p){color:var(--room-ink)}\nhtml[data-tone]:not([data-clear]) :is(#welcome .ghat-home-copy,#reader .reader-threshold-copy) p:not(.eyebrow){color:var(--room-muted)}\nhtml[data-tone][data-light]:not([data-clear]) :is(#welcome .ghat-home-copy,#reader .reader-threshold-copy) .eyebrow{color:#594633}\nhtml[data-tone]:not([data-clear]) #welcome figure{position:relative}\nhtml[data-tone]:not([data-clear]) #welcome figure::after,html[data-tone]:not([data-clear]) #reader .reader-lamp-scene::before{content:\"\";position:absolute;inset:0;z-index:4;pointer-events:none;background:linear-gradient(0deg,var(--room-seam),transparent 16%)}\n@media(min-width:900px){\n html[data-tone]:not([data-clear]) #welcome .ghat-home-frame figure::after{background:linear-gradient(270deg,var(--room-seam),transparent 17%),linear-gradient(0deg,var(--room-seam),transparent 6% 94%,var(--room-seam))}\n html[data-tone]:not([data-clear]) #reader .reader-threshold .reader-lamp-scene::before{background:linear-gradient(90deg,var(--room-seam),transparent 14%)}\n}\n@media(min-width:861px){\n html[data-tone]:not([data-clear]) .gallery.panorama::after{background:linear-gradient(90deg,var(--scene) 0 35%,rgba(var(--scene-rgb),.98) 39%,rgba(var(--scene-rgb),.86) 43%,rgba(var(--scene-rgb),.36) 49%,rgba(var(--scene-rgb),.09) 54%,transparent 58%)}\n}\n@media(max-width:860px){\n html[data-tone]:not([data-clear]) .gallery.panorama{--overlap:clamp(2rem,11vw,4rem)}\n html[data-tone]:not([data-clear]) .gallery.panorama .feature-art.panorama-picture::after{background:linear-gradient(180deg,transparent 66%,rgba(var(--scene-rgb),.18) 75%,rgba(var(--scene-rgb),.72) 90%,var(--scene) 100%)}\n html[data-tone]:not([data-clear]) .gallery.panorama.sky .gal-copy{margin-top:calc(-1 * var(--overlap))}\n}\n@media(forced-colors:active){html:not([data-clear]) #main [data-room] h1[tabindex=\"-1\"]:focus{outline:2px solid Highlight}}\n\n/* Darshan is a top-level room DIV, not a section. Match existing section\n   anchor clearance, with room for the enlarged taskbar, so native deep\n   links open at the same top position as Enter Darshan. No artwork changes. */\n#darshan{scroll-margin-top:16rem}\n\n/* Preserve the same six destinations and materials; wrap at the actual fit boundary. */\n@media all {\n  html[data-living-light-home][data-comfort=largest] .taskbar .nav-inner{\n    display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.35rem .55rem;\n    min-height:0;padding:.4rem 0;align-items:center;\n  }\n  html[data-living-light-home][data-comfort=largest] .taskbar .brand{\n    grid-column:1;grid-row:1;min-width:0;max-width:100%;min-height:44px;white-space:normal;\n  }\n  html[data-living-light-home][data-comfort=largest] .taskbar .ll-home-utilities{\n    grid-column:2;grid-row:1;min-width:0;max-width:100%;justify-self:end;flex-wrap:wrap;margin:0;gap:.3rem;\n  }\n  html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs,\n  html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs:has([aria-current]){\n    grid-column:1/-1;grid-row:2;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));width:100%;min-width:0;gap:.3rem;\n  }\n  html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs a{min-width:0;min-height:44px;white-space:nowrap;padding:.35rem .3rem}\n  html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs .track{display:none}\n}\n@media(max-width:1199px){\n  html[data-living-light-home] .taskbar .nav-inner{\n    display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.35rem .55rem;\n    min-height:0;padding:.4rem 0;align-items:center;\n  }\n  html[data-living-light-home] .taskbar .brand{\n    grid-column:1;grid-row:1;min-width:0;max-width:100%;min-height:44px;white-space:normal;\n  }\n  html[data-living-light-home] .taskbar .ll-home-utilities{\n    grid-column:2;grid-row:1;min-width:0;max-width:100%;justify-self:end;flex-wrap:wrap;margin:0;gap:.3rem;\n  }\n  html[data-living-light-home] header.taskbar nav.tabs,\n  html[data-living-light-home] header.taskbar nav.tabs:has([aria-current]){\n    grid-column:1/-1;grid-row:2;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));width:100%;min-width:0;gap:.3rem;\n  }\n  html[data-living-light-home] header.taskbar nav.tabs a{min-width:0;min-height:44px;white-space:nowrap;padding:.35rem .3rem}\n  html[data-living-light-home] header.taskbar nav.tabs .track{display:none}\n}\n@media(max-width:820px){\n html[data-living-light-home] header.taskbar nav.tabs,\n html[data-living-light-home] header.taskbar nav.tabs:has([aria-current]),\n html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs,\n html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs:has([aria-current]){grid-template-columns:repeat(3,minmax(0,1fr))}\n html[data-living-light-home] header.taskbar nav.tabs a{font-size:.83rem;gap:.2rem}\n}\n@media(min-width:821px) and (max-width:1199px){\n html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs,\n html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs:has([aria-current]){grid-template-columns:repeat(3,minmax(0,1fr))}\n}\n@media(max-width:380px){html[data-living-light-home] .atlas-room-grid{grid-template-columns:minmax(0,1fr)}}\n@media(max-width:620px){html[data-living-light-home][data-comfort=largest] .atlas-room-grid{grid-template-columns:minmax(0,1fr)}}\n@media(min-width:1200px){html[data-living-light-home] .taskbar .nav-inner{flex-wrap:wrap}}\n\n/* Darshan-only compositor recovery: the optional projected backdrop can suppress\n   the decoded shrine and its backing surface. Preserve the original plate, ornate\n   frame, responsive geometry and ritual effects; leave every other room intact. */\nhtml[data-living-light-home] #darshan > .atlas-room-shell{visibility:hidden!important}\n\n/* Keep the original mobile observatory label and place/date text in the text\n   panel's normal flow below the artwork. No sibling overlap or duplicate\n   caption; desktop and contrast/no-JS fallbacks keep existing layout. */\n@media(max-width:860px) and (forced-colors:none){\n html[data-living-light-home][data-tone]:not([data-clear]) #panchang .gallery.panorama.sky .gal-copy{margin-top:0}\n}\n",gitBlob=b=>createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex");
assert.equal(gitBlob(Buffer.from(draftCSS)),"8c45acf9b5909783f84c6ca55f26daa6dabf5429");
const prototype=Buffer.from(draftCSS);
const artSource="assets/living-light/9c861220c8d146bc.webp";assert.deepEqual(candidate.manifest.files[artSource],live.manifest.files[artSource],"Exact original approved artwork source bytes");console.log("SOURCE_ART",JSON.stringify(candidate.manifest.files[artSource]));
console.log("EXACT normal-flow source prototype",JSON.stringify({key:cssPath,bytes:prototype.length,sha256:sha(prototype),htmlUnchanged:candidate.manifest.files["index.html"]}));
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"},media=/\.(?:mp3|wav|mp4|ogg|webm|vtt|m4a)(?:$|\?)/i;
async function host(site,normalFlow=false){
 const errors=[],served=new Set(),server=createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||media.test(u.pathname))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice(prefix.length)),key=!p||p.endsWith("/")?p+"index.html":p,f=resolve(site.root,key);
  if(!f.startsWith(site.root+sep))return res.writeHead(404).end();
  const expected=site.manifest.files[key];if(!expected)return res.writeHead(404).end();
  try{const bytes=readFileSync(f);assert.equal(bytes.length,expected.size,key);assert.equal(sha(bytes),expected.sha256,key);served.add(key);res.writeHead(200,{"Content-Type":types[extname(key)]||"application/octet-stream"});res.end(normalFlow&&key===cssPath?prototype:bytes);}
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

const [baselineHost,oldCandidate,prototypeHost]=await Promise.all([host(live),host(candidate),host(candidate,true)]),browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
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
  if(!staticMode){
   if(url.protocol!=="blob:"||url.origin!==location.origin)throw Error("Only same-document clean artwork blob permitted");
   // Never read the production display canvas: detached read-only CPU
   // context from first creation avoids the proven Canvas2D observer effect.
   const c=document.createElement("canvas");c.width=i.naturalWidth;c.height=i.naturalHeight;
   const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(i,0,0);
   decodedSHA256=await hash(ctx.getImageData(0,0,c.width,c.height).data);
   try{const response=await fetch(src);if(!response.ok)throw Error("Local blob unavailable");blobSHA256=await hash(await response.arrayBuffer());}
   catch(e){blobFetchError=String(e.message||e);}
   if(i.currentSrc!==src)throw Error("Clean artwork source changed during detached proof");
  }
  return {kind:staticMode?"signed-original":"same-origin-clean-blob",native:[i.naturalWidth,i.naturalHeight],phase:b.phase,phaseText:b.phaseText,moon:b.moon,grade:b.grade,blobSHA256,decodedSHA256,blobFetchError};
 },{staticMode,expectedInstant});
}

async function open(host,{width=390,text=100,label=stock,noJS=false,clear=false,forced=false,dark=false,lang="en"}={}){
 const context=await browser.newContext({viewport:{width,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block",javaScriptEnabled:!noJS,forcedColors:forced?"active":"none"});
 const page=await context.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",r=>r.request().url().startsWith(host.base)&&!media.test(r.request().url())&&r.request().resourceType()!=="media"?r.continue():r.abort());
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
 return {frame:frameState,image:{kind:new URL(image.currentSrc||image.src).protocol==="blob:"?"same-origin-clean-blob":"signed-original",natural:[image.naturalWidth,image.naturalHeight]},visibility:document.visibilityState,focus:document.hasFocus(),rootFont:getComputedStyle(document.documentElement).fontSize,dTone:document.documentElement.hasAttribute("data-tone"),clear:document.documentElement.hasAttribute("data-clear"),forced:matchMedia("(forced-colors:active)").matches,art:rect(art),artInGallery:rel(art,gallery),copy:rect(copy),copyInGallery:rel(copy,gallery),marginTop:parseFloat(cs.marginTop),gallery:rect(gallery),source:style(original),place:style(mark),otherContents:[...copy.children].filter(e=>e!==original&&e!==mark).map(e=>({tag:e.tagName,cls:e.className,rect:rel(e,copy),text:e.textContent.trim(),font:getComputedStyle(e).font,color:getComputedStyle(e).color})),mirrorCount:document.querySelectorAll(".hdc-panchang-art-caption").length,seasonLayers:document.querySelectorAll(".hdc-season-layer").length};
 },{caption:captionSelector,place:placeSelector});}
async function snap(x,tag,gallery=false){
 let b;
 if(gallery)b=await x.gallery.screenshot({animations:"disabled"});
 else{await x.art.scrollIntoViewIfNeeded();const clip=await clipSpec(x);b=await x.page.screenshot({clip,animations:"disabled"});const p=png(b);assert.deepEqual([p.w,p.h],[clip.width,clip.height],tag+" explicit integer raster clip");}
 writeFileSync(resolve(out,tag+".png"),b);return b;
}
// Test-only witness, no production code; exact CSS source and renderer receipts remain mandatory.
// Explicit integer page clip for all art screenshots and witness (DPR must be 1).
async function clipSpec(x){
 return x.page.evaluate(sel=>{
  const a=document.querySelector(sel),r=a.getBoundingClientRect(),sx=scrollX,sy=scrollY;
  if(devicePixelRatio!==1)throw Error("Coverage fixture only supports DPR=1");
  return {x:Math.floor(r.left+sx),y:Math.floor(r.top+sy),width:Math.ceil(r.right+sx)-Math.floor(r.left+sx),height:Math.ceil(r.bottom+sy)-Math.floor(r.top+sy)};
 },selector);
}
async function coverageWitness(x,tag){
 const details=()=>x.page.evaluate(sel=>{
  const a=document.querySelector(sel),chain=[];
  for(let e=a;e;e=e.parentElement){
   const c=getComputedStyle(e),r=e.getBoundingClientRect();
   const radius=[c.borderTopLeftRadius,c.borderTopRightRadius,c.borderBottomRightRadius,c.borderBottomLeftRadius];
   chain.push({tag:e.tagName,cls:e.className,box:[r.left+scrollX,r.top+scrollY,r.width,r.height],radius,border:[c.borderTopWidth,c.borderRightWidth,c.borderBottomWidth,c.borderLeftWidth],padding:[c.paddingTop,c.paddingRight,c.paddingBottom,c.paddingLeft],overflow:[c.overflowX,c.overflowY],transform:c.transform,clipPath:c.clipPath,mask:c.maskImage,opacity:c.opacity,backgroundClip:c.backgroundClip});
  }return chain;
 },selector);
 await x.art.scrollIntoViewIfNeeded();const before=await details(),clip=await clipSpec(x);
 // All ancestor boxes and clips retained; no changes to border widths,
 // padding, transforms, radius, overflow, flow, or original asset bytes.
 // The flat witness changes only paint, with all unrelated descendants hidden.
 await x.page.evaluate(sel=>{let e=document.querySelector(sel);for(;e;e=e.parentElement)e.setAttribute("data-hdc-coverage-chain","");document.querySelector(sel).setAttribute("data-hdc-coverage-art","");},selector);
 const style=await x.page.addStyleTag({content:`
 *{visibility:hidden!important}
 *::before,*::after{visibility:hidden!important}
 [data-hdc-coverage-chain]{visibility:visible!important;background:black!important;background-clip:border-box!important;border-color:transparent!important;box-shadow:none!important;text-shadow:none!important;color:transparent!important}
 [data-hdc-coverage-art]{background:white!important;background-clip:border-box!important}
 `});
 let b;
 try{
  const during=await details();assert.deepEqual(during.map(x=>({...x,backgroundClip:null})),before.map(x=>({...x,backgroundClip:null})),tag+" identical coverage box, radius and clipping geometry");
  assert.deepEqual(await clipSpec(x),clip);
  b=await x.page.screenshot({clip,animations:"disabled"});writeFileSync(resolve(out,tag+"-coverage.png"),b);
 }finally{await style.evaluate(e=>e.remove());await x.page.evaluate(()=>{document.querySelectorAll("[data-hdc-coverage-chain]").forEach(e=>e.removeAttribute("data-hdc-coverage-chain"));document.querySelectorAll("[data-hdc-coverage-art]").forEach(e=>e.removeAttribute("data-hdc-coverage-art"));});}
 assert.deepEqual(await details(),before,tag+" original geometry/styles restored");
 const p=png(b);assert.deepEqual([p.w,p.h],[clip.width,clip.height]);assert.equal(p.channels,3,"opaque RGB coverage fixture");
 let partial=0,black=0,white=0;
 for(let i=0;i<p.data.length;i+=3){assert.equal(p.data[i],p.data[i+1],"neutral coverage");assert.equal(p.data[i],p.data[i+2]);let v=p.data[i];if(v===0)black++;else if(v===255)white++;else partial++;}
 assert(white>0&&partial>0&&black>0,tag+" actual flat witness contains interior and genuine antialiased perimeter");
 return{pixels:p,clip,chain:before,partial,black,white};
}
// CSS normalized rounded border box; overflow-clipping uses inner border
// edge and reduced radii. Unsupported units/complex transforms reject.
// Only partial ellipse crossing in an actual clipping ancestor qualifies.
function geometricRects(chain){
 const px=(s,axis)=>{if(/^\d+(?:\.\d+)?px$/.test(s))return parseFloat(s);if(/^\d+(?:\.\d+)?%$/.test(s))return parseFloat(s)*axis/100;throw Error("Unsupported exact CSS radius "+s);};
 const out=[];
 for(const [i,e] of chain.entries()){
  const clips=i===0||e.overflow.every(v=>v==="hidden"||v==="clip"||v==="auto"||v==="scroll");
  if(!clips)continue;
  assert.equal(e.transform,"none","No transformed clip geometry");assert.equal(e.clipPath,"none");assert.equal(e.mask,"none");assert.equal(e.opacity,"1");
  let [x,y,w,h]=e.box;
  const R=e.radius.map(s=>{const q=s.split(/ +/);return [px(q[0],w),px(q[1]||q[0],h)];});
  const denom=[w/(R[0][0]+R[1][0]),w/(R[3][0]+R[2][0]),h/(R[0][1]+R[3][1]),h/(R[1][1]+R[2][1])];
  const scale=Math.min(1,...denom);for(const r of R){r[0]*=scale;r[1]*=scale;}
  if(i!==0){const [t,r,b,l]=e.border.map(parseFloat);x+=l;y+=t;w-=l+r;h-=t+b;const sides=[[l,t],[r,t],[r,b],[l,b]];for(let k=0;k<4;k++)for(let j=0;j<2;j++)R[k][j]=Math.max(0,R[k][j]-sides[k][j]);}
  out.push({x,y,w,h,R,tag:e.tag,cls:e.cls});
 }return out;
}
function ellipsePartial(g,x,y){
 // Pixel square intersects actual corner ellipse and is not entirely
 // inside or outside its radius. Test exact min/max distance on the
 // intersection of pixel with the corresponding corner rectangle.
 const {X,Y}= {X:x+1,Y:y+1};
 for(const [i,r] of g.R.entries()){
  const [rx,ry]=r;if(!rx||!ry)continue;
  const left=i===0||i===3,top=i===0||i===1;
  const cx=g.x+(left?rx:g.w-rx),cy=g.y+(top?ry:g.h-ry);
  const l=Math.max(x,left?g.x:cx),t=Math.max(y,top?g.y:cy),rr=Math.min(X,left?cx:g.x+g.w),bb=Math.min(Y,top?cy:g.y+g.h);
  if(l>=rr||t>=bb)continue;
  const nearest=(a,b,c)=>c<a?a-c:c>b?c-b:0,far=(a,b,c)=>Math.max(Math.abs(a-c),Math.abs(b-c));
  const mn=(nearest(l,rr,cx)/rx)**2+(nearest(t,bb,cy)/ry)**2,mx=(far(l,rr,cx)/rx)**2+(far(t,bb,cy)/ry)**2;
  if(mn<1&&mx>1)return {clip:g.cls,corner:i,min:mn,max:mx};
 }return null;
}
function verifyCornerOnly(aBytes,bBytes,A,B,tag){
 const a=png(aBytes),b=png(bBytes);
 assert.deepEqual([a.w,a.h,a.channels],[b.w,b.h,b.channels]);
 assert.deepEqual([a.w,a.h,a.channels],[A.pixels.w,A.pixels.h,A.pixels.channels]);assert.deepEqual(A.clip,B.clip);
 assert(A.pixels.data.equals(B.pixels.data),tag+" independently rendered coverage maps exactly equal");
 const gA=geometricRects(A.chain),gB=geometricRects(B.chain);
 // Gallery height intentionally changes; require geometric witness separately
 // in both clipping chains rather than incorrectly equating whole gallery.
 const changed=[];for(let y=0;y<a.h;y++)for(let x=0;x<a.w;x++){
  const k=(y*a.w+x)*a.channels;const d=[0,1,2].map(i=>b.data[k+i]-a.data[k+i]);if(d.every(v=>v===0))continue;
  const coverage=A.pixels.data[k],ax=A.clip.x+x,ay=A.clip.y+y;
  const ga=gA.map(g=>ellipsePartial(g,ax,ay)).find(Boolean),gb=gB.map(g=>ellipsePartial(g,ax,ay)).find(Boolean);
  assert(coverage>0&&coverage<255&&ga&&gb&&d.filter(v=>v!==0).length===1&&d.every(v=>Math.abs(v)<=1),tag+" non-permitted raster change "+JSON.stringify({x,y,coverage,d,ga,gb}));
  changed.push({x,y,coverage,d,ga,gb,old:[...a.data.subarray(k,k+3)],new:[...b.data.subarray(k,k+3)]});
 }console.log("EXACT_INTERIOR_AND_COVERAGE",JSON.stringify({tag,changed,outside:0,maskSHA256:sha(A.pixels.data),partial:A.partial}));return changed;
}
function proveHistoricalFour(A,B){
 // Previous exact no-frame screenshot clip measured 304x204 at DPR1.
 // This check may fail if the coordinate mapping has changed. Do not
 // remap/ignore pixels or claim cause if the measured witness disagrees.
 assert.deepEqual([A.pixels.w,A.pixels.h],[304,204]);assert.deepEqual(A.clip,B.clip);
 const gA=geometricRects(A.chain),gB=geometricRects(B.chain),results=[];
 for(const [x,y] of [[302,0],[6,1],[300,1],[2,5]]){
  const k=(y*A.pixels.w+x)*3,v=A.pixels.data[k],ax=A.clip.x+x,ay=A.clip.y+y;
  const a=gA.map(g=>ellipsePartial(g,ax,ay)).find(Boolean),b=gB.map(g=>ellipsePartial(g,ax,ay)).find(Boolean);
  assert(v>0&&v<255&&v===B.pixels.data[k]&&a&&b,"Historical edge coordinate not proven "+JSON.stringify({x,y,v,a,b}));
  results.push({x,y,v,a,b});
 }console.log("HISTORICAL_FOUR_PARTIAL",JSON.stringify(results));
}

async function hide(x,tag,selectors,captureGallery=false){
 const style=await x.page.addStyleTag({content:selectors.join(",")+"{opacity:0!important}"});
 let b=await snap(x,tag,captureGallery);await style.evaluate(e=>e.remove());return b;
}
async function hideFrame(x,tag,labels=false){
 // The relief/rail ornament is an absolute pointer-inert layer, distinct
 // from the immutable approved image and sky renderer.
 const frame="#panchang .gallery .relief-stage.j-joinery";
 const css=frame+"{visibility:hidden!important}"+(labels?captionSelector+","+placeSelector+"{opacity:0!important}":"");
 const style=await x.page.addStyleTag({content:css});
 const hidden=await x.page.evaluate(f=>{const x=document.querySelector(f);return [getComputedStyle(x).visibility,...[...x.querySelectorAll(".j-rail")].map(y=>getComputedStyle(y).visibility)];},frame);
 assert(hidden.every(v=>v==="hidden"),tag+" actual decorative frame hidden only for measurement");
 const b=await snap(x,tag);await style.evaluate(e=>e.remove());return b;
}
function proveFrameAttribution(oldFramed,newFramed,oldArt,newArt,tag,rounding=[],A=null,B=null){
 const a=png(oldFramed),b=png(newFramed),c=png(oldArt),d=png(newArt);
 assert.deepEqual([a.w,a.h,a.channels],[b.w,b.h,b.channels]);assert.deepEqual([c.w,c.h,c.channels],[d.w,d.h,d.channels]);assert.deepEqual([a.w,a.h,a.channels],[c.w,c.h,c.channels]);
 let changed=0,outside=0,oldPaint=0,newPaint=0,max=0;const edge=new Map(rounding.map(p=>[p.y*a.w+p.x,p]));const edgePaint=[];
 for(let i=0;i<a.w*a.h;i++){
  const k=i*a.channels;let ab=0,ac=0,bd=0;
  for(let j=0;j<a.channels;j++){ab=Math.max(ab,Math.abs(a.data[k+j]-b.data[k+j]));ac=Math.max(ac,Math.abs(a.data[k+j]-c.data[k+j]));bd=Math.max(bd,Math.abs(b.data[k+j]-d.data[k+j]));}
  if(ac)oldPaint++;if(bd)newPaint++;if(ab){changed++;max=Math.max(max,ab);if(!ac&&!bd){
    const proof=edge.get(i),delta=[0,1,2].map(j=>b.data[k+j]-a.data[k+j]);
    if(proof&&delta.filter(v=>v!==0).length===1&&delta.every(v=>Math.abs(v)<=1)&&A&&B)edgePaint.push({x:proof.x,y:proof.y,delta});
    else outside++;
   }}
 }
 const result={changed,outside,oldPaint,newPaint,max,edgePaint};console.log("FRAME_ATTRIBUTION",JSON.stringify({tag,...result}));
 assert.equal(outside,0,tag+" only actual decorative frame projection may differ");assert(oldPaint>0&&newPaint>0,tag+" actual existing decorative frame paint");return result;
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
function bounds(s){const nums=[...(s.shadow+" "+s.textShadow).matchAll(/(-?\d+(?:\.\d+)?)px/g)].map(x=>Math.abs(Number(x[1]))),pad=Math.max(0,...nums),r=s.inGallery;return [[r[0]-pad,r[1]-pad,r[0]+r[2]+pad,r[1]+r[3]+pad]]}
async function labelPaint(x,tag,visible,st){
 for(const [label,sel,info] of [["caption",captionSelector,st.source],["place",placeSelector,st.place]]){
  const hidden=await hide(x,tag+"-"+label+"-hidden",[sel],true),measurement=diff(visible,hidden,bounds(info));
  console.log("LABEL_PAINT",JSON.stringify({tag,label,measurement,rect:info.inGallery}));
  assert(measurement.changed>0&&measurement.outside===0,tag+" actual "+label+" painted only in measured label bounds");
  const replay=await snap(x,tag+"-"+label+"-restored",true);assert.equal(diff(visible,replay).changed,0,tag+" exact "+label+" restored");
 }
}
async function accessibility(x,label){
 const st=await state(x);assert.equal(st.mirrorCount,0,"Single semantic caption, no duplicate");
 for(const [s,text] of [[st.source,label],[st.place,placeText]]){assert.equal(s.text,text);assert.equal(s.ariaHidden,null);assert.equal(s.opacity,"1");assert.equal(s.visibility,"visible");assert(s.display!=="none");assert(s.scroll[0]<=s.scroll[1]+1,"Label not horizontally clipped");}
 const aria=await x.gallery.ariaSnapshot();assert.equal(aria.split(label).length-1,1,"Exactly one accessible caption");assert.equal(aria.split(placeText).length-1,1,"Exactly one accessible place/date label");assert(aria.includes("Your local Panchang"),"Original heading preserved");
 const action=x.gallery.getByRole("link",{name:"Open today’s Panchang",exact:true});await action.focus();assert(await action.evaluate(e=>document.activeElement===e),"Original link focus reachable");
 return st;
}
async function profileTest(profile){
 const tag=profile.name,old=await open(oldCandidate,profile);let before,oldArt,oldGallery,underlying,oldNoFrame,oldCoverage;
 try{
  await old.page.bringToFront();before=await state(old);oldArt=await snap(old,tag+"-old-art");oldGallery=await snap(old,tag+"-old-gallery",true);
  if(profile.width<=860&&!profile.noJS&&!profile.clear&&!profile.forced&&before.dTone){
   underlying=await hide(old,tag+"-old-art-with-both-labels-hidden",[captionSelector,placeSelector]);
   oldNoFrame=await hideFrame(old,tag+"-old-art-no-labels-no-frame",true);
   oldCoverage=await coverageWitness(old,tag+"-old");
  }
  assert.deepEqual(old.errors,[]);
 }finally{await old.context.close();}
 const draft=await open(prototypeHost,profile);try{
  await draft.page.bringToFront();const after=await state(draft),art=await snap(draft,tag+"-new-art"),gallery=await snap(draft,tag+"-new-gallery",true);
  const flow=profile.width<=860&&!profile.noJS&&!profile.clear&&!profile.forced&&after.dTone;
  console.log("PROFILE_GEOMETRY",JSON.stringify({tag,flow,before,after}));
  assert.deepEqual(after.image,before.image,tag+" exact artwork source class and native dimensions");
  const sourceA=old.renderer,sourceB=draft.renderer;
  // Both sources are cryptographically bound in signed archives; compare
  // clean renderer bytes, detached decoded pixels, exact known phase and
  // visible canvas state rather than incomparable per-document blob URLs.
  assert.deepEqual(sourceA,sourceB,tag+" exact clean artwork/phase renderer receipt");
  assert.deepEqual(after.artInGallery,before.artInGallery,tag+" exact original artwork geometry");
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
   const newNoFrame=await hideFrame(draft,tag+"-new-art-no-frame"),artDelta=diff(oldNoFrame,newNoFrame);
   console.log("ART_DIFF_NO_FRAME",JSON.stringify({tag,measurement:artDelta,shift,galleryGrowth}));
   const newCoverage=await coverageWitness(draft,tag+"-new");
   if(tag==="w320-normal")proveHistoricalFour(oldCoverage,newCoverage);
   const rounding=verifyCornerOnly(oldNoFrame,newNoFrame,oldCoverage,newCoverage,tag);
   proveFrameAttribution(underlying,art,oldNoFrame,newNoFrame,tag,rounding,oldCoverage,newCoverage);
   const frameRestored=await snap(draft,tag+"-frame-restored");assert.equal(diff(art,frameRestored).changed,0,tag+" exact existing ornamental frame restored");
   await labelPaint(draft,tag,gallery,after);
  }else{
   assert.equal(after.marginTop,before.marginTop,tag+" fallback original margin");
   assertNear(shift,0,tag+" fallback no layout change");assertNear(galleryGrowth,0,tag+" fallback no gallery growth");
   assert.equal(diff(oldArt,art).changed,0,tag+" exact fallback artwork");assert.equal(diff(oldGallery,gallery).changed,0,tag+" exact fallback gallery");
  }
  const access=await accessibility(draft,profile.label||stock);assert.deepEqual(draft.errors,[]);
  const rec={tag,profile,flow,shift,galleryGrowth,before,after,access,artHash:digest(art),galleryHash:digest(gallery)};receipts.push(rec);console.log("PROFILE",JSON.stringify(rec));
 }finally{await draft.context.close();}
}
let reference=null;
async function phase(x,tag,other=null){
 const stable=await waitRenderer(x.page,x.profile);assert.deepEqual(stable,x.renderer,tag+" same settled source and phase throughout lifecycle");
 const st=await state(x),art=await snap(x,"phase-"+tag+"-art"),gallery=await snap(x,"phase-"+tag+"-gallery",true);
 assert.equal(st.marginTop,0);assert(st.source.rect[1]>=st.art[1]+st.art[3]-.1);assert(st.place.rect[1]>=st.source.rect[1]+st.source.rect[3]-.1);
 assert.equal(st.source.opacity,"1");assert.equal(st.place.opacity,"1");assert.equal(st.mirrorCount,0);
 const [r]=receipts.filter(x=>x.tag==="w390-normal");assert(r,"Actual w390 approved flow profile receipt required");
 assert.equal(digest(art),r.artHash,tag+" exact new approved clean art");assert.equal(digest(gallery),r.galleryHash,tag+" exact measured normal-flow gallery");
 await labelPaint(x,"phase-"+tag,gallery,st);
 const rec={tag,state:st,other:other?await state(other):null,artHash:digest(art),galleryHash:digest(gallery)};receipts.push(rec);console.log("PHASE",JSON.stringify(rec));
}
try{
 for(const width of [320,390,430,860,861]){
  await profileTest({name:"w"+width+"-normal",width,text:100,label:stock});
  await profileTest({name:"w"+width+"-150stock",width,text:150,label:stock});
  await profileTest({name:"w"+width+"-150hi",width,text:150,label:hi,lang:"hi"});
  await profileTest({name:"w"+width+"-150ml",width,text:150,label:ml,lang:"ml"});
 }
 await profileTest({name:"w390-dark",width:390,text:100,label:stock,dark:true});
 await profileTest({name:"w390-nojs",width:390,text:100,label:stock,noJS:true});
 await profileTest({name:"w390-clear",width:390,text:100,label:stock,clear:true});
 await profileTest({name:"w390-forced",width:390,text:100,label:stock,forced:true});
 const x=await open(prototypeHost);let comp=null;try{
  await x.page.bringToFront();await phase(x,"solo");
  comp=await open(baselineHost);await phase(x,"competitor-open",comp);
  await x.page.bringToFront();await phase(x,"subject-front",comp);
  await comp.page.bringToFront();await phase(x,"competitor-front",comp);
  await x.page.bringToFront();await phase(x,"subject-return",comp);
  await comp.context.close();comp=null;await phase(x,"sole-again");
 }finally{if(comp)await comp.context.close();await x.context.close();}
 const [cold,coldComp]=await Promise.all([open(prototypeHost),open(baselineHost)]);
 try{await phase(cold,"cold-concurrent",coldComp);await cold.page.bringToFront();await phase(cold,"cold-returned",coldComp);}finally{await Promise.all([cold.context.close(),coldComp.context.close()]);}
 assert.deepEqual([...baselineHost.errors,...oldCandidate.errors,...prototypeHost.errors],[],"All served unmodified source bytes exact against signed artifacts");assert.equal(receipts.length,32);
 writeFileSync(resolve(out,"normal-flow-caption-receipt.json"),JSON.stringify(receipts,null,2));
}finally{await browser.close();await Promise.all([baselineHost,oldCandidate,prototypeHost].map(h=>new Promise(r=>h.server.close(r))));}
