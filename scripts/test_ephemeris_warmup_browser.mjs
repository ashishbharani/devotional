// Strict installed artifact only. This test never rewrites published pages or weakens the calculator lab.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {readFile} from 'node:fs/promises';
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
 // Actual browser calculations use the pinned WASM/Swiss graph; no mocked positions.
 for(const viewport of [{width:320,height:780},{width:1440,height:900}]){
  const c=await context({viewport,permissions:['clipboard-read','clipboard-write']});try{
   const page=await c.newPage(),req=trace(page),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+route+'?lat=10&lon=20&alt=30&timezone=UTC');
   await page.locator(instant).waitFor({timeout:45000});
   await page.getByRole('tab',{name:'Current'}).focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
   assert.equal(await page.getByRole('tab',{name:'Monthly Ephemeris'}).getAttribute('aria-selected'),'true');
   await page.locator('input[name=month]').fill('1800-01');
   await page.locator('input[name=referenceTime]').fill('00:00:00');
   await page.locator('input[name=events]').check();
   await page.locator('details.eph-advanced summary').click();
   await page.locator('input[name=modern]').check();
   await page.locator('input[name=showLagna]').uncheck();
   await page.locator('select[name=observerMode]').selectOption('geocentric');
   await page.getByRole('button',{name:'Generate Month',exact:true}).click();
   await page.locator('.eph-month').waitFor({timeout:60000});
   assert.equal(await page.locator('.eph-month tbody tr').count(),31);
   assert.match(await page.locator('.eph-month tbody tr').first().innerText(),/1800-01-01.*Unavailable/s);
   assert.match(await page.locator('[data-summary]').innerText(),/30 valid daily samples.*1 unavailable/s);
   assert.match(await page.locator('[data-events]').innerText(),/withheld/i);
   assert.match(await page.locator('[data-status]').innerText(),/30 valid samples, 1 unavailable/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no page overflow');
   const [dl]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download Monthly CSV',exact:true}).click()]);
   assert.equal(dl.suggestedFilename(),'indian-ephemeris-1800-01-monthly.csv');
   const csv=await readFile(await dl.path(),'utf8');
   assert.ok(csv.includes('"Unavailable daily sample","1800-01-01"') && csv.includes('DATA_EDGE'));
   assert.equal(csv.split('\r\n').filter(x=>/^"1800-01-\d{2}"/.test(x)).length,30*12);
   await page.getByRole('button',{name:'Copy Table',exact:true}).click();
   await page.waitForFunction(()=>document.querySelector('[data-status]')?.textContent.includes('Table copied'));
   assert.equal((await page.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,'\n'),csv.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n'));
   await page.getByRole('button',{name:'Copy Share Link',exact:true}).focus();
   assert.ok(await page.getByRole('button',{name:'Copy Share Link',exact:true}).evaluate(el=>el===document.activeElement));
   await page.keyboard.press('Enter');
   await page.waitForFunction(()=>document.querySelector('[data-status]')?.textContent.includes('first valid monthly sample'));
   const shared=new URL(await page.evaluate(()=>navigator.clipboard.readText()));
   assert.equal(shared.searchParams.get('date'),'1800-01-02');assert.equal(shared.searchParams.get('timezone'),'UTC');
   // Change to an ordinary month and run without events.
   await page.locator('input[name=month]').fill('2026-10');await page.locator('input[name=events]').uncheck();
   await page.getByRole('button',{name:'Generate Month',exact:true}).click();
   await page.waitForFunction(()=>document.querySelector('[data-status]')?.textContent.includes('31 valid samples, 0 unavailable'),null,{timeout:60000});
   assert.equal(await page.locator('.eph-month tbody tr').count(),31);
   assert.equal(await page.locator('[data-events]').innerText(),'');
   oneGraph(req);assert.deepEqual(errors,[]);passed++;
   console.log('PASS ephemeris monthly boundaries, controls, readback and share at '+viewport.width+'px');
  }finally{await c.close()}
 }
 console.log('Strict ephemeris warmup browser groups passed:',passed);
}finally{if(browser)await browser.close();server.kill()}
