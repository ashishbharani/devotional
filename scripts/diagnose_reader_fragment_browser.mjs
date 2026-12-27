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
async function readerChapterShortcuts(browser,mode) {
 const context=await browser.newContext({viewport:{width:320,height:800},serviceWorkers:'block',reducedMotion:'reduce',hasTouch:true});
 await allowLocal(context);
 await context.addInitScript(()=>localStorage.setItem('abp-a11y',JSON.stringify({text:3,contrast:true,motion:true})));
 await context.route('**/*',r=>r.request().resourceType()==='media'?r.abort():r.fallback());
 let page=await context.newPage();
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

   const expectedHrefs=audio?['#gita-1-1','#reader-listen-shortcut-target','#reader-edition-sources']:['#aitareya-1-1','#reader-edition-sources'];
   console.log('FRAGMENT_LOCALE_GEOMETRY_PASS',JSON.stringify({mode,route,rawHrefs:hrefs,expectedHrefs}));
   for(const [i,expectedHash] of expectedHrefs.entries()){
    const oldPage=page;
    if(mode==='fresh'){page=await context.newPage();}
    const trace={mode,route,key:keys[i],expectedHash,initialRawHref:hrefs[i]};
    try{
      trace.beforeGoto=page.url();
      await page.goto(base+route,{waitUntil:'load'});
      await activeLocale(page,'en');
      await change('ta');
      const link=page.locator('nav[data-reader-shortcuts] a').nth(i);
      const keyed=page.locator('nav[data-reader-shortcuts] [data-i18n="'+keys[i]+'"]');
      trace.link=await link.evaluate(e=>({raw:e.getAttribute('href'),resolved:e.href,key:e.dataset.i18n,lang:e.closest('[lang]')?.lang,text:e.textContent,active:document.activeElement===e,url:location.href,hash:location.hash,path:location.pathname,search:location.search,ready:document.readyState,navEntries:performance.getEntriesByType('navigation').length}));
      assert.equal(await keyed.count(),1);
      assert.equal(await keyed.evaluate((e,i)=>e===document.querySelectorAll('nav[data-reader-shortcuts] a')[i],i),true);
      const destination=new URL(trace.link.resolved);
      assert.equal(destination.origin,origin);
      assert.equal(destination.pathname,new URL(base+route).pathname);
      assert.equal(destination.search,'');
      assert.equal(destination.hash,expectedHash);
      await page.evaluate(()=>{
        const records=[];window.readerTrace=records;
        const describe=e=>({tag:e?.tagName??'',id:e?.id??'',key:e?.dataset?.i18n??'',href:e?.getAttribute?.('href')??''});
        for(const type of ['keydown','keyup','click','focusin','hashchange','popstate']){
          for(const capture of [true,false])window.addEventListener(type,e=>{
            if(records.length<80)records.push({type,capture,key:e.key??'',prevented:e.defaultPrevented,target:describe(e.target),active:describe(document.activeElement),hash:location.hash,oldURL:e.oldURL??'',newURL:e.newURL??''});
          },capture);
        }
      });
      // Preserve the exact original keyboard activation; the fresh mode isolates its document.
      await link.press('Enter');
      let hashError=null,visibleError=null;
      try{await page.waitForFunction(expected=>location.hash===expected,expectedHash,{timeout:8000});}catch(e){hashError=e.name+': '+e.message.split('\n')[0];}
      try{await page.waitForFunction(id=>{const e=document.getElementById(id);if(!e)return false;const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight;},expectedHash.slice(1),{timeout:8000});}catch(e){visibleError=e.name+': '+e.message.split('\n')[0];}
      trace.result=await page.evaluate(id=>{const target=document.getElementById(id),r=target?.getBoundingClientRect();const box=r?{top:r.top,bottom:r.bottom,width:r.width,height:r.height}:null;return {url:location.href,hash:location.hash,ready:document.readyState,active:{tag:document.activeElement?.tagName,id:document.activeElement?.id,key:document.activeElement?.dataset?.i18n},count:document.querySelectorAll('[id="'+id+'"]').length,box,viewport:innerHeight,listenOpen:!!document.querySelector('[data-reader-listen][open]'),events:window.readerTrace??[]};},expectedHash.slice(1));
      trace.hashError=hashError;trace.visibleError=visibleError;
      trace.exactPass=(!hashError&&!visibleError&&trace.result.hash===expectedHash&&trace.result.count===1&&(expectedHash!=='#reader-listen-shortcut-target'||trace.result.listenOpen));
      trace.legacyRawHashMatch=trace.result.hash===hrefs[i];
    }catch(e){trace.error=e.name+': '+e.message.split('\n')[0];try{trace.finalUrl=page.url();trace.final=await page.evaluate(()=>({hash:location.hash,events:window.readerTrace??[]}));}catch{}}
    console.log('FRAGMENT_DIAGNOSTIC',JSON.stringify(trace));
    results.push(trace);
    if(mode==='fresh'){await page.close();page=oldPage;}
   }
  }
 }finally{await context.close();}
}
const results=[];
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
 for(const mode of ['reused','fresh'])try{await readerChapterShortcuts(browser,mode);}catch(e){console.log('FRAGMENT_MODE_ERROR',JSON.stringify({mode,error:String(e),stack:e.stack}));results.push({mode,error:String(e)});}
 const failures=results.filter(x=>!x.exactPass);
 console.log('FRAGMENT_PROBE_COMPLETE',JSON.stringify({observations:results.length,exactPass:results.length-failures.length,failures:failures.map(x=>({mode:x.mode,route:x.route,key:x.key,error:x.error,hashError:x.hashError,visibleError:x.visibleError}))}));
 assert.equal(results.length,10,'five actual anchor activations in each mode');
 assert.equal(failures.length,0,'focused evidence only; this is NOT production qualification');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
