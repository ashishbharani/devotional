// Browser-level compatibility: prefer the lossless transport, fall back to
// the verified canonical pair on unavailable or malformed transport, and
// reuse already-requested same-version catalogue data offline.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
const root=process.env.HDC_SITE_DIR||'site';
const lite=JSON.parse(await readFile(root+'/assets/universal-search-lite.json','utf8'));
const port=Number(process.env.HDC_SEARCH_TRANSPORT_PORT||4399);
const base='http://127.0.0.1:'+port+'/devotional/';
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:String(port)},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(new Error('preview '+code)))});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try {
  const testQuery=async page=>{
    await page.goto(base+'find/?w='+encodeURIComponent('Shri Krishna bhajan')+'&full=1',{waitUntil:'domcontentloaded'});
    const first=page.locator('#abp-results tr').first();
    await first.waitFor({timeout:45000});
    assert.match(await first.locator('.where').innerText(),/KRISHNA/i);
    assert.match(await page.locator('#abp-status').innerText(),/works/);
    assert.equal(await page.getByRole('button',{name:'Retry search',exact:true}).isVisible(),false);
    assert.equal(await page.locator('#abp-q').inputValue(),'Shri Krishna bhajan');
  };
  for (const problem of ['none','missing','corrupt']) {
    const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
    let full=0, fast=0;
    try {
      await c.route('**/*',route=>{
        const url=route.request().url();
        if(!url.startsWith(base))return route.abort();
        if(url.endsWith('/assets/universal-search-lite.json')) {
          fast++;
          if(problem==='missing')return route.fulfill({status:404,body:'not yet published'});
          if(problem==='corrupt')return route.fulfill({json:{...lite,rebuildDigest:'f'.repeat(64)}});
        }else if(url.endsWith('/assets/universal-search.json'))full++;
        return route.continue();
      });
      const page=await c.newPage();await testQuery(page);
      assert.ok(fast>0,'preferred transport requested');
      assert.equal(full,problem==='none'?0:1,problem+' compatibility fallback requests');
      console.log('PASS actual mobile index transport',problem,'lite',fast,'full',full);
    } finally {await c.close();}
  }
  const offline=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow'});
  try {
    await offline.route('https://**/*',route=>route.abort());
    const p=await offline.newPage();
    await p.goto(base+'find/');
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:60000});
    await testQuery(p);
    await p.waitForFunction(async paths=>(await Promise.all(paths.map(path=>caches.match(path)))).every(Boolean),[base+'assets/works-index.json',base+'assets/universal-search-lite.json'],{timeout:30000});
    await offline.setOffline(true);
    await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('#abp-results tr').first().waitFor({timeout:45000});
    assert.match(await p.locator('#abp-results tr').first().locator('.where').innerText(),/KRISHNA/i);
    const input=p.locator('#abp-q');
    await input.fill('Shiva kavach');await input.press('Enter');
    await p.waitForFunction(()=>document.querySelector('#abp-results tr .where')?.textContent.includes('SHIVA'),undefined,{timeout:45000});
    console.log('PASS cached same-version lite and compact pair, offline reload and new query');
  } finally {await offline.close();}
} finally {await browser.close();server.kill();}
