/* Detached CPU bell patch parity and idle lifecycle, signed live base plus one local source overlay. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const [baselineDir,candidateFile,mode]=process.argv.slice(2);
assert(baselineDir&&candidateFile&&["timing-only","full-native-visibility"].includes(mode));
const out=resolve('work/darshan-bell-idle-prewarm');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|oga|opus|aac|flac|webm|vtt|srt|m4a|m4v|m4b|m3u8|mpd|mid|midi|aif|aiff|au|alac|avi|mov|mpeg|mpg|mkv|wma|wmv|ts|flv|3gp|3g2|m2ts|m4p|caf|amr|ape|wve|ra|rm|ogv|ogx|mka|m2v)(?:$|[?#])/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const mediaHeaders=h=>/\b(?:audio|video)\//i.test(String(h.accept||''))||/\bapplication\/(?:ogg|vnd\.apple\.mpegurl|x-mpegurl|dash\+xml)\b/i.test(String(h.accept||''))||/^(?:audio|video|track)$/i.test(String(h['sec-fetch-dest']||''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[resolve(baselineDir),resolve(baselineDir)];
const candidateJS=readFileSync(resolve(candidateFile));assert.equal(blob(candidateJS),'d1a6935f759b5c1ed52f286c1c02416652ddfe4f');
const pins=['1677b153e2b1851de74915dba5b71e0755a87871','1677b153e2b1851de74915dba5b71e0755a87871'];
for(let i=0;i<roots.length;i++){
 assert.equal(blob(readFileSync(resolve(roots[i],'javascripts/living-light-ritual.js'))),pins[i]);
 assert.equal(sha(readFileSync(resolve(roots[i],'assets/living-light/c143acafc1a27244.webp'))),'c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574');
}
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
async function stableIdleQueue(p){
 await p.waitForFunction(()=>bellArrivalSeen&&!document.documentElement.hasAttribute("data-living-arrival")&&bellDecodeRequest===null&&bellDecodedKey===bellSourceKey()&&bellPreparation?.key===bellSourceKey()&&bellIdle!==0&&window.__bellIdleTasks?.has(bellIdle),{},{timeout:15000});
}
async function idleState(p){return p.evaluate(()=>({clean:cleanPlates?.length||0,partial:bellPreparation?.patches.length||0,work:!!bellPreparation?.work,base:!!bellPreparation?.base,source:!!bellPreparation?.source,sourceDrawn:!!bellPreparation?.sourceDrawn,prep:!!bellPreparation,pending:bellIdle&&window.__bellIdleTasks?.has(bellIdle)?1:0,otherIdle:window.__bellIdleTasks?.size||0,arrival:bellArrivalSeen,visible:!document.hidden,room:currentRoom}));}
async function measuredIdle(p,tag){const {values,phases}=await p.evaluate(()=>({values:window.__bellIdleDurations||[],phases:window.__bellIdlePhases||[]}));assert(values.length>0,tag+' actual idle callback timings');const maximum=Math.max(...values);await record(tag,{samples:values.length,maxMs:maximum,allMs:values,phases});assert.equal(values.length,phases.length);assert.deepEqual(phases.map(x=>x.duration),values);for(const [from,to] of [["source-create","source-draw"],["source-draw","source-read"],["source-read","mask-prepare"]])assert(phases.some(x=>x.before.stage===from&&x.after.stage===to),tag+' actual '+from+' phase');assert(maximum<50,tag+' no measured long-task idle chunk');}
async function flushUntil(p,condition){
 for(let i=0;i<120;i++){const state=await idleState(p);if(condition(state))return state;assert(await p.evaluate(()=>window.__bellFlushIdle(bellIdle)),"Expected controlled idle callback");}
 throw Error("Fixed idle work step bound exceeded");
}
async function actualRing(p,tag){
 await p.evaluate(()=>{const bell=document.querySelector("#original-bell");let start=null,firstSwing=null,firstVisible=null,finish=null;const mark=e=>{if(e.target.closest("#temple-bell"))start=performance.now()};document.addEventListener("click",mark,true);const obs=new MutationObserver(()=>{if(start===null)return;if(bell.dataset.swing!==undefined){if(firstSwing===null)firstSwing=performance.now()-start;if(firstVisible===null&&getComputedStyle(bell).visibility==="visible")firstVisible=performance.now()-start;}else if(firstSwing!==null&&finish===null){finish=performance.now()-start;}});obs.observe(bell,{attributes:true,attributeFilter:["style","data-swing"]});window.__bellActual=()=>({start,firstSwing,firstVisible,finish,done:finish!==null,muted:sound===false&&bellContext===undefined&&activeBellAudio===null&&localStorage.getItem('dhc-ritual-audio')==='muted'&&document.getElementById('sound').getAttribute('aria-pressed')==='false',stop:()=>{obs.disconnect();document.removeEventListener("click",mark,true)}});});
 await p.locator("#temple-bell").click();
 await p.waitForFunction(()=>window.__bellActual().done,{},{timeout:15000});
 const row=await p.evaluate(()=>{const a=window.__bellActual();a.stop();delete a.stop;return a;});
 await record(tag,row);
 assert(row.muted&&row.firstVisible!==null&&row.firstSwing!==null&&row.finish!==null);
 assert(row.firstVisible<50,tag+" actual native visible response from trusted click must be under 50 ms: "+row.firstVisible);
 assert(row.finish-row.firstSwing>=7500&&row.finish-row.firstSwing<=9000,"Actual existing approximately eight-second native bell, not changed timer");
 return row;
}
const failures=[];
const glArgs=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
async function arm(tag,run){try{await run();await record(tag+"-PASS",{});return true;}catch(e){const failure={tag,name:e.name,message:String(e.message),stack:String(e.stack||'')};failures.push(failure);await record(tag+"-FAIL",failure);return false;}}
async function inPage(index,options,run){const x=await pageFor(index,1440,900,options);try{return await run(x.p);}finally{await x.close();}}
async function assertUnpublished(p){const q=await idleState(p);assert.equal(q.clean,0);assert.equal(q.partial,1);assert.equal(q.pending,1);return q;}
async function assertCancelled(p){const q=await idleState(p);assert.equal(q.clean,0);assert.equal(q.pending,0);assert.equal(q.partial,0);assert.equal(q.base,false);assert.equal(q.source,false);assert.equal(q.prep,false);return q;}
// Browser-native visibility only. The probe never overrides properties or
// dispatches DOM events. A trusted browser event and actual hidden state are
// mandatory, and the exact selected capability is separately proved first.
async function visibilityTransition(p,mode,onHidden){
 const ctx=p.context(),session=await ctx.newCDPSession(p),control=await headedBrowser.newBrowserCDPSession();
 const info=(await session.send("Target.getTargetInfo")).targetInfo,targetId=info.targetId;
 let other=null,otherSession=null,restore=null;
 const read=()=>p.evaluate(()=>({hidden:document.hidden,state:document.visibilityState,events:[...window.__bellVisibilityWitness]}));
 const capture=async(want)=>{await p.waitForFunction(hidden=>document.hidden===hidden&&document.visibilityState===(hidden?"hidden":"visible")&&window.__bellVisibilityWitness.some(e=>e.hidden===hidden&&e.trusted),want,{polling:100,timeout:6000});return await read();};
 try{
  await session.send("Emulation.setFocusEmulationEnabled",{enabled:false});
  const main=(await control.send("Browser.getWindowForTarget",{targetId})).windowId;
  if(mode==="same-window-tab"){
   assert(info.browserContextId);
   const [page,created]=await Promise.all([ctx.waitForEvent("page",{timeout:6000}),control.send("Target.createTarget",{url:"about:blank",browserContextId:info.browserContextId,newWindow:false,background:true})]);
   other=page;otherSession=await ctx.newCDPSession(other);
   assert.equal((await otherSession.send("Target.getTargetInfo")).targetInfo.targetId,created.targetId);
   const second=(await control.send("Browser.getWindowForTarget",{targetId:created.targetId})).windowId;
   assert.equal(second,main,"Actual two tabs must share one browser window");
   await otherSession.send("Emulation.setFocusEmulationEnabled",{enabled:false});
   await control.send("Target.activateTarget",{targetId});
   restore=()=>control.send("Target.activateTarget",{targetId});
   await p.waitForFunction(()=>!document.hidden&&document.visibilityState==="visible",null,{polling:100,timeout:6000});
   await p.evaluate(()=>{window.__bellVisibilityWitness=[];document.addEventListener("visibilitychange",e=>window.__bellVisibilityWitness.push({hidden:document.hidden,state:document.visibilityState,trusted:e.isTrusted,at:performance.now()}));});
   await control.send("Target.activateTarget",{targetId:created.targetId});
  }else{
   assert.equal(mode,"minimize-window");
   const bounds=(await control.send("Browser.getWindowBounds",{windowId:main})).bounds;
   assert(bounds.windowState==="normal"||bounds.windowState==="maximized");
   restore=()=>control.send("Browser.setWindowBounds",{windowId:main,bounds:{windowState:bounds.windowState}});
   await p.waitForFunction(()=>!document.hidden&&document.visibilityState==="visible",null,{polling:100,timeout:6000});
   await p.evaluate(()=>{window.__bellVisibilityWitness=[];document.addEventListener("visibilitychange",e=>window.__bellVisibilityWitness.push({hidden:document.hidden,state:document.visibilityState,trusted:e.isTrusted,at:performance.now()}));});
   await control.send("Browser.setWindowBounds",{windowId:main,bounds:{windowState:"minimized"}});
   assert.equal((await control.send("Browser.getWindowBounds",{windowId:main})).bounds.windowState,"minimized");
  }
  const hidden=await capture(true);assert(hidden.hidden&&hidden.state==="hidden");
  if(onHidden)await onHidden(hidden);
  await restore();restore=null;
  const visible=await capture(false);
  assert(!visible.hidden&&visible.state==="visible");
  const native=visible.events.filter(e=>e.trusted);
  const hiddenIndex=native.findIndex(e=>e.hidden&&e.state==="hidden");
  assert(hiddenIndex>=0&&native.slice(hiddenIndex+1).some(e=>!e.hidden&&e.state==="visible"),"Trusted hidden then visible event sequence");
  return{mode,windowId:main,hidden,visible};
 }finally{
  if(restore)await restore();
  if(otherSession)await otherSession.detach();
  if(other)await other.close();
  await session.detach();await control.detach();
 }
}
async function blankVisibilityProof(){
 headedBrowser=await chromium.launch({headless:false,args:glArgs,ignoreDefaultArgs:['--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling']});
 for(const mode of ["same-window-tab","minimize-window"]){
  const ctx=await headedBrowser.newContext({serviceWorkers:"block"});try{
   await ctx.route("**/*",r=>r.abort());
   const p=await ctx.newPage();await p.goto("about:blank");
   const witness=await visibilityTransition(p,mode);
   await record("native-visibility-blank-proof",witness);return mode;
  }catch(e){await record("native-visibility-capability-unavailable",{mode,name:e.name,message:String(e.message)});}finally{await ctx.close();}
 }
 throw Error("No browser-native hidden/visible proof available; do not substitute synthetic events");
}
try{
 let visibilityMode=null;
 if(mode==="full-native-visibility")await arm("blank-native-visibility-capability",async()=>{visibilityMode=await blankVisibilityProof();});
 else await record("native-visibility-held",{mode,reason:"Prior actual headed/activation/minimize capability failed; independent source timing diagnostic does not repeat blindly or waive real visibility."});
 browser=await chromium.launch({args:glArgs});
 let oldHashes,actualHashes,baselineWitness,actualWitness;
 // Every parity arm independently captured before the strict comparison.
 await arm("plain-baseline-mask",async()=>{oldHashes=await inPage(0,{noIdle:true},p=>patchHashes(p));await record("baseline-detached-mask-hashes",oldHashes);});
 await arm("plain-candidate-mask",async()=>{actualHashes=await inPage(1,{noIdle:true},p=>patchHashes(p));await record("candidate-detached-mask-hashes",actualHashes);});
 await arm("instrumented-baseline-mask",async()=>{baselineWitness=await inPage(0,{noIdle:true},p=>patchHashes(p,true));await record("baseline-detached-mask-witness",(({sourceBytes,...rest})=>rest)(baselineWitness));});
 await arm("instrumented-candidate-mask",async()=>{actualWitness=await inPage(1,{noIdle:true},p=>patchHashes(p,true,true));await record("candidate-detached-mask-witness",(({sourceBytes,...rest})=>rest)(actualWitness));});
 await arm("strict-all-raster-parity",async()=>{
  assert.equal(baselineWitness.stages.length,13);
  assert.deepEqual(baselineWitness.stages.map(v=>[v.op,v.hint]),[["read",true],...Array.from({length:4},()=>[["read",true],["read",true],["put",false]]).flat()]);
  assert(oldHashes.every(v=>v.cpuHint===false));
  assert.deepEqual(baselineWitness.patches,oldHashes,"Instrumented baseline exact plain-raster witness");
  assert.deepEqual(actualWitness.patches,actualHashes,"Instrumented candidate exact plain-raster witness");
  // Baseline's actual full source hash remains independently pinned.
  // Candidate uses only exact required source slices: never fabricate a
  // full-source hash for unsampled pixels.
  assert.equal(baselineWitness.stages[0].sha,"611e974263417d9dd9931af4ee283c2e32b3322d06e7c01e041dcdf291dd8696","Exact unchanged original complete source read");
  assert.deepEqual(actualWitness.sourceSlices,baselineWitness.sourceSlices,"Every actually used source slice geometry, SHA and byte length exact");
  assert.deepEqual(actualWitness.sourceBytes,baselineWitness.sourceBytes,"Every actual native source byte including all halo samples exact");
  assert.equal(actualWitness.sourceSlices.reduce((n,r)=>n+r.byteLength,0),552832,"Exact complete required source byte coverage");
  assert.deepEqual(actualWitness.stages.slice(1),baselineWitness.stages.slice(1),"All twelve complete expanded original core/padded/pre-put planes and context flags exact");
  assert.equal(actualWitness.rawStages.length,13);
  assert.deepEqual(actualWitness.rawStages[0],{op:"read",width:137,height:1151,hint:true,args:[0,0,137,1151]},"Exact actual CPU atlas read geometry/context");
  assert.deepEqual(actualWitness.rawStages.slice(1).map(v=>[v.width,v.height]),actualHashes.flatMap(v=>Array.from({length:3},()=>[v.width,v.height])),"Exact actual four local plane dimensions");
  assert.deepEqual(actualHashes,oldHashes,"Exact mask dimensions, origins, raw RGBA and original crop context parity");
 });
 await arm("partial-and-route-lifecycle",()=>inPage(1,{fakeIdle:true},async p=>{
  await stableIdleQueue(p);await flushUntil(p,v=>v.partial===1);await record("partial-unpublished",await assertUnpublished(p));
  await p.locator('.taskbar .brand').click();await p.waitForFunction(()=>currentRoom==='welcome');
  await record("route-leave-cancelled",await assertCancelled(p));
  await p.locator('header.taskbar a[href="#darshan"]').first().click();await stableIdleQueue(p);await flushUntil(p,v=>v.partial===1);
  await record("route-return-resumed",await assertUnpublished(p));
 }));
 // The new yield points themselves must safely cancel or finish; prior
 // partial-mask early-click and stale-decode gates remain independent below.
 await arm("partially-drawn-source-cancel-and-resume",()=>inPage(1,{fakeIdle:true},async p=>{
  await stableIdleQueue(p);
  let q=await flushUntil(p,v=>v.sourceDrawn&&!v.base);assert(q.source&&q.prep&&q.clean===0&&q.partial===0&&q.pending===1);
  await record("source-drawn-before-read",q);
  await p.locator('.taskbar .brand').click();await p.waitForFunction(()=>currentRoom==='welcome');
  await record("source-drawn-route-cancelled",await assertCancelled(p));
  await p.locator('header.taskbar a[href="#darshan"]').first().click();await stableIdleQueue(p);
  const fresh=await idleState(p);assert(fresh.prep&&!fresh.source&&!fresh.base&&fresh.partial===0&&fresh.clean===0);
  q=await flushUntil(p,v=>v.sourceDrawn&&!v.base);assert(q.source&&q.prep&&q.clean===0&&q.partial===0&&q.pending===1);
  await record("source-drawn-route-resumed",q);
 }));
 await arm("partially-drawn-source-native-early-click",()=>inPage(1,{fakeIdle:true},async p=>{
  await stableIdleQueue(p);
  const q=await flushUntil(p,v=>v.sourceDrawn&&!v.base);assert(q.source&&q.prep&&q.clean===0&&q.partial===0&&q.pending===1);
  await actualRing(p,"source-drawn-early-native-ring");
  const done=await idleState(p);assert.equal(done.clean,4);assert.equal(done.pending,0);assert.equal(done.partial,0);assert.equal(done.prep,false);
  const hashes=await patchHashes(p);await record("source-drawn-early-atomic",{state:done,hashes});assert.deepEqual(hashes,oldHashes);
 }));
 await arm("partially-drawn-source-identity-change",()=>inPage(1,{fakeIdle:true},async p=>{
  await stableIdleQueue(p);
  const q=await flushUntil(p,v=>v.sourceDrawn&&!v.base);assert(q.source&&q.prep&&q.clean===0&&q.partial===0&&q.pending===1);
  const oldKey=await p.evaluate(()=>bellPreparation.key);
  await p.evaluate(()=>{const u=new URL(plate.currentSrc||plate.src);u.searchParams.set("bell-fixture","source-split");plate.src=u.href;});
  await p.waitForFunction(()=>plate.currentSrc&&new URL(plate.currentSrc).searchParams.get("bell-fixture")==="source-split"&&bellPreparation?.key===bellSourceKey()&&!bellPreparation.source&&!bellPreparation.base,{},{timeout:15000});
  await stableIdleQueue(p);const freshKey=await p.evaluate(()=>bellPreparation.key);assert.notEqual(freshKey,oldKey);
  const fresh=await idleState(p);assert(fresh.prep&&!fresh.source&&!fresh.base&&fresh.partial===0&&fresh.clean===0);
  await flushUntil(p,v=>v.clean===4);assert.equal(await p.evaluate(()=>cleanPlateKey),freshKey);
  const hashes=await patchHashes(p);await record("source-drawn-identity-replaced",{oldKey,freshKey,hashes});assert.deepEqual(hashes,oldHashes);
 }));
 await arm("native-visibility-lifecycle",async()=>{
  assert(visibilityMode,"No actual native visibility proof; this required gate remains incomplete");
  await inPage(1,{fakeIdle:true,instance:headedBrowser},async p=>{
   await stableIdleQueue(p);await flushUntil(p,v=>v.partial===1);await assertUnpublished(p);
   const result=await visibilityTransition(p,visibilityMode,async witness=>{const q=await assertCancelled(p);assert(!q.visible);await record("document-hidden-cancelled",{state:q,witness});});
   await stableIdleQueue(p);await flushUntil(p,v=>v.partial===1);await record("document-visible-resumed",{state:await assertUnpublished(p),witness:result});
  });
 });
 await arm("still-lifecycle",()=>inPage(1,{fakeIdle:true},async p=>{
  await stableIdleQueue(p);await flushUntil(p,v=>v.partial===1);await assertUnpublished(p);
  const comfort=p.locator("#screen-comfort"),dialog=p.locator("#screen-comfort-dialog"),intensity=p.locator("#home-motion-intensity");
  assert(await comfort.isVisible());await comfort.click();assert(await dialog.isVisible());assert(await dialog.evaluate(e=>e.open));
  assert(await intensity.isVisible());assert(!(await intensity.isDisabled()));assert.equal(await intensity.inputValue(),"immersive");
  assert.deepEqual(await intensity.locator("option").evaluateAll(es=>es.map(e=>e.value)),["still","gentle","immersive"]);
  await intensity.selectOption("still");
  await p.waitForFunction(()=>document.documentElement.hasAttribute("data-still")&&JSON.parse(localStorage.getItem("abp-a11y")||"{}").motion===true);
  assert.equal(await intensity.inputValue(),"still");
  await record("still-cancelled",{state:await assertCancelled(p),ui:{dialogOpen:await dialog.evaluate(e=>e.open),choice:await intensity.inputValue()}});
  await intensity.selectOption("immersive");
  await p.waitForFunction(()=>!document.documentElement.hasAttribute("data-still")&&!document.documentElement.hasAttribute("data-gentle-motion")&&JSON.parse(localStorage.getItem("abp-a11y")||"{}").motion===false);
  assert.equal(await intensity.inputValue(),"immersive");
  await stableIdleQueue(p);await flushUntil(p,v=>v.partial===1);await record("still-resumed",{state:await assertUnpublished(p),ui:{dialogOpen:await dialog.evaluate(e=>e.open),choice:await intensity.inputValue()}});
 }));
 await arm("early-click-lifecycle",()=>inPage(1,{fakeIdle:true},async p=>{
  await stableIdleQueue(p);await flushUntil(p,v=>v.partial===1);await assertUnpublished(p);
  await actualRing(p,"early-click-sync-completion");
  const q=await idleState(p);assert.equal(q.clean,4);assert.equal(q.pending,0);assert.equal(q.partial,0);await record("early-click-atomic",q);
 }));
 await arm("controlled-full-idle-lifecycle",()=>inPage(1,{fakeIdle:true},async p=>{
  await stableIdleQueue(p);const done=await flushUntil(p,v=>v.clean===4);assert.equal(done.pending,0);assert.equal(done.partial,0);await record("idle-atomic-full",done);
  const timingOK=await arm("controlled-idle-strict-timing",()=>measuredIdle(p,'controlled-full-idle-chunks'));
  await actualRing(p,"idle-warm-native-ring");assert(timingOK,"Strict controlled timing gate failed");
 }));
 await arm("decode-rejection-lifecycle",()=>inPage(1,{fakeIdle:true},async p=>{
  await stableIdleQueue(p);
  await p.evaluate(()=>{const original=plate.decode.bind(plate),url=new URL(plate.currentSrc||plate.src);window.__bellDecodeCalls=0;plate.decode=()=>{window.__bellDecodeCalls++;if(window.__bellDecodeCalls===1)return Promise.reject(Error('synthetic one-shot decode rejection'));return original();};url.searchParams.set('bell-fixture','1');plate.src=url.href;});
  await p.waitForFunction(()=>bellDecodeFailedKey===bellSourceKey()&&bellDecodeRequest===null&&window.__bellDecodeCalls===1,{},{timeout:15000});
  const failed=await idleState(p);assert.equal(failed.clean,0);assert.equal(failed.pending,0);assert.equal(failed.partial,0);
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await p.evaluate(()=>window.__bellDecodeCalls),1,"Rejected decode did not busy retry");
  await p.locator('.taskbar .brand').click();await p.waitForFunction(()=>currentRoom==='welcome');await p.locator('header.taskbar a[href="#darshan"]').first().click();await stableIdleQueue(p);
  assert.equal(await p.evaluate(()=>window.__bellDecodeCalls),2);
  await record("rejected-decode-real-reentry-retry",{calls:2,state:await idleState(p)});

 }));
 await arm("stale-decode-lifecycle",()=>inPage(1,{fakeIdle:true},async p=>{
  await stableIdleQueue(p);
  // Hold a source-bound decode promise, perform a real same-origin load of
  // the exact same approved WebP with a distinct query identity, then settle
  // the obsolete promise. No new image bytes or external provider.
  await p.evaluate(()=>{const original=HTMLImageElement.prototype.decode.bind(plate),url=new URL(plate.currentSrc||plate.src);window.__oldBellDecodeResolver=null;window.__bellStaleCalls=0;plate.decode=()=>{window.__bellStaleCalls++;if(window.__bellStaleCalls===1)return new Promise(r=>{window.__oldBellDecodeResolver=r});return original();};url.searchParams.set('bell-fixture','2');plate.src=url.href;});
  await p.waitForFunction(()=>!!window.__oldBellDecodeResolver&&bellDecodeRequest?.key===bellSourceKey(),{},{timeout:15000});
  const oldKey=await p.evaluate(()=>bellDecodeRequest.key);
  await p.evaluate(()=>{const url=new URL(plate.currentSrc||plate.src);url.searchParams.set('bell-fixture','3');plate.src=url.href;});
  await stableIdleQueue(p);
  const freshKey=await p.evaluate(()=>bellSourceKey());assert.notEqual(freshKey,oldKey);
  await p.evaluate(()=>{window.__oldBellDecodeResolver();});
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await p.evaluate(()=>bellDecodedKey),freshKey);assert.equal(await p.evaluate(()=>bellDecodeRequest),null);
  assert.equal((await idleState(p)).clean,0);
  await flushUntil(p,v=>v.clean===4);
  assert.equal(await p.evaluate(()=>cleanPlateKey),freshKey);
  const freshHashes=await patchHashes(p);assert.deepEqual(freshHashes,oldHashes);
  await record("stale-decode-not-published",{oldKey,freshKey,hashes:freshHashes});

 }));
 await arm("no-idle-fallback-native-lifecycle",()=>inPage(1,{noIdle:true},async p=>{
  await settle(p);assert.equal((await p.evaluate(()=>cleanPlates?.length||0)),0);await actualRing(p,"no-idle-fallback-native-ring");assert.equal(await p.evaluate(()=>cleanPlates?.length||0),4);
 }));
 await arm("real-idle-native-lifecycle",()=>inPage(1,{},async p=>{
  await p.waitForFunction(()=>cleanPlates?.length===4,{},{timeout:15000});await record("real-idle-ready",await p.evaluate(()=>({count:cleanPlates.length,arrival:bellArrivalSeen,source:plate.currentSrc})));
  const timingOK=await arm("real-idle-strict-timing",()=>measuredIdle(p,'real-native-idle-chunks'));
  await actualRing(p,"real-idle-native-ring");assert(timingOK,"Strict real timing gate failed");
 }));
 await record("aggregate",{failures,allPassed:failures.length===0});
 assert.equal(failures.length,0,"Incomplete or failed required gates: "+failures.map(x=>x.tag).join(", "));
}finally{if(browser)await browser.close();if(headedBrowser)await headedBrowser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
