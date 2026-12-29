/* Historical exact artifact compositor ownership diagnostic only. No production source edits. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer,request as httpRequest} from "node:http";
import {createRequire} from "node:module";
import {createReadStream,statSync,mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {inflateSync} from "node:zlib";
import {chromium} from "playwright";
assert(process.env.HDC_SEASON_BASELINE_SITE_DIR,"exact restored live artifact required");
const out=resolve("work/phase1-seasonal-pager"),prefix="/devotional/";
mkdirSync(out,{recursive:true});
const types={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".wasm":"application/wasm",".xml":"text/xml"};
const media=/\.(?:mp3|mp2|mpga|wav|wave|ogg|oga|ogv|ogx|opus|aac|m4a|m4b|m4p|flac|alac|aif|aiff|aifc|au|snd|ac3|eac3|amr|caf|ape|wve|wma|ra|mid|midi|mka|mp4|m4v|mpeg|mpg|mpeg4|m2v|webm|mov|qt|avi|mkv|wmv|flv|f4v|3gp|3g2|rm|rmvb|ts|m2ts|mts|m3u|m3u8|mpd|vtt|srt|ass|ssa|smi|sami|ttml|dfxp)$/i;
const mediaAccept=value=>/(?:^|[\s,;])(?:audio|video)\//i.test(String(value||""))||/(?:^|[\s,;])application\/(?:ogg|vnd\.apple\.mpegurl|x-mpegurl|dash\+xml)(?:$|[\s,;])/i.test(String(value||""));
const mediaDestination=value=>/^(?:audio|video|track|media)$/i.test(String(value||""));
function rejectedMedia(path,accept,destination){let decoded;try{decoded=decodeURIComponent(path);}catch{return true;}return media.test(decoded)||mediaAccept(accept)||mediaDestination(destination);}
for(const [path,accept,dest,expected]of [
 ["/x.MP3","","",true],["/x.aiff","","",true],["/x.mpga","","",true],["/x.ogv","","",true],["/x%2Em4b","","",true],["/x.m3u8","","",true],["/x.mpd","","",true],["/x.ttml","","",true],["/asset","audio/*","",true],["/asset","application/json, video/mp4;q=0.8","",true],["/asset","","media",true],["/asset","","track",true],["/image.webp","image/webp","image",false],["/find","text/html","document",false],["/script.js","*/*","script",false]
])assert.equal(rejectedMedia(path,accept,dest),expected);
function localMediaRoute(host,route){const req=route.request(),u=new URL(req.url()),h=req.headers(),local=u.origin===new URL(host.base).origin&&u.protocol==="http:"&&u.pathname.startsWith(prefix);return local&&req.method()==="GET"&&!rejectedMedia(u.pathname,h.accept,req.resourceType())&&!mediaDestination(h["sec-fetch-dest"])?route.continue():route.abort();}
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
const [candidate,baseline]=await Promise.all([host("site"),host(process.env.HDC_SEASON_BASELINE_SITE_DIR)]);
assert(process.env.HDC_CANDIDATE_MANIFEST&&process.env.HDC_BASELINE_MANIFEST,"Signed source manifest witnesses required");
Object.assign(candidate,{root:resolve("site"),manifest:JSON.parse(readFileSync(process.env.HDC_CANDIDATE_MANIFEST,"utf8"))});Object.assign(baseline,{root:resolve(process.env.HDC_SEASON_BASELINE_SITE_DIR),manifest:JSON.parse(readFileSync(process.env.HDC_BASELINE_MANIFEST,"utf8"))});
assert.equal(createHash("sha256").update(readFileSync(process.env.HDC_BASELINE_MANIFEST)).digest("hex"),"ecedbd430e8198dbb68fb1be129cdff3ef401f7da383984e6d3f87010425c882");
assert.equal(createHash("sha256").update(readFileSync(process.env.HDC_CANDIDATE_MANIFEST)).digest("hex"),"fba8a66aa9b1b41bf2e249a561b9ab0df26db50b9b3c7b7096ad3d8d54f40216");
assert.deepEqual(baseline.manifest.context,{commit:"7106129dca7673f283415a7ee904a3928c4f54ee",run:"52516622847",attempt:"1"});assert.deepEqual(candidate.manifest.context,{commit:"d8d9d8ed051e286eb912821b5e6677ef48578648",run:"52526549839",attempt:"1"});
const browser=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"},args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
assert.equal(browser.version(),"151.0.7922.34","Original locked engine for every visual/pixel/route scene gate");
const modulePath="javascripts/hdc-seasonal-layer.mjs";
// Separate CDP layer observer: no Canvas/WebGL method wrapping, no
// renderer flags or DOM mutation. Plain screenshots remain unobserved.
let observeArm=false;
const layerStates=[];
async function startLayerObserver(page){
 const session=await page.context().newCDPSession(page);
 const state={session,events:[],latest:[],overflow:0,seq:0,lastCaptured:0,errors:[]};
 const add=e=>{if(state.events.length>=2000){state.overflow++;return;}state.events.push({seq:++state.seq,...e});};
 session.on("LayerTree.layerTreeDidChange",({layers})=>{
  state.latest=layers||[];
  add({kind:"tree",layers:state.latest.map(l=>({layerId:l.layerId,parentLayerId:l.parentLayerId??null,backendNodeId:l.backendNodeId??null,offsetX:l.offsetX,offsetY:l.offsetY,width:l.width,height:l.height,drawsContent:l.drawsContent,invisible:l.invisible??false,paintCount:l.paintCount,transform:l.transform??null}))});
 });
 session.on("LayerTree.layerPainted",({layerId,clip})=>add({kind:"paint",layerId,clip}));
 try{await session.send("LayerTree.enable");await session.send("DOM.enable");}catch(e){state.errors.push(String(e.message));}
 return state;
}
async function captureLayerState(x,selector,tag){
 if(!x.layer)return;
 const state=x.layer,session=state.session,errors=[...state.errors],owners={},snapshots=[];
 // Timestamped passive layer events before this screenshot-specific query.
 const beforeEvents=state.events.length,events=state.events.slice(state.lastCaptured,beforeEvents),tree=state.latest.map(l=>({...l}));state.lastCaptured=beforeEvents;
 try{
  const {root}=await session.send("DOM.getDocument",{depth:0,pierce:false});
  const {nodeId}=await session.send("DOM.querySelector",{nodeId:root.nodeId,selector});
  if(!nodeId)throw Error("Actual figure node unavailable");
  const {node}=await session.send("DOM.describeNode",{nodeId,depth:-1,pierce:false});
  const roleIds=new Set(),roles={};
  const noteRole=n=>{if(!Number.isInteger(n?.backendNodeId))return;roleIds.add(n.backendNodeId);const attrs=n.attributes||[],a={};for(let i=0;i<attrs.length;i+=2)if(["id","class"].includes(attrs[i]))a[attrs[i]]=attrs[i+1];roles[n.backendNodeId]={nodeName:n.nodeName,...a};};
  const walk=n=>{if(!n)return;noteRole(n);for(const c of n.children||[])walk(c);for(const c of n.pseudoElements||[])walk(c);};
  walk(node);const subtreeIds=new Set(roleIds);
  for(let parent=node.parentId,depth=0;parent&&depth<5;depth++){
   const {node:p}=await session.send("DOM.describeNode",{nodeId:parent,depth:0,pierce:false});noteRole(p);parent=p.parentId;
  }
  const props=["display","visibility","opacity","position","z-index","isolation","mix-blend-mode","transform","will-change","contain","filter","mask-image","clip-path","overflow","background-image","object-fit","object-position"];
  const snapshot=await session.send("DOMSnapshot.captureSnapshot",{computedStyles:props,includePaintOrder:true,includeDOMRects:true});
  const doc=snapshot.documents[0],strings=snapshot.strings;
  if(doc){
   const {nodes,layout}=doc;
   let ancestor=nodes.backendNodeId.indexOf(node.backendNodeId);
   for(let depth=0;ancestor>=0&&depth<5;depth++){ancestor=nodes.parentIndex[ancestor];if(ancestor>=0&&Number.isInteger(nodes.backendNodeId[ancestor]))roleIds.add(nodes.backendNodeId[ancestor]);}
   for(let i=0;i<layout.nodeIndex.length;i++){
    const ni=layout.nodeIndex[i],backendNodeId=nodes.backendNodeId[ni];
    if(!roleIds.has(backendNodeId))continue;
    // Retain only actual figure-related node metadata (no page text).
    owners[backendNodeId]={...roles[backendNodeId],nodeName:strings[nodes.nodeName[ni]],bounds:layout.bounds[i],paintOrder:layout.paintOrders?.[i]??null,styles:Object.fromEntries(props.map((p,j)=>[p,strings[layout.styles[i][j]]??null]))};
   }
  }
  const related=tree.filter(l=>roleIds.has(l.backendNodeId));
  if(!related.length)errors.push("No compositing layer assigned to figure subtree/ancestor; owner unresolved");
  for(const l of related.slice(0,16)){
   try{
    const reason=await session.send("LayerTree.compositingReasons",{layerId:l.layerId});
    owners[l.backendNodeId]={...owners[l.backendNodeId],layerId:l.layerId,reason};
   }catch(e){errors.push("reason:"+String(e.message));}
   // Snapshot replay is a diagnostic bitmap, not physical presentation.
   // Only after the actual screenshot; no readPixels or renderer changes.
   const replayStage=/^(?:darshan|home)-1440/.test(tag)?/-(?:original|neutral|active|next|restored)$/.test(tag):/-(?:original|neutral)$/.test(tag);
   if(!replayStage||!subtreeIds.has(l.backendNodeId)||!l.drawsContent||l.invisible||snapshots.length>=3)continue;
   let snapshotId;
   try{
    ({snapshotId}=await session.send("LayerTree.makeSnapshot",{layerId:l.layerId}));
    const {dataURL}=await session.send("LayerTree.replaySnapshot",{snapshotId,scale:1});
    if(typeof dataURL!=="string"||!dataURL.startsWith("data:image/png;base64,"))throw Error("Layer replay PNG unavailable");
    const bytes=Buffer.from(dataURL.slice("data:image/png;base64,".length),"base64");
    const decoded=png(bytes),file=tag+"-base-layer-"+snapshots.length+".png";writeFileSync(resolve(out,file),bytes);
    snapshots.push({layerId:l.layerId,backendNodeId:l.backendNodeId,file,encodedBytes:bytes.length,sha256:pixelSHA(bytes),w:decoded.w,h:decoded.h});
   }catch(e){errors.push("snapshot:"+String(e.message));}
   finally{if(snapshotId)try{await session.send("LayerTree.releaseSnapshot",{snapshotId});}catch(e){errors.push("snapshot-release:"+String(e.message));}}
  }
 }catch(e){errors.push(String(e.message));}
 const receipt={tag,tree,owners,snapshots,events,overflow:state.overflow,errors};
 layerStates.push(receipt);
 console.log("LAYER_STATE",tag,JSON.stringify({treeCount:tree.length,events:beforeEvents,paintEvents:receipt.events.filter(e=>e.kind==="paint").length,related:Object.keys(owners).length,snapshots,overflow:receipt.overflow,errors}));
 check(tag+" actual passive layer observation available/bounded",()=>assert(tree.length>0&&Object.keys(owners).length>0&&receipt.overflow===0&&!receipt.errors.length),{errors});
}
const diagnosticStates=[];
async function diagnosticState(x,host,selector,tag){
 const actual=await x.page.evaluate(sel=>{
  const f=document.querySelector(sel);if(!f)return {missing:true};
  const path=value=>{try{const u=new URL(value,location.href);return u.protocol==="blob:"?"same-origin-derived-blob":u.origin===location.origin?u.pathname:"nonlocal-"+u.protocol;}catch{return "invalid";}};
  const r=e=>{let q=e.getBoundingClientRect();return [q.x,q.y,q.width,q.height]};
  const shape=e=>{const c=getComputedStyle(e),b=c.backgroundImage.replace(/url\((["']?)(.*?)\1\)/g,(_,q,u)=>"url("+path(u)+")");return {tag:e.tagName,cls:e.className?.baseVal??e.className,rect:r(e),client:[e.clientWidth,e.clientHeight],box:e.getClientRects().length,display:c.display,visibility:c.visibility,opacity:c.opacity,backgroundImage:b,backgroundSize:c.backgroundSize,backgroundPosition:c.backgroundPosition,objectFit:c.objectFit,objectPosition:c.objectPosition,filter:c.filter,transform:c.transform,mask:c.maskImage,clip:c.clipPath,borderRadius:c.borderRadius,z:c.zIndex,dataset:{...e.dataset},before:[getComputedStyle(e,"::before").content,getComputedStyle(e,"::before").opacity],after:[getComputedStyle(e,"::after").content,getComputedStyle(e,"::after").opacity]};};
  const parents=[];for(let e=f.parentElement;e&&parents.length<5;e=e.parentElement)parents.push(shape(e));
  const notes=[...f.closest("section,.sc-room-rail,.ghat-home-frame")?.querySelectorAll(".hdc-moon-phase-note,.reader-light-status")||[]].map(e=>({text:e.textContent.trim(),dataset:{...e.dataset}}));
  return {figure:shape(f),parents,images:[...f.querySelectorAll("img")].map(i=>({...shape(i),source:path(i.currentSrc||i.src),natural:[i.naturalWidth,i.naturalHeight],complete:i.complete})),canvases:[...f.querySelectorAll("canvas")].map(c=>({...shape(c),backing:[c.width,c.height]})),notes,root:{visibility:document.visibilityState,focused:document.hasFocus(),fonts:document.fonts.status,reduced:matchMedia("(prefers-reduced-motion:reduce)").matches,devicePixelRatio,scroll:[scrollX,scrollY],date:new Date().toISOString(),room:document.documentElement.dataset.roomActive},weather:[...document.querySelectorAll(".hdc-season-layer")].map(shape),panchang:[...document.querySelectorAll("[data-panchang-status]")].map(e=>({state:e.dataset.state,text:e.textContent.trim()})),trace:window.__phase2DiagnosticTrace?.()||null};
 },selector);
 const witnesses={},traceWitnesses={};
 const add=(value,target=witnesses)=>{if(typeof value!=="string"||!value.startsWith(prefix)||rejectedMedia(value,"",""))return;const key=value.slice(prefix.length),entry=host.manifest.files[key],file=resolve(host.root,key);if(!entry||!file.startsWith(host.root+sep))return;const bytes=readFileSync(file);assert.equal(bytes.length,entry.size);assert.equal(createHash("sha256").update(bytes).digest("hex"),entry.sha256);target[key]=entry;};
 for(const i of actual.images||[])add(i.source);
 function visit(o,target){if(!o||typeof o!=="object")return;for(const [k,v] of Object.entries(o)){if(k==="src"||k==="source")add(v,target);if(k==="backgroundImage"&&typeof v==="string")for(const u of v.matchAll(/url\(([^)]+)\)/g))add(u[1],target);if(typeof v==="object")visit(v,target);}}
 visit({...actual,trace:null},witnesses);visit(actual.trace,traceWitnesses);
 const requests=x.requests.map(v=>new URL(v));const actualExternal=requests.filter(u=>/^https?:$/.test(u.protocol)&&u.origin!==new URL(host.base).origin).length,actualMedia=requests.filter(u=>rejectedMedia(u.pathname,"","")).length;
 check(tag+" no external/media request attempt",()=>assert(actualExternal===0&&actualMedia===0),{actualExternal,actualMedia});
 const item={tag,actual,witnesses,traceWitnesses};diagnosticStates.push(item);
 console.log("CAUSAL_STATE",tag,JSON.stringify({figure:actual.figure,images:actual.images,canvases:actual.canvases,notes:actual.notes,traceCount:actual.trace?.events?.length??0,overflow:actual.trace?.overflow??0,witnesses,traceWitnesses}));
 // Layer observations are separately recorded after actual raw screenshots.
}

const scenes=[
 ["welcome","#welcome","#welcome .ghat-home-frame > figure",false],
 ["darshan","#darshan","#darshan .temple-shot",false],
 ["panchang","#panchang","#panchang .feature-art",false],
 ["library","#library","#library .feature-art",false],
 ["reader","#reader","#reader .reader-lamp-scene",false],
 ["find","#find","#find .feature-art",false],
 ["panchang","panchang/",".sc-room-gateway.sc-room-calendar .sc-rail-art",true],
 ["library","library/",".sc-room-gateway.sc-room-library .sc-rail-art",true],
 ["reader","reader/",".sc-reader-hub-hero .reader-lamp-scene",true],
 ["find","find/",".sc-room-gateway.sc-room-discovery .sc-rail-art",true],
 ["tools","tools/",".dhc-chamber-art",true]
];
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
const pixelSHA=b=>createHash("sha256").update(png(b).data).digest("hex");
function diff(a,b,zones=null){
 a=png(a);b=png(b);assert.deepEqual([a.w,a.h,a.channels],[b.w,b.h,b.channels],"art rectangle and PNG format");
 let changed=0,outside=0,max=0;const {w,h,channels}=a;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=0,k=(y*w+x)*channels;for(let i=0;i<channels;i++)m=Math.max(m,Math.abs(a.data[k+i]-b.data[k+i]));
  if(!m)continue;changed++;max=Math.max(max,m);
  if(zones&&!zones.some(([l,t,r,b])=>x>=l-2&&x<=r+2&&y>=t-2&&y<=b+2))outside++;
 }return {changed,outside,max,w,h};
}
const evidence=[],checks=[],caseFailures=[];
function check(label,fn,detail={}){try{fn();checks.push({label,ok:true,detail});return true;}catch(e){checks.push({label,ok:false,detail,error:e.message});console.error("STRICT_CHECK_FAILED",label,e.message);return false;}}
async function runCase(tag,fn){try{await fn();}catch(e){caseFailures.push({tag,error:e.message});console.error("CASE_FAILED",tag,e.message);}}
const backendSession=await browser.newBrowserCDPSession();const gpu=await backendSession.send("SystemInfo.getInfo");const backend={devices:gpu.gpu.devices.map(d=>({vendorString:d.vendorString,deviceString:d.deviceString})),renderer:gpu.gpu.auxAttributes?.glRenderer,vendor:gpu.gpu.auxAttributes?.glVendor,version:gpu.gpu.auxAttributes?.glVersion,features:gpu.gpu.featureStatus};await backendSession.detach();console.log("RENDER_BACKEND",JSON.stringify(backend));
async function open(host,path,width,date,reduced="reduce"){
 const context=await browser.newContext({viewport:{width,height:950},deviceScaleFactor:1,timezoneId:"Asia/Kolkata",reducedMotion:reduced,serviceWorkers:"block"});
 const page=await context.newPage(),errors=[],requests=[];page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>requests.push(r.url()));
 await context.route("**/*",r=>localMediaRoute(host,r));
 await page.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}}},Date.parse(date+"T12:00:00Z"));
 const layer=observeArm?await startLayerObserver(page):null;
 await page.goto(host.base+path,{waitUntil:"domcontentloaded"});
 return {page,context,errors,requests,layer};
}
async function ready(x,selector){
 let art=x.page.locator(selector).first();await art.waitFor({state:"visible",timeout:30000});await art.scrollIntoViewIfNeeded();
 await x.page.evaluate(async s=>{await document.fonts.ready;const f=document.querySelector(s);for(const i of f?.querySelectorAll("img")||[]){if(i.decode)await i.decode().catch(()=>{});}},selector);
 // Fixed readiness observation: direct calendar's source canvas can settle
 // after scrolling. No retries or tolerance; two control frames must match.
 await x.page.waitForTimeout(1800);return art;
}
async function assertHomeNeutralReady(x,date,host){
 const selector="#welcome .ghat-home-frame > figure",instant=new Date(date+"T12:00:00Z").toISOString();
 await x.page.waitForFunction(({selector,instant})=>{const f=document.querySelector(selector),note=f?.closest(".ghat-home-frame")?.querySelector(".hdc-moon-phase-note"),grade=f?.querySelector(".hdc-sky-grade-canvas"),moon=f?.querySelector(".hdc-moon-phase-canvas"),imgs=[...(f?.querySelectorAll("img")||[])];return document.fonts.status==="loaded"&&imgs.length>0&&imgs.every(i=>i.complete&&i.naturalWidth>0)&&note?.dataset.moonInstant===instant&&grade&&!grade.hidden&&grade.width>0&&grade.height>0&&moon&&moon.width>0&&moon.height>0;},{selector,instant},{timeout:15000});
 const state=()=>x.page.evaluate(s=>{const f=document.querySelector(s),r=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};return {figure:r(f),scroll:[scrollX,scrollY],images:[...f.querySelectorAll("img")].map(i=>[i.currentSrc||i.src,i.naturalWidth,i.naturalHeight,...r(i)]),canvas:[...f.querySelectorAll("canvas")].map(c=>[c.className,c.hidden,c.width,c.height,...r(c)]),phase:{...f.closest(".ghat-home-frame").querySelector(".hdc-moon-phase-note").dataset},weather:document.querySelectorAll(".hdc-season-layer").length,running:f.querySelectorAll(".hdc-hero-light[data-running]").length,visible:document.visibilityState};},selector);
 const first=await state();await x.page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const second=await state();assert.deepEqual(first,second,"Exact Home neutral renderer state stable across two completed frames");assert.equal(second.weather,0);assert.equal(second.running,0);assert.equal(second.visible,"visible");
 const sourceWitness=second.images.map(([src,w,h])=>{const u=new URL(src),key=u.pathname.slice(prefix.length),entry=host.manifest.files[key];assert.equal(u.origin,new URL(host.base).origin);assert(u.pathname.startsWith(prefix)&&entry);const bytes=readFileSync(resolve(host.root,key));const sha256=createHash("sha256").update(bytes).digest("hex");assert.equal(bytes.length,entry.size);assert.equal(sha256,entry.sha256);return {key,w,h,sha256,size:bytes.length};});
 const imageRequests=await x.page.evaluate(()=>performance.getEntriesByType("resource").filter(e=>new URL(e.name).origin===location.origin&&/\.(?:webp|png|jpg)$/i.test(new URL(e.name).pathname)).map(e=>({path:new URL(e.name).pathname,complete:e.responseEnd>0,encoded:e.encodedBodySize})));console.log("HOME_NEUTRAL_READY",JSON.stringify({date,figure:second.figure,canvas:second.canvas,phase:second.phase,sourceWitness,imageRequests}));
 return {state,stable:second};
}
async function snap(art,name,x,selector){let b=await art.screenshot({animations:"disabled"});writeFileSync(resolve(out,name+".png"),b);if(x&&selector)await captureLayerState(x,selector,name);return b;}
async function visual(scene,width,date,tag){
 const [id,path,selector,direct]=scene;let before=null,after=null;
 try{
  // Hosted diagnostic 52365273984 reproduced identical baseline-to-baseline
  // 5006-pixel mismatch with simultaneous pages; one foreground page at a
  // time retains the real existing mobile eyebrow in exactly both artifacts.
  before=await open(baseline,path,width,date);await before.page.bringToFront();
  const b=await ready(before,selector);
  assert.equal(await before.page.evaluate(()=>document.visibilityState),"visible",tag+" baseline foreground visibility");
  const baseState=id==="welcome"?await assertHomeNeutralReady(before,date,baseline):null;const base=await snap(b,tag+"-original",before,selector),baselineControl=await snap(b,tag+"-original-control",before,selector);if(baseState){const post=await baseState.state();check(tag+" exact renderer state retained across baseline pair",()=>assert.deepEqual(post,baseState.stable),{post});}
  await diagnosticState(before,baseline,selector,tag+"-baseline-neutral");
  const baseRepeat=diff(base,baselineControl);check(tag+" baseline same-page control",()=>assert.equal(baseRepeat.changed,0),{...baseRepeat,firstSHA:pixelSHA(base),secondSHA:pixelSHA(baselineControl)});
  const captionCase=tag==="panchang-home-390";
  if(captionCase){console.log("INTENTIONAL_APPROVED_BELOW_ART_BASELINE",tag);await snap(before.page.locator("#panchang .gallery").first(),tag+"-gallery-original");}
  await before.context.close();const beforeErrors=before.errors;before=null;
  after=await open(candidate,path,width,date);await after.page.bringToFront();
  const a=await ready(after,selector);
  assert.equal(await after.page.evaluate(()=>document.visibilityState),"visible",tag+" candidate foreground visibility");
  const candidateState=id==="welcome"?await assertHomeNeutralReady(after,date,candidate):null;const neutral=await snap(a,tag+"-neutral",after,selector),control=await snap(a,tag+"-control",after,selector);if(candidateState){const post=await candidateState.state();check(tag+" exact renderer state retained across candidate pair",()=>assert.deepEqual(post,candidateState.stable),{post});}
  if(captionCase){
   await snap(after.page.locator("#panchang .gallery").first(),tag+"-gallery-neutral");
   // Owner approved a deliberate new below-art baseline. The dedicated 24+8
   // caption harness verifies exact protected asset/decode/renderer/geometry
   // and actual visible labels. Do not claim old cross-topology raster equality.
   console.log("CAPTION_NEW_LAYOUT_RASTER_OBSERVATION",tag,JSON.stringify(diff(base,neutral)));
   await a.scrollIntoViewIfNeeded();
  }else{const crossNeutral=diff(base,neutral);check(tag+" exact live neutral pixels",()=>assert.equal(crossNeutral.changed,0),{...crossNeutral,baselineSHA:pixelSHA(base),candidateSHA:pixelSHA(neutral)});}
  await diagnosticState(after,candidate,selector,tag+"-candidate-neutral");
  const candidateRepeat=diff(neutral,control);check(tag+" baseline control",()=>assert.equal(candidateRepeat.changed,0),{...candidateRepeat,firstSHA:pixelSHA(neutral),secondSHA:pixelSHA(control)});
  const geometry=await after.page.evaluate(async ([id,selector,direct,date])=>{
   const {SCENES,paintSeasonLayer}=await import("/devotional/javascripts/hdc-seasonal-layer.mjs");
   const {getHeroSeasonState}=await import("/devotional/assets/panchang/hero-season-state.mjs");
   const data=SCENES.find(x=>x.id===id&&!!x.direct===direct),f=document.querySelector(selector),fr=f.getBoundingClientRect();assertLocal(!!data);
   function assertLocal(v){if(!v)throw Error("Missing exact source mask");}
   let r=fr;
   if(data.background){const css=getComputedStyle(f);assertLocal(css.backgroundSize==="contain"&&css.backgroundPosition==="50% 50%"&&css.backgroundImage.includes(data.background));const scale=Math.min(r.width/620,r.height/413),w=620*scale,h=413*scale;r={left:r.left+(r.width-w)/2,top:r.top+(r.height-h)/2,width:w,height:h};}
   else if(!data.figure){const img=f.querySelector("img");assertLocal(img?.naturalWidth);if(data.native)assertLocal(img.naturalWidth===data.native[0]&&img.naturalHeight===data.native[1]);r=img.getBoundingClientRect();}
   const [l,t,rr,bb]=data.mask,q={left:r.left+r.width*l,top:r.top+r.height*t,width:r.width*(rr-l),height:r.height*(bb-t)};
   const p=f.parentElement,pr=p.getBoundingClientRect(),portal=data.portal||getComputedStyle(p).position==="static",cv=document.createElement("canvas");
   cv.className="hdc-season-layer";cv.dataset.scene=id;cv.setAttribute("aria-hidden","true");cv.toggleAttribute("data-portal",!!portal);
   // Controlled painter under reduced motion to freeze original scene. Only
   // test canvas display is overridden; no source style/asset/renderer changes.
   cv.style.setProperty("display","block","important");
   Object.assign(cv.style,{left:(portal?q.left:q.left-pr.left-p.clientLeft+p.scrollLeft)+"px",top:(portal?q.top:q.top-pr.top-p.clientTop+p.scrollTop)+"px",width:q.width+"px",height:q.height+"px"});
   const scale=Math.min(1,1100/q.width,700/q.height);cv.width=Math.max(1,Math.round(q.width*scale));cv.height=Math.max(1,Math.round(q.height*scale));(portal?document.body:p).append(cv);
   assertLocal(getComputedStyle(cv).pointerEvents==="none");
   const s=getHeroSeasonState(new Date(date+"T12:00:00Z"),{latitude:28.61,longitude:77.21,timezone:"Asia/Kolkata"});
   const homeZones=[[.50,.075,.67,.25],[.89,.065,.975,.37],[.835,.805,.98,.955]],actual=cv.getBoundingClientRect();
   if(id==="welcome"){
    assertLocal(JSON.stringify(data.mask)===JSON.stringify([.50,.065,.98,.955]));
    assertLocal(actual.left>=fr.left+fr.width*.50-1&&actual.top>=fr.top+fr.height*.065-1);
    assertLocal(actual.right<=fr.left+fr.width*.98+1&&actual.bottom<=fr.top+fr.height*.955+1);
    assertLocal(actual.top>fr.top+2);
   }
   // Exact hosted isolated diagnosis 52357218610 reproduced the default
   // readback observer effect; production-display context is never read.
   // Separate CPU backing witness is explicit from FIRST context creation.
   let backingCanvas=null,backingCtx=null;
   if(id==="welcome"){
    backingCanvas=document.createElement("canvas");backingCanvas.width=cv.width;backingCanvas.height=cv.height;
    backingCtx=backingCanvas.getContext("2d",{willReadFrequently:true});assertLocal(backingCtx?.getContextAttributes().willReadFrequently===true);
   }
   window.__testSeasonPhase=async phase=>{
    const ctx=cv.getContext("2d");paintSeasonLayer(ctx,cv.width,cv.height,id,s,phase);
    if(id!=="welcome")return null;
    paintSeasonLayer(backingCtx,backingCanvas.width,backingCanvas.height,id,s,phase);
    const pixels=backingCtx.getImageData(0,0,backingCanvas.width,backingCanvas.height).data,epsX=(rr-l)/cv.width,epsY=(bb-t)/cv.height;
    let painted=0,outside=0;
    for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++)if(pixels[(y*cv.width+x)*4+3]){
     painted++;const u=l+(x+.5)*epsX,v=t+(y+.5)*epsY;
     if(!homeZones.some(([x0,y0,x1,y1])=>u>=x0-epsX&&u<=x1+epsX&&v>=y0-epsY&&v<=y1+epsY))outside++;
    }
    assertLocal(painted>0&&outside===0);
    const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",pixels))).map(n=>n.toString(16).padStart(2,"0")).join("");
    return {painted,outside,sha256};
   };
   const firstBacking=await window.__testSeasonPhase(0);
   return {zones:id==="welcome"?homeZones.map(([l,t,r,b])=>[l*fr.width,t*fr.height,r*fr.width,b*fr.height]):[[q.left-fr.left,q.top-fr.top,q.left-fr.left+q.width,q.top-fr.top+q.height]],physical:[actual.left-fr.left,actual.top-fr.top,actual.width,actual.height],firstBacking};
  },[id,selector,direct,date]);
  const first=await snap(a,tag+"-active",after,selector);const nextBacking=await after.page.evaluate(()=>window.__testSeasonPhase(1));const next=await snap(a,tag+"-next",after,selector);
  const repeatBacking=await after.page.evaluate(()=>window.__testSeasonPhase(0));const repeat=await snap(a,tag+"-repeat",after,selector);
  await after.page.evaluate(()=>{document.querySelector(".hdc-season-layer").remove();delete window.__testSeasonPhase;});
  const restored=await snap(a,tag+"-restored",after,selector),active=diff(neutral,first,geometry.zones),motion=diff(first,next,geometry.zones);
  console.log("MEASURE",tag,JSON.stringify({active,motion,geometry,nextBacking,repeatBacking,replay:diff(first,repeat),restored:diff(neutral,restored)}));
  check(tag+" bounded visible effect",()=>assert.ok(active.changed>0&&active.outside===0),active);
  check(tag+" bounded temporal effect",()=>assert.equal(motion.outside,0),motion);
  if(["welcome","panchang"].includes(id))check(tag+" moving seasonal weather",()=>assert.ok(motion.changed>0),motion);else check(tag+" static indoor light",()=>assert.equal(motion.changed,0),motion);
  const replay=diff(first,repeat),restoredNeutral=diff(neutral,restored);
  check(tag+" same phase replay",()=>assert.equal(replay.changed,0),replay);
  if(id==="welcome"){
   check(tag+" separate CPU backing exact replay",()=>assert.deepEqual(geometry.firstBacking,repeatBacking));
   check(tag+" separate CPU backing temporal motion",()=>assert.notEqual(geometry.firstBacking.sha256,nextBacking.sha256));
  }
  check(tag+" restored neutral",()=>assert.equal(restoredNeutral.changed,0),restoredNeutral);
  check(tag+" runtime errors",()=>assert.deepEqual(after.errors,[]));check(tag+" baseline runtime errors",()=>assert.deepEqual(beforeErrors,[]));
  check(tag+" no weather forecast/geolocation endpoint",()=>assert(!after.requests.some(u=>/weatherapi|openweather|geolocation/i.test(u))));
  evidence.push({tag,active,motion,neutral:captionCase?"intentional new caption design; separate 24+8 evidence required":diff(base,neutral),replay,restored:restoredNeutral});console.log("CASE_MEASURED",tag,active,motion);
 }finally{if(after){try{await diagnosticState(after,candidate,selector,tag+"-candidate-final");}finally{await after.context.close();}}if(before){try{await diagnosticState(before,baseline,selector,tag+"-baseline-final");}finally{await before.context.close();}}}
}

