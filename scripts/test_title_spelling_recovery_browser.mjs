/* Hosted regression: real built Find and native header; no mocked index,
   no injected CSS, no account/provider requests. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright';
const site=resolve(process.env.HDC_SITE_DIR||'site');
const prefix='/devotional/';
const mime={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(!url.pathname.startsWith(prefix))return res.writeHead(404).end();
  let f=resolve(site,decodeURIComponent(url.pathname.slice(prefix.length)));
  if(f!==site&&!f.startsWith(site+sep))return res.writeHead(403).end();
  if((await stat(f)).isDirectory())f=resolve(f,'index.html');
  res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'}).end(await readFile(f));
 }catch{return res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port, url=origin+prefix+'find/';
const catalogue=JSON.parse(await readFile(resolve(site,'assets/i18n.json'),'utf8'));
const labels=catalogue.sections.find(s=>s.keys.includes('findPossibleTitle'));
const expected=code=>labels.values[code][labels.keys.indexOf('findPossibleTitle')];
const title='Botad Akshar Bhuvan', typo='Botad Aksar Bhuvan';
const rowMarker='.abp-search-reason[data-i18n="findPossibleTitle"]';
const fullMarker='#abp-results '+rowMarker;
// Exact existing catalogue location for HDL2-CWID-FD07516AA988F8BA034C.
const categoryHref=origin+prefix+'categories/03-traditions-sampradayas-panthas-and-lineages/swaminarayan/#kirtan';
const quickMarker='.abp-universal-overlay a:has([data-i18n="findPossibleTitle"],[data-i18n-message="findPossibleTitle"])';
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:width===390,reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   assert((await page.goto(url,{waitUntil:'domcontentloaded'})).ok());
   await page.waitForFunction(()=>window.abpI18n&&window.abpSearch);
   await page.evaluate(async()=>{await window.abpI18n.ready;await window.abpI18n.languageReady});
   const input=page.locator('#abp-q');
   await input.fill(typo);await input.press('Enter');
   await page.locator(fullMarker).first().waitFor({timeout:90000});
   assert.match(await page.locator('#abp-results tr').first().innerText(),/Botad Akshar Bhuvan/);
   assert.equal(await page.locator(fullMarker).first().textContent(),expected('en'));
   // Playwright's has locator is relative to each row, not the document;
   // repeating #abp-results inside it cannot match a descendant.
   const row=page.locator('#abp-results tr').filter({has:page.locator(rowMarker)}).first();
   assert.match(await row.innerText(),/Botad Akshar Bhuvan/);
   const resultLink=row.locator('.where > a').first();
   assert.equal(await resultLink.count(),1,'recovered row has its original catalogue link');
   assert.equal(await resultLink.getAttribute('href'),categoryHref);
   await resultLink.focus();
   assert(await resultLink.evaluate(e=>document.activeElement===e && e.getBoundingClientRect().width>0));
   await page.keyboard.press('Shift+Tab');
   assert(await row.evaluate(e=>e.contains(document.activeElement) && !document.activeElement.matches('.where > a')));
   await page.keyboard.press('Tab');
   assert(await resultLink.evaluate(e=>document.activeElement===e),'keyboard returns to the catalogue link');
   for(const code of Object.keys(labels.values)){
    await page.evaluate(async l=>{window.abpI18n.applyLanguage(l);await window.abpI18n.languageReady},code);
    await page.waitForFunction(({sel,value})=>document.querySelector(sel)?.textContent===value,{sel:fullMarker,value:expected(code)});
    assert.equal(await page.locator(fullMarker).first().evaluate(e=>e.closest('[lang]')?.lang),code);
   }
   await page.evaluate(async()=>{window.abpI18n.applyLanguage('en');await window.abpI18n.languageReady});
   await input.fill(title);await input.press('Enter');
   await page.waitForFunction(()=>[...document.querySelectorAll('#abp-results .abp-search-reason')].some(e=>/Exact work title|Exact catalogue title/.test(e.textContent)));
   assert.equal(await page.locator(fullMarker).count(),0,'exact result not relabelled');
   await input.fill('Hanuman');await input.press('Enter');
   await page.waitForFunction(()=>document.querySelector('#abp-search-identities')?.textContent.includes('Hanuman'));
   assert.equal(await page.locator(fullMarker).count(),0,'identity result not relabelled');
   if(width===1440){
    const headerInput=page.locator('.hdc-header .md-search__input');
    await headerInput.click();await headerInput.fill(typo);
    const quick=page.locator(quickMarker).first();
    await quick.waitFor({timeout:90000});
    assert.match(await quick.innerText(),/Botad Akshar Bhuvan/);
    assert((await quick.innerText()).includes(expected('en')));
    const originalHref=await quick.getAttribute('href');assert.equal(originalHref,categoryHref);
    for(const code of ['hi','ml','ta','en']){
     await page.evaluate(async l=>{window.abpI18n.applyLanguage(l);await window.abpI18n.languageReady},code);
     // Some language switches close/rebuild search. Re-open with actual input
     // only when needed; do not replace or inject the suggestion DOM.
     if(!(await headerInput.isVisible()))throw Error('Native desktop search lost on language switch');
     await headerInput.click();await headerInput.fill('');await headerInput.fill(typo);
     await quick.waitFor({timeout:30000});
     assert((await quick.innerText()).includes(expected(code)));
    }
    await headerInput.fill(title);
    await page.waitForFunction(()=>[...document.querySelectorAll('.abp-universal-overlay a')].some(e=>e.textContent.includes('Botad Akshar Bhuvan')&&e.href.includes('/categories/')));
    assert.equal(await page.locator(quickMarker).count(),0,'exact quick title unchanged');
    await headerInput.fill(typo);await quick.waitFor({timeout:30000});
    await page.keyboard.press('Tab');await quick.focus();
    assert(await quick.evaluate(e=>document.activeElement===e&&e.getBoundingClientRect().width>0));
    assert.equal(await quick.getAttribute('href'),originalHref);
    await page.keyboard.press('Enter');
    await page.waitForURL(u=>u.pathname===new URL(originalHref).pathname,{timeout:30000});
   }
   assert.deepEqual(errors,[]);
   console.log('PASS actual title recovery, 10 local labels, no exact/identity markers, keyboard',width);
  }finally{await context.close();}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
