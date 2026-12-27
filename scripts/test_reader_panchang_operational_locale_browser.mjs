/* Actual production-profile Reader/Panchang UI, registered local translations,
   keyboard, accessible names, explicit marks, bounded offline/network faults.
   Source-only candidate: run after strict + Living Light installation. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const site=resolve(process.env.HDC_SITE_DIR||'site'),prefix='/devotional/';
const mime={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost');
  if(!u.pathname.startsWith(prefix))return res.writeHead(404).end();
  let f=resolve(site,decodeURIComponent(u.pathname.slice(prefix.length)));
  if(f!==site&&!f.startsWith(site+sep))return res.writeHead(403).end();
  if((await stat(f)).isDirectory())f=resolve(f,'index.html');
  res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'}).end(await readFile(f));
 }catch{return res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port,base=origin+prefix;
const dictionary=JSON.parse(await readFile(resolve(site,'assets/i18n.json'),'utf8'));
const section=dictionary.sections.find(s=>s.name==='Reader catalogue and Panchang startup status');
const localeCodes=['hi','mr','gu','bn','pa','te','kn','ml','ta','en'];
const label=(key,locale)=>section.values[locale][section.keys.indexOf(key)];
const expected=(page,key,locale,args={})=>page.evaluate(({text,locale,args})=>
 text.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g,(_,n)=>typeof args[n]==='number'?new Intl.NumberFormat(locale).format(args[n]):String(args[n])),{text:label(key,locale),locale,args});
// The catalogue intentionally preserves its authored English names when ICU
// lacks a localized display name (or rejects an unsupported locale/code).
// Independent expected source names; never use the product output as oracle.
const sourceNames={sa:"Sanskrit",awa:"Awadhi",ta:"Tamil",mr:"Marathi",as:"Assamese",
 ml:"Malayalam",en:"English",hi:"Hindi",gu:"Gujarati",bn:"Bengali",pa:"Punjabi",te:"Telugu",kn:"Kannada"};
const expectedName=(page,locale,code)=>page.evaluate(({locale,code,original})=>{
 if(locale!=="en") {
  try {
   const display=new Intl.DisplayNames([locale],{type:"language",fallback:"none"});
   const name=display.of(code);
   if(name&&display.resolvedOptions().locale.split("-")[0]===locale.split("-")[0])return {name,lang:locale};
  }catch{}
 }
 return {name:original,lang:"en"};
},{locale,code,original:sourceNames[code]||code});
async function assertOptionLabels(page,language,translation,codes,reviewedCodes,locale) {
 for(const [control,values,reviewed] of [[language,codes,false],[translation,reviewedCodes,true]]) {
  for(const code of values.filter(c=>c&&c!=="some")){
   const display=await expectedName(page,locale,code);
   let name=display.name;
   if(code==="awa") name=await expected(page,"readerCatalogueAwadhiMixed",locale,{language:name});
   if(reviewed)name=await expected(page,"readerCatalogueAtLeastOneIn",locale,{language:name});
   const option=control.locator('option[value="'+code+'"]');
   assert.equal(await option.textContent(),name,locale+"/"+code+" exact option label");
   assert.equal(await option.getAttribute("data-language-name-lang"),display.lang,locale+"/"+code+" name language");
   assert.equal(await option.evaluate(e=>e.closest("[lang]")?.lang),reviewed||code==="awa"?locale:display.lang,locale+"/"+code+" effective option language");
  }
 }
}
const activeLocale=async(page,locale)=>{
 await page.waitForFunction(()=>window.abpI18n);
 await page.evaluate(async l=>{await window.abpI18n.ready;await window.abpI18n.applyLanguage(l);},locale);
 await page.waitForFunction(l=>document.documentElement.lang===l,locale);
};
const message=async(page,selector,key,locale,args={})=>{
 const expectedText=await expected(page,key,locale,args);
 await page.waitForFunction(({selector,key,expectedText})=>{
  const e=document.querySelector(selector);
  return e&&(e.getAttribute('data-i18n-message')===key||e.getAttribute('data-i18n')===key)&&e.textContent===expectedText;
 },{selector,key,expectedText},{timeout:15000});
 const node=page.locator(selector).first();
 assert.equal(await node.evaluate(e=>e.closest('[lang]')?.lang),locale,key+' effective language');
};
const allowLocal=ctx=>ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
const gate=()=>{let release;const promise=new Promise(r=>release=r);return {promise,release};};
async function bounded(promise,label,ms=30000){
 let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out')),ms);})]);}
 finally{clearTimeout(timer);}
}
async function reader(browser,width){
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',hasTouch:width<600});
 const seen=[],errors=[];await allowLocal(context);
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>seen.push(r.url()));
 let held=gate(),requested=gate();
 try{
  // Real explicit read marks in separate existing editions; no injected reading state.
  const index=JSON.parse(await readFile(resolve(site,'assets/saved-passages.json'),'utf8'));
  const routeFor=id=>base+index.routes[index.passages[id][0]][0]+'#'+id;
  for(const id of ['gita-2-47','manas-7-130']){
   await page.goto(routeFor(id));
   await page.getByRole('button',{name:'Mark passage read',exact:true}).press('Enter');
   assert.equal(await page.locator('[data-read]').getAttribute('aria-pressed'),'true');
  }
  const state=await page.evaluate(()=>localStorage.getItem('hdc-reader-v1'));
  await page.goto(base+'reader/');
  const form=page.locator('[data-reader-catalogue-filter]');
  await form.waitFor();
  await activeLocale(page,'en');
  const all=await page.locator('[data-reader-edition]').count();
  assert(all>=4);
  const input=form.locator('#reader-catalogue-query'),status='[data-reader-catalogue-status]';
  const summary=form.locator('[data-reader-catalogue-filter-summary]');
  await summary.focus();await page.keyboard.press('Enter');
  const language=form.locator('[data-reader-catalogue-language]');
  const codes=await language.locator('option').evaluateAll(els=>els.map(e=>e.value));
  const translation=form.locator('[data-reader-catalogue-translation]');
  const recording=form.locator('[data-reader-catalogue-recording]');
  const originalValues=await translation.locator('option').evaluateAll(els=>els.map(e=>e.value));
  await language.selectOption('sa');
  await input.fill('nonsense text that is not a title');
  const resume=page.locator('[data-reader-recent]');
  await resume.waitFor();assert.equal(await resume.evaluate(e=>e.open),false);
  const beforeIndex=seen.filter(u=>u.endsWith('/assets/saved-passages.json')).length;
  const abortIndex=async r=>{requested.release();await held.promise;await r.abort();};
  await context.route('**/assets/saved-passages.json',abortIndex);
  const open=resume.locator('summary');await open.focus();await page.keyboard.press('Enter');
  await bounded(requested.promise,"real saved passage request");
  assert.equal(await resume.evaluate(e=>e.open),true);
  const resumeStatus='[data-reader-recent] [role=status]';
  // Locale switches while real passage fetch is pending; no DOM replacement,
  // translated labels and native focus/selected canonical values stay intact.
  for(const locale of localeCodes){
   await activeLocale(page,locale);
   await message(page,resumeStatus,'readerResumeFinding',locale);
   await message(page,status,'readerCatalogueNoMatch',locale,{shown:0,total:all});
   await message(page,'[data-reader-catalogue-filter-summary]','readerCatalogueSummaryActive',locale,{count:1});
   assert.equal(await open.evaluate(e=>e===document.activeElement),true);
   assert.equal(await language.inputValue(),'sa');
   assert.deepEqual(await language.locator('option').evaluateAll(els=>els.map(e=>e.value)),codes);
   assert.deepEqual(await translation.locator('option').evaluateAll(els=>els.map(e=>e.value)),originalValues);
   assert.equal(await page.getByRole('search',{name:label('readerCatalogueSearchAria',locale)}).count(),1);
   assert.equal(await page.getByPlaceholder(label('readerCataloguePlaceholder',locale)).count(),1);
   assert.equal(await form.getByLabel(label('readerCatalogueHostedLanguage',locale),{exact:true}).count(),1);
   assert.equal(await form.getByLabel(label('readerCatalogueTranslations',locale),{exact:true}).count(),1);
   assert.equal(await form.getByLabel(label('readerCatalogueRecordings',locale),{exact:true}).count(),1);
   assert.equal(await form.getByRole('button',{name:label('readerCatalogueClear',locale),exact:true}).count(),1);
   assert.equal(await resume.getByRole('list',{name:label('readerResumeList',locale),exact:true}).count(),1);
   assert.equal(await resume.getByRole('link',{name:label('readerResumeShelf',locale),exact:true}).count(),1);
   await assertOptionLabels(page,language,translation,codes,originalValues,locale);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  // Exercise partial ICU and exception paths independently of the host's ICU data.
  for(const mode of ["missing","throw","foreign-locale"]){
   await page.evaluate(mode=>{
    window.__testOriginalDisplayNames=Intl.DisplayNames;
    Intl.DisplayNames=class {
     constructor(locales){this.locale=locales[0];if(mode==="throw")throw Error("synthetic unavailable ICU");}
     of(){return mode==="missing"?undefined:"foreign language";}
     resolvedOptions(){return {locale:mode==="foreign-locale"?"en":this.locale};}
    };
   },mode);
   try {
    await activeLocale(page,"hi");
    await assertOptionLabels(page,language,translation,codes,originalValues,"hi");
    assert.equal(await language.inputValue(),"sa");
    assert.equal(await open.evaluate(e=>e===document.activeElement),true);
    assert.deepEqual(await translation.locator("option").evaluateAll(els=>els.map(e=>e.value)),originalValues);
   }finally{
    await page.evaluate(()=>{Intl.DisplayNames=window.__testOriginalDisplayNames;delete window.__testOriginalDisplayNames;});
    await activeLocale(page,"en");
   }
  }
  assert.equal(seen.filter(u=>u.endsWith('/assets/saved-passages.json')).length,beforeIndex+1,'locale switching must not request passage index again');
  held.release();await message(page,resumeStatus,'readerResumeLinksUnavailable','en');
  for(const locale of localeCodes){await activeLocale(page,locale);await message(page,resumeStatus,'readerResumeLinksUnavailable',locale);}
  // Actual keyboard close/reopen after failed request; next real source index
  // succeeds. Do not erase stored marks or rebuild the locale-specific nodes.
  await open.focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>!document.querySelector('[data-reader-recent]').open);
  await context.unroute('**/assets/saved-passages.json',abortIndex);
  await open.focus();await page.keyboard.press('Enter');
  await message(page,resumeStatus,'readerResumeMany','en',{count:2});
  const links=resume.locator('li a');
  const urls=await links.evaluateAll(els=>els.map(e=>e.href));
  assert.deepEqual(urls,[routeFor('manas-7-130'),routeFor('gita-2-47')]);
  for(const locale of localeCodes){
   await activeLocale(page,locale);
   await message(page,resumeStatus,'readerResumeMany',locale,{count:2});
   assert.deepEqual(await links.evaluateAll(els=>els.map(e=>e.href)),urls);
   assert.equal(await resume.locator('li small').first().textContent(),label('readerResumeMarkedRead',locale));
   assert.equal(await page.evaluate(()=>localStorage.getItem('hdc-reader-v1')),state);
  }
  // Existing cached passage index still supports keyboard disclosure offline.
  await resume.evaluate(e=>{e.__localeTestToggleCount=0;e.addEventListener('toggle',()=>e.__localeTestToggleCount++);});
  const cachedToggle=async expected=>{
   const before=await resume.evaluate(e=>e.__localeTestToggleCount);
   await open.focus();await page.keyboard.press('Enter');
   await page.waitForFunction(({expected,before})=>{
    const e=document.querySelector('[data-reader-recent]');
    return e?.open===expected&&e.__localeTestToggleCount>before;
   },{expected,before});
   assert(await open.evaluate(e=>e===document.activeElement));
  };
  const cachedRequestCount=seen.filter(u=>u.endsWith('/assets/saved-passages.json')).length;
  await context.setOffline(true);
  await cachedToggle(false);
  await cachedToggle(true);
  await message(page,resumeStatus,'readerResumeMany','en',{count:2});
  assert.deepEqual(await links.evaluateAll(els=>els.map(e=>e.href)),urls);
  assert(await links.first().isVisible());
  assert.equal(seen.filter(u=>u.endsWith('/assets/saved-passages.json')).length,cachedRequestCount);
  await open.focus();await page.keyboard.press('Tab');
  assert.equal(await links.first().evaluate(e=>e===document.activeElement),true);
  await context.setOffline(false);
  const clear=form.getByRole('button',{name:label('readerCatalogueClear','en'),exact:true});
  await clear.press('Enter');
  await message(page,status,'readerCatalogueCount','en',{shown:all,total:all});
  assert.equal(await input.evaluate(e=>e===document.activeElement),true);
  assert.equal(await language.inputValue(),'');assert.equal(await translation.inputValue(),'');assert.equal(await recording.inputValue(),'');
  // Cross-tab actual unmark actions on guest test marks exercise one/empty
  // messages without changing the Reader catalogue implementation or a user record.
  const other=await context.newPage();
  try{
   await other.goto(routeFor('manas-7-130'));
   await other.getByRole('button',{name:'Mark passage unread',exact:true}).press('Enter');
   await message(page,resumeStatus,'readerResumeOne','en',{count:1});
   for(const locale of localeCodes){await activeLocale(page,locale);await message(page,resumeStatus,'readerResumeOne',locale,{count:1});}
   await other.goto(routeFor('gita-2-47'));
   await other.getByRole('button',{name:'Mark passage unread',exact:true}).press('Enter');
   await message(page,resumeStatus,'readerResumeEmpty','en');
   for(const locale of localeCodes){await activeLocale(page,locale);await message(page,resumeStatus,'readerResumeEmpty',locale);}
   // Deliberately invalid synthetic guest state: the panel reports the failure
   // in the selected locale and doesn't overwrite the corrupt record.
   await other.evaluate(()=>localStorage.setItem('hdc-reader-v1','bad json'));
   await message(page,resumeStatus,'readerResumeUnavailable','en');
   for(const locale of localeCodes){await activeLocale(page,locale);await message(page,resumeStatus,'readerResumeUnavailable',locale);}
   assert.equal(await page.evaluate(()=>localStorage.getItem('hdc-reader-v1')),'bad json');
   assert.equal(await links.count(),0);
  }finally{await other.close();}
  assert.deepEqual(errors,[]);
  console.log('PASS real Reader 10-language loading/error/count/no-match + accessible controls, preserved canonical options/links/marks, keyboard and cached offline',width);
 }finally{held.release();await context.close();}
}

