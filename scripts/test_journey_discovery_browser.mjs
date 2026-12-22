import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const edition=JSON.parse(await readFile(new URL('../data/hdc-v15-edition.json',import.meta.url),'utf8'));
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'4336'},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined}),base='http://127.0.0.1:4336/devotional/';
const contrast=async page=>assert.ok(await page.locator('[data-journey],[data-discovery]').evaluate(root=>{
 const lum=c=>c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 const bg=lum(getComputedStyle(root).backgroundColor);
 return [...root.querySelectorAll('p,a,label,h2')].every(el=>{const fg=lum(getComputedStyle(el).color);return(Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)>=4.5;});
}),'new journey/discovery text meets 4.5:1');
await mkdir('work/journey-discovery',{recursive:true});
try{
 for(const width of [320,375,768,1024,1440])for(const theme of ['abp-light','abp-dark']){
  const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
  await context.addInitScript(()=>{localStorage.setItem('abp-japa-state-v1','{"count":24}');localStorage.setItem('hdc-reader-v1','{"bookmark":true}');});
  const page=await context.newPage(),errors=[],posts=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.postData())posts.push(r.postData());});
  await page.goto(base+'journeys/');await page.locator('[data-journey-japa]').filter({hasText:'24'}).waitFor();
  await page.evaluate(t=>document.body.setAttribute('data-md-color-scheme',t),theme);
  assert.equal(await page.locator('[data-share-page]').count(),0,'private journey excluded from sharing');
  assert.equal(await page.locator('[data-journey]').getAttribute('translate'),'no');
  await page.locator('[data-routine-name]').fill('Test-only quiet routine');await page.locator('[data-routine-minutes]').selectOption('10');
  await page.locator('[data-journal]').fill('Synthetic private note <script>window.bad=true</script>');
  await page.locator('[data-journey-save]').click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('hdc-journey-state-v1')).journal),'','no journal saved without opt-in');
  await page.locator('[data-journal-consent]').check();await page.locator('[data-journey-save]').click();
  await page.locator('[data-session-record]').click();assert.match(await page.locator('[data-journey-summary]').textContent(),/1 self-reported sessions/);
  await page.reload();assert.match(await page.locator('[data-journal]').inputValue(),/Synthetic private note/);
  assert.equal(await page.evaluate(()=>window.bad),undefined);
  assert.equal(await page.locator('[data-routine-name]').inputValue(),'Test-only quiet routine');
  assert.match(await page.locator('[data-routine-start]').getAttribute('href'),/reader\/$/);
  await page.evaluate(t=>document.body.setAttribute('data-md-color-scheme',t),theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await contrast(page);
  await page.locator('[data-routine-name]').focus();await page.keyboard.press('Tab');
  assert.equal(await page.locator('[data-routine-minutes]').evaluate(el=>document.activeElement===el&&el.matches(':focus-visible')),true);
  await page.screenshot({path:`work/journey-discovery/journey-${width}-${theme}.png`,fullPage:true});
  const journalPanel=page.locator('[data-journey-erase-panel="journal"]');
  const savedBeforeClear=await page.evaluate(()=>localStorage.getItem('hdc-journey-state-v1'));
  await page.locator('[data-journal-clear]').click();await journalPanel.waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('hdc-journey-state-v1')),savedBeforeClear,'first click cannot erase');
  assert.equal(await journalPanel.locator('[data-journey-erase-cancel]').evaluate(el=>el===document.activeElement),true,'safe cancel receives focus');
  for(const button of await journalPanel.getByRole('button').all()){const box=await button.boundingBox();assert.ok(box.width>=44&&box.height>=44&&box.x>=-1&&box.x+box.width<=width+1,'confirmation fits viewport');}
  await page.keyboard.press('Escape');assert.equal(await journalPanel.isVisible(),false);assert.equal(await page.locator('[data-journal-clear]').evaluate(el=>el===document.activeElement),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem('hdc-journey-state-v1')),savedBeforeClear,'Escape cancels without erasing');
  await page.locator('[data-journal-clear]').click();await journalPanel.getByRole('button',{name:'Confirm journal erasure'}).click();assert.equal(await page.locator('[data-journal]').inputValue(),'');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('hdc-journey-state-v1')).sessions.length),1);
  assert.equal(await page.evaluate(()=>localStorage.getItem('abp-japa-state-v1')),'{"count":24}');
  assert.equal(posts.some(p=>p.includes('Synthetic private note')),false,'journal never submitted by this tool');
  await page.goto(base+'explore/');await page.waitForFunction(count=>document.querySelector('[name="category"]')?.options.length===count,edition.category_count+1,{timeout:60000});
  await page.evaluate(t=>document.body.setAttribute('data-md-color-scheme',t),theme);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await contrast(page);
  await page.screenshot({path:`work/journey-discovery/explore-${width}-${theme}.png`,fullPage:true});
  await page.locator('[data-discovery] [name="w"]').fill('Shiva');await page.locator('[data-discovery] [name="category"]').selectOption('1');
  await page.getByRole('button',{name:'Search the existing collection',exact:true}).click();await page.waitForURL(/\/find\/\?/);
  await page.waitForFunction(()=>document.querySelector('#abp-results tr'));
  assert.equal(new URL(page.url()).searchParams.get('category'),'1');assert.equal(new URL(page.url()).searchParams.get('w'),'Shiva');
  assert.deepEqual(errors,[]);await context.close();console.log(`PASS journey/discovery ${width}px ${theme}`);
 }
 const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
 await page.goto(base+'categories/01-deities-sub-deities-and-divine-forms/ganesha/');
 const breadcrumb=await page.locator('script[type="application/ld+json"]').evaluateAll(nodes=>nodes.map(n=>JSON.parse(n.textContent)).find(o=>o['@type']==='BreadcrumbList'));
 assert.equal(breadcrumb.itemListElement.length,4);assert.equal(breadcrumb.itemListElement[3].item,'https://ashishbharani.github.io/devotional/categories/01-deities-sub-deities-and-divine-forms/ganesha/');
 await page.evaluate(()=>{Object.defineProperty(navigator,'share',{value:undefined,configurable:true});Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('blocked');}},configurable:true});});
 await page.locator('[data-share-page] summary').click();await page.locator('[data-page-share]').click();await page.locator('[data-page-share-link]:visible').waitFor();
 assert.equal(await page.locator('[data-page-share-link] input').inputValue(),page.url());
 const canonical=page.url(),anchor=await page.locator('[id^="work-HDL2-CWID-"]').first().getAttribute('id');
 assert.ok(anchor,'canonical work anchor exists');
 await page.evaluate(id=>{const url=new URL(location.href);url.searchParams.set('privateToken','synthetic-private');url.hash=id;history.replaceState(history.state,'',url);},anchor);
 await page.locator('[data-page-share]').click();await page.locator('[data-page-share-link]:visible').waitFor();
 const workShare=await page.locator('[data-page-share-link] input').inputValue();
 assert.equal(workShare,canonical+'#'+anchor,'share exact canonical work, omit unrelated query');
 await page.evaluate(()=>{const url=new URL(location.href);url.hash='synthetic-private-fragment';history.replaceState(history.state,'',url);});
 await page.locator('[data-page-share]').click();await page.locator('[data-page-share-link]:visible').waitFor();
 assert.equal(await page.locator('[data-page-share-link] input').inputValue(),canonical,'unknown fragment is omitted');
 await page.goto(base+'find/?w=Shiva&category=1&privateToken=synthetic-private');
 await page.waitForFunction(()=>document.querySelector('#abp-results tr'));
 await page.evaluate(()=>{Object.defineProperty(navigator,'share',{value:undefined,configurable:true});Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('blocked');}},configurable:true});});
 await page.locator('[data-share-page] summary').click();await page.locator('[data-page-share]').click();await page.locator('[data-page-share-link]:visible').waitFor();
 const shared=new URL(await page.locator('[data-page-share-link] input').inputValue());
 assert.equal(shared.searchParams.get('w'),'Shiva');assert.equal(shared.searchParams.get('category'),'1');assert.equal(shared.searchParams.has('privateToken'),false);
 await page.goto(base+'reader/bhagavad-gita/chapter-1/');
 assert.equal(await page.locator('[data-share-page]').count(),0,'Reader chapters use their dedicated private-safe sharing');
 assert.equal(await page.locator('[data-reader-share]').count(),1);
 await page.goto(base+'reader/bhagavad-gita/chapter-2/#gita-2-47');
 await page.locator('[data-reader-options] > summary').click();
 await page.evaluate(()=>{Object.defineProperty(navigator,'share',{value:undefined,configurable:true});Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true});});
 await page.locator('[data-reader-share]').click();
 await page.locator('[data-reader-link]:visible').waitFor();
 const verseShare=await page.locator('[data-reader-link] input').inputValue();
 assert.equal(verseShare,base+'reader/bhagavad-gita/chapter-2/#gita-2-47');
 for(const [url,id] of [[workShare,anchor],[verseShare,'gita-2-47']]){
  const visitor=await browser.newContext({serviceWorkers:'block',javaScriptEnabled:false,viewport:{width:390,height:844}});
  try {
   const landing=await visitor.newPage();
   assert((await landing.goto(url)).ok());
   assert.equal(new URL(landing.url()).hash,'#'+id);
   await landing.locator(`[id="${id}"]`).waitFor({state:'attached'});
  } finally {await visitor.close();}
 }
 await page.goto(base+'hindu-calendar/?date=2026-10-03');
 const dayLink=page.locator('a[href*="panchang/"][href*="date=2026-10-03"]').first();
 await dayLink.waitFor();
 const dayShare=new URL(await dayLink.getAttribute('href'),page.url());
 assert.equal(dayShare.pathname,new URL('panchang/',base).pathname);
 assert.deepEqual([...dayShare.searchParams], [['date','2026-10-03']]);
 const dateVisitor=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
 try {
  const landing=await dateVisitor.newPage();
  assert((await landing.goto(dayShare.href)).ok());
  await landing.waitForFunction(()=>document.querySelector('[data-panchang-date]')?.value==='2026-10-03' &&
    document.querySelector('[data-panchang-status]')?.dataset.state==='ready');
 } finally {await dateVisitor.close();}
 console.log('PASS actual shared work, verse and calendar-day links in separate fresh guest contexts');
 await page.evaluate(()=>localStorage.setItem('hdc-journey-state-v1','{bad-json'));
 await page.goto(base+'journeys/');assert.equal(await page.locator('[data-routine-minutes]').inputValue(),'5');
 await page.locator('[data-journal]').fill('Unsent synthetic draft');
 const other=await context.newPage();await other.goto(base+'journeys/');await other.locator('[data-routine-name]').fill('Other tab routine');await other.locator('[data-journey-save]').click();
 assert.equal(await other.evaluate(()=>localStorage.getItem('hdc-journey-state-v1')),'{bad-json','another tab must not silently repair or overwrite corrupt saved data');
 // Seed a separate valid external-change fixture; the app has no implicit repair action.
 await other.evaluate(()=>localStorage.setItem('hdc-journey-state-v1',JSON.stringify({name:'Other tab routine',minutes:5,journal:'',sessions:[]})));
 await page.bringToFront();
 await page.waitForFunction(()=>document.querySelector('[data-journey-status]').textContent.includes('draft has been kept'),null,{polling:100});
 assert.equal(await page.locator('[data-journal]').inputValue(),'Unsent synthetic draft');await other.close();
 await page.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='hdc-journey-state-v1')throw new Error('blocked');return set.call(this,k,v);};});
 await page.locator('[data-journey-save]').click();assert.match(await page.locator('[data-journey-status]').textContent(),/this visit only/);
 const storedBefore=await page.evaluate(()=>localStorage.getItem('hdc-journey-state-v1'));
 await page.locator('[data-session-record]').click();await page.locator('[data-session-record]').click();
 assert.match(await page.locator('[data-journey-summary]').textContent(),/2 self-reported sessions/,'failed writes retain successive session-only records');
 await page.locator('[data-routine-name]').fill('Session-only routine');await page.locator('[data-journey-save]').click();
 assert.equal(await page.locator('[data-journey-history] li').count(),2,'routine save preserves session-only history');
 await page.locator('[data-journal-clear]').click();
 assert.equal(await page.locator('[data-journey-history] li').count(),2,'journal clear preserves session-only history');
 assert.equal(await page.locator('[data-routine-name]').inputValue(),'Session-only routine');
 assert.equal(await page.evaluate(()=>localStorage.getItem('hdc-journey-state-v1')),storedBefore,'blocked persistence leaves previous saved state untouched');
 await context.close();console.log('PASS category breadcrumb, public manual-copy fallback and blocked journey storage');
}finally{await browser.close();server.kill();}
