/* Signed live baseline only; fixed causal Darshan arrival/mount/scheduler observation. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {gzipSync} from 'node:zlib';
const [baselineDir]=process.argv.slice(2);
assert(baselineDir);
const out=resolve('work/darshan-arrival-causal-diagnostic');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|oga|opus|aac|flac|webm|vtt|srt|m4a|m4v|m4b|m3u8|mpd|mid|midi|aif|aiff|au|alac|avi|mov|mpeg|mpg|mkv|wma|wmv|ts)(?:$|[?#])/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[resolve(baselineDir)];
const pins=['9a2192f03e09f5988b2a7ff767785356d7ddf1b4'];
for(let i=0;i<roots.length;i++){
 assert.equal(blob(readFileSync(resolve(roots[i],'javascripts/living-light-ritual.js'))),pins[i]);
 assert.equal(sha(readFileSync(resolve(roots[i],'assets/living-light/c143acafc1a27244.webp'))),'c143acafc1a27244d250099c7110f4051e8befd884ddf9c322bcda1bc163f574');
}
const servers=await Promise.all(roots.map(async root=>{
 const s=createServer((req,res)=>{try{
 const u=new URL(req.url,'http://localhost');if(req.method!=='GET'||!u.pathname.startsWith(prefix)||media.test(u.pathname))return res.writeHead(404).end();
 const key=decodeURIComponent(u.pathname.slice(prefix.length)),file=resolve(root,!key||key.endsWith('/')?key+'index.html':key);
 assert(file.startsWith(root+sep));const bytes=readFileSync(file);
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
async function pageFor(index,width,height,{lang='en',size='normal',still=false,noIdle=false,noJS=false,home=false,traceTag=null}={}){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900,locale:lang==='en'?'en-IN':lang+'-IN',reducedMotion:still?'reduce':'no-preference',timezoneId:'Asia/Kolkata',serviceWorkers:'block',javaScriptEnabled:!noJS});
 const blocked=[],errors=[];
 await ctx.route('**/*',r=>{const req=r.request(),url=req.url();if(!url.startsWith(bases[index])||req.resourceType()==='media'||media.test(url)||/\b(?:audio|video)\//i.test(req.headers().accept||'')||req.method()!=='GET'){blocked.push({type:req.resourceType(),external:!url.startsWith(bases[index])});return r.abort()}return r.continue()});
 await ctx.addInitScript(({lang,size,noIdle})=>{
  localStorage.setItem('abp-language',lang);
  localStorage.setItem('dhc-ritual-audio','muted');
  if(size!=='normal')localStorage.setItem('abp-a11y',JSON.stringify({text:size==='large'?1:2}));
  if(noIdle){window.requestIdleCallback=undefined;window.cancelIdleCallback=undefined;}
  window.__arrivalMountWitness=[];
  new MutationObserver(()=>{const root=document.documentElement,room=document.querySelector('#darshan');if(root)window.__arrivalMountWitness.push({at:performance.now(),arrival:root.hasAttribute('data-living-arrival'),entry:!!room?.hasAttribute('data-light-entry'),room:root.dataset.roomActive||null});}).observe(document,{subtree:true,attributes:true,attributeFilter:['data-living-arrival','data-light-entry','data-room-active']});
 },{lang,size,noIdle});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 const mountTrace=traceTag?await traceBegin(p,traceTag):null;
 try {
 await p.goto(bases[index]+(home?'':'#darshan'),{waitUntil:'domcontentloaded'});
 if(!noJS){
  await p.waitForFunction(()=>document.documentElement.dataset.roomActive!==undefined);
  if(!home){await p.locator('#shrine-plate').evaluate(e=>e.decode());await p.evaluate(()=>document.fonts.ready);assert.equal(await p.locator('#sound').getAttribute('aria-pressed'),'false');assert.equal(await p.locator('html').getAttribute('data-comfort'),size==='normal'?null:size);}
 }
 return {ctx,p,blocked,errors,mountTrace,close:async()=>{assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);await ctx.close()}};
 }catch(e){const diagnostic=mountTrace?await traceEnd(mountTrace):null;writeFileSync(resolve(out,(traceTag||'mount')+'-unavailable.json'),JSON.stringify({error:String(e),trace:diagnostic,blocked,errors},null,2));await ctx.close();throw e;}
}