async function panchang(browser,width){
 const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',hasTouch:width<600});
 await allowLocal(context);
 const primary=gate(),alternate=gate(),primarySeen=gate(),alternateSeen=gate(),errors=[];
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const boot='[data-panchang-status] [data-panchang-boot-message]';
 const retry='[data-panchang-boot-retry]';
 try{
  // Delay both real module requests to observe actual loading states; only
  // primary import is deliberately failed, not the calculations or locale packs.
  await context.route('**/assets/panchang/panchang-app.mjs',async r=>{primarySeen.release();await primary.promise;await r.abort();});
  await context.route('**/assets/panchang/panchang-app.retry.mjs',async r=>{alternateSeen.release();await alternate.promise;await r.continue();});
  await page.goto(base+'panchang/?date=2026-10-03',{waitUntil:'domcontentloaded'});
  await bounded(primarySeen.promise,"real primary Panchang import");
  for(const locale of localeCodes){await activeLocale(page,locale);await message(page,boot,'panchangBootInitial',locale);}
  primary.release();await page.locator(retry).waitFor();
  await page.locator(retry).focus();
  for(const locale of localeCodes){
   await activeLocale(page,locale);
   await message(page,boot,'panchangBootError',locale);
   await message(page,retry,'panchangBootRetry',locale);
   assert.equal(await page.getByRole('button',{name:label('panchangBootRetry',locale),exact:true}).count(),1);
   assert.equal(await page.locator(retry).evaluate(e=>e===document.activeElement),true);
   assert.equal(await page.locator('[data-panchang-ready="error"]').count(),1);
  }
  await page.locator(retry).press('Enter');await bounded(alternateSeen.promise,"real alternate Panchang import");
  assert.equal(await page.locator('[data-panchang-status]').evaluate(e=>e===document.activeElement),true);
  assert.equal(await page.locator(retry).count(),0);
  for(const locale of localeCodes){await activeLocale(page,locale);await message(page,boot,'panchangBootLoading',locale);}
  alternate.release();
  await page.waitForFunction(()=>document.querySelector('[data-panchang-status]')?.dataset.state==='ready',null,{timeout:60000});
  assert.equal(await page.locator(boot).count(),0,'calculation replaces boot-only child');
  assert.equal(await page.locator('[data-panchang-date]').inputValue(),'2026-10-03');
  assert.match(await page.locator('[data-panchang-field="sunrise"]').first().innerText(),/\d+:\d{2}/);
  await activeLocale(page,'ta');assert.equal(await page.locator(boot).count(),0,'locale switch cannot revive stale boot message');
  assert.equal(await page.locator('[data-panchang-status]').getAttribute('data-state'),'ready');
  assert.deepEqual(errors,[]);
  console.log('PASS real Panchang 10-language boot initial/error/retry/loading, keyboard focus, alternate real graph and preserved calculation/date',width);
 }finally{primary.release();alternate.release();await context.close();}
}

