import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile, readdir } from 'node:fs/promises';
const {chromium} = createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || 'playwright');
const data = JSON.parse(await readFile('site/assets/reader-first-lines.json', 'utf8'));
assert.deepEqual([data.openings.filter(a=>a[0]==='bhagavad-gita').length,
  data.openings.filter(a=>a[0]==='hanuman-chalisa').length],[701,43]);
for (const [,route,id] of data.openings) {
  const html = await readFile(`site/reader/${route}index.html`,'utf8');
  assert.ok(html.includes(`id="${id}"`),id);
}
// All regional shards are independently bounded, contain exact source anchors,
// and are selected by content-addressed paths rather than by arbitrary URLs.
const shardNames=await readdir('site/assets/reader-openings');
const regional=[];
const seen=new Set();
const escapeHtml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#x27;');
const normalizeRegional=s=>String(s).normalize('NFC').replace(/[^\p{L}\p{M}\u200c\u200d]+/gu,' ').trim();
const anchorPages=new Map();
for(const name of shardNames){
 const raw=await readFile('site/assets/reader-openings/'+name,'utf8');
 const shard=JSON.parse(raw);
 assert.equal(shard.schema,2);assert(Buffer.byteLength(raw)<=167*1024);
 if(shard.language==='sa'){
  const [license,url]=shard.book==='kaivalya-upanishad'?['Public domain (historical Sanskrit text)','https://creativecommons.org/publicdomain/mark/1.0/']:['aitareya-upanishad','isha-upanishad','kena-upanishad','mundaka-upanishad'].includes(shard.book)?['CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/']:['CC0 1.0 Universal','https://creativecommons.org/publicdomain/zero/1.0/'];
  assert.equal(shard.edition.license,license);assert.equal(shard.edition.licenseUrl,url);
 }else if(shard.language==='sa-Latn'){
  assert.equal(shard.edition.license,'CC BY-NC-SA 4.0');
  assert.equal(shard.edition.licenseUrl,'https://creativecommons.org/licenses/by-nc-sa/4.0/');
 }else{
  assert.equal(shard.edition.license,'CC BY-SA 4.0');
  assert.equal(shard.edition.licenseUrl,'https://creativecommons.org/licenses/by-sa/4.0/');
 }
 assert.match(shard.edition.sourceSha256,/^[a-f0-9]{64}$/);
 assert(shard.total>=shard.openings.length);
 for(const [book,route,id,label,opening] of shard.openings){
  assert.equal(book,shard.book);assert(!seen.has(id));seen.add(id);
  if(!anchorPages.has(route))anchorPages.set(route,await readFile('site/reader/'+route+'index.html','utf8'));
  const html=anchorPages.get(route);
  const start=html.indexOf('id="'+id+'"');
  assert(start>=0,id);
  const unit=html.slice(start,html.indexOf('</article>',start));
  const marker='class="hdc-verse notranslate" lang="'+shard.language+'" translate="no">';
  assert(unit.includes(marker),id);
  const openingHtml=unit.split(marker)[1].replace(/^(?:<br>)*[\s]*/,'');
  assert(openingHtml.startsWith(escapeHtml(opening)),id);
 }
 regional.push({name,shard});
}
assert.equal(regional.length,19);
assert.equal(regional.filter(x=>!["sa","sa-Latn"].includes(x.shard.language)).reduce((n,x)=>n+x.shard.total,0),1921);
assert.equal(regional.filter(x=>x.shard.language==="sa").reduce((n,x)=>n+x.shard.total,0),315);
assert.equal(regional.filter(x=>x.shard.language==="sa-Latn").reduce((n,x)=>n+x.shard.total,0),237);
assert.equal(seen.size,2293);
const sample=['tiruppavai','gunamala','adhyatma-ramayanam-kilippattu','manache-shlok','kaivalya-upanishad','narayana-upanishad','shvetashvatara-upanishad','aitareya-upanishad','isha-upanishad','kena-upanishad','mundaka-upanishad','katha-upanishad','prashna-upanishad','taittiriya-upanishad'].map(book=>{
 const choice=regional.find(x=>x.shard.book===book);
 const entry=choice.shard.openings.find(row=>{
  const query=normalizeRegional(row[4]).split(' ').slice(0,2).join(' ');
  return choice.shard.openings.filter(r=>normalizeRegional(r[4])===query||normalizeRegional(r[4]).startsWith(query+' ')).length<=12;
 });
 assert(entry);return {...choice,entry,query:normalizeRegional(entry[4]).split(' ').slice(0,2).join(' ')};
});
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'4319'},stdio:['ignore','pipe','inherit']});
await new Promise((res,rej)=>{server.stdout.once('data',res);server.once('error',rej);});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try {
 const url='http://127.0.0.1:4319/devotional/find/';
 for (const width of [320,1440]) {
   const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'});
   let fail=true, requests=0;
   await ctx.route('**/reader-first-lines.json',route=>{
     requests++;
     return fail ? route.abort() : route.continue();
   });
   await ctx.route('**/works-index.json', route=>route.abort());
   const page=await ctx.newPage();
   await page.goto(url,{waitUntil:'domcontentloaded'});
   const panel=page.locator('#reader-first-line');
   await panel.getByText('Find a verse by its first line',{exact:true}).click();
   const input=panel.getByRole('searchbox'), status=panel.getByRole('status');
   const submit=panel.getByRole('button',{name:'Find verse'});
   assert.equal(requests,0,'no load on opening');
   await input.fill('karma');
   await submit.click();
   await status.getByText('Enter at least two words in Devanagari.').waitFor();
   assert.equal(requests,0,'invalid input must not fetch');
   await input.fill('कर्मण्येवाधिकारस्ते मा');
   await input.press('Enter');
   await status.getByText('Verse lookup could not load.',{exact:false}).waitFor();
   assert.equal(requests,1);
   fail=false;
   await input.press('Enter');
   const gita=panel.getByRole('link',{name:'Bhagavad Gita 2.47'});
   await gita.waitFor();
   assert.ok((await gita.getAttribute('href')).endsWith('/reader/bhagavad-gita/chapter-2/#gita-2-47'));
   await input.fill('श्रीगुरु चरन');
   await submit.click();
   const chalisa=panel.getByRole('link',{name:'Hanuman Chalisa · Doha 1',exact:true});
   await chalisa.waitFor();
   assert.ok((await chalisa.getAttribute('href')).endsWith('/reader/hanuman-chalisa/chapter-1/#chalisa-doha-1'));
   await input.fill('जय हनुमान ज्ञान गुन');
   await submit.click();
   const chaupai=panel.getByRole('link',{name:'Hanuman Chalisa · Chaupai 1',exact:true});
   await chaupai.waitFor();
   assert.ok((await chaupai.getAttribute('href')).endsWith('/reader/hanuman-chalisa/chapter-1/#chalisa-chaupai-1'));
   const renderedWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
   assert.ok(renderedWidth<=width+1,'no horizontal overflow');
   await input.fill('अज्ञात शब्द परीक्षण');
   await submit.click();
   await status.getByText('No opening matches.',{exact:false}).waitFor();
   assert.equal(await panel.locator('[data-first-line-results] li').count(),0);
   assert.equal(requests,2,'successful response reused for new local queries');
   assert.equal(page.url(),url,'query not placed into URL');
   await input.fill('धर्मक्षेत्रे कुरुक्षेत्रे');
   await input.press('Enter');
   const opening=panel.getByRole('link',{name:'Bhagavad Gita 1.1',exact:true});
   await opening.click();
   await page.locator('#gita-1-1').waitFor();
   assert.ok(page.url().endsWith('/reader/bhagavad-gita/chapter-1/#gita-1-1'));
   await ctx.close();
   console.log(`PASS ${width}px first-line, lazy/offline retry, original edition anchors and input privacy`);
 }
 // Native-script selection and no new data before explicit valid submit.
 for(const width of [320,390,768,1440]){
  const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
  const requests=[];let block=false;
  await ctx.route('**/assets/reader-openings/**',r=>{requests.push(r.request().url());return block?r.abort():r.continue();});
  await ctx.route('**/works-index.json',r=>r.abort());
  const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url,{waitUntil:'domcontentloaded'});
  const panel=p.locator('#reader-first-line'),select=panel.locator('[data-first-line-book]');
  await panel.locator('summary').click();
  const input=panel.getByRole('searchbox'),submit=panel.getByRole('button',{name:'Find verse'}),status=panel.getByRole('status');
  assert.equal(requests.length,0);
  for(const {name,shard,entry,query} of sample){
   const before=requests.length;
   await select.selectOption('assets/reader-openings/'+name);
   assert.equal(requests.length,before,'selecting a scope must not fetch');
   await input.fill(shard.language==='sa-Latn'?'देव भाषा':'Latin words');await input.press('Enter');
   await status.getByText(/Enter at least two original words/).waitFor();assert.equal(requests.length,before);
   if(width===320 && shard.book==='tiruppavai'){
    block=true;await input.fill(query);await input.press('Enter');
    await status.getByText('Verse lookup could not load.',{exact:false}).waitFor();
    assert.equal(requests.length,before+1);block=false;
   }
   const expected=requests.length;
   await input.fill(query.normalize('NFD'));await input.press('Enter');
   const result=panel.locator('li a[href$="/reader/'+entry[1]+'#'+entry[2]+'"]');
   await result.waitFor();
   assert.equal(requests.length,expected+1);
   assert(requests.at(-1).endsWith('/assets/reader-openings/'+name));
   const excerpt=result.locator('..').locator('p');
   assert.equal(await excerpt.getAttribute('lang'),shard.language);
   assert.equal(await excerpt.textContent(),entry[4]);
   const credit=panel.locator('[data-first-line-credit]');
   assert(await credit.isVisible());assert((await credit.textContent()).includes(shard.edition.credit));
   assert.equal(await credit.getByRole('link',{name:shard.edition.license}).getAttribute('href'),shard.edition.licenseUrl);
   await input.fill((query+' ').repeat(3).trim());await input.press('Enter');
   await status.getByText('No opening matches in this selection.',{exact:false}).waitFor();
   assert.equal(requests.length,expected+1,'use same selected shard locally');
   assert.equal(await panel.locator('[data-first-line-results] li').count(),0);
   await input.fill(query);await input.press('Enter');await result.waitFor();
   if(width===390){await result.click();await p.waitForURL('**/reader/'+entry[1]+'#'+entry[2]);await p.locator('#'+entry[2]).waitFor({state:'attached'});await p.goto(url);await panel.locator('summary').click();}
  }
  assert.equal(p.url(),url,'private input never enters page URL');
  await p.evaluate(()=>document.fonts.ready);
  if(width!==390)await panel.locator('[data-first-line-credit] .abp-feedback-report').last().waitFor();
  await p.locator('#reader-first-line [data-first-line-form]').waitFor({state:'visible'});
  const geometry=await panel.evaluate(e=>({overflow:document.documentElement.scrollWidth-innerWidth,
    controls:[...e.querySelectorAll('input,select,button')].map(x=>x.getBoundingClientRect().height)}));
  assert(geometry.overflow<=1);assert(geometry.controls.every(h=>h>=44),JSON.stringify({width,geometry}));
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log('PASS regional original script scopes, exact anchors, selective request, retry, no-match, privacy and 44px control geometry',width);
 }
 // Existing runtime cache, never first-install prefetch of opening shards.
 const offline=await browser.newContext({serviceWorkers:'allow',viewport:{width:390,height:850}});
 try{
  const p=await offline.newPage();await p.goto(url);
  await p.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),{},{timeout:45000});
  await p.reload();await p.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  const first=sample[0],second=sample[1];
  const shardURL=x=>new URL('../assets/reader-openings/'+x.name,url).href;
  for(const x of sample)assert.equal(await p.evaluate(async u=>Boolean(await caches.match(u)),shardURL(x)),false,'no first-install shard prefetch');
  const panel=p.locator('#reader-first-line');await panel.locator('summary').click();
  await panel.locator('[data-first-line-book]').selectOption('assets/reader-openings/'+first.name);
  await panel.getByRole('searchbox').fill(first.query);await panel.getByRole('searchbox').press('Enter');
  await panel.locator('[data-first-line-results] li a').first().waitFor();
  await p.waitForFunction(async u=>Boolean(await caches.match(u)),shardURL(first));
  assert.equal(await p.evaluate(async u=>Boolean(await caches.match(u)),shardURL(second)),false);
  await offline.setOffline(true);await p.reload();await panel.locator('summary').click();
  await panel.locator('[data-first-line-book]').selectOption('assets/reader-openings/'+first.name);
  await panel.getByRole('searchbox').fill(first.query);await panel.getByRole('searchbox').press('Enter');
  await panel.locator('[data-first-line-results] li a').first().waitFor();
  await panel.locator('[data-first-line-book]').selectOption('assets/reader-openings/'+second.name);
  await panel.getByRole('searchbox').fill(second.query);await panel.getByRole('searchbox').press('Enter');
  await panel.getByRole('status').getByText('Verse lookup could not load.',{exact:false}).waitFor();
  console.log('PASS installed offline visited shard and honest unvisited unavailable result');
 }finally{await offline.close()}
 const nojs=await browser.newContext({javaScriptEnabled:false});
 const page=await nojs.newPage();
 await page.goto(url);
 await page.locator('#reader-first-line summary').click();
 assert.equal(await page.locator('[data-first-line-form]').isVisible(),false);
 await page.locator('#reader-first-line').getByRole('link',{name:'Browse Sacred Reader'}).waitFor();
 for(const {shard} of sample)await page.locator('#reader-first-line a[href$="reader/'+shard.book+'/"]').waitFor();
 console.log('PASS no-JS Reader browsing fallback; all 744 generated anchors resolve');
} finally {await browser.close();server.kill();}
