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
const out=resolve("work/panchang-structural-caption-diagnostic"),prefix="/devotional/";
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
// Exact source-level experiment: only two fixture response bytes differ.
const oldIndex=readFileSync(resolve(candidate.root,"index.html"),"utf8");
assert.equal(sha(Buffer.from(oldIndex)),candidate.manifest.files["index.html"].sha256);
const oldFigure="<figure class=\"feature-art panorama-picture moon-art-plate\"><img width=\"1536\" height=\"1024\" src=\"assets/living-light/9c861220c8d146bc.webp\" alt=\"A chased brass lunar instrument at a stone observatory beneath a blue evening sky\" loading=\"lazy\"></figure>",newFigure="<figure class=\"feature-art panorama-picture moon-art-plate\"><img width=\"1536\" height=\"1024\" src=\"assets/living-light/9c861220c8d146bc.webp\" alt=\"A chased brass lunar instrument at a stone observatory beneath a blue evening sky\" loading=\"lazy\"><span class=\"eyebrow hdc-panchang-art-caption\" aria-hidden=\"true\">The sky observatory</span></figure>";
assert.equal(oldIndex.split(oldFigure).length,2);
const draftCSS="/* Section headings receive navigation focus, not a button-shaped outline. */\nhtml:not([data-clear]) #main [data-room] h1[tabindex=\"-1\"]:focus{outline:none}\nhtml:not([data-clear]) #main [data-room] h1[tabindex=\"-1\"]:focus-visible{position:relative}\nhtml:not([data-clear]) #main [data-room] h1[tabindex=\"-1\"]:focus-visible::after{content:\"\";position:absolute;inset-inline-start:-.6rem;inset-block-start:.18em;width:3px;height:.7em;border-radius:2px;background:#e7cba4;pointer-events:none}\nhtml[data-light]:not([data-clear]) :is(#welcome,#reader,#find,#library,#panchang) h1[tabindex=\"-1\"]:focus-visible::after{background:#70573e}\n/* Short, continuous edge joins; no art filters, cropping or canvas change. */\nhtml[data-tone]:not([data-clear]) :is(#welcome .ghat-home-frame,#reader .reader-threshold){--room-seam:#122641;--room-ink:#eef4fb;--room-muted:#d5e6fd;background:var(--room-seam)}\nhtml[data-tone][data-light]:not([data-clear]) :is(#welcome .ghat-home-frame,#reader .reader-threshold){--room-seam:#b4c3d4;--room-ink:#132b47;--room-muted:#28465f;background:var(--room-seam)}\nhtml[data-tone][data-light]:not([data-clear]) #welcome .ghat-home-copy{background:none}\nhtml[data-tone]:not([data-clear]) :is(#welcome .ghat-home-copy,#reader .reader-threshold-copy){background:none;color:var(--room-ink)}\nhtml[data-tone]:not([data-clear]) :is(#welcome .ghat-home-copy,#reader .reader-threshold-copy) :is(h1,p){color:var(--room-ink)}\nhtml[data-tone]:not([data-clear]) :is(#welcome .ghat-home-copy,#reader .reader-threshold-copy) p:not(.eyebrow){color:var(--room-muted)}\nhtml[data-tone][data-light]:not([data-clear]) :is(#welcome .ghat-home-copy,#reader .reader-threshold-copy) .eyebrow{color:#594633}\nhtml[data-tone]:not([data-clear]) #welcome figure{position:relative}\nhtml[data-tone]:not([data-clear]) #welcome figure::after,html[data-tone]:not([data-clear]) #reader .reader-lamp-scene::before{content:\"\";position:absolute;inset:0;z-index:4;pointer-events:none;background:linear-gradient(0deg,var(--room-seam),transparent 16%)}\n@media(min-width:900px){\n html[data-tone]:not([data-clear]) #welcome .ghat-home-frame figure::after{background:linear-gradient(270deg,var(--room-seam),transparent 17%),linear-gradient(0deg,var(--room-seam),transparent 6% 94%,var(--room-seam))}\n html[data-tone]:not([data-clear]) #reader .reader-threshold .reader-lamp-scene::before{background:linear-gradient(90deg,var(--room-seam),transparent 14%)}\n}\n@media(min-width:861px){\n html[data-tone]:not([data-clear]) .gallery.panorama::after{background:linear-gradient(90deg,var(--scene) 0 35%,rgba(var(--scene-rgb),.98) 39%,rgba(var(--scene-rgb),.86) 43%,rgba(var(--scene-rgb),.36) 49%,rgba(var(--scene-rgb),.09) 54%,transparent 58%)}\n}\n@media(max-width:860px){\n html[data-tone]:not([data-clear]) .gallery.panorama{--overlap:clamp(2rem,11vw,4rem)}\n html[data-tone]:not([data-clear]) .gallery.panorama .feature-art.panorama-picture::after{background:linear-gradient(180deg,transparent 66%,rgba(var(--scene-rgb),.18) 75%,rgba(var(--scene-rgb),.72) 90%,var(--scene) 100%)}\n html[data-tone]:not([data-clear]) .gallery.panorama.sky .gal-copy{margin-top:calc(-1 * var(--overlap))}\n}\n@media(forced-colors:active){html:not([data-clear]) #main [data-room] h1[tabindex=\"-1\"]:focus{outline:2px solid Highlight}}\n\n/* Darshan is a top-level room DIV, not a section. Match existing section\n   anchor clearance, with room for the enlarged taskbar, so native deep\n   links open at the same top position as Enter Darshan. No artwork changes. */\n#darshan{scroll-margin-top:16rem}\n\n/* Preserve the same six destinations and materials; wrap at the actual fit boundary. */\n@media all {\n  html[data-living-light-home][data-comfort=largest] .taskbar .nav-inner{\n    display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.35rem .55rem;\n    min-height:0;padding:.4rem 0;align-items:center;\n  }\n  html[data-living-light-home][data-comfort=largest] .taskbar .brand{\n    grid-column:1;grid-row:1;min-width:0;max-width:100%;min-height:44px;white-space:normal;\n  }\n  html[data-living-light-home][data-comfort=largest] .taskbar .ll-home-utilities{\n    grid-column:2;grid-row:1;min-width:0;max-width:100%;justify-self:end;flex-wrap:wrap;margin:0;gap:.3rem;\n  }\n  html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs,\n  html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs:has([aria-current]){\n    grid-column:1/-1;grid-row:2;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));width:100%;min-width:0;gap:.3rem;\n  }\n  html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs a{min-width:0;min-height:44px;white-space:nowrap;padding:.35rem .3rem}\n  html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs .track{display:none}\n}\n@media(max-width:1199px){\n  html[data-living-light-home] .taskbar .nav-inner{\n    display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.35rem .55rem;\n    min-height:0;padding:.4rem 0;align-items:center;\n  }\n  html[data-living-light-home] .taskbar .brand{\n    grid-column:1;grid-row:1;min-width:0;max-width:100%;min-height:44px;white-space:normal;\n  }\n  html[data-living-light-home] .taskbar .ll-home-utilities{\n    grid-column:2;grid-row:1;min-width:0;max-width:100%;justify-self:end;flex-wrap:wrap;margin:0;gap:.3rem;\n  }\n  html[data-living-light-home] header.taskbar nav.tabs,\n  html[data-living-light-home] header.taskbar nav.tabs:has([aria-current]){\n    grid-column:1/-1;grid-row:2;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));width:100%;min-width:0;gap:.3rem;\n  }\n  html[data-living-light-home] header.taskbar nav.tabs a{min-width:0;min-height:44px;white-space:nowrap;padding:.35rem .3rem}\n  html[data-living-light-home] header.taskbar nav.tabs .track{display:none}\n}\n@media(max-width:820px){\n html[data-living-light-home] header.taskbar nav.tabs,\n html[data-living-light-home] header.taskbar nav.tabs:has([aria-current]),\n html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs,\n html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs:has([aria-current]){grid-template-columns:repeat(3,minmax(0,1fr))}\n html[data-living-light-home] header.taskbar nav.tabs a{font-size:.83rem;gap:.2rem}\n}\n@media(min-width:821px) and (max-width:1199px){\n html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs,\n html[data-living-light-home][data-comfort=largest] header.taskbar nav.tabs:has([aria-current]){grid-template-columns:repeat(3,minmax(0,1fr))}\n}\n@media(max-width:380px){html[data-living-light-home] .atlas-room-grid{grid-template-columns:minmax(0,1fr)}}\n@media(max-width:620px){html[data-living-light-home][data-comfort=largest] .atlas-room-grid{grid-template-columns:minmax(0,1fr)}}\n@media(min-width:1200px){html[data-living-light-home] .taskbar .nav-inner{flex-wrap:wrap}}\n\n/* Darshan-only compositor recovery: the optional projected backdrop can suppress\n   the decoded shrine and its backing surface. Preserve the original plate, ornate\n   frame, responsive geometry and ritual effects; leave every other room intact. */\nhtml[data-living-light-home] #darshan > .atlas-room-shell{visibility:hidden!important}\n\n/* Mobile visual mirror is decorative only. The original eyebrow remains the\n   accessible source and retains its layout box; desktop, no-JS and contrast\n   modes continue to show the original. Keep the mirror above the in-figure\n   sky/celestial canvas layers, not in an overlapping sibling context. */\n#panchang .hdc-panchang-art-caption{display:none}\n@media(max-width:860px) and (forced-colors:none){\n html[data-living-light-home][data-tone]:not([data-clear]) #panchang .gallery.panorama.sky .gal-copy>.eyebrow{opacity:0}\n html[data-living-light-home][data-tone]:not([data-clear]) #panchang .feature-art>.hdc-panchang-art-caption{\n  --caption-indent:clamp(1.1rem,4vw,2.55rem);\n  display:block;position:absolute;z-index:5;pointer-events:none;\n  inset-inline-start:var(--caption-indent);\n  inset-block-end:max(.23em,calc(var(--overlap) * .60 - 1.1552rem));\n  width:fit-content;max-width:calc(100% - var(--caption-indent) - var(--caption-indent));\n  margin:0;line-height:1.52;overflow-wrap:anywhere;\n  background:var(--scene);box-shadow:0 0 0 .23em var(--scene);\n  border-radius:.18rem;text-shadow:none;\n }\n}\n";
const gitBlob=b=>createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex");
assert.equal(gitBlob(Buffer.from(draftCSS)),"236b86500c00ed8c9e0f5a39083cdc0b60233496");
const prototype=new Map([["index.html",Buffer.from(oldIndex.replace(oldFigure,newFigure))],[cssPath,Buffer.from(draftCSS)]]);
assert(prototype.get("index.html").length<=190000);
console.log("EXACT source-level prototype bytes",JSON.stringify([...prototype].map(([key,b])=>({key,bytes:b.length,sha256:sha(b)}))));
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"},media=/\.(?:mp3|wav|mp4|ogg|webm|vtt|m4a)(?:$|\?)/i;
async function host(site,structural=false){
 const errors=[],served=new Set(),server=createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||media.test(u.pathname))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice(prefix.length)),key=!p||p.endsWith("/")?p+"index.html":p,f=resolve(site.root,key);
  if(!f.startsWith(site.root+sep))return res.writeHead(404).end();
  const expected=site.manifest.files[key];if(!expected)return res.writeHead(404).end();
  try{const bytes=readFileSync(f);assert.equal(bytes.length,expected.size,key);assert.equal(sha(bytes),expected.sha256,key);served.add(key);res.writeHead(200,{"Content-Type":types[extname(key)]||"application/octet-stream"});res.end(structural&&prototype.has(key)?prototype.get(key):bytes);}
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

