/* Compiled-artifact gate. Real existing date/location controls; approved Panchang art only. */
import {createServer} from 'node:http';import {createReadStream,statSync,readFileSync} from 'node:fs';import {resolve,extname,sep} from 'node:path';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const root=resolve(process.env.HDC_SITE_DIR||'site'),prefix='/devotional/';
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(!u.pathname.startsWith(prefix))return res.writeHead(404).end();const p=decodeURIComponent(u.pathname.slice(prefix.length)),f=resolve(root,!p||p.endsWith('/')?p+'index.html':p);try{if(!f.startsWith(root+sep)||!statSync(f).isFile())throw Error()}catch{return res.writeHead(404).end()}res.writeHead(200,{'Content-Type':MIME[extname(f)]||'application/octet-stream'});createReadStream(f).pipe(res)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+prefix;
const b=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});let checked=0;
const paths=['javascripts/hdc-panchang-hero-loader.js','javascripts/hdc-panchang-hero-motion.js','stylesheets/hdc-panchang-hero-motion.css'];
const sprites=['assets/panchang/cloud-sourcegrade-640.webp','assets/panchang/cloud-sourcegrade-1024.webp'];
const sprite=u=>sprites.some(p=>u.endsWith('/'+p));
const own=u=>[...paths,...sprites].some(p=>u.endsWith('/'+p));
const note='#panchang .hdc-moon-phase-note',directNote='.sc-room-gateway.sc-room-calendar .hdc-moon-phase-note';
async function context(path,opt={}){
 const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block',...opt});const requests=[],errors=[],responses=[];
 p.on('request',r=>requests.push(r.url()));p.on('response',r=>responses.push({url:r.url(),status:r.status()}));p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 return {p,requests,errors,responses,async go(){await p.goto(base+path,{waitUntil:'domcontentloaded'})},async done(){assert.deepEqual(errors,[]);await p.close();checked++}};
}
async function clock(p,time){await p.addInitScript(time=>{const A=Date;window.testClock=A.parse(time);window.Date=class extends A{constructor(...a){super(...(a.length?a:[window.testClock]))}static now(){return window.testClock}};Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8})},time)}
try{
 assert(Buffer.byteLength(readFileSync(resolve(root,'index.html'),'utf8'))<=190000,'unchanged literal cap');
 for(const path of ['#welcome','#find','#library','#reader','#darshan','tools/','date-converter/','reader/bhagavad-gita/chapter-2/']){
  const x=await context(path);await x.go();await x.p.waitForTimeout(300);assert(!x.requests.some(own),path+' unexpectedly requested Panchang hero');await x.done();
 }
 const x=await context('#panchang');await clock(x.p,'2026-12-23T22:00:00+05:30');await x.go();await x.p.locator('#panchang .feature-art').scrollIntoViewIfNeeded();
 await x.p.waitForFunction(()=>!!document.querySelector('#panchang .hdc-moon-phase-note')?.dataset.moonInstant&&!document.querySelector('#panchang .hdc-moon-phase-canvas')?.hidden&&!!document.querySelector('#panchang .hdc-hero-light[data-running]'));
 await x.p.waitForFunction(()=>!!document.querySelector('#panchang .hdc-occluding-cloud:not([hidden])'));
 assert.deepEqual(x.requests.filter(sprite),[base+sprites[0]],'normal mobile one responsive cloud sprite');
 assert(x.responses.some(r=>r.url===base+sprites[0]&&r.status===200),'mobile sprite must be real successful response');
 const image=x.p.locator('#panchang .feature-art img');assert((await image.getAttribute('src')).startsWith('blob:'));
 const n=await x.p.locator(note).evaluate(e=>({...e.dataset}));assert.equal(n.skyState,'Night');assert.equal(n.moonAbove,'true');assert.equal(n.moonInScene,'true');
 const art=x.p.locator('#panchang .feature-art');const dims=await art.boundingBox(),a=await art.screenshot();await x.p.waitForTimeout(650);const z=await art.screenshot();assert(!a.equals(z),'actual localized art must move');assert.deepEqual(await art.boundingBox(),dims,'art geometry must not move');
 await x.p.emulateMedia({reducedMotion:'reduce'});await x.p.waitForTimeout(150);assert.equal(await x.p.locator('#panchang .hdc-hero-light[data-running]').count(),0);assert(await x.p.locator('#panchang .hdc-moon-phase-canvas:not(.hdc-occluding-cloud)').isVisible());assert(!(await x.p.locator('#panchang .hdc-occluding-cloud').isVisible()));await x.done();
 const desktop=await context('#panchang',{viewport:{width:1440,height:900}});
 await clock(desktop.p,'2026-12-23T22:00:00+05:30');await desktop.go();await desktop.p.locator('#panchang .feature-art').scrollIntoViewIfNeeded();
 await desktop.p.waitForFunction(()=>!!document.querySelector('#panchang .hdc-occluding-cloud:not([hidden])'));
 assert.deepEqual(desktop.requests.filter(sprite),[base+sprites[1]],'normal desktop one responsive cloud sprite');
 assert(desktop.responses.some(r=>r.url===base+sprites[1]&&r.status===200),'desktop sprite must be real successful response');await desktop.done();
 // Existing Home guard cannot suppress the separately approved Panchang runtime.
 const dual=await context('#welcome',{reducedMotion:'reduce'});await clock(dual.p,'2026-12-23T12:00:00+05:30');await dual.go();await dual.p.locator('#welcome .ghat-home-frame figure').scrollIntoViewIfNeeded();
 await dual.p.waitForFunction(()=>document.documentElement.hasAttribute('data-hero-enhanced'));await dual.p.evaluate(()=>location.hash='#panchang');await dual.p.locator('#panchang .feature-art').scrollIntoViewIfNeeded();await dual.p.waitForFunction(()=>!!document.querySelector('#panchang .hdc-moon-phase-note')?.dataset.moonInstant);assert(await dual.p.evaluate(()=>document.documentElement.hasAttribute('data-hero-enhanced')&&document.documentElement.hasAttribute('data-panchang-hero-enhanced')));assert(!dual.requests.some(sprite),'reduced motion must not request sprite');await dual.done();
 const d=await context('panchang/',{viewport:{width:1440,height:900},reducedMotion:'reduce'});await clock(d.p,'2026-12-23T12:00:00+05:30');await d.go();await d.p.locator('.sc-room-gateway.sc-room-calendar .sc-rail-art').scrollIntoViewIfNeeded();
 await d.p.waitForFunction(()=>!!document.querySelector('.sc-room-gateway.sc-room-calendar .hdc-moon-phase-note')?.dataset.moonInstant);
 const chosen=d.p.locator('[data-panchang-date]');assert.equal(await chosen.inputValue(),'2026-12-23');
 assert.equal(await d.p.locator(directNote).getAttribute('data-moon-instant'),new Date('2026-12-23T12:00:00+05:30').toISOString());
 await chosen.fill('2027-01-07');await chosen.dispatchEvent('change');await d.p.waitForFunction(()=>document.querySelector('.sc-room-gateway.sc-room-calendar .hdc-moon-phase-note')?.dataset.moonInstant==='2027-01-07T06:30:00.000Z');assert.equal(await chosen.inputValue(),'2027-01-07');assert.equal(await d.p.locator('.sc-room-gateway.sc-room-calendar .hdc-hero-light[data-running]').count(),0);await d.done();
 for(const path of ['#panchang','panchang/']){
  const q=await context(path);await q.p.addInitScript(()=>Object.defineProperty(navigator,'connection',{get:()=>({saveData:true,effectiveType:'4g',addEventListener(){}})}));await q.go();await q.p.locator(path.startsWith('#')?'#panchang .feature-art':'.sc-room-gateway.sc-room-calendar .sc-rail-art').scrollIntoViewIfNeeded();await q.p.waitForTimeout(500);assert(!q.requests.some(u=>/hdc-panchang-hero-motion|hero-sky-state/.test(u)||sprite(u)));await q.done();
 }
 const nojs=await context('#panchang',{javaScriptEnabled:false});await nojs.go();await nojs.p.locator('#panchang .feature-art img').waitFor({state:'visible'});assert(!nojs.requests.some(own));await nojs.done();
 const fail=await context('#panchang');await fail.p.route('**/hero-sky-state.mjs',r=>r.abort());await fail.go();await fail.p.locator('#panchang .feature-art').scrollIntoViewIfNeeded();await fail.p.waitForFunction(()=>document.querySelector('#panchang .hdc-moon-phase-note')?.textContent.includes('unavailable'));assert(!(await fail.p.locator('#panchang .feature-art img').getAttribute('src')).startsWith('blob:'));assert.equal(await fail.p.locator('#panchang .hdc-moon-phase-canvas:not([hidden])').count(),0);await fail.done();
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'allow',reducedMotion:'reduce'});const p=await c.newPage();await p.goto(base+'tools/');await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 for(const path of [...paths,...sprites])assert.equal(await p.evaluate(async u=>!!await caches.match(u),base+path),false,'cold unrelated cache '+path);
 await p.goto(base+'#panchang');await p.locator('#panchang .feature-art').scrollIntoViewIfNeeded();await p.waitForFunction(()=>!!document.querySelector('#panchang .hdc-moon-phase-note')?.dataset.moonInstant);for(const path of paths)await p.waitForFunction(async u=>!!await caches.match(u),base+path);for(const path of sprites)assert.equal(await p.evaluate(async u=>!!await caches.match(u),base+path),false,'reduced static sprite not cached '+path);await c.close();checked++;
 console.log('Panchang actual compiled scope, date, movement, fallback, noJS and cache checks passed:',checked);
}finally{await b.close();server.close()}
