/* Detached CPU bell patch parity and idle lifecycle, signed live base plus one local source overlay. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const [baselineDir,candidateFile]=process.argv.slice(2);
assert(baselineDir&&candidateFile);
const out=resolve('work/darshan-bell-idle-prewarm');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|oga|opus|aac|flac|webm|vtt|srt|m4a|m4v|m4b|m3u8|mpd|mid|midi|aif|aiff|au|alac|avi|mov|mpeg|mpg|mkv|wma|wmv|ts|flv|3gp|3g2|m2ts|m4p|caf|amr|ape|wve|ra|rm|ogv|ogx|mka|m2v)(?:$|[?#])/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const mediaHeaders=h=>/\b(?:audio|video)\//i.test(String(h.accept||''))||/\bapplication\/(?:ogg|vnd\.apple\.mpegurl|x-mpegurl|dash\+xml)\b/i.test(String(h.accept||''))||/^(?:audio|video|track)$/i.test(String(h['sec-fetch-dest']||''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[resolve(baselineDir),resolve(baselineDir)];
const candidateJS=readFileSync(resolve(candidateFile));assert.equal(blob(candidateJS),'d5f983ad51f2b2387c18f9cd6b033985df11d9a0');
const pins=['9a2192f03e09f5988b2a7ff767785356d7ddf1b4','9a2192f03e09f5988b2a7ff767785356d7ddf1b4'];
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
let browser;
const locales=['en','hi','mr','gu','bn','pa','te','kn','ml','ta'];
const report={timings:[],flowers:[],native:[],locales:[],fallback:[]};
const geometry=()=>{const a=document.getElementById('shrine-plate'),s=document.getElementById('diya-status'),q=document.querySelector('.petal-layer'),r=e=>{const x=e.getBoundingClientRect();return [x.x,x.y,x.width,x.height]};return{shrine:r(a),status:r(s),copy:r(document.querySelector('#darshan .temple-copy')),row:[...document.querySelectorAll('#darshan .temple-copy > .shared-view')].map(r),petal:r(q),natural:[a.naturalWidth,a.naturalHeight],src:a.getAttribute('src'),fit:getComputedStyle(a).objectFit,position:getComputedStyle(a).objectPosition,scroll:scrollY,doc:document.documentElement.scrollHeight,docWidth:document.documentElement.scrollWidth,innerWidth,statusScrollWidth:s.scrollWidth,statusClientWidth:s.clientWidth,role:s.getAttribute('role'),message:s.textContent,petals:q.querySelectorAll('.petal').length}};
const eqRect=(a,b,what)=>{assert.equal(a.length,b.length,what);for(let i=0;i<a.length;i++)assert(Math.abs(a[i]-b[i])<=1/64,what+' '+JSON.stringify([a,b]))};
const idleCount=()=>typeof cleanPlates==='undefined'?0:cleanPlates.filter(Boolean).length;
async function pageFor(index,width,height,{lang='en',size='normal',still=false,noIdle=false,noJS=false,home=false,fakeIdle=false}={}){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900,locale:lang==='en'?'en-IN':lang+'-IN',reducedMotion:still?'reduce':'no-preference',timezoneId:'Asia/Kolkata',serviceWorkers:'block',javaScriptEnabled:!noJS});
 const blocked=[],errors=[];
 await ctx.route('**/*',async r=>{const req=r.request(),url=req.url();if(!url.startsWith(bases[index])||req.resourceType()==='media'||media.test(url)||req.method()!=='GET'){blocked.push({type:req.resourceType(),external:!url.startsWith(bases[index])});return r.abort()}const details=await req.allHeaders();if(mediaHeaders(details)||media.test(decodeURIComponent(new URL(url).pathname))){blocked.push({type:req.resourceType(),external:false});return r.abort()}return r.continue()});
 await ctx.addInitScript(({lang,size,noIdle,fakeIdle})=>{
  localStorage.setItem('abp-language',lang);
  localStorage.setItem('dhc-ritual-audio','muted');
  if(size!=='normal')localStorage.setItem('abp-a11y',JSON.stringify({text:size==='large'?1:2}));
  if(noIdle){window.requestIdleCallback=undefined;window.cancelIdleCallback=undefined;}
  if(!fakeIdle&&!noIdle&&typeof window.requestIdleCallback==="function"){const nativeIdle=window.requestIdleCallback.bind(window);window.__bellIdleDurations=[];window.requestIdleCallback=(callback,opts)=>{let handle;handle=nativeIdle(deadline=>{let own=false;try{own=handle===bellIdle}catch{}const start=performance.now();callback(deadline);if(own)window.__bellIdleDurations.push(performance.now()-start);},opts);return handle;};}
  if(fakeIdle){const tasks=new Map();let seq=0;window.__bellIdleTasks=tasks;window.__bellIdleDurations=[];window.requestIdleCallback=callback=>{const id=++seq;tasks.set(id,callback);return id;};window.cancelIdleCallback=id=>tasks.delete(id);window.__bellFlushIdle=id=>{const callback=tasks.get(id);if(!callback)return false;tasks.delete(id);const start=performance.now();callback({didTimeout:false,timeRemaining:()=>50});window.__bellIdleDurations.push(performance.now()-start);return true;};}
 },{lang,size,noIdle,fakeIdle});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(bases[index]+(home?'':'#darshan'),{waitUntil:'domcontentloaded'});
 if(!noJS){
  await p.waitForFunction(()=>document.documentElement.dataset.roomActive!==undefined);
  if(!home){await p.locator('#shrine-plate').evaluate(e=>e.decode());await p.evaluate(()=>document.fonts.ready);assert.equal(await p.locator('#sound').getAttribute('aria-pressed'),'false');assert.equal(await p.locator('html').getAttribute('data-comfort'),size==='normal'?null:size);}
 }
 return {ctx,p,blocked,errors,close:async()=>{assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);await ctx.close()}};
}

