/* Compiled-artifact gate. Real existing date/location controls; approved Panchang art only. */
import './test_hero_season_layer.mjs';
import {createServer} from 'node:http';import {createReadStream,statSync,readFileSync} from 'node:fs';import {resolve,extname,sep} from 'node:path';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const root=resolve(process.env.HDC_SITE_DIR||'site'),prefix='/devotional/';
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(!u.pathname.startsWith(prefix))return res.writeHead(404).end();const p=decodeURIComponent(u.pathname.slice(prefix.length)),f=resolve(root,!p||p.endsWith('/')?p+'index.html':p);try{if(!f.startsWith(root+sep)||!statSync(f).isFile())throw Error()}catch{return res.writeHead(404).end()}res.writeHead(200,{'Content-Type':MIME[extname(f)]||'application/octet-stream'});createReadStream(f).pipe(res)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+prefix;
const b=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});let checked=0;
const paths=['javascripts/hdc-panchang-hero-loader.js','javascripts/hdc-panchang-hero-motion.js','stylesheets/hdc-panchang-hero-motion.css'];
const sprites=['assets/panchang/cloud-sourcegrade-640.webp','assets/panchang/cloud-sourcegrade-1024.webp'];
const own=u=>[...paths,...sprites].some(p=>u.endsWith('/'+p));
const note='#panchang .hdc-moon-phase-note',directNote='.sc-room-gateway.sc-room-calendar .hdc-moon-phase-note';
async function context(path,opt={}){
 const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block',...opt});const requests=[],errors=[];
 p.on('request',r=>requests.push(r.url()));p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 return {p,requests,errors,async go(){await p.goto(base+path,{waitUntil:'domcontentloaded'})},async done(){assert.deepEqual(errors,[]);await p.close();checked++}};
}
async function clock(p,time){await p.addInitScript(time=>{const A=Date;window.testClock=A.parse(time);window.Date=class extends A{constructor(...a){super(...(a.length?a:[window.testClock]))}static now(){return window.testClock}};Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8})},time)}
try{
 assert(Buffer.byteLength(readFileSync(resolve(root,'index.html'),'utf8'))<=190000,'unchanged literal cap');
 for(const path of ['#welcome','#find','#library','#reader','#darshan','tools/','date-converter/','reader/bhagavad-gita/chapter-2/']){
  const x=await context(path);await x.go();await x.p.waitForTimeout(300);assert(!x.requests.some(own),path+' unexpectedly requested Panchang hero');await x.done();
 }
 const x=await context('#panchang');await x.p.addInitScript(()=>{const c=navigator.connection;window.testNet='4g';if(c){Object.defineProperty(c,'saveData',{get:()=>false});Object.defineProperty(c,'effectiveType',{get:()=>window.testNet});}});await clock(x.p,'2026-12-23T22:00:00+05:30');await x.go();await x.p.locator('#panchang .feature-art').scrollIntoViewIfNeeded();
 await x.p.waitForFunction(()=>!!document.querySelector('#panchang .hdc-moon-phase-note')?.dataset.moonInstant&&!document.querySelector('#panchang .hdc-moon-phase-canvas')?.hidden&&!!document.querySelector('#panchang .hdc-hero-light[data-running]'));
 const image=x.p.locator('#panchang .feature-art img');assert((await image.getAttribute('src')).startsWith('blob:'));
 const n=await x.p.locator(note).evaluate(e=>({...e.dataset}));assert.equal(n.skyState,'Night');assert.equal(n.moonAbove,'true');assert.equal(n.moonInScene,'true');
 const art=x.p.locator('#panchang .feature-art');const dims=await art.boundingBox(),a=await art.screenshot();await x.p.waitForTimeout(650);const z=await art.screenshot();assert(!a.equals(z),'actual localized art must move');assert.deepEqual(await art.boundingBox(),dims,'art geometry must not move');
 await x.p.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('cloud-sourcegrade-')&&r.name.endsWith('.webp')));
 assert.equal(new Set(x.requests.filter(u=>sprites.some(s=>u.endsWith('/'+s)))).size,1,'only one size-specific cloud image requested');
 await x.p.evaluate(()=>{window.testNet='2g';navigator.connection.dispatchEvent(new Event('change'))});await x.p.waitForFunction(()=>!document.querySelector('#panchang .hdc-hero-light[data-running]'));
 await x.p.evaluate(()=>{window.testNet='4g';navigator.connection.dispatchEvent(new Event('change'))});await x.p.waitForFunction(()=>!!document.querySelector('#panchang .hdc-hero-light[data-running]'));
 await x.p.emulateMedia({reducedMotion:'reduce'});await x.p.waitForTimeout(150);assert.equal(await x.p.locator('#panchang .hdc-hero-light[data-running]').count(),0);assert(await x.p.locator('#panchang .hdc-moon-phase-canvas:not(.hdc-occluding-cloud)').isVisible());assert(!(await x.p.locator('#panchang .hdc-occluding-cloud').isVisible()));await x.done();
 // Existing Home guard cannot suppress the separately approved Panchang runtime.
 const dual=await context('#welcome',{reducedMotion:'reduce'});await clock(dual.p,'2026-12-23T12:00:00+05:30');await dual.go();await dual.p.locator('#welcome .ghat-home-frame figure').scrollIntoViewIfNeeded();
 await dual.p.waitForFunction(()=>document.documentElement.hasAttribute('data-hero-enhanced'));await dual.p.evaluate(()=>location.hash='#panchang');await dual.p.locator('#panchang .feature-art').scrollIntoViewIfNeeded();await dual.p.waitForFunction(()=>!!document.querySelector('#panchang .hdc-moon-phase-note')?.dataset.moonInstant);assert(await dual.p.evaluate(()=>document.documentElement.hasAttribute('data-hero-enhanced')&&document.documentElement.hasAttribute('data-panchang-hero-enhanced')));await dual.done();
 const d=await context('panchang/',{viewport:{width:1440,height:900},reducedMotion:'reduce'});await clock(d.p,'2026-12-23T12:00:00+05:30');await d.go();await d.p.locator('.sc-room-gateway.sc-room-calendar .sc-rail-art').scrollIntoViewIfNeeded();
 await d.p.waitForFunction(()=>!!document.querySelector('.sc-room-gateway.sc-room-calendar .hdc-moon-phase-note')?.dataset.moonInstant);
 const chosen=d.p.locator('[data-panchang-date]');assert.equal(await chosen.inputValue(),'2026-12-23');
 assert.equal(await d.p.locator(directNote).getAttribute('data-moon-instant'),new Date('2026-12-23T12:00:00+05:30').toISOString());
 await chosen.fill('2027-01-07');await chosen.dispatchEvent('change');await d.p.waitForFunction(()=>document.querySelector('.sc-room-gateway.sc-room-calendar .hdc-moon-phase-note')?.dataset.moonInstant==='2027-01-07T06:30:00.000Z');assert.equal(await chosen.inputValue(),'2027-01-07');assert.equal(await d.p.locator('.sc-room-gateway.sc-room-calendar .hdc-hero-light[data-running]').count(),0);await d.done();
 // Genuine noon daylight, independent of the UI theme; inspect the exact
 // rendered pixels in both normal and forced GPU-unavailable conditions.
 for(const [path,viewport,forceCpu] of [
  ['#panchang',{width:390,height:844},false],
  ['panchang/',{width:1440,height:900},false],
  ['#panchang',{width:390,height:844},true],
  ['panchang/',{width:1440,height:900},true]
 ]){
  const q=await context(path,{viewport,reducedMotion:'reduce'});
  await clock(q.p,'2026-12-26T12:00:00+05:30');
  await q.p.addInitScript(forceCpu=>{
   const get=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,options){
    if(/^webgl/.test(type)){if(forceCpu)return null;return get.call(this,type,{...options,preserveDrawingBuffer:true})}
    return get.call(this,type,options)
   }
  },forceCpu);
  await q.go();
  const scope=path.startsWith('#')?'#panchang .feature-art':'.sc-room-gateway.sc-room-calendar .sc-rail-art';
  await q.p.locator(scope).scrollIntoViewIfNeeded();
  await q.p.waitForFunction(scope=>!!document.querySelector(scope+' .hdc-sky-grade-canvas:not([hidden])'),scope);
  const grade=q.p.locator(scope+' .hdc-sky-grade-canvas');
  assert.equal(await grade.count(),1,'exactly one grade canvas');
  const evidence=await grade.evaluate(c=>{
   const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;
   const ctx=copy.getContext('2d');ctx.drawImage(c,0,0);
   const {data}=ctx.getImageData(0,0,c.width,c.height);
   let total=0,sky=0,n=0;
   for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
    const k=(y*c.width+x)*4,l=.2126*data[k]+.7152*data[k+1]+.0722*data[k+2];
    total+=l;if(x/c.width<.18&&y/c.height<.12){sky+=l;n++}
   }
   return {average:total/(c.width*c.height),sky:sky/n,backend:c.dataset.skyBackend}
  });
  assert(evidence.average>85&&evidence.sky>115,'noon must visibly relight sky: '+JSON.stringify(evidence));
  if(forceCpu)assert.equal(evidence.backend,'canvas2d');
  const data=await q.p.locator(path.startsWith('#')?note:directNote).evaluate(e=>({...e.dataset}));
  assert.equal(data.skyState,'Daylight');assert.equal(data.sunInScene,'true');
  assert.equal(data.moonInScene,'false');assert(Number(data.sunAltitude)>30);
  assert.equal(await q.p.locator(scope+' .hdc-hero-light[data-running]').count(),0,'reduced motion remains still');
  await q.done();
 }
 for(const path of ['#panchang','panchang/']){
  const q=await context(path);await q.p.addInitScript(()=>Object.defineProperty(navigator,'connection',{get:()=>({saveData:true,effectiveType:'4g',addEventListener(){}})}));await q.go();await q.p.locator(path.startsWith('#')?'#panchang .feature-art':'.sc-room-gateway.sc-room-calendar .sc-rail-art').scrollIntoViewIfNeeded();await q.p.waitForTimeout(500);assert(!q.requests.some(u=>/hdc-panchang-hero-motion|hero-sky-state/.test(u)));await q.done();
 }
 const nojs=await context('#panchang',{javaScriptEnabled:false});await nojs.go();await nojs.p.locator('#panchang .feature-art img').waitFor({state:'visible'});assert(!nojs.requests.some(own));await nojs.done();
 const fail=await context('#panchang');await fail.p.route('**/hero-sky-state.mjs',r=>r.abort());await fail.go();await fail.p.locator('#panchang .feature-art').scrollIntoViewIfNeeded();await fail.p.waitForFunction(()=>document.querySelector('#panchang .hdc-moon-phase-note')?.textContent.includes('unavailable'));assert(!(await fail.p.locator('#panchang .feature-art img').getAttribute('src')).startsWith('blob:'));assert.equal(await fail.p.locator('#panchang .hdc-moon-phase-canvas:not([hidden])').count(),0);await fail.done();
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'allow',reducedMotion:'reduce'});const p=await c.newPage();await p.goto(base+'tools/');await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 for(const path of [...paths,...sprites])assert.equal(await p.evaluate(async u=>!!await caches.match(u),base+path),false,'cold unrelated cache '+path);
 await p.goto(base+'#panchang');await p.locator('#panchang .feature-art').scrollIntoViewIfNeeded();await p.waitForFunction(()=>!!document.querySelector('#panchang .hdc-moon-phase-note')?.dataset.moonInstant);for(const path of paths)await p.waitForFunction(async u=>!!await caches.match(u),base+path);for(const path of sprites)assert.equal(await p.evaluate(async u=>!!await caches.match(u),base+path),false,'reduced reading does not fetch cloud texture');await c.close();checked++;
 console.log('Panchang actual compiled scope, date, movement, fallback, noJS and cache checks passed:',checked);
}finally{await b.close();server.close()}
