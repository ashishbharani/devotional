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
 for (const width of [390,1440]) {
  const c=await browser.newContext({viewport:{width,height:844},hasTouch:width===390,serviceWorkers:'block'});
  let disconnected=true;
  await c.route('**/*',route=>{
   const url=route.request().url();
   if(!url.startsWith(base))return route.abort();
   if(disconnected && /\/(works-index|universal-search)\.json$/.test(url))return route.abort();
   return route.continue();
  });
  await c.addInitScript(()=>Object.defineProperty(navigator,'onLine',{get:()=>!window.__fixtureOffline,configurable:true}));
  const page=await c.newPage();
  await page.goto(base+'find/');
  await page.evaluate(()=>{window.__fixtureOffline=true;});
  const input=page.getByRole('searchbox',{name:'Search works'});
  await input.fill('Hanuman Chalisa');
  await page.getByRole('button',{name:'Search full catalogue',exact:true}).click();
  const retry=page.getByRole('button',{name:'Retry search',exact:true});
  await retry.waitFor();
  assert.match(await page.locator('#abp-status').innerText(),/offline.*search is still here/i);
  assert.equal(await input.inputValue(),'Hanuman Chalisa');
  assert.equal(new URL(page.url()).searchParams.get('w'),'Hanuman Chalisa');
  assert.equal(await page.locator('#abp-results tr').count(),0,'not a stale catalogue result');
  disconnected=false;
  await page.evaluate(()=>{window.__fixtureOffline=false;});
  await retry.click();
  await page.locator('#abp-results tr').first().waitFor({timeout:55000});
  assert.match(await page.locator('#abp-results tr').first().innerText(),/Hanuman Chalisa/i);
  assert.equal(await retry.isVisible(),false);
  await page.goto(base+'find/?w=zzzz99999&country=IN&language=Hindi&full=1');
  const remove=page.getByRole('button',{name:'Remove language: Hindi',exact:true});
  await remove.waitFor({timeout:55000});
  if(width===390)await remove.tap(); else {await remove.focus(); await page.keyboard.press('Enter');}
  await page.waitForURL(url=>!url.searchParams.has('language'));
  assert.equal(await input.inputValue(),'zzzz99999');
  assert.equal(new URL(page.url()).searchParams.get('country'),'IN');
  assert.ok(await input.evaluate(e=>e===document.activeElement));
  assert.equal(await page.getByRole('button',{name:'Remove country: India',exact:true}).isVisible(),true);
  await page.goBack();
  await page.getByRole('button',{name:'Remove language: Hindi',exact:true}).waitFor({timeout:55000});
  assert.equal(await input.inputValue(),'zzzz99999');
  await c.close();
  console.log('PASS search recovery',width,'offline, retry, single-filter removal and Back');
 }

 const exactContext=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 let failShard=true;
 await exactContext.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith(base))return route.abort();
  if(failShard&&url.includes('/assets/exact-find/'))return route.abort();
  return route.continue();
 });
 const exact=await exactContext.newPage();
 await exact.goto(base+'find/?w=Hanuman+Chalisa');
 const retryExact=exact.getByRole('button',{name:'Retry exact-title lookup',exact:true});
 await retryExact.waitFor();
 assert.match(await exact.locator('#abp-status').innerText(),/Exact-title lookup is unavailable/);
 assert.equal(new URL(exact.url()).searchParams.get('w'),'Hanuman Chalisa');
 assert.equal(await exact.locator('#abp-exact-source').isVisible(),true);
 assert.equal(await exact.getByRole('button',{name:'Search full catalogue',exact:true}).isVisible(),true);
 failShard=false;
 await retryExact.click();
 await exact.locator('#abp-results tr').first().waitFor({timeout:20000});
 assert.equal(await retryExact.isVisible(),false);
 await exact.goto(base+'find/?w=Hanuman+Chalisa&language=awadhi&country=in');
 await exact.locator('#abp-results tr').first().waitFor({timeout:55000});
 assert.equal(await exact.locator('#abp-lang option:checked').textContent(),'Awadhi');
 assert.match(await exact.locator('#abp-results tr').first().innerText(),/Awadhi/);
 assert.equal(new URL(exact.url()).searchParams.get('language'),'awadhi','opening a shared link does not rewrite it');
 await exactContext.close();
 console.log('PASS exact-title failure/retry and canonical case-insensitive Awadhi links');
}finally{await browser.close();}
