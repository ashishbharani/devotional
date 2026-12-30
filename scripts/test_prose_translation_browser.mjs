import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base='http://127.0.0.1:4331/devotional/';
const waitForI18n=page=>page.waitForFunction(()=>Boolean(window.abpI18n&&document.querySelector('.abp-language-btn:not(:disabled)')));
const hi=JSON.parse(await readFile('docs/assets/translations/hi.json','utf8')).translations;
const mr=JSON.parse(await readFile('docs/assets/translations/mr.json','utf8')).translations;
const catalogue=JSON.parse(await readFile('docs/assets/i18n.json','utf8'));
const normalize=value=>value.replace(/\s+/g,' ').trim().toLowerCase();
const expected=new Map();
for(const section of catalogue.sections)section.values.en.forEach((source,index)=>expected.set(normalize(source),section.values.hi[index]));
for(const [source,values] of Object.entries(catalogue.textTranslations))expected.set(normalize(source),values.hi);
for(const [source,value] of Object.entries(hi))expected.set(normalize(source),value);
const expectedMr=new Map();
for(const section of catalogue.sections)section.values.en.forEach((source,index)=>expectedMr.set(normalize(source),section.values.mr[index]));
for(const [source,values] of Object.entries(catalogue.textTranslations))expectedMr.set(normalize(source),values.mr);
for(const [source,value] of Object.entries(mr))expectedMr.set(normalize(source),value);
const rendered=(source,map)=>map.has(normalize(source))?source.match(/^\s*/)[0]+map.get(normalize(source))+source.match(/\s*$/)[0]:source;
const coverage=[];
const currentIntro='I am an Advocate by profession, and that naturally influences the way I work on this project.';
const contributionSource=await readFile('docs/contribution.md','utf8');
const withheldUpi=contributionSource.match(/[a-z0-9._-]+@okhdfcbank/i)?.[0];
assert.ok(withheldUpi,'identify the withheld payment handle for the non-publication regression');
for(const code of ['hi','mr','gu','bn','pa','te','kn','ml','ta']) {
  const pack=JSON.parse(await readFile(`docs/assets/translations/${code}.json`,'utf8'));
  assert.ok(!JSON.stringify(pack).includes(withheldUpi),
    `the published ${code} translation pack must not republish the withheld payment handle`);
}
const preview=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'4331'},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{preview.stdout.once('data',resolve);preview.once('error',reject);});
const browser=await chromium.launch({...(process.env.PANCHANG_BROWSER?{executablePath:process.env.PANCHANG_BROWSER}:{})});
try {
 for(const width of [320,1440]) {
  const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block',reducedMotion:'reduce'}),page=await context.newPage();
  const requests=[],errors=[];context.on('request',r=>{if(r.url().includes('/assets/translations/'))requests.push(r.url());});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'about/');await waitForI18n(page);
  assert.equal(requests.length,0,'English must not download nine prose dictionaries');
  const paragraphs=page.locator('.abp-project-info p');
  const original=await paragraphs.allTextContents();
  const links=await page.locator('.abp-project-info a').evaluateAll(xs=>xs.map(x=>x.href));
  const packResponse=page.waitForResponse(response=>response.url().endsWith('/assets/translations/hi.json'));
  await page.evaluate(()=>window.abpI18n.applyLanguage('hi'));
  assert.deepEqual((await (await packResponse).json()).translations,hi,'compiled and authored packs agree, including withheld-data removal');
  const introSource=original.find(source=>source.trim().startsWith('I am an Advocate'));
  assert.ok(introSource,'the page must render the current About professional introduction');
  const introTranslation=expected.get(normalize(introSource));
  assert.ok(introTranslation,'the catalogue must translate the current About introduction');
  for(let i=0;i<original.length;i++) {
   const value=expected.get(normalize(original[i]));
   if(value)assert.equal((await paragraphs.nth(i).textContent()).trim(),value);
  }
  assert.ok((await paragraphs.allTextContents()).some(value=>value.trim()===introTranslation),'verify translated About prose, not merely its heading');
  assert.deepEqual(await page.locator('.abp-project-info a').evaluateAll(xs=>xs.map(x=>x.href)),links);
  assert.equal(requests.filter(x=>x.endsWith('/hi.json')).length,1);
  await page.locator('.abp-language-btn').evaluate(button=>button.click());
  const packStatus=page.locator('[data-local-prose-status]');
  await packStatus.waitFor({state:'visible'});
  assert.equal(await packStatus.textContent(),await page.evaluate(count=>window.abpI18n.t('localPackCount')+' '+count.toLocaleString('hi'),Object.keys(hi).length));
  await page.locator('.abp-language-dialog__close').click();
  await page.evaluate(()=>window.abpI18n.applyLanguage('mr'));
  assert.deepEqual(await paragraphs.allTextContents(),original.map(x=>rendered(x,expectedMr)),'use the selected language or original, never stale Hindi prose');
  await page.locator('.abp-language-btn').evaluate(button=>button.click());
  assert.equal(await packStatus.textContent(),await page.evaluate(count=>window.abpI18n.t('localPackCount')+' '+count.toLocaleString('mr'),Object.keys(mr).length));
  await page.locator('.abp-language-dialog__close').click();
  await page.evaluate(()=>window.abpI18n.applyLanguage('hi'));
  assert.equal(requests.filter(x=>x.endsWith('/hi.json')).length,1,'reuse selected-language cache');
  await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
  assert.deepEqual(await paragraphs.allTextContents(),original,'restore original English paragraphs and whitespace');
  const withheld=await page.request.get(base+'contribution/');
  assert.equal(withheld.status(),404,'preserve main: contribution is withheld from publication');
  assert.equal(await page.locator('.abp-contribution-qr').count(),0,'withheld payment UI is absent');
  for(const route of ['about/','foreword/','disclaimer/']) {
   await page.goto(base+route);await waitForI18n(page);
   await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
   const originalUnits=await page.locator('.abp-project-info').evaluate(el=>{const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),out=[];let node;while(node=walker.nextNode())if(node.textContent.trim())out.push(node.textContent);return out;});
   const identity=new Set(['Ashish Bharani','Divine Hindu Cosmos']);
   const missing=originalUnits.map(x=>x.trim()).filter(x=>/[A-Za-z]/.test(x)&&!expected.has(normalize(x))&&!identity.has(x)&&!/^https:\/\//.test(x));
   coverage.push({width,route,missingUnits:missing});
   // Draft functionality supports exact English fallback. Completion is a
   // separate explicit gate, never inferred from a passing runtime regression.
   if(process.env.REQUIRE_COMPLETE_PROSE==='1')assert.deepEqual(missing,[],route+': full prose completion gate');
   if(process.env.REQUIRE_COMPLETE_EDITORIAL_HI==='1' && route!=='disclaimer/')
     assert.deepEqual(missing,[],route+': no unregistered current Hindi editorial source units');
   await page.evaluate(()=>window.abpI18n.applyLanguage('hi'));
   const translated=await page.locator('.abp-project-info').evaluate(el=>{const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),out=[];let node;while(node=walker.nextNode())if(node.textContent.trim())out.push(node.textContent);return out;});
   assert.equal(translated.length,originalUnits.length,'text translation preserves markup/node count');
   originalUnits.forEach((source,index)=>{const value=expected.get(normalize(source));assert.equal(translated[index],value?rendered(source,expected):source,route+': translated text or exact English fallback: '+source.slice(0,60));});
   await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
   const restored=await page.locator('.abp-project-info').evaluate(el=>{const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),out=[];let node;while(node=walker.nextNode())if(node.textContent.trim())out.push(node.textContent);return out;});
   assert.deepEqual(restored,originalUnits,'restore all current editorial text exactly');
  }
  for(const catalogueRoute of ['categories/01-deities-sub-deities-and-divine-forms/agni/','categories/35-jyotisha-navagraha-nakshatra-and-astral-devotional-traditions/navagraha/']) {
  await page.goto(base+catalogueRoute);await waitForI18n(page);
  await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
  const catalogueCells=page.locator('tbody td.singer,tbody td.purp,tbody td.time,tbody td.jyo,tbody td.aff');
  const sourceCells=await catalogueCells.allTextContents();
  const workLinks=await page.locator('tbody th.w a').evaluateAll(xs=>xs.map(x=>x.href));
  const workTitles=await page.locator('.abp-work-title').allTextContents();
  const forms=await page.locator('.abp-formbar').allTextContents();
  await page.evaluate(()=>window.abpI18n.applyLanguage('hi'));
  const translatedCells=await catalogueCells.allTextContents();let matched=0;
  sourceCells.forEach((source,i)=>{const value=expected.get(normalize(source));if(value){assert.equal(translatedCells[i].trim(),value);matched++;}});
  assert.ok(matched>=5,'verify real generated catalogue descriptions');
  const translatedForms=await page.locator('.abp-formbar').allTextContents();
  forms.forEach((source,i)=>{const value=expected.get(normalize(source));if(value)assert.equal(translatedForms[i].trim(),value,'use translated form labels before fallback transliteration');});
  assert.deepEqual(await page.locator('tbody th.w a').evaluateAll(xs=>xs.map(x=>x.href)),workLinks,'catalogue translation preserves external recordings');
  await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
  assert.deepEqual(await catalogueCells.allTextContents(),sourceCells);
  assert.deepEqual(await page.locator('.abp-work-title').allTextContents(),workTitles,'restore sacred titles exactly');
  }
  await page.goto(base+'disclaimer/');await waitForI18n(page);
  await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
  const readLegal=()=>page.locator('h3[id^="clause-"]').evaluateAll(headings=>headings.flatMap(heading=>{
   const nodes=[heading];
   for(let next=heading.nextElementSibling;next&&next.tagName==='P';next=next.nextElementSibling)nodes.push(next);
   return nodes.map(node=>({id:heading.id,source:node.textContent}));
  }));
  assert.equal(await page.locator('h3[id^="clause-"]').count(),125,'retain the current 125-clause disclaimer');
  const legalUnits=await readLegal();
  const anchors=await page.locator('.abp-info-contents a').evaluateAll(xs=>xs.map(x=>x.getAttribute('href')));
  await page.evaluate(()=>window.abpI18n.applyLanguage('hi'));
  const translatedLegal=await readLegal();
  assert.equal(translatedLegal.length,legalUnits.length);
  legalUnits.forEach(({source,id},i)=>{assert.equal(translatedLegal[i].id,id);assert.equal(translatedLegal[i].source,rendered(source,expected),'preserve current legal wording with translated or original fallback');});
  assert.deepEqual(await page.locator('.abp-info-contents a').evaluateAll(xs=>xs.map(x=>x.getAttribute('href'))),anchors,'translated legal contents preserve every clause anchor');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Hindi legal text fits the viewport');
  if(process.env.PROSE_SCREENSHOTS) {
   await mkdir(process.env.PROSE_SCREENSHOTS,{recursive:true});
   await page.screenshot({path:process.env.PROSE_SCREENSHOTS+'/hindi-disclaimer-'+width+'.png'});
  }
  await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
  assert.deepEqual(await readLegal(),legalUnits,'restore every current legal clause exactly');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  // Phase 5: actual generated Reader prose, using all nine non-English local packs.
  await page.goto(base+'reader/bhagavad-gita/chapter-2/');await waitForI18n(page);
  await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
  const sourceNodes=page.locator('.hdc-verse,[data-reader-translation-text]');
  const sourceReader=await sourceNodes.allTextContents();
  assert.equal(await page.locator('.hdc-verse').count(),72,'retain all original Gita chapter 2 passages');
  const readReaderControls=async()=>[
   (await page.locator('[data-reader-options] > summary').textContent()).trim(),
   await page.locator('[data-reader-query]').getAttribute('placeholder'),
   (await page.locator('[data-reader-empty]').textContent()).trim()
  ];
  const readerControlSources=['Search, text size and more options','Original text or passage number','No matching passage on this reading page.'];
  assert.deepEqual(await readReaderControls(),readerControlSources,'verify the actual source controls');
  const sourceKeys=["Find a passage","Browse all books","Browse all verse links","Verse or passage","Read complete text","Choose a chapter →","Previous passage","Next passage","Show all passages","Search, text size and more options","Find on this reading page","Original text or passage number","No matching passage on this reading page.","Read one passage, then move to the next. Page search shows all matches; the full original remains available.","Open chapters online before reading them offline.","Focus on one passage at a time"];
  for(const code of ['hi','mr','gu','bn','pa','te','kn','ml','ta']) {
   const pack=JSON.parse(await readFile(`docs/assets/translations/${code}.json`,'utf8'));
   assert.equal(pack.language,code);assert.equal(pack.status,'draft');
   assert.ok(Object.keys(pack.translations).length>=(code==='hi'?562:33),'retain every base unit and 16 new units');
   for(const key of sourceKeys)assert.ok(pack.translations[key]?.trim(),code+': registered Reader unit '+key);
   const readerPackResponse=page.waitForResponse(response=>response.url().endsWith('/assets/translations/'+code+'.json'));
   await page.evaluate(code=>window.abpI18n.applyLanguage(code),code);
   assert.deepEqual(await (await readerPackResponse).json(),pack,'authored and compiled Reader prose packs agree');
   assert.deepEqual(await readReaderControls(),readerControlSources.map(key=>pack.translations[key]),code+': visible Reader guidance and search placeholder');
   assert.equal(await page.locator('[data-reader-options] > summary').getAttribute('lang'),code);
   assert.deepEqual(await sourceNodes.allTextContents(),sourceReader,'original and historical translation passages must stay exact');
   await page.locator('.abp-language-btn').evaluate(button=>button.click());
   await page.locator('[data-local-prose-status]').waitFor({state:'visible'});
   assert.equal(await page.locator('[data-local-prose-status]').textContent(),await page.evaluate(({count,code})=>window.abpI18n.t('localPackCount')+' '+count.toLocaleString(code),{count:Object.keys(pack.translations).length,code}));
   await page.locator('.abp-language-dialog__close').click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),code+': localized Reader fits viewport');
  }
  await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
  assert.deepEqual(await readReaderControls(),readerControlSources,'restore exact English Reader controls');
  assert.deepEqual(await sourceNodes.allTextContents(),sourceReader,'restore without modifying original or historical passages');
  console.log('PASS Reader operational prose '+width+'px: nine local packs, registered counts, exact controls and unchanged passages');
  assert.deepEqual(errors,[]);await context.close();
  console.log('PASS prose '+width+'px: registered Hindi, exact source fallback/restoration, current 125-clause disclaimer, withheld contribution route, lazy loading/cache');
 }
 const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
 await context.route('**/assets/translations/hi.json',async route=>{await new Promise(r=>setTimeout(r,250));await route.continue();});
 await page.goto(base+'about/');await waitForI18n(page);
 const original=await page.locator('.abp-project-info p').allTextContents();
 await page.evaluate(()=>{window.abpI18n.applyLanguage('hi');return window.abpI18n.applyLanguage('mr');});
 await page.waitForTimeout(400);
 assert.equal(await page.locator('html').getAttribute('lang'),'mr');
 assert.deepEqual(await page.locator('.abp-project-info p').allTextContents(),original.map(x=>rendered(x,expectedMr)),'late Hindi response must not overwrite newer language');
 await context.close();
 console.log('PASS delayed language response cannot overwrite the latest selected language');
 const retry=await browser.newContext({serviceWorkers:'block'}),retryPage=await retry.newPage();let attempts=0;
 await retry.route('**/assets/translations/hi.json',route=>++attempts===1?route.abort():route.continue());
 await retryPage.goto(base+'about/');await waitForI18n(retryPage);
 await retryPage.evaluate(()=>window.abpI18n.applyLanguage('hi'));
 assert.equal(attempts,1);
 await retryPage.evaluate(()=>window.abpI18n.applyLanguage('hi'));
 assert.equal(attempts,2,'failed prose downloads must be retryable');
 const sourceIntro=currentIntro;
 assert.ok((await retryPage.locator('.abp-project-info').textContent()).includes(hi[sourceIntro]));
 await retry.close();
 console.log('PASS failed content-file request can retry without reloading or erasing preferences');
 const offline=await browser.newContext({serviceWorkers:'allow'}),offlinePage=await offline.newPage();
 await offlinePage.goto(base+'about/');
 await offlinePage.evaluate(()=>navigator.serviceWorker.ready);
 await offlinePage.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
 await offlinePage.reload();await waitForI18n(offlinePage);
 await offlinePage.evaluate(()=>window.abpI18n.applyLanguage('hi'));
 await offline.setOffline(true);await offlinePage.reload();
 await waitForI18n(offlinePage);
 await offlinePage.waitForFunction(value=>document.querySelector('.abp-project-info')?.textContent.includes(value),hi[currentIntro]);
 const firstSource=currentIntro;
 assert.ok((await offlinePage.locator('.abp-project-info').textContent()).includes(hi[firstSource]),'previously loaded Hindi prose survives a real offline reload');
 await offline.close();
 console.log('PASS selected Hindi prose and base language catalogue survive a real offline reload');
}finally{
 await mkdir('work/prose-translation',{recursive:true});
 await writeFile('work/prose-translation/coverage.json',JSON.stringify({status:'incomplete',scope:'Published current editorial text; runtime checks are not completion certification',pages:coverage},null,2));
 console.log('Draft editorial missing-source units:',coverage.map(x=>({width:x.width,route:x.route,missing:x.missingUnits.length})));
 await browser.close();preview.kill();
}