const [referenceHost,oldCandidate,prototypeHost]=await Promise.all([host(live),host(candidate),host(candidate,true)]),browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const outReceipts=[],selector="#panchang .feature-art",captionSelector="#panchang .gal-copy > .eyebrow",mirrorSelector="#panchang .feature-art > .hdc-panchang-art-caption";
const artHash="e82380c8065ae48d9f5746bb50ee1b5b68e442be533b35333121e2af757e63d8",galleryHash="cfab73244c01fbb82f49ca9dd1bbcd75876b3b79c44ec5494042ebe94415b884";
const digest=b=>sha(png(b).data),stock="The sky observatory";
const hi="आकाशीय वेधशाला — स्थानीय पंचांग और खगोलीय गणना",ml="ആകാശ നിരീക്ഷണശാല — പ്രാദേശിക പഞ്ചാംഗവും ജ്യോതിശാസ്ത്ര കണക്കുകളും";
async function open(host,{width=390,text=100,label=stock,noJS=false,clear=false,forced=false,lang="en"}={}){
 const context=await browser.newContext({viewport:{width,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block",javaScriptEnabled:!noJS,forcedColors:forced?"active":"none"});
 const page=await context.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",r=>r.request().url().startsWith(host.base)&&!media.test(r.request().url())&&r.request().resourceType()!=="media"?r.continue():r.abort());
 await page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse("2027-08-01T12:00:00Z"));
 await page.goto(host.base+"#panchang",{waitUntil:"domcontentloaded"});
 const art=page.locator(selector).first(),gallery=page.locator("#panchang .gallery").first();
 await art.waitFor({state:"visible",timeout:30000});
 if(clear){await page.locator("#screen-comfort").click();await page.locator("#contrast-toggle").click();await page.locator("#screen-comfort-dialog button[type=submit]").click();assert(await page.locator("html[data-clear]").count());}
 if(text!==100||label!==stock)await page.evaluate(({text,label,lang,source,mirror})=>{document.documentElement.style.setProperty("font-size",text+"%","important");document.documentElement.lang=lang;document.querySelector(source).textContent=label;const x=document.querySelector(mirror);if(x)x.textContent=label;},{text,label,lang,source:captionSelector,mirror:mirrorSelector});
 await art.scrollIntoViewIfNeeded();
 await page.evaluate(async s=>{await document.fonts.ready;const f=document.querySelector(s);for(const i of f?.querySelectorAll("img")||[]){if(i.decode)await i.decode().catch(()=>{});}},selector);
 await page.waitForTimeout(1800);
 return {context,page,art,gallery,errors,profile:{width,text,label,noJS,clear,forced,lang}};
}
async function state(x){return x.page.evaluate(({source,mirror})=>{
 const art=document.querySelector("#panchang .feature-art"),copy=document.querySelector("#panchang .gal-copy"),original=document.querySelector(source),visual=document.querySelector(mirror),rect=e=>{const q=e.getBoundingClientRect();return [q.x,q.y,q.width,q.height]},style=e=>{const c=getComputedStyle(e);return {rect:rect(e),display:c.display,visibility:c.visibility,opacity:c.opacity,pointer:c.pointerEvents,z:c.zIndex,color:c.color,font:c.font,background:c.backgroundColor,shadow:c.boxShadow,text:e.textContent.trim(),ariaHidden:e.getAttribute("aria-hidden"),tabIndex:e.tabIndex,scroll:[e.scrollWidth,e.clientWidth]}};
 return {visibility:document.visibilityState,focus:document.hasFocus(),rootFont:getComputedStyle(document.documentElement).fontSize,dTone:document.documentElement.hasAttribute("data-tone"),clear:document.documentElement.hasAttribute("data-clear"),forced:matchMedia("(forced-colors:active)").matches,art:rect(art),copy:rect(copy),gallery:rect(document.querySelector("#panchang .gallery")),source:style(original),mirror:visual?style(visual):null,seasonLayers:document.querySelectorAll(".hdc-season-layer").length};
 },{source:captionSelector,mirror:mirrorSelector});}
async function snap(x,tag,gallery=false){const b=await (gallery?x.gallery:x.art).screenshot({animations:"disabled"});writeFileSync(resolve(out,tag+".png"),b);return b;}
function relative(a,r){return [r[0]-a[0],r[1]-a[1],r[0]-a[0]+r[2],r[1]-a[1]+r[3]]}
async function checkAccessible(x,label,expectsMirror){
 const st=await state(x);assert.equal(st.source.text,label);assert.equal(st.source.ariaHidden,null);assert.equal(st.source.display,"block");assert.equal(st.source.visibility,"visible");
 if(expectsMirror){
  assert.equal(st.source.opacity,"0");assert.equal(st.mirror.opacity,"1");assert.equal(st.mirror.display,"block");assert.equal(st.mirror.visibility,"visible");assert.equal(st.mirror.ariaHidden,"true");assert.equal(st.mirror.pointer,"none");assert.equal(st.mirror.tabIndex,-1);assert.equal(st.mirror.text,label);
  const z=relative(st.art,st.mirror.rect);assert(z[0]>=0&&z[1]>=0&&z[2]<=st.art[2]+1&&z[3]<=st.art[3]+1,"Mirror stays in source artwork rectangle");
  assert(st.mirror.scroll[0]<=st.mirror.scroll[1]+1,"No long label horizontal clipping");
 }else{assert.equal(st.source.opacity,"1");assert.equal(st.mirror.display,"none");}
 const aria=await x.gallery.ariaSnapshot();assert.equal(aria.split(label).length-1,1,"Exactly one accessible caption");assert(aria.includes("Your local Panchang"),"Sacred heading preserved");
 const action=x.gallery.getByRole("link",{name:"Open today’s Panchang",exact:true});await action.focus();assert(await action.evaluate(e=>document.activeElement===e),"Original focused link remains reachable");
 return st;
}
async function hiddenCaption(x,tag){
 const style=await x.page.addStyleTag({content:captionSelector+","+mirrorSelector+"{opacity:0!important}"});
 const a=await snap(x,tag+"-art"),g=await snap(x,tag+"-gallery",true);
 await style.evaluate(e=>e.remove());return {a,g};
}
async function profileTest(profile){
 const tag=profile.name,old=await open(oldCandidate,profile);
 let oldState,oldArt,oldGallery,oldHidden,oldControl;
 try{
  await old.page.bringToFront();oldState=await state(old);oldArt=await snap(old,tag+"-old-art");oldGallery=await snap(old,tag+"-old-gallery",true);
  oldHidden=await hiddenCaption(old,tag+"-old-hidden");oldControl=await snap(old,tag+"-old-control");
  assert.deepEqual(old.errors,[]);
 }finally{await old.context.close();}
 const draft=await open(prototypeHost,profile);try{
  await draft.page.bringToFront();const draftState=await state(draft),art=await snap(draft,tag+"-new-art"),gallery=await snap(draft,tag+"-new-gallery",true);
  const expectMirror=profile.width<=860&&!profile.noJS&&!profile.clear&&!profile.forced&&draftState.dTone;
  assert.deepEqual(draftState.art,oldState.art,tag+" identical original artwork geometry");assert.deepEqual(draftState.copy,oldState.copy,tag+" identical copy geometry");assert.deepEqual(draftState.source.rect,oldState.source.rect,tag+" original accessible caption layout retained");
  const hidden=await hiddenCaption(draft,tag+"-new-hidden");
  assert.equal(diff(oldHidden.a,hidden.a).changed,0,tag+" exact underlying art without intentional caption pixels");
  assert.equal(diff(oldHidden.g,hidden.g).changed,0,tag+" exact underlying gallery/copy geometry and pixels");
  const replay=await snap(draft,tag+"-new-replay");assert.equal(diff(art,replay).changed,0,tag+" exact visual replay after hidden-caption test");
  if(expectMirror){
   const r=relative(draftState.art,draftState.mirror.rect),shadow=Math.max(3,parseFloat(draftState.rootFont)*.76*.23),z=[[r[0]-shadow,r[1]-shadow,r[2]+shadow,r[3]+shadow]];
   const d=diff(hidden.a,art,z);assert(d.changed>0&&d.outside===0,tag+" actual visible caption pixels only inside measured mirror and original shadow");
   if(profile.text===100&&profile.label===stock){assert(Math.abs(draftState.mirror.rect[0]-draftState.source.rect[0])<=.1,tag+" exact original horizontal caption geometry");assert(Math.abs(draftState.mirror.rect[1]-draftState.source.rect[1])<=.1,tag+" exact original vertical caption geometry");}
  }else{
   assert.equal(diff(oldArt,art).changed,0,tag+" exact fallback/desktop artwork");assert.equal(diff(oldGallery,gallery).changed,0,tag+" exact fallback/desktop gallery");
  }
  if(tag==="w390-normal"){assert.equal(digest(art),artHash,"Exact approved caption and art");assert.equal(digest(gallery),galleryHash,"Exact approved whole gallery");}
  const accessibility=await checkAccessible(draft,profile.label||stock,expectMirror);
  assert.deepEqual(draft.errors,[]);
  const receipt={tag,profile,oldState,draftState,accessibility,geometry:true,artHash:digest(art),galleryHash:digest(gallery),underlyingArt:0,underlyingGallery:0,oldVisibleCapture:diff(oldArt,oldHidden.a).changed,oldRepeat:diff(oldArt,oldControl).changed,mirrorExpected:expectMirror};
  outReceipts.push(receipt);console.log("PROFILE",JSON.stringify(receipt));
 }finally{await draft.context.close();}
}
async function phase(x,tag,other=null){
 const st=await state(x),art=await snap(x,"phase-"+tag+"-art"),gallery=await snap(x,"phase-"+tag+"-gallery",true);
 assert.equal(digest(art),artHash,tag+" exact approved art/caption");assert.equal(digest(gallery),galleryHash,tag+" exact approved full gallery");
 assert.equal(st.source.opacity,"0");assert.equal(st.mirror.opacity,"1");assert.equal(st.mirror.ariaHidden,"true");assert.equal(st.mirror.pointer,"none");
 assert.deepEqual(st.art,[8.203125,255.515625,373.59375,249.0625]);assert.deepEqual(st.source.rect,[25.796875,478.84375,203,18.46875]);
 const result={tag,state:st,other:other?await state(other):null,artHash:digest(art),galleryHash:digest(gallery)};
 outReceipts.push(result);console.log("PHASE",JSON.stringify(result));
}
try{
 for(const width of [320,390,430,860,861]){
  await profileTest({name:"w"+width+"-normal",width,text:100,label:stock});
  await profileTest({name:"w"+width+"-150hi",width,text:150,label:hi,lang:"hi"});
  await profileTest({name:"w"+width+"-150ml",width,text:150,label:ml,lang:"ml"});
 }
 await profileTest({name:"w390-nojs",width:390,text:100,label:stock,noJS:true});
 await profileTest({name:"w390-clear",width:390,text:100,label:stock,clear:true});
 await profileTest({name:"w390-forced",width:390,text:100,label:stock,forced:true});
 const x=await open(prototypeHost);let comp=null;try{
  await x.page.bringToFront();await phase(x,"solo");
  comp=await open(referenceHost);await phase(x,"competitor-open",comp);
  await x.page.bringToFront();await phase(x,"subject-front",comp);
  await comp.page.bringToFront();await phase(x,"competitor-front",comp);
  await x.page.bringToFront();await phase(x,"subject-return",comp);
  await comp.context.close();comp=null;await phase(x,"sole-again");
 }finally{if(comp)await comp.context.close();await x.context.close();}
 const [cold,coldComp]=await Promise.all([open(prototypeHost),open(referenceHost)]);
 try{await phase(cold,"cold-concurrent",coldComp);await cold.page.bringToFront();await phase(cold,"cold-returned",coldComp);}finally{await Promise.all([cold.context.close(),coldComp.context.close()]);}
 assert.deepEqual([...referenceHost.errors,...oldCandidate.errors,...prototypeHost.errors],[],"All served unmodified source bytes belong to exact signed artifacts");
 assert.equal(outReceipts.length,26);writeFileSync(resolve(out,"structural-caption-receipt.json"),JSON.stringify(outReceipts,null,2));
}finally{await browser.close();await Promise.all([referenceHost,oldCandidate,prototypeHost].map(h=>new Promise(r=>h.server.close(r))));}
