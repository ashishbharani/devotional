import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.HDC_PREVIEW_URL||'http://127.0.0.1:8912/devotional/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try {
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 let indexRequests=0;
 await context.route('**/*',async route=>{
  const url=route.request().url();
  if(!url.startsWith(base))return route.abort();
  if(url.endsWith('/assets/universal-search.json')&&++indexRequests===1)
    return route.fulfill({json:{compactDigest:'stale index test'}});
  return route.continue();
 });
 await context.addInitScript(()=>{
  const NativeWorker=window.Worker;
  window.Worker=class extends NativeWorker {
   postMessage(message,...args) {
    if (String(this.__testLocation).endsWith('/search-worker.mjs')) return;
    return super.postMessage(message,...args);
   }
   constructor(url, options) { super(url,options);this.__testLocation=url; }
  };
 });
 const p=await context.newPage();
 await p.goto(base+'find/?w=Hanuman+Chalisa&full=1');
 const row=p.locator('#abp-results tr').first();
 await row.waitFor({timeout:55000});
 assert.match(await row.innerText(),/Hanuman Chalisa/i);
 assert.equal(indexRequests,2,'both generated constituents should be refetched once on a mismatch');
 assert.equal(await p.locator('#abp-q').inputValue(),'Hanuman Chalisa');
 await p.goto(base+'find/?w=show+me+Hanuman+Chalisa+in+Hindi&full=1');
 await row.waitFor({timeout:55000});
 assert.match(await row.locator('.abp-work-title').innerText(),/^(?:Sri |Shri |Shree )?Hanuman Chalisa$/i);
 await context.close();
 console.log('PASS: stale index pair refetch and an unresponsive worker recover without losing the typed search');
}finally{await browser.close();}
