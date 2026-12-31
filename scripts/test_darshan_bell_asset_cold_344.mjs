/* Detached CPU bell patch parity and idle lifecycle, signed live base plus one local source overlay. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
const stableModule=process.env.HDC_SEASON_WORKER_PLAYWRIGHT,stableBrowsers=process.env.HDC_SEASON_WORKER_BROWSERS;
assert(stableModule&&stableBrowsers&&process.env.HDC_SEASON_WORKER_BROWSER_VERSION==='161.0.8219.4');
process.env.PLAYWRIGHT_BROWSERS_PATH=stableBrowsers;
const {chromium}=createRequire(import.meta.url)(stableModule);
const [baselineDir,candidateFile,assetDir]=process.argv.slice(2);
assert(baselineDir&&candidateFile&&assetDir);
const out=resolve('work/darshan-bell-344-asset-cold');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|oga|opus|aac|flac|webm|vtt|srt|m4a|m4v|m4b|m3u8|mpd|mid|midi|aif|aiff|au|alac|avi|mov|mpeg|mpg|mkv|wma|wmv|ts|flv|3gp|3g2|m2ts|m4p|caf|amr|ape|wve|ra|rm|ogv|ogx|mka|m2v)(?:$|[?#])/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const mediaHeaders=h=>/\b(?:audio|video)\//i.test(String(h.accept||''))||/\bapplication\/(?:ogg|vnd\.apple\.mpegurl|x-mpegurl|dash\+xml)\b/i.test(String(h.accept||''))||/^(?:audio|video|track)$/i.test(String(h['sec-fetch-dest']||''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[resolve(baselineDir),resolve(baselineDir)];
const specs=[["bell-clean-403057985705dcc0.png",29783,"b4d1d873e4edc6626cd0845fc5cedc554f1de724608928611a247474875abe58",58,0,131,272,"403057985705dcc0d97e1e4b20a450b3c73d68c72954db785514d1a35392dcd5"],["bell-clean-dfc8c0e5cd0fcd81.png",17600,"9d92abe06c9a196229df0d0b4b3749b79630bf0c8b516a72ac05390bec495097",8,0,98,327,"dfc8c0e5cd0fcd814c2faedbb757b7e57e4b4d55469bc16cd084d045f0dcb206"],["bell-clean-625f22b3a62266ef.png",27666,"1b1c04384088ec627c26504613c73d7bfb83f89cc9b84cf96b6d252e3c25567b",965,0,130,228,"625f22b3a62266ef1fe512f06554eb9ce77bb301c6bba6181650c4f3db56c057"],["bell-clean-d0c895b8adf63c14.png",31677,"2514784bd25f6e0e0bc9cacb3fce0018635285aa567dcf7d9d1ce4e594e1ace9",912,0,107,324,"d0c895b8adf63c14a15e84927c3e44481520d31d5594223a8c23f3a253226d57"]];
const assets=new Map(specs.map((x,i)=>{const b=readFileSync(resolve(assetDir,"patch-"+(i+1)+".png"));assert.equal(b.length,x[1]);assert.equal(sha(b),x[2]);return ["assets/living-light/"+x[0],b];}));

const candidateJS=readFileSync(resolve(candidateFile));assert.equal(blob(candidateJS),'4b2284c659575b9d8ceb5e665ed2e117a697bf53');
const pins=['d52b6de7b367d319cbe24cf46c94b0d9d7330bd8','d52b6de7b367d319cbe24cf46c94b0d9d7330bd8'];
for(let i=0;i<roots.length;i++){
 assert.equal(blob(readFileSync(resolve(roots[i],'javascripts/living-light-ritual.js'))),pins[i]);
 assert.equal(sha(readFileSync(resolve(roots[i],'assets/living-light/c143acafc1a27244.webp'))),'c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574');
}
const baselineJS=readFileSync(resolve(roots[0],"javascripts/living-light-ritual.js"),"utf8");
const candidateText=candidateJS.toString("utf8");
function span(text,start,end){
 assert.equal(text.split(start).length,2);assert.equal(text.split(end).length,2);
 const a=text.indexOf(start),b=text.indexOf(end,a);assert(b>a);return text.slice(a,b);
}
let restored=candidateText;
for(const [candidateStart,oldStart,end] of [
 ["ring.onclick=()=>{","ring.onclick=()=>{","/* Animate the four original source silhouettes"],
 ["// Prepare exact detached patches only","let cleanPlates;","// Every existing strike"],
 ["function ringOriginalBell(clock=null){","function ringOriginalBell(clock=null){"," const started=performance.now();"]
])restored=restored.replace(span(restored,candidateStart,end),span(baselineJS,oldStart,end));
assert.equal(restored.split("syncBellPreparation();\n\nconst bigger=").length,2);
restored=restored.replace("syncBellPreparation();\n\nconst bigger=","\nconst bigger=");
restored=restored.replace('if(t>=bellSwaySeconds||bellVisualStill()||document.hidden||currentRoom!=="darshan"){stopOriginalBell();if(bellVisualStill()){if(reduce.matches||bellRouteMotion?.matches)applyMotion();syncBellPreparation();}return;}','if(t>=bellSwaySeconds||root.hasAttribute("data-still")||document.hidden||currentRoom!=="darshan"){stopOriginalBell();return;}');
assert.equal(restored,baselineJS,"Only explicit bell control/readiness/media spans changed");
const glArgs=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"];
const network=[[],[]],socketCounts=[{},{}],denied=[[],[]];
const socketNames=new Set(['warm-online','warm-offline-before','warm-offline-after','fresh-online','fresh-offline-before','fresh-offline-after']);
function decodePath(value){let path=value;for(let i=0;i<3;i++){const next=decodeURIComponent(path);if(next===path)return path;path=next;}if(/%[0-9a-f]{2}/i.test(path))throw Error('Nested encoded path');return path;}
const servers=await Promise.all(roots.map(async (root,index)=>{
 const s=createServer((req,res)=>{try{
 const u=new URL(req.url,'http://localhost'),path=decodePath(u.pathname);if(req.method!=='GET'||!path.startsWith(prefix)||path.includes('\\')||req.headers.host!=='127.0.0.1:'+s.address().port||media.test(path)||mediaHeaders(req.headers)){denied[index].push('invalid/media');return res.writeHead(404).end();}
 if(path===prefix+'__bell_socket_probe'){const phase=u.searchParams.get('phase');assert(socketNames.has(phase)&&u.searchParams.size===1);socketCounts[index][phase]=(socketCounts[index][phase]||0)+1;return res.writeHead(200,{'Cache-Control':'no-store','Content-Type':'text/plain'}).end('synthetic-noncached');}
 const key=path.slice(prefix.length);network[index].push(key);const file=resolve(root,!key||key.endsWith('/')?key+'index.html':key);
 assert(file.startsWith(root+sep));const bytes=index===1&&assets.has(key)?assets.get(key):index===1&&key==='javascripts/living-light-ritual.js'?candidateJS:readFileSync(file);
 res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':assets.has(key)?'public, max-age=31536000, immutable':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end()}});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));return s;
}));
const bases=servers.map(s=>'http://127.0.0.1:'+s.address().port+prefix);
let browser,headedBrowser;
async function pageFor(index,width,height,{lang='en',size='normal',still=false,noIdle=false,noJS=false,home=false,holdFirstChunk=false,instance=browser,worker=false}={}){
 const ctx=await instance.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900,locale:lang==='en'?'en-IN':lang+'-IN',reducedMotion:still?'reduce':'no-preference',timezoneId:'Asia/Kolkata',serviceWorkers:worker?'allow':'block',javaScriptEnabled:!noJS});
 try{
 const blocked=[],errors=[];
 assert(worker,'Stable replay only for actual native worker profiles');
 ctx.on('request',req=>{const url=req.url();if(!url.startsWith(bases[index])||req.resourceType()==='media'||media.test(decodePath(new URL(url).pathname))||mediaHeaders(req.headers())||req.method()!=='GET')blocked.push({type:req.resourceType(),external:!url.startsWith(bases[index])});});
 await ctx.addInitScript(({lang,size,noIdle,holdFirstChunk})=>{
  localStorage.setItem('abp-language',lang);
  localStorage.setItem('dhc-ritual-audio','muted');
  if(size!=='normal')localStorage.setItem('abp-a11y',JSON.stringify({text:size==='large'?1:2}));
  if(noIdle){window.requestIdleCallback=undefined;window.cancelIdleCallback=undefined;}
  window.__bellChunks=[];window.__bellChunkActive=false;window.__bellHeld=null;window.__bellHoldFirst=holdFirstChunk;
  function own(kind,id){try{return bellTask?.kind===kind&&bellTask.id===id;}catch{return false;}}
  function invoke(kind,id,callback,self,args){
   if(!own(kind,id))return callback.apply(self,args);
   if(window.__bellHoldFirst){window.__bellHoldFirst=false;window.__bellHeld=()=>callback.apply(self,args);return;}
   const start=performance.now();window.__bellChunkActive=true;
   try{return callback.apply(self,args);}finally{window.__bellChunkActive=false;window.__bellChunks.push({kind,duration:performance.now()-start});}
  }
  const timeout=window.setTimeout.bind(window);
  window.setTimeout=(callback,delay,...args)=>{
   if(typeof callback!=="function")return timeout(callback,delay,...args);
   let id;id=timeout(function(...actual){return invoke("timer",id,callback,this,actual);},delay,...args);return id;
  };
  if(typeof window.requestIdleCallback==="function"){
   const idle=window.requestIdleCallback.bind(window);
   window.requestIdleCallback=(callback,opts)=>{let id;id=idle(function(deadline){return invoke("idle",id,callback,this,[deadline]);},opts);return id;};
  }
 },{lang,size,noIdle,holdFirstChunk});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(bases[index]+(home?'':'#darshan'),{waitUntil:'domcontentloaded'});
 if(!noJS){
  await p.waitForFunction(()=>document.documentElement.dataset.roomActive!==undefined);
  if(!home){await p.locator('#shrine-plate').evaluate(e=>e.decode());await p.evaluate(()=>document.fonts.ready);assert.equal(await p.locator('#sound').getAttribute('aria-pressed'),'false');assert.equal(await p.locator('html').getAttribute('data-comfort'),size==='normal'?null:size);}
 }
 return {ctx,p,blocked,errors,close:async()=>{try{assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);}finally{await ctx.close();}}};
 }catch(e){await ctx.close();throw e;}
}

const evidence=[];
async function record(tag,result){evidence.push({tag,result});console.log("BELL_READINESS",tag,JSON.stringify(result));writeFileSync(resolve(out,'receipt.json'),JSON.stringify(evidence,null,2));}
async function settle(p){
 // Exact actual arrival must have occurred and ended. Source scheduler
 // independently remembers the shrine's entry on candidate pages.
 await p.waitForFunction(()=>!document.documentElement.hasAttribute('data-living-arrival')&&!document.querySelector('#darshan').hasAttribute('data-light-entry'),{},{timeout:15000});
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
// Capture actual product-scheduled stages in a parity-only profile. Never
// install these expensive pixel-copy hooks during earliest-tap measurement.
async function startNativeWitness(p,candidate){
 await p.evaluate(candidate=>{
  const proto=CanvasRenderingContext2D.prototype,oldRead=proto.getImageData,oldPut=proto.putImageData,stage=[];
  const own=()=>candidate?window.__bellChunkActive:window.__referenceBellCapture===true;
  const retain=(op,c,img,args)=>{if(c.canvas.isConnected)throw Error("Unexpected connected canvas");stage.push({op,width:img.width,height:img.height,hint:c.getContextAttributes().willReadFrequently,args,bytes:new Uint8ClampedArray(img.data)});};
  proto.getImageData=function(...args){const img=oldRead.apply(this,args);if(own())retain("read",this,img,args);return img;};
  proto.putImageData=function(img,...args){if(own())retain("put",this,img,args);return oldPut.call(this,img,...args);};
  window.__bellStageWitness={stage,restore(){proto.getImageData=oldRead;proto.putImageData=oldPut;}};
 },candidate);
}
async function finishNativeWitness(p,candidate){
 return p.evaluate(async candidate=>{
  const witness=window.__bellStageWitness;
  let patches;
  try{
   if(candidate){if(!bellReady())throw Error("Product must reach ready before parity collection");patches=cleanPlates;}
   else{window.__referenceBellCapture=true;patches=prepareCleanPlates();window.__referenceBellCapture=false;}
  }finally{witness.restore();}
  const stage=witness.stage;
  if(patches.length!==4||stage.length!==13)throw Error("Four native patches, thirteen exact raster stages");
  const hex=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  const output=await Promise.all(patches.map(async({canvas,x,y})=>{
   if(canvas.isConnected)throw Error("Detached patch required");
   const c=canvas.getContext("2d"),bytes=c.getImageData(0,0,canvas.width,canvas.height).data;
   return{x,y,width:canvas.width,height:canvas.height,sha:await hex(bytes),cpuHint:c.getContextAttributes().willReadFrequently};
  }));
  const expectedDims=[[58,0,131,272],[8,0,98,327],[965,0,130,228],[912,0,107,324]];
  if(JSON.stringify(output.map(({x,y,width,height})=>[x,y,width,height]))!==JSON.stringify(expectedDims))throw Error("Exact native patch geometry");
  const canonical=await Promise.all(stage.map(async({bytes,...a},i)=>{
   const isSource=i===0,part=isSource?null:output[Math.floor((i-1)/3)];
   const dims=candidate&&!isSource?[part.width,part.height]:[area.width,area.height];
   const expected=a.op==="read"?candidate&&!isSource?[part.x,part.y,...dims]:[0,0,...dims]:[0,0];
   if(a.width!==dims[0]||a.height!==dims[1]||JSON.stringify(a.args)!==JSON.stringify(expected))throw Error("Native raster stage geometry "+i+" "+JSON.stringify(a));
   if(!candidate||isSource)return{...a,sha:await hex(bytes)};
   const full=new Uint8ClampedArray(area.width*area.height*4);
   for(let j=0;j<part.height;j++)full.set(bytes.subarray(j*part.width*4,(j+1)*part.width*4),((part.y+j)*area.width+part.x)*4);
   return{...a,width:area.width,height:area.height,args:a.op==="read"?[0,0,area.width,area.height]:[0,0],sha:await hex(full)};
  }));
  return{patches:output,stages:canonical,source:{url:new URL(plate.currentSrc).pathname,dimensions:[plate.naturalWidth,plate.naturalHeight]}};
 },candidate);
}
const failures=[];
async function arm(tag,run){try{await run();await record(tag+"-PASS",{});return true;}catch(e){failures.push({tag,message:String(e.message)});await record(tag+"-FAIL",{message:String(e.message),stack:String(e.stack||"")});return false;}}
async function inProfile(index,width,height,options,fn){const x=await pageFor(index,width,height,options);try{await settle(x.p);return await fn(x.p);}finally{await x.close();}}
async function captureRestore(p){
 const png=await p.locator("#shrine-plate").screenshot({animations:"disabled",scale:"css",timeout:10000});
 const state=await p.evaluate(async()=>{
  const r=plate.getBoundingClientRect(),copy=shrine.querySelector(".temple-copy"),c=copy.getBoundingClientRect(),b=bellCanvas.getBoundingClientRect();
  let native=window.__bellRestorationCanvas;
  if(!native){native=document.createElement("canvas");native.width=plate.naturalWidth;native.height=plate.naturalHeight;window.__bellRestorationCanvas=native;}
  if(native.width!==plate.naturalWidth||native.height!==plate.naturalHeight)throw Error("Restoration original native geometry changed");
  const ctx=native.getContext("2d");ctx.clearRect(0,0,native.width,native.height);ctx.drawImage(plate,0,0);
  const style=getComputedStyle(bellCanvas),visible=style.visibility==="visible";
  if(visible)ctx.drawImage(bellCanvas,area.left,area.top);
  const bytes=ctx.getImageData(0,0,native.width,native.height).data;
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  return{plate:[r.width,r.height,r.left+scrollX,r.top+scrollY],copy:[c.left-r.left,c.top-r.top,c.right-r.left,c.bottom-r.top],bell:[b.left-r.left,b.top-r.top,b.width,b.height],source:new URL(plate.currentSrc).pathname,natural:[plate.naturalWidth,plate.naturalHeight],digest,visible,swingFrame,hasSwing:bellCanvas.hasAttribute("data-swing"),status:words.textContent};
 });
 return {png,state};
}
async function compareRestore(p,before,after){
 // Keep both unmodified page screenshots and compare every pixel outside
 // precisely measured overlapping copy rectangles, allowing no colour delta.
 // Round only rectangle bounds to enclosing whole CSS pixels.
 const pair=await p.evaluate(async({images,rects})=>{
  async function decode(s){
   const image=await createImageBitmap(new Blob([Uint8Array.from(atob(s),x=>x.charCodeAt(0))],{type:"image/png"}));
   const c=document.createElement("canvas");c.width=image.width;c.height=image.height;
   const x=c.getContext("2d");x.drawImage(image,0,0);image.close();
   return{w:c.width,h:c.height,bytes:x.getImageData(0,0,c.width,c.height).data};
  }
  const a=await decode(images[0]),b=await decode(images[1]);
  if(a.w!==b.w||a.h!==b.h)throw Error("Restoration screenshot dimensions changed");
  const masks=rects.filter(([l,t,r,b])=>r>0&&b>0&&l<a.w&&t<a.h).map(([l,t,r,b])=>[Math.floor(l)-1,Math.floor(t)-1,Math.ceil(r)+1,Math.ceil(b)+1]);
  let different=0,outside=0,protectedPixels=0,inside=0;
  for(let y=0;y<a.h;y++)for(let x=0;x<a.w;x++){
   const masked=masks.some(([l,t,r,b])=>x>=l&&x<r&&y>=t&&y<b);
   if(!masked)protectedPixels++;
   const off=(y*a.w+x)*4;
   let changed=false;for(let i=0;i<4;i++)changed ||=a.bytes[off+i]!==b.bytes[off+i];
   if(changed){different++;if(masked)inside++;else outside++;}
  }
  return{dimensions:[a.w,a.h],different,outside,inside,protectedPixels,masks};
 },{images:[before.png.toString("base64"),after.png.toString("base64")],rects:[before.state.copy,after.state.copy]});
 assert(before.state.visible===false&&after.state.visible===false);
 assert.equal(before.state.hasSwing,false);assert.equal(after.state.hasSwing,false);
 assert.equal(before.state.swingFrame,0);assert.equal(after.state.swingFrame,0);
 assert.equal(after.state.digest,before.state.digest,"Exact full native original composite restoration");
 assert.equal(after.state.source,before.state.source);assert.deepEqual(after.state.natural,before.state.natural);
 for(const field of ["plate","bell"])for(let i=0;i<4;i++)assert(Math.abs(before.state[field][i]-after.state[field][i])<=1/64,"Restoration exact geometry "+field);
 assert.equal(after.state.status,"The bells sway. Sound is off.");
 assert(pair.protectedPixels>0&&pair.outside===0,"Exact visible protected plate restoration outside actual copy overlay");
 return pair;
}
async function optical(p,tag){
 const before=await captureRestore(p);
 await p.evaluate(()=>{
  const c=bellCanvas,real={clearRect:ctx.clearRect,drawImage:ctx.drawImage,rotate:ctx.rotate};
  const frames=[],samples=[],sampleKeys=new Set(),lastActive=Array(4).fill(null);let frame=null,prior=null,start=null,finish=null,trusted=false,seq=0;
  const oldRead=ctx.getImageData;
  const mark=e=>{if(e.target.closest("#temple-bell")){start=performance.now();trusted=e.isTrusted;}};
  document.addEventListener("click",mark,true);
  ctx.clearRect=function(...args){if(start!==null){if(frame&&!frame.recorded)frame.missed=true;frame={seq:++seq,time:performance.now()-start,clear:args,draws:[],rotates:[],recorded:false};frames.push(frame);}return real.clearRect.apply(this,args);};
  ctx.rotate=function(a){if(frame&&!frame.recorded)frame.rotates.push(a);return real.rotate.call(this,a);};
  ctx.drawImage=function(image,...args){if(frame&&!frame.recorded){const m=this.getTransform();frame.draws.push({part:image===plate?"source":cleanPlates.findIndex(p=>p.canvas===image),args,alpha:this.globalAlpha,matrix:[m.a,m.b,m.c,m.d,m.e,m.f]});}return real.drawImage.call(this,image,...args);};
  function inspect(){
   if(start===null)return;
   if(c.dataset.swing===undefined){if(frames.length&&finish===null)finish=performance.now()-start;return;}
   if(!frame||frame.recorded)return;
   frame.recorded=true;frame.swing=c.dataset.swing.split(",").map(Number);frame.visibility=getComputedStyle(c).visibility;
   const patchDraws=frame.draws.filter(x=>typeof x.part==="number"),sourceDraws=frame.draws.filter(x=>x.part==="source");
   frame.active=patchDraws.map(x=>x.part);frame.angles=Array(4).fill(null);frame.active.forEach((id,i)=>frame.angles[id]=frame.rotates[i]);
   const keys=[];
   for(let i=0;i<4;i++){
    const current=frame.angles[i],last=prior?.angles[i]??null;
    if(current!==null&&Math.abs(current)<=.002)keys.push(i+":low:"+Math.sign(current));
    if(current!==null&&lastActive[i]!==null&&Math.sign(current)!==Math.sign(lastActive[i].angle)){keys.push(i+":cross:"+Math.sign(current));(frame.crossings??=[]).push({bell:i,from:lastActive[i],to:{seq:frame.seq,angle:current}});}
    if(current!==null)lastActive[i]={seq:frame.seq,angle:current};
    if(prior&&current===null&&last!==null)keys.push(i+":off:"+Math.sign(last));
   }
   const fresh=keys.filter(k=>!sampleKeys.has(k));fresh.forEach(k=>sampleKeys.add(k));
   if(fresh.length){
    const {width,height}=c,bytes=oldRead.call(ctx,0,0,width,height).data;
    const bounds=frame.draws.map(({args,matrix,part})=>{
      const rect=part==="source"?args.slice(4,8):[args[0],args[1],cleanPlates[part]?.canvas.width||0,cleanPlates[part]?.canvas.height||0];
      const [x,y,w,h]=rect,[a,b,c,d,e,f]=matrix;
      const pts=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([x,y])=>[a*x+c*y+e,b*x+d*y+f]);
      return [Math.floor(Math.min(...pts.map(p=>p[0]))),Math.floor(Math.min(...pts.map(p=>p[1]))),Math.ceil(Math.max(...pts.map(p=>p[0]))),Math.ceil(Math.max(...pts.map(p=>p[1])))];
    });
    let nonzero=0,outside=0,maxAlpha=0,partial=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){const alpha=bytes[(y*width+x)*4+3];if(!alpha)continue;nonzero++;maxAlpha=Math.max(maxAlpha,alpha);if(alpha<255)partial++;
      if(!bounds.some(([l,t,r,b])=>x>=l&&x<r&&y>=t&&y<b))outside++;}
    // Actual native overlay plus exact original source pixels; no altered angle.
    const rendered=document.createElement("canvas");rendered.width=plate.naturalWidth;rendered.height=plate.naturalHeight;
    const paint=rendered.getContext("2d");paint.drawImage(plate,0,0);
    if(frame.visibility==="visible")paint.drawImage(c,area.left,area.top);
    samples.push({seq:frame.seq,keys:fresh,prior:prior?.seq??null,angles:frame.angles,visibility:frame.visibility,nonzero,maxAlpha,partial,outside,bounds,png:rendered.toDataURL("image/png")});
   }
   prior=frame;
  }
  const obs=new MutationObserver(inspect);obs.observe(c,{attributes:true,attributeFilter:["style","data-swing"]});
  window.__actualOptical=()=>({start,finish,trusted,frames,samples,muted:sound===false&&bellContext===undefined&&activeBellAudio===null,hidden:getComputedStyle(c).visibility==="hidden",stop(){obs.disconnect();document.removeEventListener("click",mark,true);ctx.clearRect=real.clearRect;ctx.drawImage=real.drawImage;ctx.rotate=real.rotate;}});
 });
 await p.locator("#temple-bell").click();
 await p.waitForFunction(()=>window.__actualOptical().finish!==null,{},{timeout:20000});
 const row=await p.evaluate(()=>{const x=window.__actualOptical();x.stop();delete x.stop;return x;});
 const after=await captureRestore(p);
 writeFileSync(resolve(out,tag+"-before.png"),before.png);writeFileSync(resolve(out,tag+"-after.png"),after.png);
 for(const sample of row.samples){writeFileSync(resolve(out,tag+"-frame-"+sample.seq+".png"),Buffer.from(sample.png.split(",")[1],"base64"));delete sample.png;}
 writeFileSync(resolve(out,tag+"-frames.json"),JSON.stringify({...row,before:sha(before.png),after:sha(after.png)}));
 await record(tag,{frames:row.frames.length,samples:row.samples.map(({seq,keys,outside,visibility,maxAlpha,partial})=>({seq,keys,outside,visibility,maxAlpha,partial})),start:row.start,finish:row.finish,trusted:row.trusted,muted:row.muted,hidden:row.hidden,before:sha(before.png),after:sha(after.png)});
 assert(row.trusted&&row.muted&&row.hidden&&row.frames.length>0);
 assert(row.frames.every(f=>f.recorded&&!f.missed&&JSON.stringify(f.clear)===JSON.stringify([0,0,1095,332])));
 for(const f of row.frames){
  assert.equal(f.visibility,f.active.length?"visible":"hidden");
  assert.equal(f.active.length,new Set(f.active).size);assert.equal(f.rotates.length,f.active.length);
  assert.equal(f.draws.length,3*f.active.length);
  for(let i=0;i<f.active.length;i++){
   const angle=f.rotates[i],alpha=Math.min(1,Math.abs(angle)/.002),id=f.active[i];
   assert(id>=0&&id<4&&Math.abs(angle)>.00045);
   assert.equal(f.draws[i].part,id);assert.equal(f.draws[i].alpha,alpha);
   for(const draw of f.draws.slice(f.active.length+2*i,f.active.length+2*i+2)){assert.equal(draw.part,"source");assert.equal(draw.alpha,alpha);}
  }
 }
 assert(row.samples.length>0&&row.samples.every(s=>s.outside===0),"No nontransparent pixel beyond union of actual transformed draw rectangles");
 assert(row.samples.some(s=>s.keys.some(k=>k.includes(":cross:"))),"Actual natural sign crossing witnessed; do not fabricate skipped crossing");
 const restoration=await compareRestore(p,before,after);await record(tag+"-restoration",{...restoration,before:before.state,after:after.state});
}
async function actualRing(p,tag,strict){
 await p.evaluate(()=>{const bell=document.querySelector("#original-bell");let start=null,firstSwing=null,firstVisible=null,finish=null,trusted=false;const mark=e=>{if(e.target.closest("#temple-bell")){start=performance.now();trusted=e.isTrusted;}};document.addEventListener("click",mark,true);const obs=new MutationObserver(()=>{if(start===null)return;if(bell.dataset.swing!==undefined){if(firstSwing===null)firstSwing=performance.now()-start;if(firstVisible===null&&getComputedStyle(bell).visibility==="visible")firstVisible=performance.now()-start;}else if(firstSwing!==null&&finish===null){finish=performance.now()-start;}});obs.observe(bell,{attributes:true,attributeFilter:["style","data-swing"]});window.__bellActual=()=>({start,firstSwing,firstVisible,finish,trusted,done:finish!==null,muted:sound===false&&bellContext===undefined&&activeBellAudio===null&&localStorage.getItem('dhc-ritual-audio')==='muted'&&document.getElementById('sound').getAttribute('aria-pressed')==='false',stop:()=>{obs.disconnect();document.removeEventListener("click",mark,true)}});});
 await p.locator("#temple-bell").click({timeout:15000});
 await p.waitForFunction(()=>window.__bellActual().done,{},{timeout:15000});
 const row=await p.evaluate(()=>{const a=window.__bellActual();a.stop();delete a.stop;return a;});
 await record(tag,row);
 assert(row.trusted&&row.muted&&row.firstVisible!==null&&row.firstSwing!==null&&row.finish!==null);
 if(strict)assert(row.firstVisible<50,tag+" actual native visible response from trusted click must be under 50 ms: "+row.firstVisible);
 assert(row.finish-row.firstSwing>=7500&&row.finish-row.firstSwing<=9000,"Actual existing approximately eight-second native bell, not changed timer");
 return row;
}
async function verifyStopped(p){
 return p.evaluate(()=>({visibility:getComputedStyle(bellCanvas).visibility,swing:bellCanvas.hasAttribute("data-swing"),frame:swingFrame,muted:sound===false&&bellContext===undefined&&activeBellAudio===null}));
}
async function assertStopped(p){
 const stopped=await verifyStopped(p);assert.deepEqual(stopped,{visibility:"hidden",swing:false,frame:0,muted:true});
 // No late animation or stale frame may resume.
 await p.waitForTimeout(250);assert.deepEqual(await verifyStopped(p),stopped);return stopped;
}
async function startBell(p){
 await p.locator("#temple-bell").click();
 await p.waitForFunction(()=>bellCanvas.dataset.swing!==undefined&&getComputedStyle(bellCanvas).visibility==="visible",{},{timeout:5000});
}
const nav=p=>p.locator('.tabs a[href="#darshan"]');
const home=p=>p.locator("header.taskbar .brand");
async function installEntryWitness(p){
 await p.evaluate(()=>{
  let entry=null,ready=null,clicked=null,trustedEntry=false,trustedTap=false,pending=null,readyLayout=null,readyAtClick=null;
  const geometry=()=>Array.from(shrine.querySelector(".ritual-controls").children,v=>[v.id,v.textContent,v.offsetLeft,v.offsetTop,v.offsetWidth,v.offsetHeight]);
  const inspect=()=>{
   if(entry===null||currentRoom!=="darshan")return;
   if(ring.disabled&&ring.dataset.bellPreparation==="pending"&&pending===null)pending={layout:geometry(),busy:ring.getAttribute("aria-busy"),opacity:getComputedStyle(ring).opacity};
   if(!ring.disabled&&ring.dataset.bellPreparation==="ready"&&ready===null){
    ready=performance.now();readyLayout=geometry();
   }
  };
  const click=e=>{
   if(e.target.closest('.tabs a[href="#darshan"]')){entry=performance.now();trustedEntry=e.isTrusted;}
   if(e.target.closest("#temple-bell")){clicked=performance.now();trustedTap=e.isTrusted;readyAtClick=bellReady()&&!ring.disabled;}
  };
  document.addEventListener("click",click,true);
  const o=new MutationObserver(inspect);o.observe(root,{attributeFilter:["data-room-active"]});o.observe(ring,{attributeFilter:["disabled","aria-busy","data-bell-preparation"]});
  window.__bellEntryWitness=()=>({entry,ready,clicked,trustedEntry,trustedTap,pending,readyLayout,readyAtClick,chunks:window.__bellChunks.slice(),source:bellReadyKey,stop(){o.disconnect();document.removeEventListener("click",click,true);}});
 });
}
async function assetWitness(p,tag){
 const actual=await p.evaluate(async()=>{const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");const patches=await Promise.all(cleanPlates.map(async x=>({x:x.x,y:x.y,w:x.canvas.width,h:x.canvas.height,sha:await hash(x.canvas.getContext("2d").getImageData(0,0,x.canvas.width,x.canvas.height).data)})));const resource=performance.getEntriesByType("resource").filter(x=>x.name.includes("/bell-clean-")).map(x=>({file:new URL(x.name).pathname.split("/").pop(),decoded:x.decodedBodySize,encoded:x.encodedBodySize,transfer:x.transferSize}));return{patches,resource,chunks:window.__bellChunks.length,ready:bellReady()};});
 await record(tag+"-asset-witness",actual);
 assert(actual.ready&&actual.chunks===0,"Actual asset preparation completed without costly generator operation");
 assert.deepEqual(actual.patches,specs.map(x=>({x:x[3],y:x[4],w:x[5],h:x[6],sha:x[7]})));
 assert.deepEqual(actual.resource.map(x=>[x.file,x.decoded,x.encoded]).sort(),specs.map(x=>[x[0],x[1],x[1]]).sort());
 assert(actual.resource.every(x=>x.transfer>0),"Fresh real cold asset transfer, not a synthetic cache");
 return actual;
}
async function earliestTap(p,tag){
 assert.deepEqual(await p.evaluate(()=>({ready:bellReady(),work:!!bellWork,task:!!bellTask,decode:!!bellDecode,room:currentRoom})),{ready:false,work:false,task:false,decode:false,room:"welcome"});
 await installEntryWitness(p);
 await nav(p).click();
 // This is the first actionable tap after navigation. Locator actionability
 // waits for the actual disabled product control to become enabled; the
 // fixture does not prepare patches or wait on internal cache state.
 let row,error;
 try{row=await actualRing(p,tag,false);}catch(e){error=e;}
 const witness=await p.evaluate(()=>{const a=window.__bellEntryWitness();a.stop();delete a.stop;return a;});
 const entryToReady=witness.ready!==null&&witness.entry!==null?witness.ready-witness.entry:null;
 const readyToTap=witness.clicked!==null&&witness.ready!==null?witness.clicked-witness.ready:null;
 await record(tag+"-entry",{entryToReady,readyToTap,firstVisible:row?.firstVisible??null,...witness,maxChunk:witness.chunks.length?Math.max(...witness.chunks.map(x=>x.duration)):null,measurementError:error?String(error.message):null});
 if(error)throw error;
 await assetWitness(p,tag);
 assert(witness.trustedEntry&&witness.trustedTap&&witness.readyAtClick);
 assert(witness.entry!==null&&witness.ready!==null&&witness.clicked!==null&&witness.pending&&witness.readyLayout);
 assert(row.firstVisible<50,"Every earliest actionable trusted tap must be under 50ms");
 assert(entryToReady>=0&&entryToReady<=12000,"Existing art-family 12-second budget includes actual Darshan control readiness");
 assert(readyToTap>=0);
 assert.equal(witness.pending.busy,"true");assert.equal(witness.pending.opacity,"0.65");
 assert.deepEqual(witness.pending.layout,witness.readyLayout,"Ritual controls retain exact layout/name throughout readiness");
 assert.equal(witness.chunks.length,0,"No expensive generator callback on exact PNG asset path");
 await assertStopped(p);
}
async function heldCancellation(p,kind){
 await nav(p).click();
 await p.waitForFunction(()=>window.__bellHeld!==null&&bellWork!==null&&bellTask!==null,{},{timeout:15000});
 assert(await p.evaluate(()=>!bellReady()&&ring.disabled));
 if(kind==="offroute"){await home(p).click();await p.waitForFunction(()=>currentRoom==="welcome");}
 else{await p.emulateMedia({reducedMotion:"reduce"});await p.waitForFunction(()=>bellVisualStill());}
 await p.waitForFunction(()=>bellWork===null&&bellTask===null&&bellDecode===null);
 await p.evaluate(()=>{const stale=window.__bellHeld;window.__bellHeld=null;stale();});
 assert.deepEqual(await p.evaluate(()=>({ready:bellReady(),work:!!bellWork,task:!!bellTask,decode:!!bellDecode,plates:cleanPlates?.length||0})),{ready:false,work:false,task:false,decode:false,plates:0});
 if(kind==="offroute")await nav(p).click();
 else{assert(await p.evaluate(()=>!ring.disabled&&ring.dataset.bellPreparation==="still"));await p.locator("#temple-bell").click();await assertStopped(p);await p.emulateMedia({reducedMotion:"no-preference"});await p.waitForFunction(()=>performance.now()-latestRing>=560);}
 await p.locator("#temple-bell").click({timeout:15000});await p.waitForFunction(()=>bellCanvas.hasAttribute("data-swing"));
 assert(await p.evaluate(()=>bellReady()));await home(p).click();await p.waitForFunction(()=>currentRoom==="welcome");await assertStopped(p);
}

async function activeMedia(p,width){
 await nav(p).click();
 await p.waitForFunction(()=>bellReady()&&!ring.disabled,{},{timeout:15000});
 await startBell(p);await p.emulateMedia({reducedMotion:"reduce"});
 await p.waitForFunction(()=>bellVisualStill()&&!ring.disabled&&ring.dataset.bellPreparation==="still"&&swingFrame===0&&!bellCanvas.hasAttribute("data-swing"),{},{timeout:5000});
 await assertStopped(p);
 const stopped=await p.evaluate(()=>({actual:matchMedia("(prefers-reduced-motion: reduce)").matches,root:root.hasAttribute("data-still"),route:bellRouteMotion?.matches,old:reduce.matches,work:!!bellWork,task:!!bellTask,decode:!!bellDecode,check:!!bellMotionCheck,ready:bellReady(),control:ring.dataset.bellPreparation}));
 await record("active-stopped-witness-"+width,stopped);
 assert(stopped.actual&&stopped.route&&stopped.root&&!stopped.work&&!stopped.task&&!stopped.decode);
 await p.emulateMedia({reducedMotion:"no-preference"});
 await p.waitForFunction(()=>!bellVisualStill()&&bellReady()&&ring.dataset.bellPreparation==="ready",{},{timeout:5000});
 await p.waitForFunction(()=>performance.now()-latestRing>=560);
 await startBell(p);await home(p).click();await p.waitForFunction(()=>currentRoom==="welcome"&&!bellRouteMotion&&!bellMotionCheck&&!bellStillCheck,{},{timeout:5000});await assertStopped(p);
 await record("active-media-"+width,{stopped,routeListenerRemoved:true,reentryAnimation:true});
}

const inspectCaches=async p=>p.evaluate(async files=>{
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
 const rows=[];
 for(const file of files){
  const url=new URL("assets/living-light/"+file,location.href).href;
  const response=await caches.match(url);
  if(response){const bytes=await response.arrayBuffer();rows.push({file,size:bytes.byteLength,sha:await hash(bytes)});}
 }
 const script=await caches.match(new URL("javascripts/living-light-ritual.js",location.href).href);
 const scriptSHA=script?await hash(await script.arrayBuffer()):null;
 return {rows,scriptSHA,controller:!!navigator.serviceWorker.controller};
},specs.map(x=>x[0]));
const expectedCache=specs.map(x=>({file:x[0],size:x[1],sha:x[2]}));
async function controller(p){
 await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:30000});
 const row=await inspectCaches(p);assert(row.controller);assert.equal(row.scriptSHA,sha(candidateJS),"Actual worker cached exact candidate source");
 return row;
}
async function patches(p,tag,expectGenerator){
 const r=await p.evaluate(async()=>{const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");return {ready:bellReady(),chunks:window.__bellChunks.length,patches:await Promise.all(cleanPlates.map(async x=>({x:x.x,y:x.y,w:x.canvas.width,h:x.canvas.height,sha:await hash(x.canvas.getContext("2d").getImageData(0,0,x.canvas.width,x.canvas.height).data)})))};});
 await record(tag,r);assert(r.ready);assert(expectGenerator?r.chunks>0:r.chunks===0,"Exact expected native generator or PNG path");
 assert.deepEqual(r.patches,specs.map(x=>({x:x[3],y:x[4],w:x[5],h:x[6],sha:x[7]})));
}
async function waitReady(p){await p.waitForFunction(()=>bellReady()&&ring.dataset.bellPreparation==="ready"&&!ring.disabled,{},{timeout:15000});}
async function actualOfflineProfile(warm){
 const x=await pageFor(1,390,844,{home:true,worker:true});const {p,ctx}=x;
 try{
  await settle(p);const initial=await controller(p);
  assert.deepEqual(initial.rows,[],"No eager shell PNGs");
  const counter=()=>network[1].filter(y=>y.includes("bell-clean-")).length;const before=counter();await record(warm?"warm-initial":"fresh-initial",{...initial,bellAssetServerRequests:before});
  if(warm){await nav(p).click();await waitReady(p);await patches(p,"online-exact-patches",false);await p.waitForFunction(async files=>{for(const f of files)if(!await caches.match(new URL("assets/living-light/"+f,location.href).href))return false;return true;},specs.map(x=>x[0]),{timeout:10000});assert.deepEqual((await inspectCaches(p)).rows,expectedCache);
   assert.equal(counter()-before,4,"Exactly four cold PNG requests on first Darshan entry");await home(p).click();await p.waitForFunction(()=>currentRoom==="welcome");}
  const phase=warm?'warm':'fresh';
  const proveSocket=async(name,online)=>{const prior=socketCounts[1][name]||0;await p.waitForFunction(expected=>navigator.onLine===expected,online,{timeout:10000});assert.equal(await p.evaluate(()=>navigator.onLine),online);const result=await p.evaluate(async url=>{try{const response=await fetch(url,{cache:'no-store'});return {status:response.status,text:await response.text()};}catch(e){return {rejected:e.name};}},bases[1]+'__bell_socket_probe?phase='+name);if(online){assert.deepEqual(result,{status:200,text:'synthetic-noncached'});assert.equal(socketCounts[1][name],prior+1);}else{assert.deepEqual(result,{rejected:'TypeError'});assert.equal(socketCounts[1][name]||0,prior);}await record('native-socket-'+name,{online,result,delivered:(socketCounts[1][name]||0)-prior});};
  await proveSocket(phase+'-online',true);
  const offStart=counter(),allStart=network[1].length;await ctx.setOffline(true);await proveSocket(phase+'-offline-before',false);
  // Real native offline navigation through the activated service worker.
  const offline=await p.reload({waitUntil:"domcontentloaded"});assert(offline?.ok()&&offline.fromServiceWorker(),"Actual offline Home reload served by controlling worker");await p.waitForFunction(()=>currentRoom==="welcome",{},{timeout:15000});assert(await p.evaluate(()=>navigator.onLine===false&&!!navigator.serviceWorker.controller));await proveSocket(phase+"-offline-after",false);assert.equal((await controller(p)).scriptSHA,sha(candidateJS));
  await nav(p).click();await waitReady(p);await patches(p,warm?"offline-warm-native-cache":"offline-fresh-native-fallback",!warm);
  const row=await inspectCaches(p);assert.deepEqual(row.rows,warm?expectedCache:[]);assert.equal(counter(),offStart,"No PNG server requests while actually offline");await record(warm?"warm-offline-cache-witness":"fresh-fallback-witness",{...row,offline:true,networkDelta:counter()-offStart});
  await actualRing(p,warm?"offline-warm-tap":"offline-fresh-fallback-tap",true);await assertStopped(p);assert.equal(network[1].length,allStart,"No actual server delivery during offline profile");assert.deepEqual(denied[1],[]);
 }finally{await ctx.setOffline(false);await x.close();}
}
try{
 browser=await chromium.launch({proxy:{server:"http://127.0.0.1:1",bypass:"127.0.0.1"},args:glArgs});assert.equal(browser.version(),"161.0.8219.4");
 await record("scope",{diagnosticOnly:true,productionUnchanged:true,workerOriginalBytes:true,physicalDeviceHeld:true,desktopStrictStillHeld:true});
 await arm("native-worker-warm-cache-reload",()=>actualOfflineProfile(true));
 await arm("native-worker-fresh-offline-fallback",()=>actualOfflineProfile(false));
 await record("aggregate",{failures,diagnosticOnly:true,releaseQualified:false});
 assert.equal(failures.length,0,"Actual signed worker compatibility and native offline bell path must pass");
}finally{if(browser)await browser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
