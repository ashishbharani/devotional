/* Targeted actual cold bell response timeline. Fixed plain/observed pairs, no product source edit. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const [baselineDir,candidateFile]=process.argv.slice(2);
assert(baselineDir&&candidateFile);
const out=resolve('work/darshan-bell-cold-timeline');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|oga|opus|aac|flac|webm|vtt|srt|m4a|m4v|m4b|m3u8|mpd|mid|midi|aif|aiff|au|alac|avi|mov|mpeg|mpg|mkv|wma|wmv|ts|flv|3gp|3g2|m2ts|m4p|caf|amr|ape|wve|ra|rm|ogv|ogx|mka|m2v)(?:$|[?#])/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const mediaHeaders=h=>/\b(?:audio|video)\//i.test(String(h.accept||''))||/\bapplication\/(?:ogg|vnd\.apple\.mpegurl|x-mpegurl|dash\+xml)\b/i.test(String(h.accept||''))||/^(?:audio|video|track)$/i.test(String(h['sec-fetch-dest']||''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[resolve(baselineDir),resolve(baselineDir)];
const candidateJS=readFileSync(resolve(candidateFile));assert.equal(blob(candidateJS),'9ff70708a136d227e4744f915582ee701fdf0e0f');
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
let browser;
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

const glArgs=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const profiles=Array.from({length:3},(_,i)=>[{attempt:i,observed:false},{attempt:i,observed:true}]).flat();
const failures=[];
async function installTiming(p,observed){
 await p.evaluate(observed=>{
  const bell=document.querySelector("#original-bell");
  const trace={observed,phases:[],frames:[],click:null,firstSwing:null,firstVisible:null,finish:null,trusted:false};
  let start=null,stopped=false;
  const mark=e=>{
   if(e.target.closest("#temple-bell")&&start===null){start=performance.now();trace.click=start;trace.trusted=e.isTrusted;}
  };
  const now=()=>performance.now()-start;
  const observer=new MutationObserver(()=>{
   if(start===null)return;
   if(bell.dataset.swing!==undefined){
    if(trace.firstSwing===null)trace.firstSwing=now();
    if(trace.firstVisible===null&&getComputedStyle(bell).visibility==="visible")trace.firstVisible=now();
   }else if(trace.firstSwing!==null&&trace.finish===null)trace.finish=now();
  });
  document.addEventListener("click",mark,true);
  observer.observe(bell,{attributes:true,attributeFilter:["style","data-swing"]});
  const nativePrep=prepareCleanPlates,nativeStep=stepBellPreparation,nativeRing=ringOriginalBell;
  const nativeRAF=window.requestAnimationFrame;
  const nativeDraw=ctx.drawImage;
  let frame=null;
  const stage=prep=>!prep.base?(!prep.source?"source-create":!prep.sourceDrawn?"source-draw":"source-read"):
     !prep.work?"mask-prepare":prep.work.row<(prep.work.height??prep.height)?"row-work":"crop-publish";
  const measuredStep=function(prep,...args){
   const entry=now(),before=stage(prep),patches=prep.patches.length,row=prep.work?.row??null;
   try{return nativeStep.call(this,prep,...args);}finally{
    trace.phases.push({before,patches,row,entry,exit:now()});
   }
  };
  const measuredPrep=function(...args){
   trace.prepareStart=now();trace.prepIdentity=bellSourceKey();
   try{return nativePrep.apply(this,args);}finally{trace.prepareEnd=now();trace.prepared=cleanPlates?.length||0;}
  };
  const measuredDraw=function(...args){
   if(frame)frame.draws++;
   return nativeDraw.apply(this,args);
  };
  const measuredRAF=function(callback){
   const queued=now();
   return nativeRAF.call(window,function(stamp){
    const previous=window.requestAnimationFrame;
    const capture=trace.frames.length<5;
    if(capture)frame={queued,entry:now(),stamp:stamp-start,draws:0};
    // Only the native advance's own recursive scheduling is observed.
    // Other application RAF callbacks and their cadence remain untouched.
    if(capture)window.requestAnimationFrame=measuredRAF;
    else ctx.drawImage=nativeDraw;
    try{return callback(stamp);}
    finally{
     window.requestAnimationFrame=previous;
     if(capture&&frame){
      frame.exit=now();frame.swing=bell.dataset.swing??null;
      frame.inlineVisibility=bell.style.visibility;
      frame.maxAngle=frame.swing===null?0:Math.max(...frame.swing.split(",").map(x=>Math.abs(Number(x))));
      trace.frames.push(frame);frame=null;
     }
    }
   });
  };
  const measuredRing=function(...args){
   trace.ringStart=now();
   const previous=window.requestAnimationFrame;
   window.requestAnimationFrame=measuredRAF;
   try{return nativeRing.apply(this,args);}finally{window.requestAnimationFrame=previous;trace.ringEnd=now();}
  };
  if(observed){prepareCleanPlates=measuredPrep;stepBellPreparation=measuredStep;ringOriginalBell=measuredRing;ctx.drawImage=measuredDraw;}
  window.__bellColdDone=()=>trace.finish!==null;
  window.__bellCold=()=>{
   const muted=sound===false&&bellContext===undefined&&activeBellAudio===null&&localStorage.getItem('dhc-ritual-audio')==='muted'&&document.getElementById('sound').getAttribute('aria-pressed')==='false';
   return {...trace,done:trace.finish!==null,muted,
    stop:()=>{if(stopped)return;stopped=true;observer.disconnect();document.removeEventListener("click",mark,true);
      if(observed){prepareCleanPlates=nativePrep;stepBellPreparation=nativeStep;ringOriginalBell=nativeRing;ctx.drawImage=nativeDraw;}
    }};
  };
 },observed);
}
async function readTiming(p,tag){
 const row=await p.evaluate(()=>{const row=window.__bellCold?.();if(!row)return null;row.stop();delete row.stop;return row;});
 if(row?.prepIdentity)row.prepIdentity=row.prepIdentity.replace(/^https?:\/\/[^/]+/,"");
 return row;
}
async function timedArm({attempt,observed}){
 const tag=`cold-${attempt}-${observed?"observed":"plain"}`;
 browser=await chromium.launch({args:glArgs,proxy:{server:'http://127.0.0.1:9',bypass:'127.0.0.1'}});
 let session,row;
 try{
  session=await pageFor(1,1440,900,{noIdle:true});
  const p=session.p;
  await settle(p);
  const cold=await p.evaluate(()=>({clean:cleanPlates?.length||0,prep:!!bellPreparation,decoded:plate.complete&&plate.naturalWidth===1672&&plate.naturalHeight===941,visible:!document.hidden,room:currentRoom,unsupportedIdle:typeof window.requestIdleCallback==="undefined",source:plate.currentSrc}));
  assert(cold.clean===0&&!cold.prep&&cold.decoded&&cold.visible&&cold.room==="darshan"&&cold.unsupportedIdle,"Actual decoded but genuinely unprepared no-idle case");
  await record(tag+"-cold-state",{...cold,source:new URL(cold.source).pathname});
  await installTiming(p,observed);
  await p.locator("#temple-bell").click();
  await p.waitForFunction(()=>window.__bellColdDone(),{},{timeout:15000});
  row=await readTiming(p,tag);
  await record(tag,row);
  assert(row.trusted&&row.muted&&row.firstVisible!==null&&row.firstSwing!==null&&row.finish!==null);
  assert(row.finish-row.firstSwing>=7500&&row.finish-row.firstSwing<=9000,"Native existing visual duration");
  if(observed){
   assert(row.ringStart>=0&&row.prepareStart>=row.ringStart&&row.prepareEnd>=row.prepareStart&&row.ringEnd>=row.prepareEnd&&row.prepared===4);
   assert(row.phases.length>0&&row.phases.every(x=>x.entry>=row.prepareStart&&x.exit>=x.entry&&x.exit<=row.prepareEnd));
   assert(row.frames.length>0&&row.frames.every(x=>x.entry>=x.queued&&x.exit>=x.entry));
   const visible=row.frames.find(x=>x.inlineVisibility==="visible"&&x.draws>0&&x.maxAngle>0.00045);
   assert(visible,"Actual active angle, real visible native canvas and draw calls, not placeholder");
   await record(tag+"-timeline",{prepMs:row.prepareEnd-row.prepareStart,phaseMs:row.phases.reduce((sum,x)=>sum+x.exit-x.entry,0),firstRafWaitMs:row.frames[0].entry-row.frames[0].queued,firstVisibleFrame:visible,firstVisibleMs:row.firstVisible});
  }else assert(!row.phases.length&&!row.frames.length,"Plain arm has no phase/RAF instrumentation");
  assert(row.firstVisible<50,tag+" genuine visible response must be under 50 ms: "+row.firstVisible);
  await record(tag+"-PASS",{});
 }catch(e){
  failures.push({tag,message:String(e.message)});
  if(!row&&session?.p)try{const partial=await readTiming(session.p,tag);if(partial)await record(tag+"-partial",partial);}catch{}
  await record(tag+"-FAIL",{message:String(e.message)});
 }finally{if(session)await session.close();await browser.close();browser=null;}
}
async function separatePixelWitness(){
 const tag="separate-native-pixel-witness";
 browser=await chromium.launch({args:glArgs,proxy:{server:'http://127.0.0.1:9',bypass:'127.0.0.1'}});
 let session;
 try{
  session=await pageFor(1,1440,900,{noIdle:true});
  const p=session.p;await settle(p);
  await p.locator("#temple-bell").click();
  // Separate from every measured timing arm. This costly actual canvas
  // readback and screenshot prove nontransparent native frame pixels
  // and visible composed artwork, not first-presented compositor time.
  await p.waitForFunction(()=>{
   const e=document.getElementById("original-bell"),angles=e.dataset.swing?.split(",").map(Number)||[];
   return getComputedStyle(e).visibility==="visible"&&angles.some(x=>Math.abs(x)>.002);
  },{},{timeout:15000});
  const frame=await p.evaluate(()=>{
   const e=document.getElementById("original-bell"),data=e.getContext("2d").getImageData(0,0,e.width,e.height).data;
   let alpha=0;for(let i=3;i<data.length;i+=4)if(data[i]>0)alpha++;
   return {width:e.width,height:e.height,nontransparentPixels:alpha,angles:e.dataset.swing,visibility:getComputedStyle(e).visibility,source:plate.currentSrc,art:[plate.naturalWidth,plate.naturalHeight],muted:sound===false&&bellContext===undefined&&activeBellAudio===null};
  });
  frame.source=new URL(frame.source).pathname;
  await record(tag,frame);
  assert(frame.width===1095&&frame.height===332&&frame.nontransparentPixels>0&&frame.visibility==="visible"&&frame.muted);
  assert.deepEqual(frame.art,[1672,941]);
  // Capture the visibly rendered full shrine, not a new image or placeholder.
  await p.locator("#darshan .temple-shot").screenshot({path:resolve(out,"native-frame.png")});
  await record(tag+"-PASS",{});
 }catch(e){failures.push({tag,message:String(e.message)});await record(tag+"-FAIL",{message:String(e.message)});}
 finally{if(session)await session.close();await browser.close();browser=null;}
}
try{
 for(const profile of profiles)await timedArm(profile);
 await separatePixelWitness();
 await record("native-hidden-held",{reason:"Physical native hidden-to-visible capability unproved; no synthetic substitution."});
 await record("aggregate",{failures,allTimingPassed:failures.length===0,nativeVisibilityQualified:false});
 assert.equal(failures.length,0,"Any actual timing or visual condition failure retains the hold.");
}finally{if(browser)await browser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