const evidence=[];
async function record(tag,result){evidence.push({tag,result});console.log("BELL_PREWARM",tag,JSON.stringify(result));writeFileSync(resolve(out,'receipt.json'),JSON.stringify(evidence,null,2));}
async function settle(p){
 // Exact actual arrival must have occurred and ended. Source scheduler
 // independently remembers the shrine's entry on candidate pages.
 await p.waitForFunction(()=>!document.documentElement.hasAttribute('data-living-arrival')&&!document.querySelector('#darshan').hasAttribute('data-light-entry'),{},{timeout:15000});
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
async function patchHashes(p,captureStages=false){
 return p.evaluate(async capture=>{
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
  return{patches:output,stages:await Promise.all(stage.map(async({bytes,...a})=>({...a,sha:await hex(bytes)})))};
 },captureStages);
}
async function stableIdleQueue(p){
 await p.waitForFunction(()=>bellArrivalSeen&&!document.documentElement.hasAttribute("data-living-arrival")&&bellDecodeRequest===null&&bellDecodedKey===bellSourceKey()&&bellPreparation?.key===bellSourceKey()&&bellIdle!==0&&window.__bellIdleTasks?.has(bellIdle),{},{timeout:15000});
}
async function idleState(p){return p.evaluate(()=>({clean:cleanPlates?.length||0,partial:bellPreparation?.patches.length||0,work:!!bellPreparation?.work,base:!!bellPreparation?.base,pending:bellIdle&&window.__bellIdleTasks?.has(bellIdle)?1:0,otherIdle:window.__bellIdleTasks?.size||0,arrival:bellArrivalSeen,visible:!document.hidden,room:currentRoom}));}
async function measuredIdle(p,tag){const values=await p.evaluate(()=>window.__bellIdleDurations||[]);assert(values.length>0,tag+' actual idle callback timings');const maximum=Math.max(...values);await record(tag,{samples:values.length,maxMs:maximum,allMs:values});assert(maximum<50,tag+' no measured long-task idle chunk');}
async function flushUntil(p,condition){
 for(let i=0;i<120;i++){const state=await idleState(p);if(condition(state))return state;assert(await p.evaluate(()=>window.__bellFlushIdle(bellIdle)),"Expected controlled idle callback");}
 throw Error("Fixed idle work step bound exceeded");
}
async function actualRing(p,tag){
 await p.evaluate(()=>{const bell=document.querySelector("#original-bell");let start=null,firstSwing=null,firstVisible=null,finish=null;const mark=e=>{if(e.target.closest("#temple-bell"))start=performance.now()};document.addEventListener("click",mark,true);const obs=new MutationObserver(()=>{if(start===null)return;if(bell.dataset.swing!==undefined){if(firstSwing===null)firstSwing=performance.now()-start;if(firstVisible===null&&getComputedStyle(bell).visibility==="visible")firstVisible=performance.now()-start;}else if(firstSwing!==null&&finish===null){finish=performance.now()-start;}});obs.observe(bell,{attributes:true,attributeFilter:["style","data-swing"]});window.__bellActual=()=>({start,firstSwing,firstVisible,finish,done:finish!==null,muted:sound===false&&bellContext===undefined&&activeBellAudio===null&&localStorage.getItem('dhc-ritual-audio')==='muted'&&document.getElementById('sound').getAttribute('aria-pressed')==='false',stop:()=>{obs.disconnect();document.removeEventListener("click",mark,true)}});});
 await p.locator("#temple-bell").click();
 await p.waitForFunction(()=>window.__bellActual().done,{},{timeout:15000});
 const row=await p.evaluate(()=>{const a=window.__bellActual();a.stop();delete a.stop;return a;});
 assert(row.muted&&row.firstVisible!==null&&row.firstSwing!==null&&row.finish!==null);
 assert(row.finish-row.firstSwing>=7500&&row.finish-row.firstSwing<=9000,"Actual existing approximately eight-second native bell, not changed timer");
 await record(tag,row);return row;
}
try{
 browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 // Separate detached hash contexts, never use canvas readback in timing arms.
 let x=await pageFor(0,1440,900,{noIdle:true}),oldHashes,baselineWitness,actualWitness,actualHashes;
 try{oldHashes=await patchHashes(x.p);await record("baseline-detached-mask-hashes",oldHashes);}finally{await x.close();}
 x=await pageFor(1,1440,900,{noIdle:true});try{actualHashes=await patchHashes(x.p);await record("candidate-detached-mask-hashes",actualHashes);}finally{await x.close();}
 // Separate instrumented contexts preserve the preceding plain parity gate.
 // Capture both arms before assertions to retain diagnostic stage evidence
 // even if the final crop differs. No additional GPU or paint readbacks.
 x=await pageFor(0,1440,900,{noIdle:true});try{baselineWitness=await patchHashes(x.p,true);await record("baseline-detached-mask-witness",baselineWitness);}finally{await x.close();}
 x=await pageFor(1,1440,900,{noIdle:true});try{actualWitness=await patchHashes(x.p,true);await record("candidate-detached-mask-witness",actualWitness);}finally{await x.close();}
 assert.equal(baselineWitness.stages.length,13);
 assert.deepEqual(baselineWitness.stages.map(v=>[v.op,v.hint]),[["read",true],...Array.from({length:4},()=>[["read",true],["read",true],["put",false]]).flat()]);
 assert(oldHashes.every(v=>v.cpuHint===false));
 assert.deepEqual(baselineWitness.patches,oldHashes,"Instrumented baseline exact plain-raster witness");
 assert.deepEqual(actualWitness.patches,actualHashes,"Instrumented candidate exact plain-raster witness");
 assert.deepEqual(actualWitness.stages,baselineWitness.stages,"Exact source and padded/core readback plus pre-put RGBA and original context flags");
 assert.deepEqual(actualHashes,oldHashes,"Exact mask dimensions, origins, raw RGBA and original crop context parity");
 // Controlled idle callbacks: source and partial mask must remain unpublished;
 // actual still mode cancels incomplete work, immersive resume can begin again.
 x=await pageFor(1,1440,900,{fakeIdle:true});try{const p=x.p;await stableIdleQueue(p);let q=await flushUntil(p,v=>v.partial===1);
 assert.equal(q.clean,0);assert.equal(q.partial,1);await record("partial-unpublished",q);
 // Actual room transition cancels partial preparation; returning requires
 // a new actual arrival completion, not an artificial state change.
 await p.locator('.taskbar .brand').click();await p.waitForFunction(()=>currentRoom==='welcome');
 q=await idleState(p);assert.equal(q.clean,0);assert.equal(q.pending,0);assert.equal(q.partial,0);assert.equal(q.base,false);await record("route-leave-cancelled",q);
 await p.locator('header.taskbar a[href="#darshan"]').first().click();await stableIdleQueue(p);q=await flushUntil(p,v=>v.partial===1);
 const competitor=await p.context().newPage();try{await competitor.bringToFront();await p.waitForFunction(()=>document.hidden);q=await idleState(p);assert.equal(q.clean,0);assert.equal(q.pending,0);assert.equal(q.partial,0);assert.equal(q.base,false);await record("document-hidden-cancelled",q);await p.bringToFront();await p.waitForFunction(()=>!document.hidden);await stableIdleQueue(p);q=await flushUntil(p,v=>v.partial===1);}finally{await competitor.close();}
 await p.locator("#motion").click();q=await idleState(p);assert.equal(q.clean,0);assert.equal(q.pending,0);assert.equal(q.partial,0);assert.equal(q.base,false);await record("still-cancelled",q);
 await p.locator("#motion").click();await stableIdleQueue(p);q=await flushUntil(p,v=>v.partial===1);assert.equal(q.clean,0);
 // Native early click must synchronously finish exact remaining work without
 // waiting for another controlled idle callback. No audio or new offer delay.
 await actualRing(p,"early-click-sync-completion");
 q=await idleState(p);assert.equal(q.clean,4);assert.equal(q.pending,0);assert.equal(q.partial,0);await record("early-click-atomic",q);
 }finally{await x.close();}
 // Controlled full idle path: publish only all four complete patches.
 x=await pageFor(1,1440,900,{fakeIdle:true});try{const p=x.p;await stableIdleQueue(p);const done=await flushUntil(p,v=>v.clean===4);assert.equal(done.pending,0);assert.equal(done.partial,0);await record("idle-atomic-full",done);await measuredIdle(p,'controlled-full-idle-chunks');await actualRing(p,"idle-warm-native-ring");}finally{await x.close();}
 // Decode rejection: force a failed decode only in this synthetic context,
 // then let a real leave/reentry (not a busy retry loop) permit the same source.
 x=await pageFor(1,1440,900,{fakeIdle:true});try{const p=x.p;await stableIdleQueue(p);
  await p.evaluate(()=>{const original=plate.decode.bind(plate),url=new URL(plate.currentSrc||plate.src);window.__bellDecodeCalls=0;plate.decode=()=>{window.__bellDecodeCalls++;if(window.__bellDecodeCalls===1)return Promise.reject(Error('synthetic one-shot decode rejection'));return original();};url.searchParams.set('bell-fixture','1');plate.src=url.href;});
  await p.waitForFunction(()=>bellDecodeFailedKey===bellSourceKey()&&bellDecodeRequest===null&&window.__bellDecodeCalls===1,{},{timeout:15000});
  const failed=await idleState(p);assert.equal(failed.clean,0);assert.equal(failed.pending,0);assert.equal(failed.partial,0);
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await p.evaluate(()=>window.__bellDecodeCalls),1,"Rejected decode did not busy retry");
  await p.locator('.taskbar .brand').click();await p.waitForFunction(()=>currentRoom==='welcome');await p.locator('header.taskbar a[href="#darshan"]').first().click();await stableIdleQueue(p);
  assert.equal(await p.evaluate(()=>window.__bellDecodeCalls),2);
  await record("rejected-decode-real-reentry-retry",{calls:2,state:await idleState(p)});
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
  const freshHashes=await patchHashes(p);assert.deepEqual(freshHashes.map(({cpuHint,...x})=>x),oldHashes.map(({cpuHint,...x})=>x));
  await record("stale-decode-not-published",{oldKey,freshKey,hashes:freshHashes});
 }finally{await x.close();}
 // Unsupported idle API: no prewarm, existing same-duration native behavior.
 x=await pageFor(1,1440,900,{noIdle:true});try{const p=x.p;await settle(p);assert.equal((await p.evaluate(()=>cleanPlates?.length||0)),0);await actualRing(p,"no-idle-fallback-native-ring");assert.equal(await p.evaluate(()=>cleanPlates?.length||0),4);}finally{await x.close();}
 // Actual browser idle, not synthetic callbacks: report readiness truthfully.
 x=await pageFor(1,1440,900);try{const p=x.p;await p.waitForFunction(()=>cleanPlates?.length===4,{},{timeout:15000});await record("real-idle-ready",await p.evaluate(()=>({count:cleanPlates.length,arrival:bellArrivalSeen,source:plate.currentSrc})));await measuredIdle(p,'real-native-idle-chunks');await actualRing(p,"real-idle-native-ring");}finally{await x.close();}
}finally{if(browser)await browser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