async function offlineFallback(browser){
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await allowLocal(ctx);
 await ctx.addInitScript(()=>localStorage.setItem('abp-language','hi'));
 await ctx.route('**/assets/i18n.json',r=>r.abort());
 const page=await ctx.newPage();
 try{
  await page.goto(base+'reader/');
  await page.locator('[data-reader-catalogue-filter]').waitFor();
  await page.waitForFunction(()=>window.abpI18n);await page.evaluate(()=>window.abpI18n.ready);
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  const count=await page.locator('[data-reader-edition]').count();
  await message(page,'[data-reader-catalogue-status]','readerCatalogueCount','en',{shown:count,total:count});
  await page.locator('#reader-catalogue-query').fill('nonsense title');
  await message(page,'[data-reader-catalogue-status]','readerCatalogueNoMatch','en',{shown:0,total:count});
  await ctx.route('**/assets/panchang/panchang-app.mjs',r=>r.abort());
  await ctx.route('**/assets/panchang/panchang-app.retry.mjs',r=>r.abort());
  await page.goto(base+'panchang/');
  const retry=page.locator('[data-panchang-boot-retry]');
  await retry.waitFor();
  await message(page,'[data-panchang-boot-message]','panchangBootError','en');
  await retry.press('Enter');
  await page.waitForFunction(()=>document.querySelector('[data-panchang-ready]')?.dataset.panchangReady==='error'&&!document.querySelector('[data-panchang-boot-retry]'));
  await message(page,'[data-panchang-boot-message]','panchangBootError','en');
  console.log('PASS unavailable locale catalogue and exhausted boot retry retain meaningful English fallback with no residual fake control');
 }finally{await ctx.close();}
}

