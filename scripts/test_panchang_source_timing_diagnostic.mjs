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
const out=resolve("work/panchang-source-timing-diagnostic"),prefix="/devotional/";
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
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"},media=/\.(?:mp3|wav|mp4|ogg|webm|vtt|m4a)(?:$|\?)/i;
async function host(site){
 const errors=[],served=new Set(),server=createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||media.test(u.pathname))return res.writeHead(404).end();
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

const [oldA,oldB,newA]=await Promise.all([host(live),host(live),host(candidate)]),browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const selector="#panchang .feature-art",results=[];
const expectedArt="e82380c8065ae48d9f5746bb50ee1b5b68e442be533b35333121e2af757e63d8",expectedGallery="cfab73244c01fbb82f49ca9dd1bbcd75876b3b79c44ec5494042ebe94415b884";
const experiments=[
 {id:"baseline-control",candidate:false,intervention:"none"},
 {id:"candidate-control",candidate:true,intervention:"none"},
 {id:"candidate-noop-sheet",candidate:true,intervention:"noop-sheet"},
 {id:"candidate-redundant-rule",candidate:true,intervention:"redundant-rule"},
 {id:"candidate-same-style-write",candidate:true,intervention:"same-style-write"},
 {id:"candidate-delayed-toggle",candidate:true,intervention:"delayed-toggle"}
];
async function intervene(x,kind){
 if(kind==="none")return null;
 const page=x.page;
 if(kind==="noop-sheet"){await page.addStyleTag({content:"/* Intentional empty diagnostic sheet; no computed CSS changes. */"});return {intervention:kind};}
 if(kind==="redundant-rule"){await page.addStyleTag({content:"@media(max-width:860px){html[data-living-light-home] #panchang .gallery.panorama.sky .gal-copy{isolation:isolate}}"});return {intervention:kind};}
 return page.evaluate(async kind=>{
  const p=document.querySelector("#panchang .gallery.panorama.sky .gal-copy"),before=getComputedStyle(p).isolation,prior=p.style.isolation;
  if(kind==="same-style-write"){p.style.isolation="isolate";const after=getComputedStyle(p).isolation;return {kind,before,after,prior};}
  if(kind!=="delayed-toggle")throw Error("Unexpected intervention");
  p.style.isolation="auto";const middle=getComputedStyle(p).isolation;
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  p.style.isolation="isolate";const after=getComputedStyle(p).isolation;
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  return {kind,before,middle,after,prior};
 },kind);
}
async function open(host){
 const context=await browser.newContext({viewport:{width:390,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block"});
 const page=await context.newPage(),errors=[],events=[];
 page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error"||m.type()==="warning")events.push([m.type(),m.text()]);});
 await page.route("**/*",r=>r.request().url().startsWith(host.base)&&!media.test(r.request().url())&&r.request().resourceType()!=="media"?r.continue():r.abort());
 await page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}};window.__foregroundEvents=[];for(const type of ["visibilitychange","focus","blur"])window.addEventListener(type,()=>window.__foregroundEvents.push({type,visible:document.visibilityState,focus:document.hasFocus(),time:performance.now()}),true)},Date.parse("2027-08-01T12:00:00Z"));
 await page.goto(host.base+"#panchang",{waitUntil:"domcontentloaded"});
 const art=page.locator(selector).first(),gallery=page.locator("#panchang .gallery").first();
 await art.waitFor({state:"visible",timeout:30000});await art.scrollIntoViewIfNeeded();
 await page.evaluate(async s=>{await document.fonts.ready;const f=document.querySelector(s);for(const i of f?.querySelectorAll("img")||[]){if(i.decode)await i.decode().catch(()=>{});}},selector);
 await page.waitForTimeout(1800);
 return {context,page,art,gallery,errors,events};
}
async function observe(page){
 return page.evaluate(()=>{
  const f=document.querySelector("#panchang .feature-art"),p=document.querySelector("#panchang .gal-copy"),e=p.querySelector(".eyebrow"),rect=x=>{const r=x.getBoundingClientRect();return [r.x,r.y,r.width,r.height]},z=e.getBoundingClientRect(),cs=getComputedStyle(p),ce=getComputedStyle(e);
  return {visible:document.visibilityState,focus:document.hasFocus(),scroll:[scrollX,scrollY],art:rect(f),copy:rect(p),eyebrow:rect(e),gallery:rect(document.querySelector("#panchang .gallery")),text:e.textContent.trim(),hit:document.elementFromPoint(z.left+z.width/2,z.top+z.height/2)===e,captionOpacity:ce.opacity,captionVisibility:ce.visibility,copyTransform:cs.transform,copyIsolation:cs.isolation,copyInlineIsolation:p.style.isolation,sourceRule:([...document.styleSheets].find(sheet=>sheet.href?.endsWith("/stylesheets/hdc-home-room-cohesion.css"))?.cssRules?.length||0)>0,sourceRuleMatches:matchMedia("(max-width:860px)").matches&&p.matches("html[data-living-light-home] #panchang .gallery.panorama.sky .gal-copy"),copyZ:cs.zIndex,seasonLayers:document.querySelectorAll(".hdc-season-layer").length,hero:f.getAttribute("data-hero-light"),lifecycle:window.__foregroundEvents.splice(0)};
 });
}
async function capture(x,comp,phase,variant){
 const before=await observe(x.page),otherBefore=comp?await observe(comp.page):null;
 const art=await x.art.screenshot({animations:"disabled"});const gallery=await x.gallery.screenshot({animations:"disabled"});
 const after=await observe(x.page),otherAfter=comp?await observe(comp.page):null;
 const artHash=sha(png(art).data),galleryHash=sha(png(gallery).data);
 writeFileSync(resolve(out,variant+"-"+phase+"-art.png"),art);writeFileSync(resolve(out,variant+"-"+phase+"-gallery.png"),gallery);
 const o={phase,before,after,otherBefore,otherAfter,artHash,galleryHash,exactVisibleArt:artHash===expectedArt,exactVisibleGallery:galleryHash===expectedGallery};
 console.log("FOREGROUND",JSON.stringify({variant,...o}));return o;
}
try{
 for(const variant of experiments){
  // Independent solo foreground/return witness, followed by identical
  // concurrent baseline competitor to exercise the original paint defect.
  const subject=await open(variant.candidate?newA:oldA);let competitor=null;
  try{
   await subject.page.bringToFront();const initial=await capture(subject,null,"initial-source",variant.id);
   const interventionReceipt=await intervene(subject,variant.intervention);console.log("INTERVENTION",JSON.stringify({variant,receipt:interventionReceipt}));
   const solo=await capture(subject,null,"solo",variant.id);
   competitor=await open(oldB);
   const concurrent=await capture(subject,competitor,"competitor-open",variant.id);
   await subject.page.bringToFront();const front=await capture(subject,competitor,"subject-front",variant.id);
   await competitor.page.bringToFront();const background=await capture(subject,competitor,"competitor-front",variant.id);
   await subject.page.bringToFront();const returned=await capture(subject,competitor,"subject-return",variant.id);
   await competitor.context.close();competitor=null;
   const soleAgain=await capture(subject,null,"sole-again",variant.id);
   await subject.context.close();
   const [cold,coldComp]=await Promise.all([open(variant.candidate?newA:oldA),open(oldB)]);
   let coldConcurrent,coldReturned;
   try{
    const coldInitial=await capture(cold,coldComp,"cold-initial-source",variant.id);
    const coldReceipt=await intervene(cold,variant.intervention);console.log("COLD_INTERVENTION",JSON.stringify({variant,initialArt:coldInitial.artHash,initialGallery:coldInitial.galleryHash,receipt:coldReceipt}));
    coldConcurrent=await capture(cold,coldComp,"cold-concurrent",variant.id);
    await cold.page.bringToFront();coldReturned=await capture(cold,coldComp,"cold-returned",variant.id);
    assert.deepEqual(cold.errors,[],variant.id+" cold context errors");
   }finally{await cold.context.close();await coldComp.context.close();}
   const phases=[solo,concurrent,front,background,returned,soleAgain,coldConcurrent,coldReturned];
   const geometry=phases.every(a=>a.before.art.join()===initial.before.art.join()&&a.before.copy.join()===initial.before.copy.join()&&a.before.eyebrow.join()===initial.before.eyebrow.join()&&a.before.gallery.join()===initial.before.gallery.join());
   if(variant.candidate){assert.equal(initial.before.copyIsolation,"isolate",variant.id+" actual source-loaded computed isolation");assert.equal(initial.before.sourceRule,true);assert.equal(initial.before.sourceRuleMatches,true);}
   for(const f of phases){assert.equal(f.before.seasonLayers,0,"Reduced motion must have no seasonal overlay");assert.equal(f.before.text,"The sky observatory");assert.equal(f.before.captionOpacity,"1");assert.equal(f.before.captionVisibility,"visible");assert.equal(f.before.hit,true);}
   assert.deepEqual(subject.errors,[],variant.id+" page errors");
   results.push({variant,initial,interventionReceipt,phases,geometry,errors:subject.errors,console:subject.events,foregroundAllExact:[solo,front,returned,soleAgain,coldReturned].every(f=>f.exactVisibleArt&&f.exactVisibleGallery),backgroundExact:background.exactVisibleArt&&background.exactVisibleGallery});
  }finally{if(competitor)await competitor.context.close();await subject.context.close();}
 }
 assert.deepEqual([...oldA.errors,...oldB.errors,...newA.errors],[],"all served bytes exact against signed and prior generated inventory");
 console.log("EXPERIMENT",JSON.stringify(results.map(x=>({variant:x.variant,initialArt:x.initial.artHash,initialGallery:x.initial.galleryHash,sourceIsolation:x.initial.before.copyIsolation,interventionReceipt:x.interventionReceipt,geometry:x.geometry,foregroundAllExact:x.foregroundAllExact,backgroundExact:x.backgroundExact,phases:x.phases.map(p=>({phase:p.phase,art:p.artHash,gallery:p.galleryHash,visibility:p.before.visible,focus:p.before.focus,otherFocus:p.otherBefore?.focus,exactArt:p.exactVisibleArt,exactGallery:p.exactVisibleGallery}))}))));
 writeFileSync(resolve(out,"foreground-receipt.json"),JSON.stringify({expectedArt,expectedGallery,results},null,2));
}finally{await browser.close();await Promise.all([oldA,oldB,newA].map(x=>new Promise(r=>x.server.close(r))));}
