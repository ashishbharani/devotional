/* Focused no-build diagnosis of exact Panchang mobile eyebrow composition. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,writeFileSync,mkdirSync,statSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {createHash} from "node:crypto";
import {inflateSync} from "node:zlib";
import {chromium} from "playwright";
const [baseDir,manifestPath,inventoryPath]=process.argv.slice(2);
assert(baseDir&&manifestPath&&inventoryPath);
const root=resolve(baseDir),out=resolve("work/panchang-neutral-diagnostic"),prefix="/devotional/";
mkdirSync(out,{recursive:true});
const sha=b=>createHash("sha256").update(b).digest("hex");
const manifestBytes=readFileSync(manifestPath),base=JSON.parse(manifestBytes),receipt=JSON.parse(readFileSync(inventoryPath)),candidate=receipt.candidateInventory.files;
assert.equal(sha(manifestBytes),"d4624d9e4bd13c3339e0c8c98d4ff7ee57b1b1f8381ed76e29afc2f936cd0ac0");
assert.equal(base.context.commit,"5aaec611328b362cb772a6d5a43f6a6982d30e09");
assert.equal(base.context.run,"52332483476");
assert.equal(Object.keys(base.files).length,9100);
assert.equal(Object.keys(candidate).length,9103);
assert.equal(candidate["index.html"].sha256,"342f7a172ea857a220b5c02dcb4708b56aaf2447b69e920d0886ae6fcd3566b3");
const overrides=new Map();
const b=readFileSync(resolve(root,"index.html"),"utf8"),anchor='<link rel=stylesheet href=stylesheets/hdc-home-room-cohesion.css>';
assert.equal(b.split(anchor).length,2);
overrides.set("index.html",Buffer.from(b.replace(anchor,anchor+'<link rel=stylesheet href=stylesheets/hdc-seasonal-layer.css><script type=module src=javascripts/hdc-seasonal-layer.mjs></script>')));
for(const key of ["javascripts/abp-a11y.js","javascripts/hdc-cinematic-review.js","javascripts/hdc-seasonal-layer.mjs","stylesheets/hdc-seasonal-layer.css","assets/panchang/hero-season-state.mjs"])overrides.set(key,readFileSync(resolve("docs",key)));
for(const [key,bytes] of overrides){assert.equal(bytes.length,candidate[key].size,key+" exact candidate length");assert.equal(sha(bytes),candidate[key].sha256,key+" exact candidate SHA256");}
console.log("EXACT reconstructed candidate Home and five source assets against previous strict generated inventory",JSON.stringify([...overrides.keys()].map(k=>[k,candidate[k]])));
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"},media=/\.(?:mp3|wav|mp4|ogg|webm|vtt|m4a)(?:$|\?)/i;
async function host(useCandidate){
 const errors=[],served=new Set(),server=createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||media.test(u.pathname))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice(prefix.length)),key=!p||p.endsWith("/")?p+"index.html":p,f=resolve(root,key);
  if(!f.startsWith(root+sep))return res.writeHead(404).end();
  const expected=(useCandidate?candidate:base.files)[key];if(!expected)return res.writeHead(404).end();
  try{
   let bytes=useCandidate&&overrides.has(key)?overrides.get(key):readFileSync(f);
   assert.equal(bytes.length,expected.size,key);assert.equal(sha(bytes),expected.sha256,key);served.add(key);
   res.writeHead(200,{"Content-Type":types[extname(key)]||"application/octet-stream"});res.end(bytes);
  }catch(e){errors.push({key,message:e.message});res.writeHead(409).end("Unexpected changed source request");}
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

const [oldA,oldB,newA]=await Promise.all([host(false),host(false),host(true)]),browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const selector="#panchang .feature-art",cases=[],frames=new Map();
async function run(tag,host,blocked=[]){
 const context=await browser.newContext({viewport:{width:390,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:"reduce",serviceWorkers:"block"});
 const page=await context.newPage(),errors=[],requests=[],failed=[],messages=[];
 page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>requests.push(r.url()));page.on("requestfailed",r=>failed.push([r.url(),r.failure()?.errorText]));page.on("console",m=>{if(m.type()==="warning"||m.type()==="error")messages.push([m.type(),m.text()]);});
 await page.route("**/*",r=>{const url=r.request().url();return url.startsWith(host.base)&&!media.test(url)&&r.request().resourceType()!=="media"&&!blocked.some(s=>url.endsWith(s))?r.continue():r.abort()});
 await page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse("2027-08-01T12:00:00Z"));
 await page.goto(host.base+"#panchang",{waitUntil:"domcontentloaded"});
 const art=page.locator(selector).first(),gallery=page.locator("#panchang .gallery").first();
 await art.waitFor({state:"visible",timeout:30000});await art.scrollIntoViewIfNeeded();
 await page.evaluate(async s=>{await document.fonts.ready;const f=document.querySelector(s);for(const i of f?.querySelectorAll("img")||[]){if(i.decode)await i.decode().catch(()=>{});}},selector);
 await page.waitForTimeout(1800);
 const snapshots=[];
 for(let i=0;i<3;i++){
  const state=await page.evaluate(()=>{
   const f=document.querySelector("#panchang .feature-art"),p=document.querySelector("#panchang .gal-copy"),e=p.querySelector(".eyebrow"),rect=x=>x.getBoundingClientRect().toJSON(),describe=x=>{const c=getComputedStyle(x);return {tag:x.tagName,cls:x.className,rect:rect(x),z:c.zIndex,display:c.display,visibility:c.visibility,opacity:c.opacity,position:c.position,transform:c.transform,isolation:c.isolation,contain:c.contain,overflow:c.overflow,marginTop:c.marginTop,background:c.backgroundColor,font:c.font,filter:c.filter,contentVisibility:c.contentVisibility}};
   const z=rect(e),x=z.left+z.width/2,y=z.top+z.height/2;
   const at=x>=0&&x<innerWidth&&y>=0&&y<innerHeight?document.elementsFromPoint(x,y).slice(0,8).map(n=>[n.tagName,n.id,n.className]):[];
   return {scroll:[scrollX,scrollY],root:document.documentElement.outerHTML.split(">")[0],art:describe(f),copy:describe(p),eyebrow:describe(e),atEyebrow:at,children:[...f.children].map(n=>({style:describe(n),hidden:n.hidden,width:n.width,height:n.height,dataset:{...n.dataset}})),seasonLayers:document.querySelectorAll(".hdc-season-layer").length,activeHero:f.getAttribute("data-hero-light"),styles:[...document.styleSheets].map(s=>s.href).filter(Boolean),ready:document.readyState,fonts:document.fonts.status};
  });
  assert.equal(state.seasonLayers,0,tag+" no seasonal layer under reduced motion");
  const shot=await art.screenshot({animations:"disabled"});writeFileSync(resolve(out,tag+"-art-"+i+".png"),shot);
  if(i===0)writeFileSync(resolve(out,tag+"-gallery.png"),await gallery.screenshot({animations:"disabled"}));
  frames.set(tag+"-"+i,shot); snapshots.push({state,artSHA256:sha(png(shot).data)});if(i<2)await page.waitForTimeout(500);
 }
 const result={tag,blocked,snapshots,errors,failed,messages,requests};cases.push(result);console.log("PANCHANG",JSON.stringify(result));await context.close();
}
try{
 await Promise.all([run("baseline-a",oldA),run("baseline-b",oldB)]);
 await Promise.all([run("baseline-c",oldA),run("candidate-exact",newA)]);
 await run("candidate-repeat",newA);
 await run("candidate-block-module",newA,["/javascripts/hdc-seasonal-layer.mjs"]);
 await run("candidate-block-css",newA,["/stylesheets/hdc-seasonal-layer.css"]);
 await run("candidate-block-both",newA,["/javascripts/hdc-seasonal-layer.mjs","/stylesheets/hdc-seasonal-layer.css"]);
 const comparisons=[];
 for(const [a,first] of frames)for(const [b,second] of frames)if(a<b&&((a.endsWith("-0")&&b.endsWith("-0"))||a.slice(0,-2)===b.slice(0,-2)))comparisons.push({a,b,...diff(first,second)});
 assert.deepEqual([...oldA.errors,...oldB.errors,...newA.errors],[],"all served bytes exact against signed and previous generated manifests");
 console.log("COMPARISONS",JSON.stringify(comparisons));
 writeFileSync(resolve(out,"receipt.json"),JSON.stringify({cases,comparisons,served:{oldA:[...oldA.served],oldB:[...oldB.served],candidate:[...newA.served]}},null,2));
}finally{await browser.close();await Promise.all([oldA,oldB,newA].map(h=>new Promise(r=>h.server.close(r))));}