// Fixed actual failed/incomplete cases plus predeclared positive controls only.
// Every case executes plain first and observer second, never select samples.
const diagnosticCases=[
 [scenes[5],1440,"2027-01-28","find-home-1440"],
 [scenes[1],1440,"2027-01-28","darshan-1440"],
 [scenes[4],390,"2027-01-28","reader-home-390"],
 [scenes[0],1440,"2027-08-01","home-1440-2027-08-01"]
];
const captures=["original","original-control","neutral","control","active","next","repeat","restored"],comparisons=[];
try{
 for(const [scene,width,date,tag] of diagnosticCases){
  for(const arm of ["plain","observed"]){observeArm=arm==="observed";await runCase(tag+"-"+arm,()=>visual(scene,width,date,tag+"-"+arm));}
  for(const phase of ["baseline-neutral","candidate-neutral","candidate-final"]){const query=arm=>diagnosticStates.find(x=>x.tag===tag+"-"+arm+"-"+phase);const p=query("plain"),o=query("observed");if(!p||!o){check(tag+" "+phase+" both fixed state witnesses",()=>assert.fail("Missing state witness"));continue;}const strip=x=>{const {trace,...actual}=x.actual;return {actual,witnesses:x.witnesses};};check(tag+" "+phase+" exact plain vs observed DOM/phase/source state",()=>assert.deepEqual(strip(p),strip(o)));}
  for(const name of captures){
   const files=["plain","observed"].map(a=>resolve(out,tag+"-"+a+"-"+name+".png"));
   let a,b;try{a=readFileSync(files[0]);b=readFileSync(files[1]);}catch(e){comparisons.push({tag,name,complete:false,error:e.code});check(tag+" "+name+" both fixed captures present",()=>assert.fail("Incomplete capture"));continue;}
   let result;try{result=diff(a,b);}catch(e){comparisons.push({tag,name,complete:false,error:e.message});check(tag+" "+name+" exact PNG geometry",()=>assert.fail(e.message));continue;}
   comparisons.push({tag,name,complete:true,plain:pixelSHA(a),observed:pixelSHA(b),...result});
   check(tag+" "+name+" exact plain vs observed raster",()=>assert.equal(result.changed,0),result);
  }
 }
 writeFileSync(resolve(out,"causal-diagnostic-receipt.json"),JSON.stringify({backend,checks,caseFailures,comparisons,states:diagnosticStates,layerStates,evidence},null,2));
 assert(checks.every(c=>c.ok)&&caseFailures.length===0,"Diagnostic strict controls not all satisfied. Never qualify original product or substitute observer raster.");
}finally{await browser.close();await Promise.all([candidate,baseline].map(x=>new Promise(r=>x.server.close(r))));}