const arms=[],nominal=[0,960,1910,2850,3780,4720,5670,6630,7560,8500,9460,10410,11360,12310,13250];
const state=()=>{const r=document.documentElement,room=document.querySelector('#darshan'),plate=document.querySelector('#shrine-plate'),q=plate.getBoundingClientRect();
 return {now:performance.now(),arrival:r.hasAttribute('data-living-arrival'),entry:room.hasAttribute('data-light-entry'),room:r.dataset.roomActive,visible:document.visibilityState,source:plate.getAttribute('src'),native:[plate.naturalWidth,plate.naturalHeight],art:[q.x,q.y,q.width,q.height],activeAnimations:room.getAnimations({subtree:true}).filter(a=>a.effect?.target?.matches?.('.scene-ray,.scene-reflection,.rim-light')).map(a=>({name:a.animationName,currentTime:a.currentTime,playState:a.playState})),headerArrival:getComputedStyle(document.querySelector('header.taskbar'),'::after').animationName,mountWitness:[...(window.__arrivalMountWitness||[])]};};
async function arrive(p,mode){
 if(mode==='settled'||mode==='replay'){
  await p.waitForFunction(()=>window.__arrivalMountWitness?.some(e=>e.arrival&&e.entry)&&!document.documentElement.hasAttribute('data-living-arrival')&&!document.querySelector('#darshan').hasAttribute('data-light-entry'),{},{timeout:12000});
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 }
 if(mode==='replay'){
  await p.locator('#screen-comfort').click();await p.locator('#replay-scene').click();
 }
 if(mode==='initial'||mode==='replay'){
  await p.waitForFunction(()=>document.documentElement.hasAttribute('data-living-arrival')&&document.querySelector('#darshan').hasAttribute('data-light-entry'),{},{timeout:3500});
 } else {
  await p.waitForFunction(()=>!document.documentElement.hasAttribute('data-living-arrival')&&!document.querySelector('#darshan').hasAttribute('data-light-entry'),{},{timeout:2000});
 }
 return p.evaluate(state);
}
const instrument=({kind,nominal})=>{
 const root=document.documentElement,room=document.querySelector('#darshan'),layer=room.querySelector('.petal-layer'),bell=room.querySelector('#original-bell'),status=document.getElementById('diya-status'),target=kind==='flower'?'offer-flowers':'temple-bell';
 const q={kind,clicked:null,clickState:null,frames:[],heartbeat:[],arrivalEvents:[],mutations:[],animation:[],samples:[],longTasks:[],visibility:[],bellChanges:[],done:false,completion:null};window.__ritualCausal=q;
 function snapArrival(){return {arrival:root.hasAttribute('data-living-arrival'),entry:room.hasAttribute('data-light-entry'),room:root.dataset.roomActive,hidden:document.hidden,animations:room.getAnimations({subtree:true}).filter(a=>a.effect?.target?.matches?.('.scene-ray,.scene-reflection,.rim-light')).map(a=>({name:a.animationName,t:a.currentTime,playState:a.playState}))}}
 const now=()=>performance.now(),elapsed=()=>q.clicked===null?null:now()-q.clicked;
 const click=e=>{if(e.target.closest('#'+target)&&q.clicked===null){q.clicked=now();q.clickState=snapArrival();performance.mark('causal-'+kind+'-click')}};
 document.addEventListener('click',click,true);
 const arrivalObs=new MutationObserver(()=>q.arrivalEvents.push({at:now(),elapsed:elapsed(),...snapArrival()}));arrivalObs.observe(root,{attributeFilter:['data-living-arrival','data-room-active']});arrivalObs.observe(room,{attributeFilter:['data-light-entry']});
 const vis=()=>q.visibility.push({elapsed:elapsed(),hidden:document.hidden});document.addEventListener('visibilitychange',vis);
 let wave=0;const identity=new WeakMap();
 const particleObs=new MutationObserver(records=>{
  if(q.clicked===null)return;
  const t=elapsed();
  for(const record of records){
   const added=[...record.addedNodes].filter(e=>e.nodeType===1&&e.classList.contains('petal'));
   if(!added.length)continue;
   const start=nominal[wave],i=wave++;
   for(const e of added)identity.set(e,{wave:i,nominal:start,actual:t});
   q.mutations.push({elapsed:t,wave:i,nominal:start,lateness:t-start,added:added.length,count:layer.childElementCount,batchShape:added.length===25&&Number.isFinite(start)});
  }
  if(kind==='flower'&&/complete/i.test(status.textContent)&&layer.childElementCount===0){q.completion=elapsed();q.done=true;performance.mark('causal-flower-complete');}
 });particleObs.observe(layer,{childList:true});particleObs.observe(status,{childList:true,subtree:true,characterData:true});
 const onAnim=e=>{if(q.clicked===null||!e.target.classList?.contains('petal'))return;q.animation.push({at:elapsed(),type:e.type,elapsedTime:e.elapsedTime,identity:identity.get(e.target)||null});};
 layer.addEventListener('animationstart',onAnim);layer.addEventListener('animationend',onAnim);
 let bellSeen=false;let priorSwing=null;
 const bellObs=new MutationObserver(()=>{
  if(q.clicked===null||kind!=='bell')return;
  const swing=bell.dataset.swing||null,visible=getComputedStyle(bell).visibility;
  if(swing!==priorSwing){q.bellChanges.push({at:elapsed(),swing,visible});priorSwing=swing;}
  if(swing!==null)bellSeen=true;
  else if(bellSeen){q.completion=elapsed();q.done=true;performance.mark('causal-bell-stop');}
 });bellObs.observe(bell,{attributes:true,attributeFilter:['data-swing','style']});
 let longs;try{longs=new PerformanceObserver(l=>{for(const e of l.getEntries())q.longTasks.push({at:e.startTime,duration:e.duration})});longs.observe({type:'longtask',buffered:false});}catch{}
 const sampleAt=kind==='flower'?[150,500,1000,2500,5000,8000,12000,14900]:[150,500,1000,2500,5000,7500];
 let si=0,lastFrame=null;
 const heartbeat=setInterval(()=>{if(q.clicked!==null&&!q.done)q.heartbeat.push(elapsed())},50);
 const tick=t=>{
  if(q.done)return;
  if(q.clicked!==null){
   const age=t-q.clicked;q.frames.push({age,dt:lastFrame===null?null:t-lastFrame,count:layer.childElementCount,swing:bell.dataset.swing||null});lastFrame=t;
   if(si<sampleAt.length&&age>=sampleAt[si]){
    const scheduled=sampleAt[si++],box=layer.getBoundingClientRect();let visible=0;
    if(kind==='flower')for(const e of layer.children){const r=e.getBoundingClientRect();if(Number(getComputedStyle(e).opacity)>.12&&r.right>box.left&&r.left<box.right&&r.bottom>box.top&&r.top<box.bottom)visible++;}
    q.samples.push({scheduled,age,visible,count:layer.childElementCount,swing:bell.dataset.swing||null,bellVisibility:getComputedStyle(bell).visibility,...snapArrival()});
   }
  }
  requestAnimationFrame(tick);
 };
 requestAnimationFrame(tick);
 q.finish=()=>{q.done=true;clearInterval(heartbeat);arrivalObs.disconnect();particleObs.disconnect();bellObs.disconnect();longs?.disconnect();layer.removeEventListener('animationstart',onAnim);layer.removeEventListener('animationend',onAnim);document.removeEventListener('click',click,true);document.removeEventListener('visibilitychange',vis);const {finish,...result}=q;return result;};
};
async function traceBegin(p,tag){
 const session=await p.context().newCDPSession(p);let pending;
 try{
  pending=new Promise(resolve=>session.once('Tracing.tracingComplete',resolve));
  await session.send('Tracing.start',{categories:'blink.user_timing,devtools.timeline,disabled-by-default-devtools.timeline.frame,renderer.scheduler,cc,viz',options:'record-as-much-as-possible',transferMode:'ReturnAsStream'});
  return {session,pending,tag,error:null};
 }catch(e){return {session,tag,error:String(e)}}
}
async function traceEnd(t){
 if(t.error){await t.session.detach().catch(()=>{});return {error:t.error};}
 try{
  await t.session.send('Tracing.end');let deadline;const result=await Promise.race([t.pending,new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('CDP trace completion deadline')),15000);})]).finally(()=>clearTimeout(deadline));assert(result.stream);
  let bytes=0;const chunks=[];
  while(true){const v=await t.session.send('IO.read',{handle:result.stream,size:1048576});const b=Buffer.from(v.data,v.base64Encoded?'base64':'utf8');chunks.push(b);bytes+=b.length;if(v.eof)break;}
  await t.session.send('IO.close',{handle:result.stream});const raw=Buffer.concat(chunks);const compressed=gzipSync(raw);writeFileSync(resolve(out,t.tag+'-cdp-trace.json.gz'),compressed);return {bytes,sha:sha(raw),compressedBytes:compressed.length,compressedSha:sha(compressed),dataLossOccurred:result.dataLossOccurred??null};
 }catch(e){return {error:String(e)}}
 finally{await t.session.detach().catch(()=>{})}
}
async function action(x,tag,kind,mode,withTrace=true){
 const p=x.p,rec={tag,kind,mode};let trace=null,timer=null,wall=[];
 try{
  const target=p.locator(kind==='flower'?'#offer-flowers':'#temple-bell');await target.scrollIntoViewIfNeeded();
  await p.evaluate(instrument,{kind,nominal});
  if(withTrace){trace=x.mountTrace||await traceBegin(p,tag);x.mountTrace=null;}
  rec.before=await arrive(p,mode);
  const start=performance.now();timer=setInterval(()=>wall.push(performance.now()-start),50);
  await target.click();
  try{await p.waitForFunction(()=>window.__ritualCausal?.done,{},{timeout:20000})}catch(e){rec.interruption=String(e);}
  rec.result=await p.evaluate(()=>window.__ritualCausal.finish());
  rec.final=await p.evaluate(state);
  rec.audioDisabled=await p.evaluate(()=>{try{return document.getElementById('sound').getAttribute('aria-pressed')==='false'&&localStorage.getItem('dhc-ritual-audio')==='muted'&&sound===false&&bellContext===undefined&&activeBellAudio===null&&typeof ringChime==='function'&&typeof ringOriginalBell==='function';}catch{return false;}});
 }catch(e){rec.interruption=String(e);try{rec.result=await p.evaluate(()=>window.__ritualCausal?.finish?.())}catch{}}
 finally{
  clearInterval(timer);rec.hostHeartbeat=wall;if(trace)rec.cdp=await traceEnd(trace);
  rec.blocked=x.blocked;rec.errors=x.errors;
  const z=rec.result||{},want=mode!=='settled',actual=z.clickState;
  rec.armValid=!!actual&&actual.arrival===want&&actual.entry===want&&actual.room==='darshan'&&!actual.hidden&&rec.audioDisabled===true&&!!z.done&&Number.isFinite(z.completion);
  if(kind==='flower')rec.batchMappingValid=z.mutations?.length>0&&z.mutations.every(v=>v.batchShape===true);
  if(kind==='bell'){const first=z.bellChanges?.find(v=>v.swing!==null),visible=z.bellChanges?.find(v=>v.visible==='visible');rec.bellTiming={firstSwing:first?.at??null,firstVisible:visible?.at??null,stop:z.completion??null,swingToStop:first&&z.completion!==null?z.completion-first.at:null};}
  arms.push(rec);writeFileSync(resolve(out,tag+'.json'),JSON.stringify(rec,null,2));
  console.log('CAUSAL_ARM',JSON.stringify({tag,armValid:rec.armValid,interruption:rec.interruption||null,clickState:actual,completion:z.completion,frameMax:Math.max(0,...(z.frames||[]).map(f=>f.dt||0)),heartbeat:z.heartbeat,hostHeartbeat:wall,firstWave:z.mutations?.[0],firstAnimation:z.animation?.[0],firstBell:z.bellChanges?.[0],samples:z.samples,cdp:rec.cdp}));
 }
 return rec;
}
try{
 // One exact fixed set. Flow isolation uses a fresh Chromium process per arm,
 // preserving the actual prior low-overhead baseline. No page/runtime mutation.
 for(const mode of ['initial','settled','replay']){
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  let x;try{x=await pageFor(0,1440,900,{traceTag:'flower-'+mode});await action(x,'flower-'+mode,'flower',mode);}
  catch(e){arms.push({tag:'flower-'+mode,error:String(e)})}finally{if(x)await x.ctx.close();await browser.close();browser=null;}
 }
 for(const mode of ['initial','settled']){
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  let x;try{x=await pageFor(0,1440,900,{traceTag:'bell-cold-'+mode});const cold=await action(x,'bell-cold-'+mode,'bell',mode);if(cold.result?.completion!==null&&cold.result?.completion!==undefined&&await x.p.locator('#original-bell').getAttribute('data-swing')===null)await action(x,'bell-warm-after-'+mode,'bell','settled');else arms.push({tag:'bell-warm-after-'+mode,armValid:false,error:'Cold native bell did not reach actual stop; warm overlap not permitted.'});}
  catch(e){arms.push({tag:'bell-'+mode,error:String(e)})}finally{if(x)await x.ctx.close();await browser.close();browser=null;}
 }
 writeFileSync(resolve(out,'causal-receipt.json'),JSON.stringify(arms,null,2));
 assert(arms.length===7&&arms.every(a=>a.armValid&&a.cdp&&!a.cdp.error&&!a.cdp.dataLossOccurred&&!a.interruption&&!a.errors.length&&!a.blocked.length&&(a.kind!=='flower'||a.batchMappingValid===true)&&(a.kind!=='bell'||Number.isFinite(a.bellTiming?.firstSwing)&&Number.isFinite(a.bellTiming?.firstVisible)&&Number.isFinite(a.bellTiming?.stop))),'Fixed causal observation incomplete; preserve every actual trace; do not infer a pass.');
}finally{if(browser)await browser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
