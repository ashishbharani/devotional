/* Detached CPU bell patch parity and idle lifecycle, signed live base plus one local source overlay. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const [baselineDir,candidateFile]=process.argv.slice(2);
assert(baselineDir&&candidateFile);
const out=resolve('work/darshan-bell-341-optical');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|oga|opus|aac|flac|webm|vtt|srt|m4a|m4v|m4b|m3u8|mpd|mid|midi|aif|aiff|au|alac|avi|mov|mpeg|mpg|mkv|wma|wmv|ts|flv|3gp|3g2|m2ts|m4p|caf|amr|ape|wve|ra|rm|ogv|ogx|mka|m2v)(?:$|[?#])/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const mediaHeaders=h=>/\b(?:audio|video)\//i.test(String(h.accept||''))||/\bapplication\/(?:ogg|vnd\.apple\.mpegurl|x-mpegurl|dash\+xml)\b/i.test(String(h.accept||''))||/^(?:audio|video|track)$/i.test(String(h['sec-fetch-dest']||''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[resolve(baselineDir),resolve(baselineDir)];
const candidateJS=readFileSync(resolve(candidateFile));assert.equal(blob(candidateJS),'508d5c74b73e4b7c721608875b3e2b47d0c0dc53');
const pins=['d52b6de7b367d319cbe24cf46c94b0d9d7330bd8','d52b6de7b367d319cbe24cf46c94b0d9d7330bd8'];
for(let i=0;i<roots.length;i++){
 assert.equal(blob(readFileSync(resolve(roots[i],'javascripts/living-light-ritual.js'))),pins[i]);
 assert.equal(sha(readFileSync(resolve(roots[i],'assets/living-light/c143acafc1a27244.webp'))),'c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574');
}
const baselineJS=readFileSync(resolve(roots[0],"javascripts/living-light-ritual.js"),"utf8");
const candidateText=candidateJS.toString("utf8"),begin="const plate=shrine.querySelector",end="let savedMode=";
for(const value of [baselineJS,candidateText])for(const anchor of [begin,end])assert.equal(value.split(anchor).length,2);
const region=value=>value.slice(value.indexOf(begin),value.indexOf(end));
const oldRegion=region(baselineJS),newRegion=region(candidateText);
assert.equal(blob(Buffer.from(oldRegion)),"692d477f5c46ecb763dc3167e460aff5cdc3c151");
assert.equal(blob(Buffer.from(newRegion)),"c344e6a74d01ada9f5f4aa26b8521b667309ce29");
assert.equal(candidateText.replace(newRegion,oldRegion),baselineJS);
const servers=await Promise.all(roots.map(async (root,index)=>{
 const s=createServer((req,res)=>{try{
 const u=new URL(req.url,'http://localhost');if(req.method!=='GET'||!u.pathname.startsWith(prefix)||media.test(u.pathname)||mediaHeaders(req.headers))return res.writeHead(404).end();
 const key=decodeURIComponent(u.pathname.slice(prefix.length));if(media.test(key))return res.writeHead(404).end();const file=resolve(root,!key||key.endsWith('/')?key+'index.html':key);
 assert(file.startsWith(root+sep));const bytes=index===1&&key==='javascripts/living-light-ritual.js'?candidateJS:readFileSync(file);
 res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end()}});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));return s;
}));
const bases=servers.map(s=>'http://127.0.0.1:'+s.address().port+prefix);
let browser,headedBrowser;
const locales=['en','hi','mr','gu','bn','pa','te','kn','ml','ta'];
const report={timings:[],flowers:[],native:[],locales:[],fallback:[]};
const geometry=()=>{const a=document.getElementById('shrine-plate'),s=document.getElementById('diya-status'),q=document.querySelector('.petal-layer'),r=e=>{const x=e.getBoundingClientRect();return [x.x,x.y,x.width,x.height]};return{shrine:r(a),status:r(s),copy:r(document.querySelector('#darshan .temple-copy')),row:[...document.querySelectorAll('#darshan .temple-copy > .shared-view')].map(r),petal:r(q),natural:[a.naturalWidth,a.naturalHeight],src:a.getAttribute('src'),fit:getComputedStyle(a).objectFit,position:getComputedStyle(a).objectPosition,scroll:scrollY,doc:document.documentElement.scrollHeight,docWidth:document.documentElement.scrollWidth,innerWidth,statusScrollWidth:s.scrollWidth,statusClientWidth:s.clientWidth,role:s.getAttribute('role'),message:s.textContent,petals:q.querySelectorAll('.petal').length}};
const eqRect=(a,b,what)=>{assert.equal(a.length,b.length,what);for(let i=0;i<a.length;i++)assert(Math.abs(a[i]-b[i])<=1/64,what+' '+JSON.stringify([a,b]))};
const idleCount=()=>typeof cleanPlates==='undefined'?0:cleanPlates.filter(Boolean).length;
async function pageFor(index,width,height,{lang='en',size='normal',still=false,noIdle=false,noJS=false,home=false,fakeIdle=false,instance=browser}={}){
 const ctx=await instance.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900,locale:lang==='en'?'en-IN':lang+'-IN',reducedMotion:still?'reduce':'no-preference',timezoneId:'Asia/Kolkata',serviceWorkers:'block',javaScriptEnabled:!noJS});
 try{
 const blocked=[],errors=[];
 await ctx.route('**/*',async r=>{const req=r.request(),url=req.url();if(!url.startsWith(bases[index])||req.resourceType()==='media'||media.test(url)||req.method()!=='GET'){blocked.push({type:req.resourceType(),external:!url.startsWith(bases[index])});return r.abort()}const details=await req.allHeaders();if(mediaHeaders(details)||media.test(decodeURIComponent(new URL(url).pathname))){blocked.push({type:req.resourceType(),external:false});return r.abort()}return r.continue()});
 await ctx.addInitScript(({lang,size,noIdle,fakeIdle})=>{
  localStorage.setItem('abp-language',lang);
  localStorage.setItem('dhc-ritual-audio','muted');
  if(size!=='normal')localStorage.setItem('abp-a11y',JSON.stringify({text:size==='large'?1:2}));
  if(noIdle){window.requestIdleCallback=undefined;window.cancelIdleCallback=undefined;}
  window.__bellIdleDurations=[];window.__bellIdlePhases=[];
  const phase=()=>{try{const prep=bellPreparation;if(!prep)return{stage:"none"};let stage;
   if(!prep.base)stage=!prep.source?"source-create":!prep.sourceDrawn?"source-draw":"source-read";
   else stage=!prep.work?"mask-prepare":prep.work.row<(prep.work.height??prep.height)?"row-work":"crop-publish";
   return{stage,patches:prep.patches.length,row:prep.work?.row??null};}catch{return{stage:"unavailable"};}};
  const runMeasured=(callback,deadline,own)=>{const before=own?phase():null,start=performance.now();callback(deadline);const duration=performance.now()-start;if(own){window.__bellIdleDurations.push(duration);window.__bellIdlePhases.push({before,after:phase(),duration});}};
  if(!fakeIdle&&!noIdle&&typeof window.requestIdleCallback==="function"){const nativeIdle=window.requestIdleCallback.bind(window);window.requestIdleCallback=(callback,opts)=>{let handle;handle=nativeIdle(deadline=>{let own=false;try{own=handle===bellIdle}catch{}runMeasured(callback,deadline,own);},opts);return handle;};}
  if(fakeIdle){const tasks=new Map();let seq=0;window.__bellIdleTasks=tasks;window.requestIdleCallback=callback=>{const id=++seq;tasks.set(id,callback);return id;};window.cancelIdleCallback=id=>tasks.delete(id);window.__bellFlushIdle=id=>{const callback=tasks.get(id);if(!callback)return false;tasks.delete(id);runMeasured(callback,{didTimeout:false,timeRemaining:()=>50},true);return true;};}
 },{lang,size,noIdle,fakeIdle});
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
async function record(tag,result){evidence.push({tag,result});console.log("BELL_PREWARM",tag,JSON.stringify(result));writeFileSync(resolve(out,'receipt.json'),JSON.stringify(evidence,null,2));}
async function settle(p){
 // Exact actual arrival must have occurred and ended. Source scheduler
 // independently remembers the shrine's entry on candidate pages.
 await p.waitForFunction(()=>!document.documentElement.hasAttribute('data-living-arrival')&&!document.querySelector('#darshan').hasAttribute('data-light-entry'),{},{timeout:15000});
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
async function patchHashes(p,captureStages=false,localPlanes=false){
 return p.evaluate(async ({capture,localPlanes})=>{
  // Record ONLY existing synchronous detached canvas reads/writes; no
  // additional source/mask/paint readback or changed backend. Hash after
  // the original code returns, with wrappers restored before crop readback.
  const proto=CanvasRenderingContext2D.prototype,oldRead=proto.getImageData,oldPut=proto.putImageData;
  const stage=[];
  const retain=(op,ctx,img,args)=>{if(ctx.canvas.isConnected)throw Error("Unexpected connected canvas in detached witness");
   stage.push({op,width:img.width,height:img.height,hint:ctx.getContextAttributes().willReadFrequently,args,bytes:new Uint8ClampedArray(img.data)});};
  let patches;
  if(capture){
   proto.getImageData=function(...args){const img=oldRead.apply(this,args);retain("read",this,img,args);return img;};
   proto.putImageData=function(img,...args){retain("put",this,img,args);return oldPut.call(this,img,...args);};
  }
  try{patches=prepareCleanPlates();}finally{if(capture){proto.getImageData=oldRead;proto.putImageData=oldPut;}}
  if(patches.length!==4)throw Error("Exact four bell patch requirement");
  const hex=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  const output=await Promise.all(patches.map(async({canvas,x,y})=>{
   if(canvas.isConnected)throw Error("Preparation canvas must remain detached");
   const context=canvas.getContext("2d"),bytes=context.getImageData(0,0,canvas.width,canvas.height).data;
   return{x,y,width:canvas.width,height:canvas.height,sha:await hex(bytes),cpuHint:context.getContextAttributes().willReadFrequently};
  }));
  if(!capture)return output;
  // Preserve complete original plane hashes, not just final crop pixels.
  // For candidate local stages, independently reconstruct every original
  // byte position with exact crop offset and zero outside the actual plane.
  // This cannot mask an original nonzero pixel outside the crop: any such
  // pixel would differ from the unchanged full baseline hash.
  if(stage.length!==13)throw Error("Exact 13 detached raster stages");
  const rawStages=stage.map(({bytes,...a})=>a);
  // Independently derive exact used source regions from output crop
  // geometry, never from the candidate's internal atlas metadata.
  let atlasHeight=0,atlasWidth=0;
  const regions=output.map(part=>{
   const left=Math.max(0,part.x-3),right=Math.min(area.width-1,part.x+part.width-1+3);
   const width=right-left+1,height=part.height,y=part.y,atlasY=atlasHeight;
   atlasHeight+=height;atlasWidth=Math.max(atlasWidth,width);
   return{left,right,width,height,y,atlasY};
  });
  if(atlasWidth!==137||atlasHeight!==1151)throw Error("Unexpected exact native source atlas geometry");
  const source=stage[0];
  const toBase64=bytes=>{let s="";for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
  const slices=await Promise.all(regions.map(async r=>{
   const bytes=new Uint8Array(r.width*r.height*4);
   for(let j=0;j<r.height;j++){
    const from=localPlanes?((r.atlasY+j)*atlasWidth)*4:((r.y+j)*area.width+r.left)*4;
    bytes.set(source.bytes.subarray(from,from+r.width*4),j*r.width*4);
    if(localPlanes){
     // Every atlas pixel outside the exact source slice must remain zero.
     const end=((r.atlasY+j+1)*atlasWidth)*4;
     for(let k=from+r.width*4;k<end;k++)if(source.bytes[k]!==0)throw Error("Nonzero atlas padding");
    }
   }
   return{...r,byteLength:bytes.length,sha:await hex(bytes),base64:toBase64(bytes)};
  }));
  const sourceSlices=slices.map(({base64,...r})=>r),sourceBytes=slices.map(r=>r.base64);
  const canonical=await Promise.all(stage.map(async({bytes,...a},i)=>{
   const isSource=i===0,part=isSource?null:output[Math.floor((i-1)/3)];
   const expected=localPlanes?(isSource?[atlasWidth,atlasHeight]:[part.width,part.height]):[area.width,area.height];
   const args=a.op==="read"?[0,0,...expected]:[0,0];
   if(a.width!==expected[0]||a.height!==expected[1]||JSON.stringify(a.args)!==JSON.stringify(args))
    throw Error("Unexpected actual detached stage geometry "+i+" "+JSON.stringify(a));
   if(!localPlanes||isSource)return{...a,sha:await hex(bytes)};
   const full=new Uint8ClampedArray(area.width*area.height*4);
   for(let j=0;j<part.height;j++){
    const from=j*part.width*4,to=((part.y+j)*area.width+part.x)*4;
    full.set(bytes.subarray(from,from+part.width*4),to);
   }
   return{...a,width:area.width,height:area.height,args:a.op==="read"?[0,0,area.width,area.height]:[0,0],sha:await hex(full)};
  }));
  return{patches:output,stages:canonical,rawStages,sourceSlices,sourceBytes};
 },{capture:captureStages,localPlanes});
}

const failures=[];
async function arm(tag,run){try{await run();await record(tag+"-PASS",{});return true;}catch(e){failures.push({tag,message:String(e.message)});await record(tag+"-FAIL",{message:String(e.message),stack:String(e.stack||"")});return false;}}
async function inProfile(index,width,height,options,fn){const x=await pageFor(index,width,height,options);try{await settle(x.p);return await fn(x.p);}finally{await x.close();}}
async function ready(p,index,warm){
 if(!warm){assert.equal(await p.evaluate(()=>cleanPlates?.length||0),0);return;}
 if(index===1)await p.waitForFunction(()=>cleanPlates?.length===4,{},{timeout:15000});
 else await p.evaluate(()=>prepareCleanPlates()); // explicitly prepared baseline, not claimed idle scheduling
}
async function optical(p,tag){
 const before=await p.locator("#shrine-plate").screenshot({animations:"disabled",timeout:10000});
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
 const after=await p.locator("#shrine-plate").screenshot({animations:"disabled",timeout:10000});
 writeFileSync(resolve(out,tag+"-before.png"),before);writeFileSync(resolve(out,tag+"-after.png"),after);
 for(const sample of row.samples){writeFileSync(resolve(out,tag+"-frame-"+sample.seq+".png"),Buffer.from(sample.png.split(",")[1],"base64"));delete sample.png;}
 writeFileSync(resolve(out,tag+"-frames.json"),JSON.stringify({...row,before:sha(before),after:sha(after)}));
 await record(tag,{frames:row.frames.length,samples:row.samples.map(({seq,keys,outside,visibility,maxAlpha,partial})=>({seq,keys,outside,visibility,maxAlpha,partial})),start:row.start,finish:row.finish,trusted:row.trusted,muted:row.muted,hidden:row.hidden,before:sha(before),after:sha(after)});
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
 assert.equal(sha(before),sha(after),"Exact actual rendered shrine restoration");
}
try{
 browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
 await record("scope",{diagnosticOnly:true,priorColdGateHeld:true,priorStrictTimingLimitMs:50,priorCandidateColdMs:60.2,repeatTiming:false,physicalHiddenHeld:true,visibleInsideSupportGhostNotAutomaticallyCertified:true,rawPixelSamples:"first chronological observed low/cross/off for each bell and sign; all frame operations, no favorable selection"});
 let oldHashes,actualHashes,baselineWitness,actualWitness;
 await arm("reference-raster",async()=>{oldHashes=await inProfile(0,1440,900,{noIdle:true},p=>patchHashes(p));baselineWitness=await inProfile(0,1440,900,{noIdle:true},p=>patchHashes(p,true));});
 await arm("candidate-raster",async()=>{actualHashes=await inProfile(1,1440,900,{noIdle:true},p=>patchHashes(p));actualWitness=await inProfile(1,1440,900,{noIdle:true},p=>patchHashes(p,true,true));});
 await arm("strict-native-raster-parity",async()=>{
  assert.equal(baselineWitness.stages.length,13);assert.equal(actualWitness.rawStages.length,13);
  assert.deepEqual(baselineWitness.stages.map(v=>[v.op,v.hint]),[["read",true],...Array.from({length:4},()=>[["read",true],["read",true],["put",false]]).flat()]);
  assert(oldHashes.every(v=>v.cpuHint===false));
  assert.deepEqual(actualWitness.rawStages.slice(1).map(v=>[v.width,v.height]),actualHashes.flatMap(v=>Array.from({length:3},()=>[v.width,v.height])));
  assert.equal(baselineWitness.stages[0].sha,"611e974263417d9dd9931af4ee283c2e32b3322d06e7c01e041dcdf291dd8696");
  assert.deepEqual(actualWitness.sourceSlices,baselineWitness.sourceSlices);assert.deepEqual(actualWitness.sourceBytes,baselineWitness.sourceBytes);
  assert.equal(actualWitness.sourceSlices.reduce((n,r)=>n+r.byteLength,0),552832);
  assert.deepEqual(actualWitness.stages.slice(1),baselineWitness.stages.slice(1));assert.deepEqual(actualHashes,oldHashes);
  assert.deepEqual(baselineWitness.patches,oldHashes);assert.deepEqual(actualWitness.patches,actualHashes);
  assert.deepEqual(actualWitness.rawStages[0],{op:"read",width:137,height:1151,hint:true,args:[0,0,137,1151]});
  await record("four-masks-twelve-planes",{patches:actualHashes,stages:actualWitness.stages,sourceSlices:actualWitness.sourceSlices});
 });
 for(const [width,height] of [[390,844],[1440,900]])for(const index of [0,1])for(const warm of [false,true]){
  const tag=[index?"atlas":"live",width,warm?"prepared":"cold"].join("-");
  await arm(tag,()=>inProfile(index,width,height,{noIdle:!warm},async p=>{await ready(p,index,warm);await optical(p,tag);}));
 }
 await record("aggregate",{failures,physicalHiddenHeld:true,insideSupportGhostRequiresVisualReview:true,diagnosticOnly:true});
 assert.equal(failures.length,0,"Actual diagnostic gates failed; no product qualification");
}finally{if(browser)await browser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
