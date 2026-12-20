// Exercise actual Material navigation and a real service worker against
// generated production-profile Reader pages. The second release only changes
// the version signal; this is a safe reload test, not full asset pinning proof.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';

const root=path.resolve('site'), worker=await readFile('site/sw.js','utf8');
const old=worker.match(/const VERSION = "([0-9a-f]{12})";/)?.[1];
assert.ok(old,'generated worker has a release token');
const next=(old[0]==='f'?'a':'f')+old.slice(1);
const instanceProbe=
 'const qaReaderWorkerBoot = Math.random();' +
 'self.addEventListener("message",event=>{' +
 'if(event.data?.type==="qa-reader-worker-instance")event.ports[0].postMessage(qaReaderWorkerBoot);});';
let phase=old;
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.xml':'application/xml','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.wasm':'application/wasm','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 assert.ok(url.pathname.startsWith('/devotional/'));
 const relative=decodeURIComponent(url.pathname.slice('/devotional/'.length));
 let file=path.resolve(root,relative);
 assert.ok(file===root||file.startsWith(root+path.sep));
 if((await stat(file)).isDirectory())file=path.join(file,'index.html');
 const ext=path.extname(file);
 let body=await readFile(file);
 // Material normalizes the sitemap hostname but not a test server's port.
 // Rewrite only the laboratory origin, preserving the genuine route index.
 if(relative==='sitemap.xml')body=String(body).replaceAll('https://ashishbharani.github.io/devotional/',base);
 if(relative==='sw.js')body=worker.replace('const VERSION = "'+old+'";','const VERSION = "'+phase+'";')+instanceProbe;
 if(relative.startsWith('reader/')&&ext==='.html')body=String(body).replace('name="hdc-reader-release" content="'+old+'"','name="hdc-reader-release" content="'+phase+'"');
 res.writeHead(200,{'Content-Type':mime[ext]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/devotional/';
const browser=await chromium.launch(process.env.HDC_CHROMIUM_EXECUTABLE?{executablePath:process.env.HDC_CHROMIUM_EXECUTABLE}:{});
const reader=base+'reader/bhagavad-gita/';
const release=page=>page.locator('meta[name="hdc-reader-release"]').getAttribute('content');
try {
 const context=await browser.newContext({serviceWorkers:'allow'});
 await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 const page=await context.newPage();
 await page.addInitScript(()=>document.addEventListener('play',()=>{
  sessionStorage.setItem('qa-reader-play-event', 'occurred');
 },true));
 await page.goto(reader+'chapter-1/');
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
 assert.equal(await release(page),old,'rendered Reader uses the exact final worker version');
 const nextLink=page.getByRole('link',{name:/Next reading page/}).first();
 const firstTime=await page.evaluate(()=>performance.timeOrigin);
 await nextLink.click();
 await page.waitForURL(reader+'chapter-2/');
 await page.locator('#gita-2-47').waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>performance.timeOrigin),firstTime,'same release chapter transition is Material instant navigation');
 assert.equal(await release(page),old);
 await page.getByRole('button',{name:'Bookmark passage',exact:true}).click();
 await page.getByRole('button',{name:'Remove bookmark',exact:true}).waitFor();
 const saved=await page.evaluate(()=>{
  localStorage.setItem('dhc-ritual-audio','muted');
  localStorage.setItem('unrelated-qa','keep me');
  return Object.fromEntries(['hdc-reader-v1','dhc-ritual-audio','unrelated-qa'].map(k=>[k,localStorage.getItem(k)]));
 });
 assert.ok(saved['hdc-reader-v1'],'the app actually wrote a bookmark');
 await page.locator('[data-reader-options] > summary').click();
 await page.locator('[data-reader-query]').fill('2.47');
 assert.equal(await page.locator('[data-reader-query]').inputValue(),'2.47');
 const chapterTime=await page.evaluate(()=>performance.timeOrigin);
 const calc=await context.newPage();
 await calc.goto(base+'panchang/');
 const calcTime=await calc.evaluate(()=>performance.timeOrigin);

 phase=next;
 await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
 const notice=page.getByRole('complementary',{name:'Sacred Reader update'});
 await notice.waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>performance.timeOrigin),chapterTime,'update must not reload the Reader');
 // The original legacy calculator path still automatically navigates.
 await calc.waitForFunction(t=>performance.timeOrigin!==t,calcTime);
 await calc.close();
 const cdp=await context.newCDPSession(page);
 await cdp.send('ServiceWorker.enable');
 const workerValue=(type)=>page.evaluate(type=>new Promise((resolve,reject)=>{
  const ch=new MessageChannel();
  const timeout=setTimeout(()=>{ch.port1.close();reject(new Error('Worker reply timed out'));},5000);
  ch.port1.onmessage=event=>{clearTimeout(timeout);ch.port1.close();resolve(event.data);};
  navigator.serviceWorker.controller.postMessage({type},[ch.port2]);
 }),type);
 assert.equal((await workerValue('hdc-reader-version')).version,next);
 const firstBoot=await workerValue('qa-reader-worker-instance');
 await cdp.send('ServiceWorker.stopAllWorkers');
 // Worker-local memory must be different on restart; a CDP command's success
 // is not by itself proof that another instance actually ran.
 const nextBoot=await workerValue('qa-reader-worker-instance');
 assert.notEqual(nextBoot,firstBoot,'Chromium really restarted the active worker after termination');
 assert.equal((await workerValue('hdc-reader-version')).version,next);
 await notice.waitFor({state:'visible'});
 const previous=page.getByRole('link',{name:/Previous reading page/}).last();
 const staleRequests=[];
 page.on('request', request=>{if(request.url()===reader+'chapter-1/')staleRequests.push(request.url());});
 await previous.scrollIntoViewIfNeeded();
 await previous.press('Enter');
 const reloadControl=notice.getByRole('button',{name:'Reload Sacred Reader'});
 const noticeInViewport=()=>notice.evaluate(e=>{
  const {top,bottom}=e.getBoundingClientRect();
  return top>=0 && bottom<=window.innerHeight;
 });
 assert.equal(await reloadControl.evaluate(e=>e===document.activeElement),true,'blocked keyboard action focuses the reload control');
 assert.equal(await noticeInViewport(),true,'blocked keyboard action reveals the update notice');
 // Observe the previous chapter link through Material's asynchronous window.
 await page.waitForTimeout(250);
 assert.deepEqual(staleRequests,[],'stale chapter link issues no automatic navigation request');
 assert.equal(page.url(),reader+'chapter-2/','stale document must not make an automatic chapter transition');
 assert.equal(await page.locator('[data-reader-query]').inputValue(),'2.47','unsubmitted local input survives');
 assert.equal(await page.evaluate(()=>performance.timeOrigin),chapterTime);
 await context.setOffline(true);
 await page.getByRole('button',{name:'Reload Sacred Reader'}).waitFor({state:'visible'});
 await page.waitForFunction(()=>document.querySelector('.hdc-reader-update button').disabled);
 await previous.scrollIntoViewIfNeeded();
 await previous.press('Enter');
 assert.equal(await notice.evaluate(e=>e===document.activeElement),true,'offline keyboard action focuses the explanation, not the disabled button');
 assert.equal(await noticeInViewport(),true);
 assert.deepEqual(staleRequests,[],'offline blocked chapter link still issues no navigation');
 assert.equal(await page.evaluate(()=>performance.timeOrigin),chapterTime);
 await context.setOffline(false);
 await page.waitForFunction(()=>!document.querySelector('.hdc-reader-update button').disabled);
 await page.getByRole('button',{name:'Reload Sacred Reader'}).click();
 await page.waitForFunction(v=>document.querySelector('meta[name="hdc-reader-release"]')?.content===v,next);
 await page.waitForFunction(t=>performance.timeOrigin!==t,chapterTime);
 assert.deepEqual(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(saved)),saved);
 await page.getByRole('button',{name:'Remove bookmark',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Reload Sacred Reader'}).isVisible(),false);
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('qa-reader-play-event')),null,'update and reload do not start media');
 await context.close();
 console.log('PASS same-release instant Reader navigation; actual worker stop/restart; voluntary reload; offline disabled; local state and legacy calculator preserved');
}finally{await browser.close();await new Promise(r=>server.close(r));}
