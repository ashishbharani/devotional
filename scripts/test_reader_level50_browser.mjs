/* Actual installed production artifact: read-only guest print witness controls. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const root=resolve(process.env.HDC_SITE_DIR||'site'),port=Number(process.env.HDC_LEVEL50_PORT||4401);
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_SITE_DIR:root,HDC_PREVIEW_PORT:String(port)},stdio:['ignore','pipe','inherit']});
await new Promise((r,j)=>{server.stdout.once('data',r);server.once('error',j)});
const base='http://127.0.0.1:'+port+'/devotional/',slug='kaivalya-upanishad';
const book=JSON.parse(readFileSync(resolve(root,'assets/reader-books',slug+'.json'),'utf8'));
const expected=book.chapters[0].passages, route=base+'reader/'+slug+'/chapter-1/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const blocked=url=>/assets\/reader-books\/(?:kaivalya-upanishad[^/]*|edition-sources-level50)\.json/.test(url);
try{
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(base).origin});
  await ctx.addInitScript(()=>{window.print=()=>{const p=document.querySelector('#dhc-passage-print');window.proof=p?{source:p.textContent,original:p.querySelector('.dhc-print-original')?.textContent}:null;};});
  let requests=[],errors=[];
  ctx.on('request',r=>requests.push(r.url()));
  await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  for(const n of [21,25,26]){
   const e=expected[n-1],url=route+(n===26?'part-2/':'')+'#'+e.id;
   const previous=new URL(p.url()),requested=new URL(url),response=await p.goto(url);
   if(response)assert(response.ok());
   else assert(previous.origin===requested.origin&&previous.pathname===requested.pathname&&previous.search===requested.search&&previous.hash!==requested.hash,'null navigation response is valid only for a changed same-document fragment');
   await p.waitForURL(url,{waitUntil:'commit',timeout:5000});
   assert.equal(p.url(),url,'exact requested passage URL/hash');
   assert.equal(await p.evaluate(()=>location.href),url,'exact committed document passage URL/hash');
   const v=p.locator('#'+e.id),t=v.locator(':scope>.hdc-verse');
   assert.equal(await t.evaluate(e=>Array.from(e.childNodes,n=>n.nodeName==='BR'?'\n':n.textContent).join('')),e.text);
   assert.equal(await t.getAttribute('lang'),'sa');assert.equal(await t.getAttribute('translate'),'no');
   const links=await v.locator('[data-reader-passage-source] a').evaluateAll(a=>a.map(x=>x.href));
   assert.equal(links.length,n===25?2:1);
   assert(links.every(a=>a.startsWith('https://archive.org/download/wg206/WG206-1925-TheSaivaUpanishads_text.pdf#page=')));
   assert.equal(await p.locator('[data-reader-transliteration]').count(),0);
   if(n===21)assert.match(await v.locator('h2').textContent(),/editorial locator; unnumbered in print/);
   await p.waitForFunction(()=>document.querySelector('[data-reader-select]')?.options.length>=1);
   await v.focus(); 
   if(n===25){
    await p.locator('[data-bookmark]').click();assert.equal(await p.locator('[data-bookmark]').getAttribute('aria-pressed'),'true');
    await p.reload();await p.waitForFunction(()=>document.querySelector('[data-bookmark]')?.getAttribute('aria-pressed')==='true');
    await v.focus();
   }
   await p.locator('[data-reader-options] summary').click();
   await p.locator('[data-reader-copy-full]').click();
   await p.waitForFunction(()=>/credits copied|credits from the box/.test(document.querySelector('[data-reader-status]')?.textContent||''));
   const fallback=p.locator('[data-reader-full-fallback]');
   const copied=await fallback.isVisible()?await fallback.locator('textarea').inputValue():await p.evaluate(()=>navigator.clipboard.readText());
   assert(copied.includes(e.text)&&copied.includes(book.license)&&links.every(a=>copied.includes(a)));
   await p.locator('[data-reader-print]').click();
   const printed=await p.evaluate(()=>window.proof);
   assert.equal(printed.original,e.text);assert(printed.source.includes(book.license)&&links.every(a=>printed.source.includes(a)));
   await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.evaluate(()=>document.body.setAttribute('data-md-color-scheme','abp-dark'));
   assert(await t.isVisible());assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.equal(p.url(),url,'passage URL preserved through bookmark, copy, print and appearance');
   assert.equal(await p.evaluate(()=>location.href),url,'document passage hash preserved after passage controls');
  }
  assert.deepEqual(errors,[]);assert(!requests.some(blocked));await ctx.close();
  console.log('PASS Adyar exact text, print locators, source copy/print, local bookmark, light/dark and no prefetch',width);
 }
 const c=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:850},serviceWorkers:'block'});
 const p=await c.newPage();await c.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 assert((await p.goto(route)).ok());assert.equal(await p.locator('[data-reader-passage]').count(),25);
 assert.equal(await p.locator('[data-reader-opening]').textContent(),'सह नाववतु—इति शान्तिः');
 assert((await p.goto(route+'part-2/')).ok());assert.equal(await p.locator('[data-reader-passage]').count(),1);
 await c.close();
 console.log('PASS complete original accessible without JS');
 const low=await browser.newContext({viewport:{width:390,height:850},serviceWorkers:'block',extraHTTPHeaders:{'Save-Data':'on'},reducedMotion:'reduce'});
 const l=await low.newPage();let lowRequests=[];low.on('request',r=>lowRequests.push(r.url()));
 await low.addInitScript(()=>{try{Object.defineProperty(navigator.connection,'saveData',{get:()=>true});}catch{}});
 await low.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 for(const u of [base,base+'find/',base+'library/',base+'reader/',route,route+'part-2/'])assert((await l.goto(u)).ok());
 assert(!lowRequests.some(blocked));await low.close();
 const offline=await browser.newContext({serviceWorkers:'allow',viewport:{width:390,height:850}});
 try{
   const p=await offline.newPage();await p.goto(base+'reader/');
   await p.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),{},{timeout:45000});
   const unseen=route+'part-2/',assets=['kaivalya-upanishad.json','kaivalya-upanishad-print-witness.json','edition-sources-level50.json'].map(a=>base+'assets/reader-books/'+a);
   for(const u of [route,unseen,...assets])assert.equal(await p.evaluate(async x=>Boolean(await caches.match(x)),u),false);
   assert(await p.evaluate(async u=>(await fetch(u)).ok,route));
   assert(await p.evaluate(async u=>Boolean(await caches.match(u)),route));
   for(const u of [unseen,...assets])assert.equal(await p.evaluate(async x=>Boolean(await caches.match(x)),u),false);
   await offline.setOffline(true);await p.goto(route+'#kaivalya-adyar-21');
   const v=p.locator('#kaivalya-adyar-21 > .hdc-verse');await v.waitFor();
   assert.equal(await v.evaluate(e=>Array.from(e.childNodes,n=>n.nodeName==='BR'?'\n':n.textContent).join('')),expected[20].text);
 }finally{await offline.close()}
 console.log('PASS Save-Data and unrelated requests remain on demand; installed PWA retains visited original but not unvisited/witness assets');
}finally{await browser.close();server.kill()}