async function readerChapterShortcuts(browser) {
 const context=await browser.newContext({viewport:{width:320,height:800},serviceWorkers:'block',reducedMotion:'reduce',hasTouch:true});
 await allowLocal(context);
 await context.addInitScript(()=>localStorage.setItem('abp-a11y',JSON.stringify({text:3,contrast:true,motion:true})));
 await context.route('**/*',r=>r.request().resourceType()==='media'?r.abort():r.fallback());
 const page=await context.newPage();
 const part=dictionary.sections.find(s=>s.name==='Reader chapter shortcuts');
 const labels=locale=>Object.fromEntries(part.keys.map((key,i)=>[key,part.values[locale][i]]));
 const change=async locale=>{
  // At this 320px viewport the language picker belongs to the real mobile
  // directory drawer, not the desktop header. Match the already qualified
  // compact-header interaction rather than forcing a hidden element.
  await page.waitForFunction(()=>document.querySelector('#abp-navigation[data-ready]')&&window.abpI18n);
  const drawer=page.locator('#abp-navigation');
  const menu=page.locator('.abp-menu-toggle');
  assert.equal(await drawer.count(),1);
  assert.equal(await menu.count(),1);
  assert.equal(await page.evaluate(()=>matchMedia('(max-width: 1199px), (max-height: 599px) and (any-pointer: coarse)').matches),true);
  await menu.click();
  await page.waitForFunction(()=>document.querySelector('#abp-navigation').classList.contains('is-open'));
  const picker=drawer.locator('.hdc-mobile-utilities .abp-language-btn');
  assert.equal(await picker.count(),1);
  await picker.waitFor({state:'visible'});
  await picker.click();
  const dialog=page.locator('.abp-language-dialog[open]');
  await dialog.waitFor({state:'visible'});
  const current=await page.evaluate(()=>window.abpI18n.language);
  assert.equal(await dialog.locator('[data-lang="'+current+'"]').getAttribute('aria-current'),'true');
  await dialog.locator('[data-lang="'+locale+'"]').press('Enter');
  await page.locator('.abp-language-dialog').waitFor({state:'detached'});
  if(await drawer.evaluate(e=>e.classList.contains('is-open'))){
   await drawer.locator('.abp-menu-close').click();
   await page.waitForFunction(()=>!document.querySelector('#abp-navigation').classList.contains('is-open'));
  }
  assert.equal(await drawer.evaluate(e=>e.classList.contains('is-open')),false);
  await page.waitForFunction(l=>document.documentElement.lang===l&&window.abpI18n?.language===l,locale);
  await page.evaluate(async()=>{await window.abpI18n.languageReady;await document.fonts.ready;});
  assert.equal(await page.evaluate(()=>localStorage.getItem('abp-language')),locale);
 };
 try{
  for(const [route,audio] of [['reader/bhagavad-gita/chapter-1/',true],['reader/aitareya-upanishad/chapter-1/',false]]){
   await page.goto(base+route);
   await activeLocale(page,'en');
   const nav=page.locator('nav[data-reader-shortcuts]');
   assert.equal(await nav.count(),1);
   assert.equal(await page.locator('[data-listen-human]').count()>0,audio);
   const keys=audio?['readerShortcutFirst','readerShortcutListen','readerShortcutSources']:['readerShortcutFirst','readerShortcutSources'];
   const hrefs=await nav.locator('a').evaluateAll(els=>els.map(e=>e.getAttribute('href')));
   assert.equal(hrefs.length,keys.length);
   // The built site may resolve authored fragments to absolute URL attributes.
   // Use independently known chapter anchors, then verify same-route resolution.
   const expectedHrefs=audio?['#gita-1-1','#reader-listen-shortcut-target','#reader-edition-sources']:['#aitareya-1-1','#reader-edition-sources'];
   assert.equal(hrefs.length,expectedHrefs.length);
   const expectedPage=new URL(base+route);
   const assertDestination=(href,expectedHash)=>{
    const actual=new URL(href,expectedPage.href);
    assert.equal(actual.origin,expectedPage.origin);
    assert.equal(actual.pathname,expectedPage.pathname);
    assert.equal(actual.search,expectedPage.search);
    assert.equal(actual.hash,expectedHash);
   };
   hrefs.forEach((href,i)=>assertDestination(href,expectedHrefs[i]));
   // Keep the original roundtrip, then qualify every remaining registered interface language.
   for(const locale of ['en','ta','ml','en',...localeCodes.filter(code=>!['en','ta','ml'].includes(code)),'en']){
    await change(locale);
    const local=labels(locale);
    assert.equal(await nav.getAttribute('aria-label'),local.readerShortcuts);
    assert.equal(await page.getByRole('navigation',{name:local.readerShortcuts,exact:true}).count(),1);
    assert.deepEqual(await nav.locator('a').evaluateAll(els=>els.map(e=>e.getAttribute('href'))),hrefs);
    assert.equal(await nav.locator('a:visible').count(),keys.length);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--abp-scale').trim()),'1.5');
    for(const key of keys){
      const a=nav.locator('[data-i18n="'+key+'"]');
      assert.equal(await a.count(),1);
      assert.equal(await a.textContent(),local[key]);
      assert.equal(await nav.getByRole('link',{name:local[key],exact:true}).count(),1);
      assert.equal(await a.evaluate(e=>e.closest('[lang]')?.lang),locale);
      await a.scrollIntoViewIfNeeded();
      const shape=await a.evaluate(e=>{
       const r=e.getBoundingClientRect(),words=[],walker=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
       while(walker.nextNode()){
        const text=walker.currentNode;
        for(const m of text.data.matchAll(/\S+/gu)){
         const range=document.createRange();range.setStart(text,m.index);range.setEnd(text,m.index+m[0].length);
         const boxes=[...range.getClientRects()].filter(b=>b.width>0&&b.height>0);
         const lines=[];for(const b of boxes)if(!lines.some(y=>Math.abs(y-b.y)<=2))lines.push(b.y);
         words.push({word:m[0],lines:lines.length,clipped:boxes.some(b=>b.left<r.left-1.5||b.right>r.right+1.5||b.top<r.top-1.5||b.bottom>r.bottom+1.5)});
        }
       }
       return {w:r.width,h:r.height,words,overflow:document.documentElement.scrollWidth-innerWidth};
      });
      assert(shape.w>=43.5&&shape.h>=43.5&&shape.overflow<=1&&shape.words.every(w=>w.lines===1&&!w.clipped),JSON.stringify({route,locale,key,shape}));
    }
    // Real keyboard progression and exact focus-visible styling.
    const first=nav.locator('a').first(), second=nav.locator('a').nth(1);
    await first.focus();await page.keyboard.press('Tab');
    assert.equal(await second.evaluate(e=>document.activeElement===e&&e.matches(':focus-visible')),true);
    assert.equal(await second.evaluate(e=>getComputedStyle(e).outlineStyle),'solid');
   }
   // Separate ordinary route loads avoid piling same-document fragment timing
   // on an unrelated locale test. Each actual keyboard activation retains exact anchors.
   for(const [i,expectedHash] of expectedHrefs.entries()){
    await page.goto(base+route);
    await activeLocale(page,'en');
    await change('ta');
    const link=page.locator('nav[data-reader-shortcuts] a').nth(i);
    assert.equal(await link.getAttribute('data-i18n'),keys[i]);
    assertDestination(await link.getAttribute('href'),expectedHash);
    await link.press('Enter');
    // Compare the real fragment, not a potentially absolute href attribute.
    await page.waitForFunction(expected=>location.hash===expected,expectedHash);
    const id=expectedHash.slice(1);
    await page.waitForFunction(id=>{
     const e=document.getElementById(id);if(!e)return false;
     const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight;
    },id);
    assert.equal(await page.locator('[id="'+id+'"]').count(),1);
    if(id==='reader-listen-shortcut-target')assert.equal(await page.locator('[data-reader-listen][open]').count(),1);
   }
  }
  console.log('PASS actual Reader chapter shortcut picker English→Tamil→Malayalam→English and all remaining 10-locale coverage, two audio/silent chapters, maximum text, 44px, visible focus and exact fragment destinations');
 }finally{await context.close();}
}

let browser;try{
 browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
 await reader(browser,390);await panchang(browser,390);await offlineFallback(browser);await readerChapterShortcuts(browser);
}finally{await browser?.close();await new Promise(r=>server.close(r));}
