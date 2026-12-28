// Audit follow-up: public UI translations and honest language markup.
// Run against the strict production-profile build. No external provider or
// real account is used; the test never modifies the canonical devotional data.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const catalogue=JSON.parse(await readFile('docs/assets/i18n.json','utf8'));
const languages=['hi','mr','gu','bn','pa','te','kn','ml','ta'];
const routes={
 'find/':['Search full catalogue','Filters','Browse without typing','Search titles, names and traditions','See all categories and traditions'],
 'library/':['Find a title or browse the shelves','Looking for a complete text?','Open Sacred Reader','Find a book by title','Clear'],
 'reader/':['Sacred Reader','Continue reading','Verse index','Open verse','Choose a book','Reading level'],
 'tools/':['Choose a tool','Search devotional works','Find and listen','Read scripture','Plan an observance','Practise and save','Help with the site'],
 'panchang/':['Change city','Monthly calendar','Date converter','Today','Festival season','Share','Copy link'],
 'hindu-calendar/':['Hindu Monthly Calendar','Daily Panchang'],
};
const liveTextKeys=[...new Set(Object.values(routes).flat())];
assert.equal(liveTextKeys.length,32);
// Keep validating the existing legacy phrase even though the approved Tools title now uses an explicit UI key.
const keys=[...liveTextKeys,'Site tools'];
assert.equal(keys.length,33);
const toolSections=catalogue.sections.filter(section=>section.keys.includes('tools'));
assert.equal(toolSections.length,1,'One canonical Tools interface key');
const toolSection=toolSections[0],toolIndex=toolSection.keys.indexOf('tools');
const toolLabels=Object.fromEntries(['en',...languages].map(code=>[code,toolSection.values[code][toolIndex]]));
assert.equal(toolLabels.en,'Tools');
assert(languages.every(code=>toolLabels[code].trim()&&toolLabels[code]!==toolLabels.en),'Tools key has nine actual localized values');
for(const key of keys){
  const translations=catalogue.textTranslations[key];
  assert.deepEqual(Object.keys(translations).sort(),languages.slice().sort(),key);
  assert.ok(languages.every(code=>translations[code].trim()&&translations[code]!==key),key);
}
const port=Number(process.env.HDC_TRANSLATION_ROUND2_PORT||4359);
const base='http://127.0.0.1:'+port+'/devotional/';
const preview=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{
 env:{...process.env,HDC_PREVIEW_PORT:String(port)},stdio:['ignore','pipe','inherit']
});
await new Promise((resolve,reject)=>{preview.stdout.once('data',resolve);preview.once('error',reject);preview.once('exit',code=>reject(new Error('preview exited '+code)));});
const browser=await chromium.launch({...process.env.PANCHANG_BROWSER?{executablePath:process.env.PANCHANG_BROWSER}:{},args:['--no-sandbox']});
let checks=0;
try {
 for(const width of [320,1440]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await context.route('https://**/*',route=>route.abort());
  for(const [route,sourceLabels] of Object.entries(routes)){
   await page.goto(base+route);
   await page.waitForFunction(()=>Boolean(window.abpI18n?.locales?.en?.strings?.home));
   await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
   if(route==='tools/'){
    const heading=page.locator('.dhc-tools-chamber h1#site-tools[data-i18n="tools"]'),identity=page.locator('.dhc-tools-chamber .dhc-chamber-kicker');
    assert.equal(await heading.count(),1,'Single concise keyed Tools title');
    assert.equal((await heading.textContent()).trim(),toolLabels.en,'Authored English Tools title');
    assert.equal(await identity.count(),1,'Single preserved chamber identity');
    assert.equal((await identity.textContent()).trim(),'Royal Vedic Knowledge Chamber','Original chamber identity remains as kicker');
    await page.evaluate(()=>{window.__auditToolsHeading=document.querySelector('.dhc-tools-chamber h1#site-tools[data-i18n="tools"]');window.__auditToolsIdentity=document.querySelector('.dhc-tools-chamber .dhc-chamber-kicker')});
   }
   const original=await page.evaluate(labels=>{
    const norm=v=>v.replace(/\s+/g,' ').trim();
    const refs=new Map();
    const walker=document.createTreeWalker(document.querySelector('main')||document.body,NodeFilter.SHOW_TEXT);
    let node;
    while((node=walker.nextNode())){
      const text=norm(node.nodeValue);
      if(!labels.includes(text)||!node.parentElement || refs.has(text))continue;
      const parent=node.parentElement;
      if(parent.closest('script,style,svg,code,pre,[translate="no"],.abp-work-title,.notranslate'))continue;
      refs.set(text,node);
    }
    window.__auditTranslationRefs=refs;
    return [...refs.keys()];
   },sourceLabels);
   // Every newly registered label must correspond to a live source node,
   // not just a dictionary or a no-script fallback.
   assert.equal(original.length,sourceLabels.length,[route,sourceLabels,original].join(' | '));
   for(const language of languages){
    await page.evaluate(code=>window.abpI18n.applyLanguage(code),language);
    const verified=await page.evaluate(({expected,language})=>{
      const norm=v=>v.replace(/\s+/g,' ').trim();
      const results=[];
      for(const [key,node] of window.__auditTranslationRefs){
        if(!node.isConnected){results.push({key,detached:true});continue;}
        const parent=node.parentElement;
        results.push({key,text:norm(node.nodeValue),expected:expected[key][language],language:parent.closest('[lang]')?.lang});
      }
      return results;
    },{expected:catalogue.textTranslations,language});
    for(const result of verified){
      assert.equal(Boolean(result.detached),false,route+' '+language+' '+result.key+' source node replaced');
      assert.equal(result.text,result.expected,route+' '+language+' '+result.key);
      assert.equal(result.language,language,route+' '+language+' '+result.key+' language');
      checks++;
    }
    if(route==='tools/'){
     const toolWitness=await page.evaluate(()=>{const h=document.querySelector('.dhc-tools-chamber h1#site-tools[data-i18n="tools"]'),k=document.querySelector('.dhc-tools-chamber .dhc-chamber-kicker');return{headingConnected:h===window.__auditToolsHeading&&h?.isConnected,identityConnected:k===window.__auditToolsIdentity&&k?.isConnected,title:h?.textContent.trim(),titleLanguage:h?.closest('[lang]')?.lang,identity:k?.textContent.trim(),identityLanguage:k?.closest('[lang]')?.lang}});
     assert.equal(toolWitness.headingConnected,true,'Tools '+language+' heading retained');
     assert.equal(toolWitness.identityConnected,true,'Tools '+language+' chamber identity retained');
     assert.equal(toolWitness.title,toolLabels[language],'Tools '+language+' exact keyed title');
     assert.equal(toolWitness.titleLanguage,language,'Tools '+language+' keyed title language');
     assert.equal(toolWitness.identity,'Royal Vedic Knowledge Chamber','Tools '+language+' original chamber identity');
     assert.equal(toolWitness.identityLanguage,'en','Tools '+language+' honest English identity fallback');
     checks++;
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' '+language+' overflow');
   }
   await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
   const restored=await page.evaluate(()=>[...window.__auditTranslationRefs].filter(([,node])=>node.isConnected).every(([source,node])=>node.nodeValue.replace(/\s+/g,' ').trim()===source));
   assert.equal(restored,true,route+' English source restoration');
   if(route==='tools/'){
    const heading=page.locator('.dhc-tools-chamber h1#site-tools[data-i18n="tools"]'),identity=page.locator('.dhc-tools-chamber .dhc-chamber-kicker');
    assert.equal((await heading.textContent()).trim(),toolLabels.en,'Tools English keyed source restoration');
    assert.equal((await identity.textContent()).trim(),'Royal Vedic Knowledge Chamber','Chamber identity restoration');
    assert.equal(await heading.getAttribute('lang'),null,'Tools runtime language marker cleared in English');
    assert.equal(await identity.getAttribute('lang'),null,'Chamber runtime language marker cleared in English');
   }
  }
  await page.goto(base+'find/');await page.waitForFunction(()=>Boolean(window.abpI18n?.locales?.en?.strings?.home));
  await page.evaluate(async()=>{
   const fixture=document.createElement('section');
   fixture.id='translation-round2-fixture';
   fixture.innerHTML='<p id="audit-unregistered">An untranslated English sentence remains a source fallback.</p><p id="audit-registered">Filters</p><p id="audit-composed">An untranslated English sentence. <span>Search full catalogue</span></p><p id="audit-author" lang="sa" translate="no">असतो मा सद्गमय</p><p id="audit-protected" translate="no">Search full catalogue</p><input id="audit-input" value="Filters" aria-label="Find a book by title"><input id="audit-fallback-input" value="private text" aria-label="Untranslated English search field"><p id="audit-explicit" data-i18n="home">Home</p>';
   document.querySelector('main').append(fixture);
   await window.abpI18n.applyLanguage('ta');
  });
  assert.equal(await page.locator('#audit-unregistered').getAttribute('lang'),'en');
  assert.equal(await page.locator('#audit-registered').getAttribute('lang'),'ta');
  assert.equal(await page.locator('#audit-composed').getAttribute('lang'),'en');
  assert.equal(await page.locator('#audit-composed span').getAttribute('lang'),'ta');
  assert.equal(await page.locator('#audit-explicit').getAttribute('lang'),'ta');
  assert.equal(await page.locator('#audit-author').getAttribute('lang'),'sa');
  assert.equal(await page.locator('#audit-author').textContent(),'असतो मा सद्गमय');
  assert.equal(await page.locator('#audit-protected').textContent(),'Search full catalogue');
  assert.equal(await page.locator('#audit-protected').getAttribute('lang'),null);
  assert.equal(await page.locator('#audit-input').inputValue(),'Filters');
  assert.equal(await page.locator('#audit-input').getAttribute('aria-label'),catalogue.textTranslations['Find a book by title'].ta);
  assert.equal(await page.locator('#audit-input').getAttribute('lang'),'ta');
  assert.equal(await page.locator('#audit-fallback-input').inputValue(),'private text');
  assert.equal(await page.locator('#audit-fallback-input').getAttribute('aria-label'),'Untranslated English search field');
  assert.equal(await page.locator('#audit-fallback-input').getAttribute('lang'),'en');
  await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
  assert.equal(await page.locator('#audit-unregistered').getAttribute('lang'),null);
  assert.equal(await page.locator('#audit-registered').textContent(),'Filters');
  assert.equal(await page.locator('#audit-registered').getAttribute('lang'),null);
  assert.equal(await page.locator('#audit-input').getAttribute('lang'),null);
  assert.equal(await page.locator('#audit-fallback-input').getAttribute('lang'),null);
  assert.equal(await page.locator('#audit-author').getAttribute('lang'),'sa');
  assert.deepEqual(errors,[]);
  console.log('PASS '+width+'px: actual published route labels, nine locales, explicit English fallback and authored language, source restoration, private/protected text preservation');
  await context.close();
 }
 assert.equal(checks,keys.length*languages.length*2,'all genuine route-label and language comparisons, not merely dictionary entries');
 console.log('PASS '+checks+' rendered label comparisons; 33 existing phrase dictionaries validated, 32 live phrase labels and one exact keyed Tools title, not whole-site translation completeness');
} finally {await browser.close();preview.kill();}
