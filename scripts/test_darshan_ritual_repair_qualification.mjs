/* Exact generated baseline/candidate only. Muted, no network/media, isolated timing and pixel lanes. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const [baselineDir,candidateDir]=process.argv.slice(2);
assert(baselineDir&&candidateDir);
const out=resolve('work/darshan-ritual-qualification');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|webm|vtt|m4a)(?:$|\?)/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[resolve(baselineDir),resolve(candidateDir)];
const pins=['9a2192f03e09f5988b2a7ff767785356d7ddf1b4','fb3e74c3aa0db9c2db35e4889705eb208e513a51'];
for(let i=0;i<2;i++){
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
const launchBrowser=()=>chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let browser;
const locales=['en','hi','mr','gu','bn','pa','te','kn','ml','ta'];
const report={timings:[],flowers:[],native:[],locales:[],fallback:[]};
const geometry=()=>{const a=document.getElementById('shrine-plate'),s=document.getElementById('diya-status'),q=document.querySelector('.petal-layer'),r=e=>{const x=e.getBoundingClientRect();return [x.x,x.y,x.width,x.height]};return{shrine:r(a),status:r(s),copy:r(document.querySelector('#darshan .temple-copy')),row:[...document.querySelectorAll('#darshan .temple-copy > .shared-view')].map(r),petal:r(q),natural:[a.naturalWidth,a.naturalHeight],src:a.getAttribute('src'),fit:getComputedStyle(a).objectFit,position:getComputedStyle(a).objectPosition,scroll:scrollY,doc:document.documentElement.scrollHeight,docWidth:document.documentElement.scrollWidth,innerWidth,statusScrollWidth:s.scrollWidth,statusClientWidth:s.clientWidth,role:s.getAttribute('role'),message:s.textContent,petals:q.querySelectorAll('.petal').length}};
const eqRect=(a,b,what)=>{assert.equal(a.length,b.length,what);for(let i=0;i<a.length;i++)assert(Math.abs(a[i]-b[i])<=1/64,what+' '+JSON.stringify([a,b]))};
const idleCount=()=>typeof cleanPlates==='undefined'?0:cleanPlates.filter(Boolean).length;
async function pageFor(index,width,height,{lang='en',size='normal',still=false,noIdle=false,noJS=false,home=false}={}){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900,locale:lang==='en'?'en-IN':lang+'-IN',reducedMotion:still?'reduce':'no-preference',timezoneId:'Asia/Kolkata',serviceWorkers:'block',javaScriptEnabled:!noJS});
 const blocked=[],errors=[];
 await ctx.route('**/*',r=>{const req=r.request(),url=req.url();if(!url.startsWith(bases[index])||req.resourceType()==='media'||media.test(url)||req.method()!=='GET'){blocked.push({type:req.resourceType(),external:!url.startsWith(bases[index])});return r.abort()}return r.continue()});
 await ctx.addInitScript(({lang,size,noIdle})=>{
  localStorage.setItem('abp-language',lang);
  localStorage.setItem('dhc-ritual-audio','muted');
  if(size!=='normal')localStorage.setItem('abp-a11y',JSON.stringify({text:size==='large'?1:2}));
  if(noIdle){window.requestIdleCallback=undefined;window.cancelIdleCallback=undefined;}
 },{lang,size,noIdle});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(bases[index]+(home?'':'#darshan'),{waitUntil:'domcontentloaded'});
 if(!noJS){
  await p.waitForFunction(()=>document.documentElement.dataset.roomActive!==undefined);
  if(!home){await p.locator('#shrine-plate').evaluate(e=>e.decode());await p.evaluate(()=>document.fonts.ready);assert.equal(await p.locator('#sound').getAttribute('aria-pressed'),'false');assert.equal(await p.locator('html').getAttribute('data-comfort'),size==='normal'?null:size);}
 }
 return {ctx,p,blocked,errors,close:async()=>{assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);await ctx.close()}};
}
const startTiming=()=>{const q={events:[],frames:[],longs:[],last:0,done:false};window.__ritualTiming=q;const fn=e=>{if(e.target.id==='temple-bell')q.events.push({type:e.type,t:performance.now()})};q.fn=fn;document.addEventListener('click',fn,true);try{q.obs=new PerformanceObserver(list=>{for(const e of list.getEntries())q.longs.push({t:e.startTime,duration:e.duration})});q.obs.observe({type:'longtask',buffered:false})}catch{};const tick=t=>{if(q.done)return;if(q.last)q.frames.push({t,dt:t-q.last});q.last=t;requestAnimationFrame(tick)};requestAnimationFrame(tick)};
const stopTiming=()=>{const q=window.__ritualTiming;q.done=true;q.obs?.disconnect();document.removeEventListener('click',q.fn,true);const event=q.events[0];const f=q.frames.filter(x=>event&&x.t>=event.t);return{click:event?.t,frames:f.length,maxFrameMs:Math.max(0,...f.map(x=>x.dt)),over50ms:f.filter(x=>x.dt>50).length,longs:q.longs,clickLongs:q.longs.filter(x=>event&&x.t<=event.t+100&&x.t+x.duration>=event.t)}};
async function timing(index,width,height,mode){
 const x=await pageFor(index,width,height,{noIdle:mode==='immediate'}),p=x.p;
 try{
  if(index===1&&mode==='warm')await p.waitForFunction(()=>typeof cleanPlates!=='undefined'&&cleanPlates.filter(Boolean).length===4,{},{timeout:15000});
  if(index===0&&mode==='warm'){await p.locator('#temple-bell').click();await p.waitForTimeout(8300);}
  const before=await p.evaluate(idleCount);
  assert.equal(before,mode==='warm'?4:0);
  await p.locator('#temple-bell').scrollIntoViewIfNeeded();await p.waitForTimeout(150);
  await p.evaluate(startTiming);await p.locator('#temple-bell').click();await p.waitForTimeout(8300);
  const data=await p.evaluate(stopTiming);assert(data.frames>0&&Number.isFinite(data.click));
  assert.equal(await p.evaluate(idleCount),4);
  assert.equal(await p.locator('#original-bell').evaluate(e=>getComputedStyle(e).visibility),'hidden');
  report.timings.push({index,width,height,mode,before,after:4,...data});
  if(index===1&&mode==='warm')assert.equal(data.clickLongs.filter(x=>x.duration>50).length,0,'Warm click has >50ms overlapping long task');
 }finally{await x.close()}
}
const observeLowOverhead=()=>{
 const measure=()=>{const a=document.getElementById('shrine-plate'),s=document.getElementById('diya-status'),q=document.querySelector('.petal-layer'),r=e=>{const x=e.getBoundingClientRect();return [x.x,x.y,x.width,x.height]};return{shrine:r(a),status:r(s),copy:r(document.querySelector('#darshan .temple-copy')),row:[...document.querySelectorAll('#darshan .temple-copy > .shared-view')].map(r),petal:r(q),natural:[a.naturalWidth,a.naturalHeight],src:a.getAttribute('src'),fit:getComputedStyle(a).objectFit,position:getComputedStyle(a).objectPosition,scroll:scrollY,doc:document.documentElement.scrollHeight,docWidth:document.documentElement.scrollWidth,innerWidth,statusScrollWidth:s.scrollWidth,statusClientWidth:s.clientWidth,role:s.getAttribute('role'),message:s.textContent,petals:q.querySelectorAll('.petal').length}};
 const layer=document.querySelector('.petal-layer'),status=document.getElementById('diya-status');
 const q={clicked:null,firstParticle:null,firstAnimationStart:null,completed:null,active:null,middle:null,after:null,phaseAttempts:[],animationStarts:0,animationEnds:0,mutations:[],frames:[],lastFrame:null,visibility:[],rooms:[],longs:[],done:false};
 window.__flowerDesktopLow=q;
 const snapshot=()=>{const g=measure(),box=layer.getBoundingClientRect();let visible=0;
  for(const e of layer.children){if(!e.classList.contains('petal'))continue;const r=e.getBoundingClientRect();if(Number(getComputedStyle(e).opacity)>.12&&r.right>box.left&&r.left<box.right&&r.bottom>box.top&&r.top<box.bottom)visible++}
  return {...g,elapsed:performance.now()-q.clicked,visible,hidden:document.hidden,room:document.documentElement.dataset.roomActive};
 };
 let nextActive=150,nextMiddle=2500;
 const click=e=>{if(e.target.id==='offer-flowers'&&q.clicked===null)q.clicked=performance.now()};document.addEventListener('click',click,true);
 const visibility=()=>q.visibility.push({at:performance.now(),hidden:document.hidden});document.addEventListener('visibilitychange',visibility);
 const room=()=>q.rooms.push({at:performance.now(),room:document.documentElement.dataset.roomActive});window.addEventListener('hashchange',room);
 const animation=e=>{if(!e.target.classList?.contains('petal'))return;if(e.type==='animationstart'){q.animationStarts++;if(q.firstAnimationStart===null&&q.clicked!==null)q.firstAnimationStart=performance.now()-q.clicked}else q.animationEnds++};
 layer.addEventListener('animationstart',animation);layer.addEventListener('animationend',animation);
 const obs=new MutationObserver(records=>{
  if(q.clicked===null)return;const at=performance.now()-q.clicked,count=layer.childElementCount;
  if(count>0&&q.firstParticle===null)q.firstParticle=at;
  const added=records.filter(r=>r.target===layer).reduce((n,r)=>n+[...r.addedNodes].filter(e=>e.classList?.contains('petal')).length,0);
  q.mutations.push({at,records:records.length,count,added,status:status.textContent});
  if(q.completed===null&&/complete/i.test(status.textContent)&&count===0){q.completed=at;q.after=snapshot();q.done=true;}
 });
 obs.observe(layer,{childList:true});obs.observe(status,{childList:true,characterData:true,subtree:true});
 try{q.longObserver=new PerformanceObserver(list=>{for(const e of list.getEntries())q.longs.push({at:e.startTime,duration:e.duration})});q.longObserver.observe({type:'longtask',buffered:false});}catch{}
 const tick=now=>{
  if(q.done)return;
  if(q.clicked!==null){
   const elapsed=now-q.clicked,count=layer.childElementCount;
   q.frames.push({elapsed,dt:q.lastFrame===null?null:now-q.lastFrame,count});q.lastFrame=now;
   // Only sample rendered geometry at the original actual-time phase windows,
   // and only until a positive visible sample exists. Never sample each frame.
   const phase=!q.active&&elapsed>=nextActive&&elapsed<=1000?'active':!q.middle&&elapsed>=nextMiddle&&elapsed<=8000?'middle':null;
   if(phase){
    const sample=snapshot();q.phaseAttempts.push({phase,...sample});
    if(sample.petals>0&&sample.visible>0)q[phase]=sample;
    else if(phase==='active')nextActive=elapsed+250;else nextMiddle=elapsed+750;
   }
  }
  requestAnimationFrame(tick);
 };
 q.stop=()=>{q.done=true;obs.disconnect();q.longObserver?.disconnect();document.removeEventListener('click',click,true);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('hashchange',room);layer.removeEventListener('animationstart',animation);layer.removeEventListener('animationend',animation);return{clicked:q.clicked,firstParticle:q.firstParticle,firstAnimationStart:q.firstAnimationStart,completed:q.completed,active:q.active,middle:q.middle,after:q.after||(q.clicked===null?null:snapshot()),phaseAttempts:q.phaseAttempts,animationStarts:q.animationStarts,animationEnds:q.animationEnds,mutations:q.mutations,frames:q.frames,visibility:q.visibility,rooms:q.rooms,longs:q.longs};};
 requestAnimationFrame(tick);
};
async function desktop(index){
 const x=await pageFor(index,1440,900),p=x.p;
 try{
  const target=p.locator('#offer-flowers');await target.scrollIntoViewIfNeeded();await p.waitForTimeout(250);
  const before=await p.evaluate(geometry);assert.equal(before.role,'status');
  // Fresh isolated browser; no preceding ritual click or canvas readback.
  await p.evaluate(observeLowOverhead);
  let interruption=null;try{await target.click();await p.waitForFunction(()=>window.__flowerDesktopLow?.done,{},{timeout:20000});}catch(error){interruption=String(error);}
  const trace=await p.evaluate(()=>window.__flowerDesktopLow.stop());
  const {active,middle,after}=trace;const row={index,viewport:[1440,900],before,interruption,trace};
  report.flowers.push(row);writeFileSync(resolve(out,'desktop-'+index+'.json'),JSON.stringify(row,null,2));
  console.log('DESKTOP_FLOWER_EVIDENCE',JSON.stringify({index,interruption,clicked:trace.clicked,firstParticle:trace.firstParticle,firstAnimationStart:trace.firstAnimationStart,completed:trace.completed,active:active&&{elapsed:active.elapsed,petals:active.petals,visible:active.visible},middle:middle&&{elapsed:middle.elapsed,petals:middle.petals,visible:middle.visible},after:after&&{petals:after.petals,message:after.message},initialFrames:trace.frames.slice(0,8),frameMax:Math.max(0,...trace.frames.map(f=>f.dt||0)),longs:trace.longs,visibility:trace.visibility,rooms:trace.rooms,animationStarts:trace.animationStarts,animationEnds:trace.animationEnds}));
  assert.equal(interruption,null);
  assert(trace.clicked!==null&&trace.completed!==null&&trace.completed>=14900&&trace.completed<=16700);
  assert(trace.visibility.every(x=>!x.hidden)&&trace.rooms.every(x=>x.room==='darshan'));
  assert(active&&middle&&after.petals===0,'Actual visible active150–1000ms and middle2500–8000ms required; no timing waiver');
  const created=trace.mutations.reduce((n,m)=>n+m.added,0),max=Math.max(0,...trace.mutations.map(m=>m.count),...trace.frames.map(m=>m.count));
  assert(created>0&&created<=375&&max<=75,'Exact scheduled-age desktop particle bound');
  console.log('DESKTOP_PARTICLE_BOUND',JSON.stringify({created,max,normal:375,cap:75}));
  const abs=(r,v)=>[r[0],r[1]+v.scroll,r[2],r[3]];
  for(const v of [active,middle,after]){
   assert.equal(v.src,before.src);assert.deepEqual(v.natural,before.natural);assert.equal(v.fit,before.fit);assert.equal(v.position,before.position);assert.equal(v.role,'status');eqRect(abs(v.shrine,v),abs(before.shrine,before),'Flower shrine document geometry');eqRect(abs(v.petal,v),abs(before.petal,before),'Flower clipping layer');
   if(index===1){assert(v.docWidth<=v.innerWidth+1);assert(v.statusScrollWidth<=v.statusClientWidth+1);eqRect(abs(v.status,v),abs(before.status,before),'Status geometry');eqRect(abs(v.copy,v),abs(before.copy,before),'Copy geometry');assert.equal(v.doc,before.doc);assert.equal(v.row.length,1);eqRect(abs(v.row[0],v),abs(before.row[0],before),'Prayer row');}
  }
  assert.match(active.message,/15/);assert.match(after.message,/complete/i);
 }finally{await x.close()}
}
const observeFlower=()=>{
 const measure=()=>{const a=document.getElementById('shrine-plate'),s=document.getElementById('diya-status'),q=document.querySelector('.petal-layer'),r=e=>{const x=e.getBoundingClientRect();return [x.x,x.y,x.width,x.height]};return{shrine:r(a),status:r(s),copy:r(document.querySelector('#darshan .temple-copy')),row:[...document.querySelectorAll('#darshan .temple-copy > .shared-view')].map(r),petal:r(q),natural:[a.naturalWidth,a.naturalHeight],src:a.getAttribute('src'),fit:getComputedStyle(a).objectFit,position:getComputedStyle(a).objectPosition,scroll:scrollY,doc:document.documentElement.scrollHeight,docWidth:document.documentElement.scrollWidth,innerWidth,statusScrollWidth:s.scrollWidth,statusClientWidth:s.clientWidth,role:s.getAttribute('role'),message:s.textContent,petals:q.querySelectorAll('.petal').length}};
 const layer=document.querySelector('.petal-layer'),status=document.getElementById('diya-status');
 const q={clicked:null,completed:null,samples:[],mutations:[],visibility:[],rooms:[],longs:[],frames:[],lastFrame:0,lastSample:0,done:false};
 window.__flowerQualification=q;
 const snap=()=>{const g=measure(),box=layer.getBoundingClientRect();let visible=0;
  for(const e of layer.querySelectorAll('.petal')){const r=e.getBoundingClientRect();if(Number(getComputedStyle(e).opacity)>.12&&r.right>box.left&&r.left<box.right&&r.bottom>box.top&&r.top<box.bottom)visible++}
  return {...g,elapsed:q.clicked===null?null:performance.now()-q.clicked,visible,hidden:document.hidden,room:document.documentElement.dataset.roomActive};
 };
 const click=e=>{if(e.target.id==='offer-flowers'&&q.clicked===null)q.clicked=performance.now()};document.addEventListener('click',click,true);
 const visibility=()=>q.visibility.push({at:performance.now(),hidden:document.hidden});document.addEventListener('visibilitychange',visibility);
 const room=()=>q.rooms.push({at:performance.now(),room:document.documentElement.dataset.roomActive});window.addEventListener('hashchange',room);
 const obs=new MutationObserver(records=>{
  if(q.clicked===null)return;
  const at=performance.now()-q.clicked;
  const added=records.filter(r=>r.target===layer).reduce((n,r)=>n+[...r.addedNodes].filter(e=>e.classList?.contains('petal')).length,0);
  q.mutations.push({at,records:records.length,petals:layer.querySelectorAll('.petal').length,added,status:status.textContent});
  if(q.completed===null&&/complete/i.test(status.textContent)&&layer.querySelectorAll('.petal').length===0){q.completed=at;q.after=snap();q.done=true;}
 });
 obs.observe(layer,{childList:true});obs.observe(status,{childList:true,characterData:true,subtree:true});
 try{q.longObserver=new PerformanceObserver(list=>{for(const e of list.getEntries())q.longs.push({at:e.startTime,duration:e.duration})});q.longObserver.observe({type:'longtask',buffered:false});}catch{}
 const tick=now=>{
  if(q.done)return;
  if(q.clicked!==null){if(q.lastFrame)q.frames.push(now-q.lastFrame);q.lastFrame=now;if(now-q.lastSample>=100){q.lastSample=now;q.samples.push(snap())}}
  requestAnimationFrame(tick);
 };
 q.stop=()=>{q.done=true;obs.disconnect();q.longObserver?.disconnect();document.removeEventListener('click',click,true);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('hashchange',room);return{clicked:q.clicked,completed:q.completed,after:q.after||snap(),samples:q.samples,mutations:q.mutations,visibility:q.visibility,rooms:q.rooms,longs:q.longs,frames:q.frames};};
 requestAnimationFrame(tick);
};
async function flower(index,width,height,lang='en',size='normal',syntheticTextScale=1){
 const x=await pageFor(index,width,height,{lang,size}),p=x.p;
 try{
  if(syntheticTextScale!==1){const proof=await p.evaluate(scale=>{const e=document.documentElement,before=parseFloat(getComputedStyle(e).fontSize);e.style.fontSize=before*scale+'px';return{before,after:parseFloat(getComputedStyle(e).fontSize)}},syntheticTextScale);assert.equal(proof.after,proof.before*syntheticTextScale);await p.waitForTimeout(200);}
  const target=p.locator('#offer-flowers');await target.scrollIntoViewIfNeeded();await p.waitForTimeout(250);
  const before=await p.evaluate(geometry),absRect=(r,v)=>[r[0],r[1]+v.scroll,r[2],r[3]];assert.equal(before.role,'status');
  await p.evaluate(observeFlower);
  let interruption=null;
  try{await target.click();await p.waitForFunction(()=>window.__flowerQualification?.done,{},{timeout:20000});}catch(error){interruption=String(error);}
  const trace=await p.evaluate(()=>window.__flowerQualification.stop());
  const active=trace.samples.find(x=>x.elapsed>=150&&x.elapsed<=1000&&x.petals>0&&x.visible>0),middle=trace.samples.find(x=>x.elapsed>=2500&&x.elapsed<=8000&&x.petals>0&&x.visible>0),after=trace.after;
  const evidence={index,width,height,lang,size,syntheticTextScale,interruption,before,active:active||null,middle:middle||null,after,trace};
  report.flowerTraces??=[];report.flowerTraces.push(evidence);
  writeFileSync(resolve(out,'flower-trace-'+index+'-'+width+'-'+lang+'-'+size+'-'+syntheticTextScale+'.json'),JSON.stringify(evidence,null,2));
  console.log('FLOWER_EVIDENCE',JSON.stringify({index,width,height,lang,size,syntheticTextScale,interruption,clicked:trace.clicked,completed:trace.completed,active:active&&{elapsed:active.elapsed,petals:active.petals,visible:active.visible},middle:middle&&{elapsed:middle.elapsed,petals:middle.petals,visible:middle.visible},after:{petals:after.petals,message:after.message},frameMax:Math.max(0,...trace.frames),visibility:trace.visibility,rooms:trace.rooms}));
  assert.equal(interruption,null,'Flower action/measurement interrupted; exact trace retained');
  assert(trace.clicked!==null&&trace.completed!==null&&trace.completed>=14900&&trace.completed<=16700,'Existing real 15-second offering duration contract');
  assert(trace.visibility.every(x=>!x.hidden)&&trace.rooms.every(x=>x.room==='darshan'),'Offering interrupted by visibility or room transition');
  assert(active&&middle&&after.petals===0,'Actual painted positive active and middle samples required; zero after completion');
  if(index===1){const total=width<=680?18:25,created=trace.mutations.reduce((n,m)=>n+m.added,0),max=Math.max(0,...trace.mutations.map(m=>m.petals),...trace.samples.map(m=>m.petals));assert(created>0&&created<=15*total&&max<=3*total,'Exact scheduled-age particle bound');console.log('FLOWER_PARTICLE_BOUND',JSON.stringify({width,size,created,max,normal:15*total,cap:3*total}));}
  await p.screenshot({path:resolve(out,index+'-'+width+'-'+lang+'-'+size+'-flower-complete.png')});
  for(const v of [active,middle,after]){assert.equal(v.src,before.src);assert.deepEqual(v.natural,before.natural);assert.equal(v.fit,before.fit);assert.equal(v.position,before.position);assert.equal(v.role,'status');eqRect(absRect(v.shrine,v),absRect(before.shrine,before),'Flower shrine document geometry');eqRect(absRect(v.petal,v),absRect(before.petal,before),'Flower clipping layer');}
  assert.match(active.message,/15/);assert.match(after.message,/complete/i);
  if(index===1)for(const v of [active,middle,after]){assert(v.docWidth<=v.innerWidth+1,'No unintended horizontal overflow');assert(v.statusScrollWidth<=v.statusClientWidth+1,'Status no horizontal clipping');eqRect(absRect(v.status,v),absRect(before.status,before),'Status height/position');eqRect(absRect(v.copy,v),absRect(before.copy,before),'Copy geometry');assert.equal(v.doc,before.doc,'No document height jump');assert.equal(v.row.length,1);eqRect(absRect(v.row[0],v),absRect(before.row[0],before),'Prayer/choice row');}
  report.flowers.push({index,width,height,lang,size,syntheticTextScale,scope:syntheticTextScale===1?'Native app text profile':'Synthetic root text enlargement, not browser zoom',before,active,middle,after});
 }finally{await x.close()}
}
async function native(index,width,height){
 const x=await pageFor(index,width,height),p=x.p;
 try{
  const receipt=await p.evaluate(async()=>{
   const digest=async canvas=>{const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;const d=await crypto.subtle.digest('SHA-256',pixels);return [...new Uint8Array(d)].map(n=>n.toString(16).padStart(2,'0')).join('')};
   const patches=[];for(const patch of prepareCleanPlates())patches.push({x:patch.x,y:patch.y,w:patch.canvas.width,h:patch.canvas.height,sha256:await digest(patch.canvas)});
   const frames=[];for(const t of [.03,.12,.3,.9,2.5,6,7.95]){
    const clock={context:{state:'running',currentTime:t},start:0};ringOriginalBell(clock);
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const c=document.getElementById('original-bell'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let solid=0,partial=0,none=0;for(let i=3;i<d.length;i+=4){if(d[i]===255)solid++;else if(d[i]===0)none++;else partial++;}
    frames.push({t,sha256:await digest(c),solid,partial,none,swing:c.dataset.swing,visibility:getComputedStyle(c).visibility});
   }
   stopOriginalBell();const c=document.getElementById('original-bell');return{patches,frames,rest:{visibility:getComputedStyle(c).visibility,swing:c.dataset.swing||null},shrine:[plate.naturalWidth,plate.naturalHeight,plate.getAttribute('src')]};
  });
  assert.equal(receipt.patches.length,4);assert.equal(receipt.frames.length,7);assert.equal(receipt.rest.visibility,'hidden');assert.equal(receipt.rest.swing,null);
  report.native.push({index,width,height,...receipt});
  for(const t of [.3,2.5]){await p.evaluate(t=>{ringOriginalBell({context:{state:'running',currentTime:t},start:0})},t);await p.waitForTimeout(200);await p.screenshot({path:resolve(out,index+'-'+width+'-bell-'+t+'.png')});await p.evaluate(()=>stopOriginalBell());}
 }finally{await x.close()}
}
try{
 // Candidate first, fresh isolated renderer before any bell or other ritual.
 browser=await launchBrowser();try{await desktop(1);}finally{await browser.close();browser=null;}
 browser=await launchBrowser();
 // The signed baseline's desktop flower starvation is independently documented;
 // retain its native/actual bell comparisons, do not run that failed offering again.
 for(const [w,h] of [[360,800],[390,844],[1440,900]])for(let i=0;i<2;i++){await timing(i,w,h,'immediate');await timing(i,w,h,'warm');if(w!==1440)await flower(i,w,h);await native(i,w,h);}
 for(const [w,h] of [[360,800],[390,844],[844,390]])await flower(1,w,h,'ml','large');
 for(const [w,h] of [[320,800],[390,844]])await flower(1,w,h,'ml','largest');
 await flower(1,390,844,'ml','normal',2);
 for(let i=0;i<report.native.length;i+=2){const [a,b]=report.native.slice(i,i+2);assert.deepEqual(a.patches,b.patches,'Exact native pixel construction');assert.deepEqual(a.frames,b.frames,'Exact fixed-angle frame alpha, including near neutral');assert.deepEqual(a.rest,b.rest);assert.deepEqual(a.shrine,b.shrine);}
 for(const locale of locales){
  const x=await pageFor(1,390,844,{lang:locale,still:true}),p=x.p;
  try{await p.locator('#offer-flowers').click();assert.equal(await p.locator('#diya-status').getAttribute('role'),'status');assert.equal(await p.locator('#diya-status').innerText(),'Flower offering made. Motion is off.');assert.equal(await p.evaluate(idleCount),0);await p.locator('#temple-bell').click();assert.equal(await p.locator('#original-bell').evaluate(e=>getComputedStyle(e).visibility),'hidden');assert.equal(await p.evaluate(()=>localStorage.getItem('abp-language')),locale);report.locales.push({locale,homeLang:await p.locator('html').getAttribute('lang'),statusFallback:'English, preserved existing reader-language preference',stillNoPatch:true});}finally{await x.close()}
 }
 const c=await pageFor(1,390,844,{home:true});try{assert.equal(await c.p.evaluate(idleCount),0);await c.p.locator('.tabs a[data-room-link="darshan"]').click();await c.p.waitForFunction(()=>document.documentElement.dataset.roomActive==='darshan');await c.p.locator('.tabs a[data-room-link="library"]').click();await c.p.waitForFunction(()=>document.documentElement.dataset.roomActive==='library');const n=await c.p.evaluate(idleCount);await c.p.waitForTimeout(1000);assert.equal(await c.p.evaluate(idleCount),n,'No idle patches while outside Darshan');report.fallback.push({roomCancellation:true,patchesCompletedBeforeExit:n});}finally{await c.close()}
 const j=await pageFor(1,390,844,{noJS:true});try{const a=j.p.locator('#darshan-artwork');assert.equal(await a.getAttribute('href'),'./tools/art-gallery/');assert.equal(await a.textContent(),'Other deity artworks');report.fallback.push({noJSHref:true})}finally{await j.close()}
 console.log('RITUAL QUALIFICATION complete',JSON.stringify({timings:report.timings.length,flowers:report.flowers.length,native:report.native.length,locales:report.locales.length,fallback:report.fallback}));
}finally{writeFileSync(resolve(out,'aggregate.json'),JSON.stringify(report,null,2));if(browser)await browser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
