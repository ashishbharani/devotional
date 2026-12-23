/* Actual installed-site native script, source credits, local reading and request boundaries. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream,readFileSync,statSync} from 'node:fs';
import {resolve,sep,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const site=resolve(process.env.HDC_SITE_DIR||'site'), basePath='/devotional/';
const mime={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.woff2':'font/woff2','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.txt':'text/plain;charset=utf-8','.wasm':'application/wasm'};
const server=createServer((req,res)=>{
 const u=new URL(req.url,'http://local');
 if(!u.pathname.startsWith(basePath))return res.writeHead(404).end();
 const p=decodeURIComponent(u.pathname.slice(basePath.length)), f=resolve(site,p.endsWith('/')||!p?p+'index.html':p);
 if(!f.startsWith(site+sep))return res.writeHead(404).end();
 try{if(!statSync(f).isFile())return res.writeHead(404).end();}catch{return res.writeHead(404).end();}
 res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});
 createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+basePath;
const PA='atharvaveda-paippalada', ML='adhyatma-ramayanam-kilippattu';
const raw=slug=>JSON.parse(readFileSync(resolve(site,'assets/reader-books',slug+'.json'),'utf8'));
const books=[raw(PA),raw(ML)], digest=s=>createHash('sha256').update(s).digest('hex');
const samples=books.map((book,index)=>{
 let selected;
 for(const chapter of book.chapters)for(const [i,p] of chapter.passages.entries()){
  if(!selected && (index===0 ? /\p{M}/u.test(p.text) : chapter.number===1 && i===1)){
   const part=Math.floor(i/25)+1;selected={book:book.id,lang:book.language,licence:book.license,p,route:'reader/'+book.id+'/chapter-'+chapter.number+'/'+(part>1?'part-'+part+'/':'')};
  }
 }
 assert.ok(selected); return selected;
});
const requestsBlocked=url=>/assets\/reader-books\/(?:atharvaveda-paippalada|adhyatma-ramayanam-kilippattu)[^/]*\.json/.test(url);
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try{
 for(const width of [320,390,768,1440]){
  const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(base).origin});
  await ctx.addInitScript(()=>{window.print=()=>{const p=document.querySelector('#dhc-passage-print');window.level10Print=p?{text:p.textContent,original:p.querySelector('.dhc-print-original')?.textContent,lang:p.querySelector('.dhc-print-original')?.lang}:null;};});
  let forbidden=[],errors=[];
  ctx.on('request',r=>{if(requestsBlocked(r.url()))forbidden.push(r.url());});
  await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  for(const sample of samples){
   assert((await p.goto(base+sample.route+'#'+sample.p.id)).ok());
   const verse=p.locator('#'+sample.p.id), original=verse.locator(':scope > .hdc-verse');
   await verse.waitFor();
   const value=await original.evaluate(el=>Array.from(el.childNodes,n=>n.nodeName==='BR'?'\n':n.textContent).join(''));
   assert.equal(value,sample.p.text);assert.equal(await original.getAttribute('lang'),sample.lang);
   assert.equal(await original.getAttribute('translate'),'no');
   assert.equal(await verse.getAttribute('data-reader-source-sha256'),digest(value));
   assert.equal(await p.locator('[data-reader-transliteration]').count(),0);
   await p.waitForFunction(()=>document.querySelector('[data-reader-select]')?.options.length>1);
   await verse.focus();
   await p.locator('[data-bookmark]').click();assert.equal(await p.locator('[data-bookmark]').getAttribute('aria-pressed'),'true');
   await p.reload();await p.waitForFunction(()=>document.querySelector('[data-bookmark]')?.getAttribute('aria-pressed')==='true');
   await verse.focus();await p.locator('[data-read]').click();assert.equal(await p.locator('[data-read]').getAttribute('aria-pressed'),'true');
   await p.locator('[data-reader-options] summary').click();
   await p.locator('[data-reader-copy-full]').click();
   await p.waitForFunction(()=>/credits copied|credits from the box/.test(document.querySelector('[data-reader-status]')?.textContent||''));
   const fallback=p.locator('[data-reader-full-fallback]');
   const copied=await fallback.isVisible()?await fallback.locator('textarea').inputValue():await p.evaluate(()=>navigator.clipboard.readText());
   assert.ok(copied.includes(sample.p.text));assert.ok(copied.includes(sample.licence));assert.ok(copied.includes('#'+sample.p.id));
   if(sample.book===ML){
    const links=await verse.locator('[data-reader-passage-source] a').evaluateAll(a=>a.map(x=>x.href));
    assert.equal(links.length,2);assert.ok(links[0].startsWith('https://ml.wikisource.org/w/index.php?oldid='));
    assert.ok(links[1].includes('&action=history'));assert.ok(links.every(link=>copied.includes(link)));
   }else assert.ok(!copied.includes('Script adaptation: Devanagari'));
   await p.locator('[data-reader-print]').click();
   const printed=await p.evaluate(()=>window.level10Print);
   assert.equal(printed.original,sample.p.text);assert.equal(printed.lang,sample.lang);assert.ok(printed.text.includes(sample.licence));
   await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
   const q=p.locator('[data-reader-query]');
   await q.fill(sample.p.text.split(/\s+/)[0]);assert.ok(await verse.isVisible());
   await q.fill('no-such-verse-9387452');await p.locator('[data-reader-empty]').waitFor();await q.fill('');
   for(const mode of ['abp-light','abp-dark']){
    await p.evaluate(m=>document.body.setAttribute('data-md-color-scheme',m),mode);
    await p.evaluate(()=>document.fonts.ready);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),sample.book+' page overflow at '+width+' '+mode);
    const box=await original.boundingBox();assert.ok(box&&box.width>0&&box.height>0);
   }
   const credits=p.locator('details').filter({has:p.getByText('Edition and reuse',{exact:true})});
   await credits.locator('summary').click();
   assert.ok(await credits.getByRole('link',{name:sample.book===PA?'Full scholarly apparatus (structured JSON)':'Pinned source revisions and contributor histories (JSON)'}).isVisible());
   assert.equal(forbidden.length,0,'Source data and apparatus must be on-demand');
  }
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log('PASS exact native originals, local read/bookmark, source copy and print, two themes, no source prefetch '+width+'px');
 }
 const restricted=await browser.newContext({viewport:{width:390,height:850},javaScriptEnabled:false,serviceWorkers:'block'});
 let forbidden=[];restricted.on('request',r=>{if(requestsBlocked(r.url()))forbidden.push(r.url());});
 await restricted.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 const pg=await restricted.newPage();
 for(const sample of samples){
  assert((await pg.goto(base+sample.route+'#'+sample.p.id)).ok());
  assert.ok(await pg.locator('#'+sample.p.id+' > .hdc-verse').isVisible());
  assert.ok(await pg.locator('a[href="#'+sample.p.id+'"]').count());
 }
 assert.equal(forbidden.length,0);await restricted.close();
 const low=await browser.newContext({viewport:{width:390,height:850},serviceWorkers:'block',extraHTTPHeaders:{'Save-Data':'on'},reducedMotion:'reduce'});
 await low.addInitScript(()=>{try{Object.defineProperty(navigator.connection,'saveData',{get:()=>true});}catch{}});
 let sourceRequests=[];low.on('request',r=>{if(requestsBlocked(r.url()))sourceRequests.push(r.url());});
 await low.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
 const l=await low.newPage();
 for(const route of ['','find/','tools/','library/','reader/',...samples.map(s=>s.route)]){
  assert((await l.goto(base+route)).ok());
 }
 assert.equal(sourceRequests.length,0,'Save-Data and unrelated surfaces must not fetch new source data or apparatus');
 await low.close();
 console.log('PASS no-JS reading and Save-Data/unrelated request boundaries');
 const offline=await browser.newContext({serviceWorkers:'allow',viewport:{width:390,height:850}});
 try{
  const page=await offline.newPage();
  await page.goto(base+'reader/');
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),{},{timeout:45000});
  const visited=samples.map(s=>base+s.route), unseen=base+'reader/'+PA+'/chapter-20/';
  const witnessAssets=[base+'assets/reader-books/'+PA+'-apparatus.json',base+'assets/reader-books/'+ML+'-revisions.json'];
  for(const url of [...visited,unseen,...witnessAssets])
   assert.equal(await page.evaluate(async u=>Boolean(await caches.match(u)),url),false,'New source/reading pages are not precached');
  for(const url of visited){
   assert.equal(await page.evaluate(async u=>(await fetch(u)).ok,url),true,'Actual instant-nav fetch');
   assert.equal(await page.evaluate(async u=>Boolean(await caches.match(u)),url),true,'Visited new Reader page retained');
  }
  for(const url of [unseen,...witnessAssets])
   assert.equal(await page.evaluate(async u=>Boolean(await caches.match(u)),url),false,'Unvisited pages and source witnesses remain on demand');
  await offline.setOffline(true);
  for(const sample of samples){
   await page.goto(base+sample.route+'#'+sample.p.id);
   const original=page.locator('#'+sample.p.id+' > .hdc-verse');
   await original.waitFor();
   assert.equal(await original.evaluate(e=>Array.from(e.childNodes,n=>n.nodeName==='BR'?'\n':n.textContent).join('')),sample.p.text);
  }
  console.log('PASS actual installed worker retains both visited new corpus pages offline, without precaching unvisited pages or witness assets');
 }finally{await offline.close();}
}finally{await browser.close();server.close();}
