/* Exact generated baseline/candidate only. Muted, no network/media, isolated timing and pixel lanes. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {resolve,extname,sep} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const [baselineDir,candidateDir]=process.argv.slice(2);
assert(baselineDir);
const out=resolve('work/darshan-ritual-desktop-low-overhead');mkdirSync(out,{recursive:true});
const prefix='/devotional/',media=/\.(?:mp3|wav|mp4|ogg|webm|vtt|m4a)(?:$|\?)/i,types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.xml':'text/xml'};
const sha=b=>createHash('sha256').update(b).digest('hex');
const blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const roots=[baselineDir,candidateDir].filter(Boolean).map(p=>resolve(p));
const pins=['9a2192f03e09f5988b2a7ff767785356d7ddf1b4','c83993f4352fb04c32915f7dec239f58c86aa962'];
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
  q.mutations.push({at,records:records.length,count,status:status.textContent});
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
  const abs=(r,v)=>[r[0],r[1]+v.scroll,r[2],r[3]];
  for(const v of [active,middle,after]){
   assert.equal(v.src,before.src);assert.deepEqual(v.natural,before.natural);assert.equal(v.fit,before.fit);assert.equal(v.position,before.position);assert.equal(v.role,'status');eqRect(abs(v.shrine,v),abs(before.shrine,before),'Flower shrine document geometry');eqRect(abs(v.petal,v),abs(before.petal,before),'Flower clipping layer');
   if(index===1){assert(v.docWidth<=v.innerWidth+1);assert(v.statusScrollWidth<=v.statusClientWidth+1);eqRect(abs(v.status,v),abs(before.status,before),'Status geometry');eqRect(abs(v.copy,v),abs(before.copy,before),'Copy geometry');assert.equal(v.doc,before.doc);assert.equal(v.row.length,1);eqRect(abs(v.row[0],v),abs(before.row[0],before),'Prayer row');}
  }
  assert.match(active.message,/15/);assert.match(after.message,/complete/i);
 }finally{await x.close()}
}
try{
 for(let i=0;i<roots.length;i++){
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{await desktop(i)}finally{await browser.close();browser=null;}
 }
 console.log('DESKTOP_FLOWER_LOW_OVERHEAD PASS',report.flowers.length);
}finally{writeFileSync(resolve(out,'aggregate.json'),JSON.stringify(report,null,2));if(browser)await browser.close();await Promise.all(servers.map(s=>new Promise(r=>s.close(r))));}
