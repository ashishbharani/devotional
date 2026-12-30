import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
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
try{
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:880},serviceWorkers:'block',reducedMotion:'reduce'});
  const external=[];
  await ctx.route('**/*',r=>{
   if(r.request().url().startsWith(base))return r.continue();
   external.push(new URL(r.request().url()).origin);return r.abort();
  });
  // Capture the language when component text actually changes, not after
  // the asynchronous implicit translation observer can repair a tag.
  await ctx.addInitScript(()=>{
   const descriptor=Object.getOwnPropertyDescriptor(Node.prototype,'textContent');
   window.__ishaLanguageWrites=[];
   Object.defineProperty(Node.prototype,'textContent',{...descriptor,set(value){
    if(this.matches?.('[data-reader-translation-status], [data-reader-translation] > summary')){
     window.__ishaLanguageWrites.push({id:this.closest('[data-reader-passage]')?.id||'status',
      language:this.closest('[lang]')?.lang||document.documentElement.lang,
      explicit:this.getAttribute('lang'),translate:this.getAttribute('translate'),value:String(value)});
    }
    descriptor.set.call(this,value);
   }});
  });
  const p=await ctx.newPage(),errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url().includes('/reader-translations/'))requests.push(r.url())});
  const pack=await(await p.request.get(base+'assets/reader-translations/isha-upanishad/en.json')).json();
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
   assert.equal(await details.locator('[data-reader-translation-context] a').getAttribute('href'),pack.review.evidence);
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
  // Full production-profile mixed interface/reading languages on the actual
  // reviewed Isha edition. A new document starts with the native summary text.
  await p.waitForFunction(()=>window.abpI18n&&document.querySelector('.abp-language-btn:not(:disabled)'));
  await p.evaluate(()=>window.abpI18n.applyLanguage('ta'));
  const beforeReload=requests.length,fresh=await p.reload();
  assert(fresh?.ok());assert.equal(p.url(),route);
  const status=p.locator('[data-reader-translation-status]');
  await p.waitForFunction(()=>document.documentElement.lang==='ta'&&window.abpI18n&&document.querySelector('.abp-language-btn:not(:disabled)'));
  assert.equal(await select.inputValue(),'original');
  await status.filter({hasText:'Showing original text only. No Reader translation was requested.'}).waitFor();
  const witness=async(id,value,language)=>{
   const writes=await p.evaluate(({id,value})=>window.__ishaLanguageWrites.filter(row=>row.id===id&&row.value===value),{id,value});
   assert.ok(writes.length,'actual language-before-text witness '+id);
   assert.deepEqual(writes.map(({language,explicit,translate})=>[language,explicit,translate]).at(-1),[language,language,'no']);
  };
  await witness('status','Showing original text only. No Reader translation was requested.','en');
  assert.equal(await status.getAttribute('lang'),'en');
  assert.equal(requests.length,beforeReload,'original-only mode does not request translation files');
  await select.focus();
  await select.selectOption('en');
  await p.waitForFunction(()=>document.querySelectorAll('[data-reader-translation]:not([hidden])').length===18);
  assert(await select.evaluate(el=>el===document.activeElement),'visible reading selector retains focus');
  for(const [id,entry] of Object.entries(pack.translations)){
   const details=p.locator('#'+id+' [data-reader-translation]');
   assert.equal(await details.locator('summary').textContent(),'Historical English rendering');
   assert.equal(await details.locator('summary').getAttribute('lang'),'en');
   await witness(id,'Historical English rendering','en');
   assert.equal(await details.locator('[data-reader-translation-text]').textContent(),entry.text);
   assert.equal(await details.locator('[data-reader-translation-text]').getAttribute('lang'),'en');
   assert.equal(await details.locator('[data-reader-translation-text]').getAttribute('translate'),'no');
   assert.equal(await details.locator('[data-reader-translation-context]').isVisible(),true);
  }
  const coverage=await p.evaluate(()=>window.abpI18n.t('readerPageCoverage')+' '+(18).toLocaleString('ta')+'/'+(18).toLocaleString('ta'));
  assert.equal(await status.textContent(),coverage);
  await witness('status',coverage,'ta');
  assert.equal(await status.getAttribute('lang'),'ta');
  await select.selectOption('hi');
  await p.waitForFunction(()=>document.querySelector('[data-reader-translation-status]').textContent===window.abpI18n.t('readerMissing'));
  await witness('status',await status.textContent(),'ta');
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),0);
  assert.equal(await p.locator('[data-reader-translation-context]:visible').count(),0);
  assert.deepEqual(await p.locator('[data-reader-passage] .hdc-verse').allTextContents(),original);
  assert.ok(await p.locator('[data-reader-passage] .hdc-verse').evaluateAll(rows=>rows.every(row=>row.getAttribute('translate')==='no'&&/^sa(?:-|$)/.test(row.lang))));
  await select.selectOption('original');
  assert.equal(await status.getAttribute('lang'),'en');
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),0);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(external,[],'guest historical language switches contact no external provider');
  assert.deepEqual(errors,[]);
  console.log('PASS '+width+'px: Tamil interface, synchronous English original-only and 18 historical summary labels, exact English rendering, localized coverage/missing, preserved originals and keyboard focus');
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
  assert.match(review,/human editorial approval, not independent scholarly certification/);
  assert.match(review,/Verse 14/);
  assert(!/Sentinel_|chatgpt\.com\/c\//i.test(review));
  assert.equal(await p.locator('a[href*="isavasyopanishad00sank"]').count(),1);
  assert.equal(await p.locator('a[href*="CompleteWorksOfSriSankaracharyaIn20Volumes1910Edition"]').count(),1);
  await p.close();
  console.log('PASS compiled review evidence, primary scan links and private receipt excluded');
 }
}finally{await browser.close();server.close()}
