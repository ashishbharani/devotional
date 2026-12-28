import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream, statSync, readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve, sep, extname} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const site=resolve(process.env.HDC_SITE_DIR||'site');
const type={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.json':'application/json'};
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(!url.pathname.startsWith('/devotional/'))return res.writeHead(404).end();
 const rel=decodeURIComponent(url.pathname.slice('/devotional/'.length));
 const file=resolve(site,rel.endsWith('/')||!rel?rel+'index.html':rel);
 if(!file.startsWith(site+sep))return res.writeHead(404).end();
 try{if(!statSync(file).isFile())return res.writeHead(404).end()}catch{return res.writeHead(404).end()}
 res.writeHead(200,{'Content-Type':type[extname(file)]||'application/octet-stream'});createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/devotional/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try {
 const verseURL=base+'reader/bhagavad-gita/chapter-2/#gita-2-47';
 const packPath='assets/reader-translations/bhagavad-gita/en.json';
 const basePackBytes=readFileSync('data/reader-translations-round1/bhagavad-gita/en.json');
 const ch2PackBytes=readFileSync('data/reader-translations-round1/bhagavad-gita/cohorts/chapter-2-en.json');
 assert.equal(createHash('sha256').update(basePackBytes).digest('hex'),'312c3a241ae4a8b73be8eba5b035c6e5741a3633f726e89335e61e20e8ad89b5');
 assert.equal(createHash('sha256').update(ch2PackBytes).digest('hex'),'693be2c0365d69bd916376ed140c20f302f09a6e62a4f9e849e553aa52a77a40');
 const sourcePacks=[JSON.parse(basePackBytes),JSON.parse(ch2PackBytes)];
 for(const width of [320,390,1440]){
  const context=await browser.newContext({viewport:{width,height:880},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const p=await context.newPage(),errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url().includes('/reader-translations/'))requests.push(r.url());});
  const pack=await(await p.request.get(base+packPath)).json();
  assert.equal(Object.hasOwn(pack,'review'),false,'internal review metadata does not leave the public boundary');
  assert.equal(Object.hasOwn(pack,'reviewCohorts'),false);
  assert.equal(Object.keys(pack.translations).length,582);
  for(const sourcePack of sourcePacks){
   assert.ok(Object.hasOwn(pack.editionSources,sourcePack.review.evidence));
   for(const [id,original] of Object.entries(sourcePack.translations)){
    const entry=pack.translations[id];assert.ok(entry,id);
    assert.equal(entry.sourcePage,sourcePack.review.evidence);
    assert.equal(entry.sourceSha256,original.sourceSha256);
    assert.equal(entry.text,original.text);
    assert.equal(entry.editionNote,original.editionNote);
    assert.equal(Object.hasOwn(entry,'reviewId'),false);
   }
  }
  for(const n of [3,26,33,41,64])assert(!Object.hasOwn(pack.translations,'gita-2-'+n));
  await p.goto(verseURL);
  const selector=p.locator('[data-reader-parallel]');
  const verse=p.locator('#gita-2-47'), original=verse.locator('p.hdc-verse');
  const translated=verse.locator('[data-reader-translation]');
  const source=await original.textContent();
  assert.equal(await selector.inputValue(),'original');
  assert.equal(requests.length,0);
  assert.equal(await translated.isVisible(),false);
  await selector.selectOption('en');
  await translated.waitFor({state:'visible'});
  assert.equal(await original.textContent(),source);
  assert.equal(await translated.locator('[data-reader-translation-text]').textContent(),pack.translations['gita-2-47'].text);
  assert.equal(await translated.locator('[data-reader-translation-text]').getAttribute('lang'),'en');
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),67);
  for(const n of [3,26,33,41,64])assert.equal(await p.locator('#gita-2-'+n+' [data-reader-translation]').isVisible(),false);
  const v46=p.locator('#gita-2-46 [data-reader-translation]');
  assert.equal(await v46.locator('[data-reader-translation-text]').textContent(),pack.translations['gita-2-46'].text);
  assert.match(await v46.locator('[data-reader-translation-context]').textContent(),/Edition note:/);
  assert(await v46.locator('a[href*="gita-chapter-2-english"]').count());
  const geometry=await verse.evaluate(a=>{
   const one=a.querySelector('.hdc-verse').getBoundingClientRect(), two=a.querySelector('[data-reader-translation]').getBoundingClientRect();
   return {one:{top:one.top,bottom:one.bottom,right:one.right},two:{top:two.top,left:two.left},layout:getComputedStyle(a).display};
  });
  if(width>=1200){
    assert.equal(geometry.layout,'grid');
    assert(geometry.two.left>=geometry.one.right-1 && Math.abs(geometry.two.top-geometry.one.top)<40,JSON.stringify(geometry));
  }else assert(geometry.two.top>=geometry.one.bottom-1,JSON.stringify(geometry));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await translated.getByRole('link',{name:'Annie Besant, 1922 · Edition and source'}).click();
  await p.waitForURL(base+'reader/review/gita-2-47/');
  assert.match(await p.locator('main').innerText(),/does not cover other verses/);
  assert(!/Sentinel_|chatgpt\.com\/c\//i.test(await p.locator('article').innerText()));
  await p.getByRole('link',{name:'Return to Bhagavad Gita 2.47'}).click();
  await p.waitForURL(verseURL);
  await selector.selectOption('hi');
  await p.waitForFunction(()=>/No reviewed translations/.test(document.querySelector('[data-reader-translation-status]').innerText));
  assert.equal(await translated.isVisible(),false);
  await selector.selectOption('en');
  await translated.waitFor({state:'visible'});
  await selector.selectOption('original');
  assert.equal(await translated.isVisible(),false);
  assert(await original.isVisible());
  await p.goto(base+'reader/bhagavad-gita/chapter-3/#gita-3-1');
  const ch3Selector=p.locator('[data-reader-parallel]');
  await ch3Selector.selectOption('en');
  const v3=p.locator('#gita-3-1');
  await v3.locator('[data-reader-translation]').waitFor({state:'visible'});
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),40);
  assert.equal(await v3.locator('[data-reader-translation-text]').textContent(),pack.translations['gita-3-1'].text);
  for(const n of [19,20,39])assert.equal(await p.locator('#gita-3-'+n+' [data-reader-translation]').isVisible(),false);
  const v32=p.locator('#gita-3-2 [data-reader-translation]');
  assert.match(await v32.locator('[data-reader-translation-context]').textContent(),/Edition note:/);
  assert(await v32.locator('a[href*="gita-chapter-3-english"]').count());
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.goto(base+'reader/bhagavad-gita/chapter-4/#gita-4-1');
  await p.locator('[data-reader-parallel]').selectOption('en');
  const v4=p.locator('#gita-4-1');
  await v4.locator('[data-reader-translation]').waitFor({state:'visible'});
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),38);
  assert.equal(await v4.locator('[data-reader-translation-text]').textContent(),pack.translations['gita-4-1'].text);
  for(const n of [19,22,29,39])assert.equal(await p.locator('#gita-4-'+n+' [data-reader-translation]').isVisible(),false);
  assert.match(await v4.locator('[data-reader-translation-context]').textContent(),/Edition note:/);
  assert(await v4.locator('a[href*="gita-chapter-4-english"]').count());
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  for(const [ch,count,held,note] of [[5,27,[8, 18],1],[6,36,[6, 7, 8, 11, 12, 13, 19, 25, 33, 35, 43],1],[7,24,[5, 8, 11, 14, 25, 29],1],[8,23,[2, 4, 7, 18, 28],1]]){
   await p.goto(base+'reader/bhagavad-gita/chapter-'+ch+'/#gita-'+ch+'-1');
   await p.locator('[data-reader-parallel]').selectOption('en');
   const v=p.locator('#gita-'+ch+'-1');
   await v.locator('[data-reader-translation]').waitFor({state:'visible'});
   assert.equal(await p.locator('[data-reader-translation]:visible').count(),count);
   assert.equal(await v.locator('[data-reader-translation-text]').textContent(),pack.translations['gita-'+ch+'-1'].text);
   for(const n of held)assert.equal(await p.locator('#gita-'+ch+'-'+n+' [data-reader-translation]').isVisible(),false);
   const noteElement=p.locator('#gita-'+ch+'-'+note+' [data-reader-translation-context]');
   assert.match(await noteElement.textContent(),/Edition note:/);
   assert(await noteElement.locator('a[href*="gita-chapter-'+ch+'-english"]').count());
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('PASS '+width+'px actual Gita 2.47: original only default, exact English, partial coverage, attribution/privacy, original restoration and review route');
 }
 const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:800}});
 await nojs.goto(verseURL);
 assert(await nojs.locator('#gita-2-47 p.hdc-verse').isVisible());
 assert.equal(await nojs.locator('[data-reader-parallel]').isVisible(),false);
 assert.equal(await nojs.locator('#gita-2-47 [data-reader-translation]').isVisible(),false);
 await nojs.close();
 console.log('PASS no-JS canonical original and hidden interactive controls');
}finally{await browser.close();server.close()}
