import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream,statSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,sep,extname} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const roots=[resolve(process.env.HDC_SITE_DIR||'site'),...(process.env.HDC_BASE_SITE?[resolve(process.env.HDC_BASE_SITE)]:[])];
const type={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.json':'application/json'};
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(!url.pathname.startsWith('/devotional/'))return res.writeHead(404).end();
 const rel=decodeURIComponent(url.pathname.slice('/devotional/'.length));
 for(const root of roots){
  const file=resolve(root,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!file.startsWith(root+sep))continue;
  try{if(!statSync(file).isFile())continue}catch{continue}
  res.writeHead(200,{'Content-Type':type[extname(file)]||'application/octet-stream'});return createReadStream(file).pipe(res);
 }
 return res.writeHead(404).end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/devotional/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const route=base+'reader/isha-upanishad/chapter-1/';
const originalPackBytes=readFileSync('data/reader-translations-round1/isha-upanishad/en.json');
assert.equal(createHash('sha256').update(originalPackBytes).digest('hex'),'736064ce5803b7b3fea0cdbe041e18ecc25962925f312294ac0f2c215670d309');
const originalPack=JSON.parse(originalPackBytes);
try{
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:880},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url().includes('/reader-translations/'))requests.push(r.url())});
  const pack=await(await p.request.get(base+'assets/reader-translations/isha-upanishad/en.json')).json();
  assert.equal(Object.hasOwn(pack,'review'),false,'internal review metadata does not leave the public boundary');
  assert.equal(Object.hasOwn(pack,'reviewCohorts'),false);
  assert.deepEqual(Object.keys(pack.translations).sort(),Object.keys(originalPack.translations).sort());
  assert.ok(Object.hasOwn(pack.editionSources,originalPack.review.evidence));
  for(const [id,entry] of Object.entries(pack.translations)){
   assert.equal(entry.sourcePage,originalPack.review.evidence);
   assert.equal(entry.sourceSha256,originalPack.translations[id].sourceSha256);
   assert.equal(entry.text,originalPack.translations[id].text);
   assert.equal(entry.editionNote,originalPack.translations[id].editionNote);
  }
  await p.goto(route);
  const original=await p.locator('[data-reader-passage] .hdc-verse').allTextContents();
  assert.equal(original.length,18);
  const select=p.locator('[data-reader-parallel]');
  assert.equal(await select.inputValue(),'original');
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),0);
  assert.equal(requests.length,0);
  await select.selectOption('en');
  await p.waitForFunction(()=>document.querySelectorAll('[data-reader-translation]:not([hidden])').length===18);
  for(const [id,entry] of Object.entries(pack.translations)){
   const details=p.locator('#'+id+' [data-reader-translation]');
   assert.equal(await details.locator('[data-reader-translation-text]').textContent(),entry.text);
   assert.equal(await details.locator('summary').textContent(),'Historical English rendering');
   assert.equal(await details.locator('[data-reader-translation-context]').isVisible(),true);
   assert.equal(await details.locator('[data-reader-translation-context] a').getAttribute('href'),entry.sourcePage);
   assert.equal(await details.locator('strong').count(),entry.editionNote?1:0);
  }
  assert.equal(await p.locator('[data-reader-translation-context]:visible').count(),18);
  assert.deepEqual(await p.locator('[data-reader-passage] .hdc-verse').allTextContents(),original);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await select.selectOption('hi');
  await p.waitForFunction(()=>/No reviewed translations/.test(document.querySelector('[data-reader-translation-status]').innerText));
  assert.equal(await p.locator('[data-reader-translation-context]:visible').count(),0);
  await select.selectOption('en');
  await p.waitForFunction(()=>document.querySelectorAll('[data-reader-translation]:not([hidden])').length===18);
  assert.equal(requests.filter(x=>x.endsWith('/isha-upanishad/en.json')).length,1);
  await select.selectOption('original');
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),0);
  assert.deepEqual(await p.locator('[data-reader-passage] .hdc-verse').allTextContents(),original);
  assert.deepEqual(errors,[]);
  console.log('PASS '+width+'px: exact 18/18 English, 18 credits, 5 notes, original restoration, language/cache gate, no overflow or JS errors');
  await ctx.close();
 }
 const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800}});
 const p=await ctx.newPage();
 await p.goto(route);
 assert.equal(await p.locator('[data-reader-passage] .hdc-verse').count(),18);
 const disclosures=p.locator('noscript details').filter({has:p.getByText('Historical English rendering',{exact:true})});
 assert.equal(await disclosures.count(),18);
 await disclosures.last().locator('summary').click();
 assert.equal(await disclosures.last().locator('.hdc-reader-credit').isVisible(),true);
 assert.match(await disclosures.last().locator('.hdc-reader-credit').textContent(),/M\. Hiriyanna, 1911/);
 assert.equal(await p.locator('[data-reader-translation]:visible').count(),0);
 console.log('PASS no-JavaScript 18 original passages and 18 historical rendering disclosures');
 await ctx.close();
 if(!process.env.HDC_BASE_SITE){
  const p=await browser.newPage();
  await p.goto(base+'reader/editions/isha-english/');
  const review=await p.locator('main').innerText();
  assert.match(review,/No independent scholarly certification/);
  assert.match(review,/interpretive choices are retained explicitly and not described as literal concordance/);
  assert(!/site owner approved|On 25 December 2026|receiving a review copy/i.test(review),'public source page omits internal approval procedure while retaining limitations');
  assert.match(review,/Verse 14/);
  assert(!/Sentinel_|chatgpt\.com\/c\//i.test(review));
  assert.equal(await p.locator('a[href*="isavasyopanishad00sank"]').count(),1);
  assert.equal(await p.locator('a[href*="CompleteWorksOfSriSankaracharyaIn20Volumes1910Edition"]').count(),1);
  await p.close();
  console.log('PASS compiled review evidence, primary scan links and private receipt excluded');
 }
}finally{await browser.close();server.close()}
