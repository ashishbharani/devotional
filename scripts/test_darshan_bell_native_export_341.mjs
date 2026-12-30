/* Read-only signed native default-shrine plate export and decoder/budget evidence. */
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createHash} from "node:crypto";
import {resolve,sep,extname} from "node:path";
import {readFileSync,writeFileSync,mkdirSync,statSync,readdirSync} from "node:fs";
import {gzipSync} from "node:zlib";
import {chromium} from "playwright";

const [siteDir]=process.argv.slice(2);assert(siteDir);
const site=resolve(siteDir),out=resolve("work/bell-341-native-export");mkdirSync(out,{recursive:true});
const prefix="/devotional/",exportPrefix="__bell-export__/";
const sha=b=>createHash("sha256").update(b).digest("hex");
const blob=b=>createHash("sha1").update(Buffer.concat([Buffer.from("blob "+b.length+"\0"),b])).digest("hex");
const artPath="assets/living-light/c143acafc1a27244.webp",artSha="c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574";
assert.equal(blob(readFileSync(resolve(site,"javascripts/living-light-ritual.js"))),"d52b6de7b367d319cbe24cf46c94b0d9d7330bd8");
assert.equal(sha(readFileSync(resolve(site,artPath))),artSha);
const expected=[
 {x:58,y:0,width:131,height:272,sha:"403057985705dcc0d97e1e4b20a450b3c73d68c72954db785514d1a35392dcd5"},
 {x:8,y:0,width:98,height:327,sha:"dfc8c0e5cd0fcd814c2faedbb757b7e57e4b4d55469bc16cd084d045f0dcb206"},
 {x:965,y:0,width:130,height:228,sha:"625f22b3a62266ef1fe512f06554eb9ce77bb301c6bba6181650c4f3db56c057"},
 {x:912,y:0,width:107,height:324,sha:"d0c895b8adf63c14a15e84927c3e44481520d31d5594223a8c23f3a253226d57"}
];
const media=/\.(?:mp3|wav|mp4|ogg|oga|opus|aac|flac|webm|vtt|srt|m4a|m4v|m4b|m3u8|mpd|mid|midi|aif|aiff|au|alac|avi|mov|mpeg|mpg|mkv|wma|wmv|ts|flv|3gp|3g2|m2ts|m4p|caf|amr|ape|wve|ra|rm|ogv|ogx|mka|m2v)(?:$|[?#])/i;
const mediaHeaders=h=>/\b(?:audio|video)\//i.test(String(h.accept||""))||/\bapplication\/(?:ogg|vnd\.apple\.mpegurl|x-mpegurl|dash\+xml)\b/i.test(String(h.accept||""))||/^(?:audio|video|track)$/i.test(String(h["sec-fetch-dest"]||""));
const mime={".html":"text/html",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".xml":"application/xml",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm",".webmanifest":"application/manifest+json"};
const payloads=new Map(),encoded=new Map(),server=createServer((req,res)=>{try{
 const u=new URL(req.url,"http://localhost");if(req.method!=="GET"||!u.pathname.startsWith(prefix)||media.test(u.pathname)||mediaHeaders(req.headers))return res.writeHead(404).end();
 const key=decodeURIComponent(u.pathname.slice(prefix.length));if(media.test(key))return res.writeHead(404).end();
 let body,type;
 if(key.startsWith(exportPrefix)){
  const q=payloads.get(key);assert(q);body=q.bytes;type=q.type;
 }else{
  let file=resolve(site,key||"index.html");assert(file.startsWith(site+sep));if(statSync(file).isDirectory())file=resolve(file,"index.html");
  assert(file.startsWith(site+sep));body=readFileSync(file);type=mime[extname(file)]||"application/octet-stream";
 }
 const headers={"Content-Type":type,"Cache-Control":"no-store"};
 // Match the exact existing page-family lab transport for normal signed files.
 if(!key.startsWith(exportPrefix)&&/\bgzip\b/.test(req.headers["accept-encoding"]||"")&&/^(text\/|application\/(javascript|json|xml|manifest\+json))/.test(type)){
  if(!encoded.has(key))encoded.set(key,gzipSync(body));body=encoded.get(key);headers["Content-Encoding"]="gzip";headers.Vary="Accept-Encoding";
 }
 res.writeHead(200,headers).end(body);
}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+server.address().port+prefix,origin=new URL(base).origin;
const receipt={scope:{diagnosticOnly:true,priorStrict50msHeld:true,noTimingRepeat:true,physicalHiddenHeld:true,noProductionAssets:true},expected,actual:[],budget:null,transfers:{},failures:[]};
const save=()=>writeFileSync(resolve(out,"receipt.json"),JSON.stringify(receipt,null,2));
const fail=(tag,e)=>{receipt.failures.push({tag,message:String(e.message)});save();console.log("FAIL",tag,String(e.message));};
async function guardedContext(browser,opts){
 const ctx=await browser.newContext(opts);const blocked=[];
 await ctx.route("**/*",async r=>{const q=r.request();let u,path;try{u=new URL(q.url());path=decodeURIComponent(u.pathname);}catch{return r.abort();}
  if(u.origin!==origin||!u.pathname.startsWith(prefix)||q.method()!=="GET"||q.resourceType()==="media"||media.test(path)){blocked.push({type:q.resourceType(),external:u.origin!==origin});return r.abort();}
  const headers=await q.allHeaders();if(mediaHeaders(headers)){blocked.push({type:q.resourceType(),external:false});return r.abort();}return r.continue();
 });
 await ctx.addInitScript(()=>localStorage.setItem("dhc-ritual-audio","muted"));
 return {ctx,blocked};
}
const browser=await chromium.launch();
try{
 // Generate the actual four original native detached clean plates, not a reconstructed or candidate asset.
 const ex=await guardedContext(browser,{viewport:{width:1440,height:900},serviceWorkers:"block"});
 try{
  const page=await ex.ctx.newPage();await page.goto(base+"#darshan",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>document.documentElement.dataset.roomActive==="darshan");
  await page.locator("#shrine-plate").evaluate(e=>e.decode());
  const native=await page.evaluate(async({artPath,expected})=>{
   const source=plate.currentSrc||plate.src,u=new URL(source,location.href);
   if(u.origin!==location.origin||u.pathname!=="/devotional/"+artPath||u.search||u.hash||plate.naturalWidth!==1672||plate.naturalHeight!==941)throw Error("Exact default source identity required");
   if(sound!==false||bellContext!==undefined||activeBellAudio!==null)throw Error("Muted visual-only export required");
   const pack=b=>{let s="";for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);};
   const hex=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),v=>v.toString(16).padStart(2,"0")).join("");
   const snapshot=canvas=>canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
   const compare=(a,b)=>{if(a.length!==b.length)return {equal:false,lengths:[a.length,b.length]};let channels=0,pixels=0,max=0;for(let i=0;i<a.length;i+=4){let changed=false;for(let k=0;k<4;k++){const d=Math.abs(a[i+k]-b[i+k]);if(d){channels++;changed=true;max=Math.max(max,d);}}if(changed)pixels++;}return {equal:channels===0,channels,pixels,max};};
   const patches=prepareCleanPlates();if(patches.length!==expected.length)throw Error("Expected exactly four original clean plates");
   const rows=[];
   for(const {canvas,x,y} of patches){
    if(canvas.isConnected)throw Error("Original clean plate must remain detached");
    const raw=new Uint8Array(snapshot(canvas));const png=await new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error("PNG encode failed")),"image/png"));
    const pngBytes=new Uint8Array(await png.arrayBuffer());const url=URL.createObjectURL(png);
    let roundtrip,decoded;
    try{const image=new Image();image.src=url;await image.decode();decoded=[image.naturalWidth,image.naturalHeight];const c=document.createElement("canvas");c.width=image.naturalWidth;c.height=image.naturalHeight;c.getContext("2d").drawImage(image,0,0);
     roundtrip=compare(raw,snapshot(c));
    }finally{URL.revokeObjectURL(url);}
    rows.push({x,y,width:canvas.width,height:canvas.height,sha:await hex(raw),cpuHint:canvas.getContext("2d").getContextAttributes().willReadFrequently,raw:pack(raw),png:pack(pngBytes),pngSha:await hex(pngBytes),decoded,roundtrip});
   }
   return {source:{path:u.pathname,natural:[plate.naturalWidth,plate.naturalHeight],muted:true},rows};
  },{artPath,expected});
  receipt.source=native.source;
  for(let i=0;i<native.rows.length;i++){
   const {raw,png,...r}=native.rows[i],rawBytes=Buffer.from(raw,"base64"),pngBytes=Buffer.from(png,"base64"),gz=gzipSync(rawBytes);
   const item={...r,index:i,rawBytes:rawBytes.length,pngBytes:pngBytes.length,rawGzipBytes:gz.length,rawGzipSha:sha(gz)};
   receipt.actual.push(item);
   writeFileSync(resolve(out,"plate-"+i+".rgba"),rawBytes);
   writeFileSync(resolve(out,"plate-"+i+".png"),pngBytes);
   writeFileSync(resolve(out,"plate-"+i+".rgba.gz"),gz);
   payloads.set(exportPrefix+"plate-"+i+".png",{bytes:pngBytes,type:"image/png"});
   payloads.set(exportPrefix+"plate-"+i+".rgba.gz",{bytes:gz,type:"application/octet-stream"});
   try{assert.deepEqual({x:r.x,y:r.y,width:r.width,height:r.height,sha:r.sha},expected[i]);assert.equal(rawBytes.length,r.width*r.height*4);assert.equal(sha(rawBytes),r.sha);assert.equal(sha(pngBytes),r.pngSha);assert.equal(r.cpuHint,false);assert.deepEqual(r.decoded,[r.width,r.height]);assert(r.roundtrip.equal,"Browser PNG blob decode canvas RGBA mismatch "+JSON.stringify(r.roundtrip));}catch(e){fail("plate-"+i+"-raw-or-png",e);}
  }
  receipt.rawBytes=receipt.actual.reduce((n,r)=>n+r.rawBytes,0);receipt.pngBytes=receipt.actual.reduce((n,r)=>n+r.pngBytes,0);receipt.rawGzipBytes=receipt.actual.reduce((n,r)=>n+r.rawGzipBytes,0);
  assert.equal(receipt.rawBytes,527944);
  receipt.exportBlocked=ex.blocked;save();console.log("NATIVE_EXPORT",JSON.stringify(receipt.actual));
 }catch(e){fail("native-export",e);}finally{await ex.ctx.close();}
 // Compute the exact existing decoded/gzip helper budget on the signed archive, not total arbitrary shell.
 try{
  const helpers=["sitemap.xml","assets/i18n.json","search/search_index.json",...readdirSync(resolve(site,"assets/javascripts/workers")).filter(n=>/^search\..*\.min\.js$/.test(n)).map(n=>"assets/javascripts/workers/"+n)];
  const bundled=JSON.parse(readFileSync(resolve(site,"assets/stylesheet-bundle.json"),"utf8"));helpers.push(bundled.bundle,"assets/stylesheet-bundle.json");
  let bytes=0,gzip=0;for(const path of helpers){const b=readFileSync(resolve(site,path));bytes+=b.length;gzip+=gzipSync(b).length;}
  receipt.offlineHelper={files:helpers.length,bytes,gzip,decodedCap:6*1024*1024,gzipCap:1024*1024,decodedHeadroom:6*1024*1024-bytes,gzipHeadroom:1024*1024-gzip,scope:"existing helper list only; hypothetical demand assets are not included and no shell/cache changed"};
  assert(bytes<6*1024*1024&&gzip<1024*1024);save();console.log("SIGNED_HELPER_BUDGET",JSON.stringify(receipt.offlineHelper));
 }catch(e){fail("signed-offline-helper-budget",e);}
 // Exact current art-family lab profile and no media/provider sockets. Benchmark the signed page once,
 // then actual standalone candidate asset transfer/decode in independent fixed arms; no integrated startup claim.
 const g=await guardedContext(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
 try{
  const page=await g.ctx.newPage(),session=await g.ctx.newCDPSession(page),local=new Map(),resources=[],errors=[],failed=[];
  await session.send("Network.enable");await session.send("Network.setCacheDisabled",{cacheDisabled:true});
  await session.send("Network.emulateNetworkConditions",{offline:false,latency:120,downloadThroughput:200000,uploadThroughput:93750});
  await session.send("Emulation.setCPUThrottlingRate",{rate:4});
  session.on("Network.requestWillBeSent",e=>{if(e.request.url.startsWith(origin+"/"))local.set(e.requestId,e.request.url);});
  session.on("Network.loadingFinished",e=>{if(local.has(e.requestId))resources.push({path:new URL(local.get(e.requestId)).pathname,bytes:e.encodedDataLength});});
  page.on("pageerror",e=>errors.push(e.message));page.on("response",r=>{if(r.url().startsWith(origin+"/")&&r.status()>=400)failed.push(r.status()+" "+new URL(r.url()).pathname);});
  const start=performance.now(),response=await page.goto(base+"#darshan",{waitUntil:"domcontentloaded"});assert.equal(response?.status(),200);
  const surface=page.locator(".temple-shot > img#shrine-plate").first();await surface.waitFor({timeout:30000});
  assert.deepEqual(await surface.evaluate(async image=>{await image.decode();return[image.naturalWidth,image.naturalHeight];}),[1672,941]);
  const readinessMs=Math.round(performance.now()-start);await page.waitForLoadState("networkidle",{timeout:30000});
  const baseline=[...resources],bytes=baseline.reduce((n,r)=>n+r.bytes,0),requests=baseline.length;
  receipt.budget={family:"art",bytes,requests,readinessMs,caps:{bytes:2250*1024,requests:140,readyMs:12000},headroom:{bytes:2250*1024-bytes,requests:140-requests,readyMs:12000-readinessMs},resources:baseline,errors:[...errors],failed:[...failed]};save();console.log("SIGNED_ART_BUDGET",JSON.stringify(receipt.budget));
  try{
   assert(bytes>0&&requests>0&&readinessMs>0&&bytes<=2250*1024&&requests<=140&&readinessMs<=12000&&!errors.length&&!failed.length,"Existing art-family budget/error gate failed");
   for(const name of ["abp-ask-library.js","abp-directory.js","abp-gita-picker.js","abp-japa.js","abp-daily.js"])assert(!baseline.some(r=>r.path.endsWith("/"+name)),"Irrelevant page omitted feature script "+name);
   const emblem=baseline.filter(r=>new RegExp("/header-living-light-(?:128|256)-[a-f0-9]{16}[.]webp$").test(r.path));
   assert.equal(emblem.length,1);assert(emblem[0].path.endsWith("/header-living-light-128-77fbaeefa5654685.webp"));assert(emblem[0].bytes<32*1024);
   assert(!baseline.some(r=>r.path.endsWith("/31adb186ec68cff4.png")));
   const brand=page.locator(".taskbar .brand img");await brand.evaluate(image=>image.decode());
   assert.equal(await brand.evaluate(image=>image.currentSrc),new URL("assets/images/hdc-brand/header-living-light-128-77fbaeefa5654685.webp",base).href);
   assert(![...local.values()].includes(new URL("assets/living-light/1a4c877e0e4094ea.webp",base).href));
   const hiddenMasters=["cba36562bab55481.webp","dhc-reader-lamp-room.webp","9c861220c8d146bc.webp"];
   assert(![...local.values()].some(url=>hiddenMasters.some(name=>url.endsWith("/"+name))));
   receipt.budget.emblemWireBytes=emblem[0].bytes;save();
  }catch(e){fail("signed-art-budget",e);}
  for(const kind of ["png","rgba.gz"]){
   if(receipt.actual.length!==4){fail("transfer-"+kind,Error("Exact four export assets unavailable"));continue;}
   const before=resources.length;
   try{
    const decoded=await page.evaluate(async({kind,base,exportPrefix,expected})=>{
     const hex=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),v=>v.toString(16).padStart(2,"0")).join("");
     return Promise.all(expected.map(async(e,i)=>{
      const url=base+exportPrefix+"plate-"+i+"."+kind,start=performance.now(),c=document.createElement("canvas");c.width=e.width;c.height=e.height;const paint=c.getContext("2d");
      let packedBytes=null,dimensions;
      if(kind==="png"){const img=new Image();img.src=url;await img.decode();dimensions=[img.naturalWidth,img.naturalHeight];paint.drawImage(img,0,0);}
      else{const response=await fetch(url,{cache:"no-store",credentials:"omit"});if(!response.ok)throw Error("Raw export response failed");const input=await response.arrayBuffer();packedBytes=input.byteLength;const raw=await new Response(new Blob([input]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();dimensions=[e.width,e.height];paint.putImageData(new ImageData(new Uint8ClampedArray(raw),e.width,e.height),0,0);}
      const native=paint.getImageData(0,0,e.width,e.height).data;return{i,dimensions,packedBytes,decodedBytes:native.byteLength,sha:await hex(native),transferDecodeMs:performance.now()-start};
     }));
    },{kind,base,exportPrefix,expected});
    await page.waitForLoadState("networkidle",{timeout:30000});
    const wire=resources.slice(before).filter(r=>r.path.startsWith(prefix+exportPrefix)),extraBytes=wire.reduce((n,r)=>n+r.bytes,0);
    receipt.transfers[kind]={decoded,wire,extraBytes,extraRequests:wire.length,hypotheticalCombinedBytes:bytes+extraBytes,hypotheticalCombinedRequests:requests+wire.length,combinedWireHeadroom:2250*1024-bytes-extraBytes,combinedRequestHeadroom:140-requests-wire.length,scope:"Standalone transfer+actual browser decode after signed page ready; not integrated startup or cold bell timing"};save();console.log("STANDALONE_ASSET_TRANSFER",kind,JSON.stringify(receipt.transfers[kind]));
    assert.equal(wire.length,4);assert.equal(new Set(wire.map(x=>x.path)).size,4);
    for(let i=0;i<decoded.length;i++){assert.deepEqual(decoded[i].dimensions,[expected[i].width,expected[i].height]);assert.equal(decoded[i].decodedBytes,expected[i].width*expected[i].height*4);assert.equal(decoded[i].sha,expected[i].sha,"Actual delivered and decoded "+kind+" RGBA differs");}
    assert(bytes+extraBytes<=2250*1024&&requests+wire.length<=140,"Hypothetical wire/request addition exceeds existing cap");
   }catch(e){fail("transfer-"+kind,e);}
  }
  // Explicit design-only gate: no alternate artwork is linked or written.
  // Actual default source identity already matched signed bytes, pathname and dimensions.
  const allowed={url:new URL(artPath,base).href,sha:artSha,natural:[1672,941]};
  const matches=x=>x.url===allowed.url&&x.sha===allowed.sha&&Array.isArray(x.natural)&&x.natural.length===2&&x.natural[0]===1672&&x.natural[1]===941;
  const actual={url:new URL(receipt.source.path,origin).href,sha:sha(readFileSync(resolve(site,artPath))),natural:receipt.source.natural};
  const model=[{kind:"actual signed default",input:actual,expected:true},{kind:"other artwork path",input:{...actual,url:new URL("assets/darshan-artworks.json",base).href},expected:false},{kind:"unknown bytes",input:{...actual,sha:"0".repeat(64)},expected:false},{kind:"wrong native size",input:{...actual,natural:[1672,940]},expected:false},{kind:"query alias",input:{...actual,url:actual.url+"?changed=1"},expected:false},{kind:"unrelated origin",input:{...actual,url:"https://invalid.example/"+artPath},expected:false}].map(x=>({...x,matched:matches(x.input)}));
  assert(model.every(x=>x.matched===x.expected));
  receipt.sourceBinding={allowed:{path:"/devotional/"+artPath,sha:artSha,natural:[1672,941]},diagnosticPredicateModel:model.map(({kind,expected,matched})=>({kind,expected,matched})),fallback:"Future lookup only when exact source identity matches all fields; otherwise existing native reconstruction, no assets or overlays attached to alternate artwork. Current chooser source is separate modal; no implementation or certification of future fallback."};
  receipt.budgetBlocked=g.blocked;save();
 }catch(e){fail("art-family-and-transfer",e);}finally{await g.ctx.close();}
}finally{await browser.close();await new Promise(r=>server.close(r));save();}
console.log("EXPORT_AGGREGATE",JSON.stringify({failures:receipt.failures,rawBytes:receipt.rawBytes,pngBytes:receipt.pngBytes,rawGzipBytes:receipt.rawGzipBytes,priorStrict50msHeld:true,physicalHiddenHeld:true,diagnosticOnly:true}));
assert.equal(receipt.failures.length,0,"Native export/decoder/budget evidence failed, no product qualification");
