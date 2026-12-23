// Strict installed artifact only. This test never rewrites published pages or weakens the calculator lab.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {chromium} from 'playwright';
const socket=createServer();
await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
const port=socket.address().port;
await new Promise(resolve=>socket.close(resolve));
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{
 env:{...process.env,HDC_PREVIEW_PORT:String(port)},stdio:['ignore','pipe','inherit']
});
const base='http://127.0.0.1:'+port+'/devotional/';
const route='tools/indian-ephemeris/';
const warm='assets/ephemeris/ephemeris-warmup.js';
const engine=['ephemeris-worker.mjs','semo_18.se1','sepl_18.se1','swisseph.wasm'];
const demand=[warm,'assets/ephemeris/ephemeris-worker.mjs','assets/ephemeris/vendor/data-0.2.2/semo_18.se1','assets/ephemeris/vendor/data-0.2.2/sepl_18.se1','assets/ephemeris/vendor/swiss-0.2.2/wasm/swisseph.wasm'];
const instant='.eph-table--instant';
let browser,passed=0;
async function context(options={}){
 const c=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block',...options});
 await c.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 return c;
}
function trace(page){
 const req=[];page.on('request',r=>{if(r.url().startsWith(base))req.push(r.url().slice(base.length));});return req;
}
function oneGraph(req){
 assert.equal(req.filter(r=>r===warm).length,1,'one route-only warmup');
 for(const file of engine)assert.equal(req.filter(r=>r.endsWith(file)).length,1,file+' exactly once');
}
try{
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(([code])=>{throw Error('preview exited '+code)})]);
 browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
 {
  const c=await context();try{
   const page=await c.newPage(),req=trace(page),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+route+'?lat=10&lon=20&alt=30&timezone=UTC');await page.locator(instant).waitFor({timeout:45000});
   assert.equal(await page.locator('input[name=latitude]').inputValue(),'10');assert.equal(await page.locator('input[name=timezone]').inputValue(),'UTC');
   await page.getByRole('tab',{name:'Current'}).focus();await page.keyboard.press('ArrowRight');
   assert.equal(await page.getByRole('tab',{name:'Date & Time'}).getAttribute('aria-selected'),'true');
   await page.locator('input[name=date]').fill('2026-01-15');await page.locator('input[name=time]').fill('12:34:56');
   await page.getByRole('button',{name:'Calculate',exact:true}).click();await page.locator(instant).waitFor({timeout:45000});
   const [dl]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download CSV',exact:true}).click()]);
   assert.match(dl.suggestedFilename(),/^indian-ephemeris-2026-01-15\.csv$/);
   await page.getByRole('tab',{name:'Monthly Ephemeris'}).click();await page.locator('input[name=month]').fill('2026-12');
   await page.getByRole('button',{name:'Generate Month',exact:true}).click();await page.locator('.eph-month').waitFor({timeout:60000});
   assert.equal(await page.locator('.eph-month tbody tr').count(),31);
   oneGraph(req);assert.deepEqual(errors,[]);passed++;
   console.log('PASS calculator current/date/monthly, keyboard, export and single warm worker graph');
  }finally{await c.close()}
 }
 {
  const c=await context();try{
   const page=await c.newPage(),req=trace(page);
   await c.route('**/'+warm,async r=>{await new Promise(resolve=>setTimeout(resolve,4000));await r.continue();});
   await page.goto(base+route,{waitUntil:'domcontentloaded'});await page.locator(instant).waitFor({timeout:45000});
   await page.waitForLoadState('load');await page.waitForTimeout(500);
   oneGraph(req);assert.equal(await page.evaluate(()=>Boolean(window.hdcEphemerisWarmup)),false);passed++;
   console.log('PASS late async script creates no duplicate graph');
  }finally{await c.close()}
 }
 {
  const c=await context();try{
   const page=await c.newPage(),req=trace(page);await page.goto(base+'tools/');await page.waitForLoadState('networkidle');
   assert(!req.some(r=>r===warm||engine.some(file=>r.endsWith(file))));passed++;
   console.log('PASS unrelated Tools route never requests optional calculator assets');
  }finally{await c.close()}
 }
 {
  const c=await context({javaScriptEnabled:false});try{
   const page=await c.newPage(),req=trace(page);await page.goto(base+route);
   const fallback=page.locator('[data-ephemeris] noscript');
   assert.equal((await fallback.textContent()).trim(),'JavaScript and WebAssembly are required to calculate planetary positions.');
   const visible=await fallback.evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,text:el.parentElement.innerText}));
   assert(visible.width>0&&visible.height>0&&visible.text.includes('JavaScript and WebAssembly'));
   assert(!req.some(r=>engine.some(file=>r.endsWith(file))));passed++;
   console.log('PASS no-JS visible fallback without calculator worker');
  }finally{await c.close()}
 }
 {
  const c=await context();try{
   const page=await c.newPage();const bad='**/semo_18.se1';
   await c.route(bad,r=>r.fulfill({status:200,body:'not the pinned dataset',contentType:'application/octet-stream'}));
   await page.goto(base+route);
   await page.waitForFunction(()=>document.querySelector('[data-status]')?.textContent.includes('checksum mismatch'),null,{timeout:45000});
   assert.equal(await page.locator(instant).count(),0);assert.equal(await page.locator('[data-results]').isVisible(),false);
   await c.unroute(bad);await page.getByRole('button',{name:'Refresh',exact:true}).click();await page.locator(instant).waitFor({timeout:45000});passed++;
   console.log('PASS corrupted pinned dataset withheld, explicit refresh recovers');
  }finally{await c.close()}
 }
 {
  const c=await context({serviceWorkers:'allow'});try{
   const page=await c.newPage();await page.goto(base+'tools/');await page.evaluate(()=>navigator.serviceWorker.ready);
   await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
   const cached=async names=>page.evaluate(async list=>Promise.all(list.map(n=>caches.match(new URL(n,location.origin+'/devotional/').href).then(Boolean))),names);
   assert.deepEqual(await cached(demand),[false,false,false,false,false]);
   await page.goto(base+route);await page.locator(instant).waitFor({timeout:45000});
   await page.waitForFunction(async names=>(await Promise.all(names.map(n=>caches.match(new URL(n,location.origin+'/devotional/').href).then(Boolean)))).every(Boolean),demand,{timeout:45000});
   await c.setOffline(true);await page.reload();await page.locator(instant).waitFor({timeout:45000});passed++;
   console.log('PASS installed PWA cold optional assets absent, demand-cached, exact offline calculator');
  }finally{await c.close()}
 }
 console.log('Strict ephemeris warmup browser groups passed:',passed);
}finally{if(browser)await browser.close();server.kill()}
