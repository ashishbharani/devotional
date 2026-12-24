/* Actual built guided-learning page only. Guest/synthetic local state, no external submissions. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'0'},stdio:['ignore','pipe','inherit']});
const base=await new Promise((resolve,reject)=>{server.stdout.once('data',d=>resolve(String(d).match(/http:\/\/\S+/)?.[0]));server.once('error',reject)});
const browser=await chromium.launch(process.env.HDC_CHROME?{executablePath:process.env.HDC_CHROME}:{});
const route=base+'tools/learning-paths/';
const key='hdc-learning-paths-v1-ramayana-welcome-friendship-service';
const other='hdc-journey-state-v1';
const synthetic='{"journal":"isolated synthetic witness","sessions":[]}';
const scope='[data-learning-path]';
const save='[data-learning-save]';
const select=id=>'[data-learning-mark="'+id+'"]';
const checked=async p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const noSave=async p=>assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
const readOther=async p=>assert.equal(await p.evaluate(k=>localStorage.getItem(k),other),synthetic);
async function ready(p) {
 let response=await p.goto(route,{waitUntil:'load'});assert.equal(response.status(),200);
 await p.locator(scope+'[data-learning-ready="true"]').waitFor({state:'visible'});
 await p.locator('[data-learning-controls]').waitFor({state:'visible'});
 assert.equal(await p.locator('[data-learning-lesson]').count(),3);
 assert.equal(await p.locator('meta[name="robots"]').getAttribute('content'),'noindex,nofollow');
 await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
}
async function saveOne(p,id) {
 await p.locator(select(id)).check();
 assert.equal(await p.locator(save).isDisabled(),true,'selection alone must not authorize persistence');
 await p.locator('[data-learning-consent]').check();
 await p.locator(save).click();
 assert.equal(await p.locator(save).isDisabled(),true,'new write requires fresh consent');
}
try {
 for (const [width,mode,text,forced] of [[320,'light',3,false],[390,'dark',0,false],[390,'light',0,false],[1440,'dark',3,false],[1440,'light',0,false],[390,'dark',3,true]]) {
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<768,isMobile:width<768,serviceWorkers:'block',reducedMotion:'reduce',forcedColors:forced?'active':'none',colorScheme:mode});
  await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await context.addInitScript(({mode,text,other,synthetic})=>{
   localStorage.setItem('dhc-blend-display',mode);
   localStorage.setItem('abp-a11y',JSON.stringify({text,contrast:false}));
   if(localStorage.getItem(other)===null)localStorage.setItem(other,synthetic);
  },{mode,text,other,synthetic});
  const p=await context.newPage(),errors=[],writes=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push({url:r.url(),method:r.method()})});
  await ready(p);await noSave(p);await readOther(p);
  if(text)assert(await p.locator('html').evaluate(e=>e.classList.contains('abp-text-'+3)),'actual enlarged text is active');
  const summaries=p.locator(scope+' details > summary');
  assert.equal(await summaries.count(),4);
  for(const summary of await summaries.all()){
   await summary.focus();await p.keyboard.press('Enter');
   assert(await summary.evaluate(e=>e.parentElement.open),'native keyboard disclosure');
  }
  const geom=await p.locator(scope).evaluate(e=>{
   const root=document.documentElement;
   const visible=x=>{const r=x.getBoundingClientRect(),s=getComputedStyle(x);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!x.closest('[hidden]')};
   const controls=[...e.querySelectorAll('a.abp-btn,button,summary,label')].filter(visible);
   const boxes=controls.map(x=>({label:x.innerText.trim(),w:x.getBoundingClientRect().width,h:x.getBoundingClientRect().height,left:x.getBoundingClientRect().left,right:x.getBoundingClientRect().right}));
   // Solid computed text contrast, compositing ancestor background colours
   // (not claiming contrast from a background image or across all glyphs).
   const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');
   const rgba=s=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=s;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].map((v,i)=>i===3?v/255:v/255)};
   const over=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1);
   const luminosity=a=>a.slice(0,3).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
   const contrast=x=>{let chain=[],n=x;while(n){chain.push(n);n=n.parentElement}let bg=[1,1,1,1];for(n of chain.reverse())bg=over(rgba(getComputedStyle(n).backgroundColor),bg);let fg=over(rgba(getComputedStyle(x).color),bg),a=luminosity(fg),b=luminosity(bg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
   const text=[...e.querySelectorAll('p[lang="hi"],h3,summary')].filter(visible).map(x=>({label:x.innerText.trim().slice(0,30),contrast:contrast(x)}));
   return {rootOverflow:root.scrollWidth-innerWidth,scopeOverflow:e.scrollWidth-e.clientWidth,boxes,text}
  });
  assert(geom.rootOverflow<=1&&geom.scopeOverflow<=1,'no horizontal page or guide overflow '+JSON.stringify(geom));
  assert(geom.boxes.length>=20,'all expanded guide controls measured');
  for(const c of geom.boxes)assert(c.h>=44&&c.w>0&&c.left>=-1&&c.right<=width+1,'label/hit target clipped '+JSON.stringify(c));
  for(const t of geom.text)assert(t.contrast>=4.5,'guide text contrast '+JSON.stringify(t));
  await p.locator(select('welcome')).check();await noSave(p);await readOther(p);
  assert.equal(await p.locator(save).isDisabled(),true);
  await p.locator('[data-learning-consent]').check();await p.locator(save).click();
  assert.deepEqual(await checked(p),{schema:1,completed:['welcome']});await readOther(p);
  await p.reload({waitUntil:'load'});await p.locator(scope+'[data-learning-ready="true"]').waitFor();
  assert(await p.locator(select('welcome')).isChecked());
  assert.equal(new URL(await p.locator('[data-learning-next]').getAttribute('href'),p.url()).hash,'#lesson-friendship');
  await p.locator('[data-learning-erase]').evaluate(el=>el.closest('details').open=true);
  assert(await p.locator('[data-learning-erase]').isDisabled(),'erase requires written checkbox consent');
  await p.locator('[data-learning-erase-consent]').check();await p.locator('[data-learning-erase]').click();
  assert.deepEqual(await checked(p),{schema:1,completed:[]});await readOther(p);
  assert.equal(writes.length,0,'no progress or data submission requests');
  assert.deepEqual(errors,[]);
  console.log('PASS guide layout/keyboard/local consent/resume/erase',width,mode,text,forced,'controls',geom.boxes.length,'minimum contrast',Math.min(...geom.text.map(x=>x.contrast)).toFixed(2));
  await context.close();
 }
 // Real linked gateways and source handoff; user can return without relying on a script.
 {
  const context=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await context.newPage();
  for(const gateway of ['tools/','tools/first-visit/','tools/family-practice-cards/','journeys/']){
   assert.equal((await p.goto(base+gateway)).status(),200);
   const link=p.locator('main').getByRole('link',{name:'Guided learning paths',exact:true});
   assert.equal(await link.count(),1,gateway);
   await link.focus();await p.keyboard.press('Enter');await p.waitForURL(route);
   assert(await p.locator(scope).isVisible());await noSave(p);
  }
  const source=p.locator('#lesson-welcome details > summary');await source.click();
  const read=p.locator('#lesson-welcome').getByRole('link',{name:/Vālmīki Rāmāyaṇa/});
  await read.focus();await p.keyboard.press('Enter');
  await p.waitForURL(base+'reader/valmiki-ramayana/chapter-270/#valmiki-3-74');
  assert(await p.locator('article#valmiki-3-74[data-reader-source-sha256]').count());
  await p.goBack();await p.waitForURL(route);assert(await p.locator(scope).isVisible());
  await context.close();
  console.log('PASS four real gateways and exact same-document original Reader source anchor handoff');
 }
 // Static story links and native details work without requiring JavaScript.
 {
  const context=await browser.newContext({viewport:{width:320,height:850},javaScriptEnabled:false,serviceWorkers:'block'});
  await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await context.newPage();assert.equal((await p.goto(route)).status(),200);
  assert.equal(await p.locator('[data-learning-lesson]').count(),3);
  assert(await p.locator('[data-learning-controls]').isHidden());
  assert(await p.locator('[data-learning-mark-row]').first().isHidden());
  assert(await p.locator(scope).locator('noscript').isVisible());
  await p.locator('#lesson-welcome details > summary').click();
  assert(await p.locator('#lesson-welcome details').evaluate(el=>el.open));
  assert(await p.locator('#lesson-welcome details a').first().isVisible());
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await context.close();console.log('PASS noJS stories, optional original-source disclosure and no inert local-state controls');
 }
 // Actual worker-controlled visited-page offline behavior; no initial precache
 // of the guide route/controller, no claim that unvisited source texts are offline.
 {
  const context=await browser.newContext({viewport:{width:390,height:850},serviceWorkers:'allow',reducedMotion:'reduce'});
  try {
   const p=await context.newPage();
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base);await p.evaluate(()=>navigator.serviceWorker.ready);
   await p.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:30000});
   const paths=[route,base+'javascripts/hdc-learning-paths.js',base+'stylesheets/learning-paths.css'];
   for(const path of paths)assert.equal(await p.evaluate(u=>caches.match(u).then(Boolean),path),false,'guide must not initially precache');
   await ready(p);await noSave(p);await saveOne(p,'service');
   for(const path of paths)await p.waitForFunction(u=>caches.match(u).then(Boolean),path,{timeout:15000});
   await context.setOffline(true);await p.goto(route,{waitUntil:'load'});
   await p.locator(scope+'[data-learning-ready="true"]').waitFor({timeout:15000});
   assert(await p.locator(select('service')).isChecked());
   assert.equal(await p.locator('[data-learning-lesson]').count(),3);
   assert.deepEqual(await checked(p),{schema:1,completed:['service']});
   assert.deepEqual(errors,[]);
   console.log('PASS actual visited guide offline with scoped saved progress, CSS and controller, no initial precache');
  }finally{await context.close()}
 }
}finally{await browser.close();server.kill()}
