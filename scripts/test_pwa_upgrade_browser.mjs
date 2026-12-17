// Real worker lifecycle using the generated worker, with test-only old bytes.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=path.resolve('site'),worker=await readFile('site/sw.js','utf8');
const bundled=JSON.parse(await readFile('site/assets/stylesheet-bundle.json','utf8')).bundle;
const version=worker.match(/const VERSION = "([^"]+)";/)?.[1];assert.ok(version);
const oldVersion='qa-previous-release',marker='html{--qa-release-shell: previous;}';let phase='old';
const oldWorker=worker.replace(`const VERSION = "${version}";`,`const VERSION = "${oldVersion}";`);
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.xml':'application/xml','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.wasm':'application/wasm','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');assert.ok(url.pathname.startsWith('/devotional/'));
 const relative=decodeURIComponent(url.pathname.slice(12));let file=path.resolve(root,relative);
 assert.ok(file===root||file.startsWith(root+path.sep));
 if(phase==='broken'&&(relative==='stylesheets/practice.css'||relative===bundled))return res.writeHead(503,{'Cache-Control':'no-store'}).end('Intentional update fixture');
 if((await stat(file)).isDirectory())file=path.join(file,'index.html');
 let body=await readFile(file);
 if(relative==='sw.js')body=phase==='old'?oldWorker:worker;
 if(phase==='old'&&(relative==='stylesheets/practice.css'||relative===bundled))body=Buffer.concat([body,Buffer.from('\n'+marker)]);
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/devotional/`,browser=await chromium.launch();
const evidence={scope:'Headless Chromium lifecycle; not native device installation or all historical worker formats.',oldVersion,newVersion:version};
await mkdir('work/pwa-upgrade',{recursive:true});
try{
 const context=await browser.newContext({serviceWorkers:'allow'}),page=await context.newPage(),errors=[];
 const failedRequests=[];page.on('requestfailed',r=>failedRequests.push({phase,type:r.resourceType(),url:r.url(),error:r.failure()?.errorText}));
 page.on('pageerror',e=>errors.push({phase,url:page.url(),message:e.message,stack:e.stack}));
 await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 await page.goto(base+'reader/bhagavad-gita/chapter-2/');await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
 await page.reload();
 assert.equal(await page.locator('#hdc-update-notice').count(),0,'no update prompt on initial control');
 await page.waitForFunction(async url=>Boolean(await caches.match(url)),base+'reader/bhagavad-gita/chapter-2/');
 const cacheText=()=>page.evaluate(async url=>(await caches.match(url))?.text(),base+'stylesheets/practice.css');
 const bundleText=()=>page.evaluate(async url=>(await caches.match(url))?.text(),base+bundled);
 assert.ok((await cacheText()).includes(marker),'old release actually cached before update');
 assert.ok((await bundleText()).includes(marker),'old release has the actual linked CSS bundle');
 const saved={'dhc-ritual-audio':'muted','qa-unrelated-storage':'unrelated fixture','abp-japa-state-v1':'{"count":108}','hdc-reader-v1':'{"bookmark":true}','hdc-journey-state-v1':'{"name":"Saved routine","minutes":10,"journal":"","sessions":[]}'};
 await page.evaluate(async data=>{for(const [k,v] of Object.entries(data))localStorage.setItem(k,v);await (await caches.open('unrelated-qa-cache')).put('/qa-untouched',new Response('unrelated cache fixture'));},saved);
 // A failed precache must not evict the working release or its offline view.
 phase='broken';
 const state=await page.evaluate(async()=>{
  const registration=await navigator.serviceWorker.getRegistration();
  return new Promise(async(resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('Update fixture timed out')),20000);
   registration.addEventListener('updatefound',()=>{const next=registration.installing;next.addEventListener('statechange',()=>{if(next.state==='redundant'||next.state==='activated'){clearTimeout(timer);resolve(next.state);}});},{once:true});
   try{await registration.update();}catch(error){clearTimeout(timer);reject(error);}
  });
 });
 assert.equal(state,'redundant','missing shell asset rejects the incomplete update');
 assert.ok((await cacheText()).includes(marker),'failed update keeps old cached styling');
 assert.ok((await bundleText()).includes(marker),'failed bundle precache keeps the working linked CSS');
 await context.setOffline(true);await page.reload();await page.locator('[data-reader-options] > summary').click();await page.locator('[data-reader-query]').fill('2.47');
 assert.equal(await page.locator('[data-reader-passage]:visible').count(),1,'old reader shell remains interactive offline');
 await context.setOffline(false);
 // The calculator migration remains protected; this candidate must not silently
 // replace that separate behavior with the Reader-only voluntary flow.
 const calculator=await context.newPage();
 await calculator.goto(base+'panchang/');
 await calculator.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
 const oldCalculatorOrigin=await calculator.evaluate(()=>performance.timeOrigin);
 phase='current';
 const priorTabOrigin=await page.evaluate(()=>performance.timeOrigin);
 await page.evaluate(async()=>{
  const registration=await navigator.serviceWorker.getRegistration();
  await new Promise(async(resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('Successful activation timed out')),20000);
   registration.addEventListener('updatefound',()=>{const next=registration.installing;next.addEventListener('statechange',()=>{if(next.state==='activated'){clearTimeout(timer);resolve();}else if(next.state==='redundant'){clearTimeout(timer);reject(new Error('Restored update unexpectedly rejected'));}});},{once:true});
   try{await registration.update();}catch(error){clearTimeout(timer);reject(error);}
  });
 });
 await calculator.waitForFunction(previous=>performance.timeOrigin!==previous,oldCalculatorOrigin);
 assert.equal(await calculator.locator('#hdc-update-notice').count(),0,'protected calculator migration does not show a misleading voluntary offer');
 await calculator.close();
 const updateNotice=page.getByRole('complementary',{name:'Site update'});
 await updateNotice.waitFor();
 assert.equal(await page.evaluate(()=>performance.timeOrigin),priorTabOrigin,'worker replacement never reloads a live tab automatically');
 assert.equal(await page.locator('[data-reader-query]').inputValue(),'2.47','current reader controls remain untouched until the visitor chooses to reload');
 await context.setOffline(true);
 await page.waitForFunction(()=>document.querySelector('#hdc-update-notice button')?.disabled);
 await context.setOffline(false);
 await page.waitForFunction(()=>document.querySelector('#hdc-update-notice button')?.disabled===false);
 await Promise.all([page.waitForEvent('domcontentloaded'),updateNotice.getByRole('button',{name:'Reload this page'}).click()]);
 assert.notEqual(await page.evaluate(()=>performance.timeOrigin),priorTabOrigin,'only the explicit action reloads the document');
 assert.equal(await page.locator('#hdc-update-notice').count(),0,'updated document does not keep a stale prompt');
 evidence.cachesAfterUpdate=await page.evaluate(async url=>Promise.all((await caches.keys()).map(async name=>({name,oldCss:(await (await caches.open(name)).match(url))?await (await (await caches.open(name)).match(url)).text():null}))),base+'stylesheets/practice.css');
 evidence.cachesAfterUpdate=evidence.cachesAfterUpdate.map(c=>({name:c.name,hasOldCss:c.oldCss?.includes(marker),hasCss:c.oldCss!==null}));
 assert.ok(evidence.cachesAfterUpdate.every(c=>!c.name.includes(oldVersion)),'activation retires old caches');
 assert.ok(evidence.cachesAfterUpdate.some(c=>c.name===`udhc-shell-${version}`&&c.hasCss),'activated release has its complete shell');
 assert.ok(!(await cacheText()).includes(marker),'successful upgrade replaces old CSS bytes');
 assert.ok(!(await bundleText()).includes(marker),'successful upgrade replaces actual linked bundle bytes');
 assert.ok(await page.evaluate(async()=> (await caches.keys()).includes('unrelated-qa-cache')),'unrelated cache preserved');
 // Activation deliberately retires the old runtime cache. The Reader hub is
 // in the new install shell; chapter caching remains visited-page, on demand.
 await context.setOffline(true);await page.goto(base+'reader/');
 await page.getByRole('heading',{name:'Sacred Reader',exact:true}).waitFor();
 await page.locator('[data-md-component="search-query"]').fill('Ganesha');
 await page.locator('.md-search-result__item').first().waitFor();
 assert.match(await page.locator('.md-search-result').textContent(),/Ganesha/i,'built-in Material search produces real offline results');
 await page.keyboard.press('Escape');
 assert.deepEqual(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(saved)),saved,'legacy Japa, reader and journey state survive failed and successful updates');
 // Re-publish the previous bytes locally; real registration and CacheStorage drive rollback.
 const shellToken=()=>page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--qa-release-shell').trim());
 assert.equal(await shellToken(),'','previous linked CSS is not rendered by the newer offline shell');
 await context.setOffline(false);phase='old';
 await page.evaluate(async()=>{
  const registration=await navigator.serviceWorker.getRegistration();
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('Rollback activation timed out')),20000);
   registration.addEventListener('updatefound',()=>{const next=registration.installing;next.addEventListener('statechange',()=>{
    if(next.state==='activated'){clearTimeout(timer);resolve();}else if(next.state==='redundant'){clearTimeout(timer);reject(new Error('Rollback worker rejected'));}
   });},{once:true});
   registration.update().catch(error=>{clearTimeout(timer);reject(error);});
  });
 });
 evidence.cachesAfterRollback=await page.evaluate(()=>caches.keys());
 assert.ok(evidence.cachesAfterRollback.includes(`udhc-shell-${oldVersion}`),'rollback installs the previous worker shell');
 assert.ok(evidence.cachesAfterRollback.every(name=>!name.endsWith(version)),'rollback retires the newer release caches');
 assert.ok((await bundleText()).includes(marker),'rollback restores the previous linked bundle');
 await context.setOffline(true);await page.reload();
 await page.getByRole('heading',{name:'Sacred Reader',exact:true}).waitFor();
 assert.equal(await shellToken(),'previous','offline render applies the restored old shell style');
 assert.deepEqual(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(saved)),saved,'rollback preserves exact bookmark, preference, routine and unrelated local bytes');
 assert.equal(await page.evaluate(async()=> (await (await caches.open('unrelated-qa-cache')).match('/qa-untouched')).text()),'unrelated cache fixture');
 evidence.rollback='previous offline shell restored; unrelated cache and app data preserved';
 evidence.errors=errors;evidence.failedRequests=failedRequests;assert.deepEqual(errors,[]);await context.close();evidence.result='PASS';
 console.log('PASS failed update retains offline shell; successful version transition replaces CSS, then rolls back the offline interface while preserving saved and unrelated data');
}finally{await writeFile('work/pwa-upgrade/report.json',JSON.stringify(evidence,null,2));await browser.close();await new Promise(r=>server.close(r));}
