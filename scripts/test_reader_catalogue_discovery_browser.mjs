import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFileSync, existsSync} from 'node:fs';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const port='4394';
const root='http://127.0.0.1:'+port+'/devotional/';
const preview=spawn(process.execPath,['scripts/serve_header_preview.mjs'],
  {env:{...process.env,HDC_PREVIEW_PORT:port},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{
  preview.stdout.once('data',resolve);preview.once('error',reject);
  preview.once('exit',c=>reject(Error('preview exited: '+c)));
});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const site=resolve(process.env.HDC_SITE_DIR||'site');
const inventory=JSON.parse(readFileSync(resolve(site,'assets/reader-translations/index.json'),'utf8'));
const cachedShell=JSON.parse(readFileSync(resolve(site,'sw.js'),'utf8').match(/const SHELL = (\[[^\n]*\]);/)[1]);
assert.ok(cachedShell.includes('javascripts/hdc-reader-catalogue.js')&&cachedShell.includes('stylesheets/hdc-reader-catalogue.css'),'offline shell caches the optional Reader filter assets');
const ids=async page=>page.locator('[data-reader-edition]:visible').evaluateAll(cards=>cards.map(card=>card.dataset.readerEdition));
const source=slug=>{
  const legacy=resolve('data/reader-books',slug+'.json');
  return JSON.parse(readFileSync(existsSync(legacy)?legacy:resolve('data/reader-additions',slug+'.json'),'utf8'));
};
try {
  for(const width of [320,390,1440]){
    const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
    const page=await ctx.newPage(),errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>requests.push(r.url()));
    await ctx.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort());
    await page.goto(root+'reader/');
    const form=page.getByRole('search',{name:'Find a Sacred Reader edition'});
    await form.waitFor();
    // The existing hub may load its own release metadata. Measure only the
    // filter interactions after that baseline has settled.
    await page.waitForLoadState('networkidle');
    for(const asset of ['javascripts/hdc-reader-catalogue.js','stylesheets/hdc-reader-catalogue.css']){
      assert.equal(requests.filter(u=>new URL(u).pathname.endsWith('/'+asset)).length,1,'Reader landing loads '+asset+' exactly once');
    }
    requests.length=0;
    const input=form.getByRole('searchbox'),clear=form.getByRole('button',{name:'Clear'});
    const status=form.getByRole('status'),all=await ids(page);
    assert.ok(all.length>=4);
    const metadata=await page.locator('[data-reader-edition]').evaluateAll(cards=>cards.map(card=>({
      id:card.dataset.readerEdition,language:card.dataset.readerHostedLanguage,
      translations:card.dataset.readerReviewedLanguages.split(' ').filter(Boolean).sort(),
      recording:card.querySelector('[data-reader-authentic-status]').dataset.readerAuthenticStatus
    })));
    for(const row of metadata){
      assert.equal(row.language,source(row.id).language.split('-')[0],row.id+' hosted language');
      const reviews=Object.entries(inventory.books[row.id]?.languages||{})
        .filter(([,entry])=>entry.reviewedPassages>0).map(([code])=>code).sort();
      assert.deepEqual(row.translations,reviews,row.id+' reviewed translation codes');
    }
    assert.equal(await status.textContent(),all.length+' of '+all.length+' hosted editions shown.');
    // The historical title, if in a later release, must be English hosted text only;
    // an independently reviewed passage translation is not inferred from its language.
    const historical=metadata.find(row=>row.id==='kaushitaki-upanishad-cowell-1861');
    if(existsSync(resolve('data/reader-additions/kaushitaki-upanishad-cowell-1861.json')))assert.ok(historical,'historical English edition must be discoverable');
    if(historical){
      assert.equal(historical.language,'en');
      assert.deepEqual(historical.translations,[]);
    }
    const muller=metadata.find(row=>row.id==='shvetashvatara-upanishad-muller-1884');
    if(existsSync(resolve('data/reader-additions/shvetashvatara-upanishad-muller-1884.json')))assert.ok(muller,'Müller historical English edition must be discoverable');
    if(muller){
      assert.equal(muller.language,'en');
      assert.deepEqual(muller.translations,[]);
    }
    const maitri=metadata.find(row=>row.id==='maitri-upanishad-muller-1884');
    assert.ok(maitri,"Maitri historical English edition must be discoverable");
    assert.equal(maitri.language,"en");
    assert.deepEqual(maitri.translations,[]);
    const telang=metadata.find(row=>row.id==='sanatsujatiya-telang-1882');
    assert.ok(telang,'Telang historical English edition must be discoverable');
    assert.equal(telang.language,'en');
    assert.deepEqual(telang.translations,[]);
    const kena=metadata.find(row=>row.id==='kena-upanishad-muller-1879');
    assert.ok(kena);assert.equal(kena.language,'en');assert.deepEqual(kena.translations,[]);
    await input.fill('Kena Müller');
    assert.deepEqual(await ids(page),['kena-upanishad-muller-1879']);
    await input.fill('Maitri Müller');
    assert.deepEqual(await ids(page),['maitri-upanishad-muller-1884']);
    await input.fill('Sanatsujatiya Telang');
    assert.deepEqual(await ids(page),['sanatsujatiya-telang-1882']);
    await input.fill('Gītā');
    assert.ok((await ids(page)).includes('bhagavad-gita'));
    await input.fill('bharata maha');
    assert.deepEqual(await ids(page),['mahabharata']);
    await input.press('Enter');
    assert.equal(new URL(page.url()).pathname,new URL(root+'reader/').pathname);
    await input.fill('nonsense text that is not a title');
    assert.deepEqual(await ids(page),[]);
    assert.match(await status.textContent(),/No matching editions/);
    assert.equal(await page.locator('[data-reader-edition][hidden]').count(),all.length);
    await clear.click();
    assert.deepEqual(await ids(page),all);
    assert.equal(await input.evaluate(el=>document.activeElement===el),true);
    const summary=form.locator('summary');
    await summary.focus(); await page.keyboard.press('Enter');
    const language=form.getByLabel('Hosted text language'),translation=form.getByLabel('Reviewed passage translations'),
      recording=form.getByLabel('Authentic human recordings');
    assert.equal(await language.isVisible(),true);
    for(const code of [...new Set(metadata.map(row=>row.language))]){
      await language.selectOption(code);
      assert.deepEqual(await ids(page),metadata.filter(row=>row.language===code).map(row=>row.id));
    }
    if(historical){
      await language.selectOption('en');
      assert.ok((await ids(page)).includes(historical.id));
      assert.equal(await page.locator('[data-reader-edition="'+historical.id+'"] [data-reader-edition-status]').textContent()
        .then(text=>/historical English/i.test(text)),true);
    }
    await language.selectOption('');
    await translation.selectOption('some');
    assert.deepEqual(await ids(page),metadata.filter(row=>row.translations.length).map(row=>row.id));
    for(const code of [...new Set(metadata.flatMap(row=>row.translations))]){
      await translation.selectOption(code);
      assert.deepEqual(await ids(page),metadata.filter(row=>row.translations.includes(code)).map(row=>row.id));
    }
    await translation.selectOption('');
    for(const recordingState of ['partial','separate','unavailable']){
      await recording.selectOption(recordingState);
      assert.deepEqual(await ids(page),metadata.filter(row=>row.recording===recordingState).map(row=>row.id));
    }
    await recording.selectOption('partial');await language.selectOption('sa');await input.fill('Gita');
    assert.deepEqual(await ids(page),metadata.filter(row=>row.id==='bhagavad-gita'&&row.recording==='partial'&&row.language==='sa').map(row=>row.id));
    assert.match(await summary.textContent(),/2 active/);
    await clear.click();
    assert.deepEqual(await ids(page),all);
    assert.equal(await language.inputValue(),'');assert.equal(await translation.inputValue(),'');assert.equal(await recording.inputValue(),'');
    for(const mode of ['abp-light','abp-dark']){
      await page.evaluate(m=>document.body.setAttribute('data-md-color-scheme',m),mode);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      for(const control of [input,clear,language,translation,recording]){
        const box=await control.boundingBox();
        assert.ok(box&&box.width>=44&&box.height>=44,'touch target '+width+' '+mode);
      }
    }
    await page.evaluate(()=>document.documentElement.classList.add('abp-hc','abp-text-3'));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'high contrast enlarged text overflow');
    // No search-index or external service is fetched by ordinary local filtering.
    assert.ok(!requests.some(u=>/\/(works-index|universal-search|reader-translations\/.*\.json)/.test(new URL(u).pathname)));
    assert.deepEqual(errors,[]);
    requests.length=0;
    await page.goto(root+'reader/bhagavad-gita/');
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('[data-reader-catalogue-filter]').count(),0);
    assert.ok(!requests.some(u=>/hdc-reader-catalogue[.](?:js|css)$/.test(new URL(u).pathname)),'cold chapter/contents must not fetch the catalogue runtime');
    await page.getByRole('link',{name:'All books',exact:true}).click();
    await form.waitFor();
    assert.equal(await page.locator('[data-reader-catalogue-filter]').count(),1);
    // Reader continuity uses only existing explicit marks. The empty guest has
    // no panel; two actual marks must survive browsing between distinct editions.
    const recent=page.locator('[data-reader-recent]');
    assert.equal(await recent.isVisible(),false);
    const key='hdc-reader-v1',savedIndex=JSON.parse(readFileSync(resolve(site,'assets/saved-passages.json'),'utf8'));
    const routeFor=id=>root+savedIndex.routes[savedIndex.passages[id][0]][0]+'#'+id;
    const marked=['gita-2-47','gita-2-48','manas-7-130'];
    for(const id of marked){
      await page.goto(routeFor(id));
      await page.getByRole('button',{name:'Mark passage read',exact:true}).click();
      assert.equal(await page.locator('[data-read]').getAttribute('aria-pressed'),'true');
    }
    const initial=await page.evaluate(k=>localStorage.getItem(k),key);
    requests.length=0;
    await page.goto(root+'reader/');
    await recent.waitFor();
    await page.waitForLoadState('networkidle');
    assert.equal(await recent.evaluate(el=>el.open),false);
    assert.ok(!requests.some(u=>u.endsWith('/assets/saved-passages.json')),'read-mark history does not load any passage index until the disclosure is opened');
    const resume=recent.locator('summary'),links=recent.locator('li a');
    // Native <details> dispatches toggle asynchronously and may coalesce rapid
    // toggles. A ready status from a previous open can remain in the closed
    // DOM. Wait for the actual new toggle, not that stale text.
    await recent.evaluate(el=>{
      el.__catalogueTestToggles=0;
      el.addEventListener('toggle',()=>el.__catalogueTestToggles++);
    });
    const toggleRecent=async(open,keyboard=false)=>{
      const before=await recent.evaluate(el=>el.__catalogueTestToggles);
      assert.equal(await recent.evaluate(el=>el.open),!open,'disclosure starts in the opposite state');
      await resume.focus();
      if(keyboard)await page.keyboard.press('Enter');else await resume.click();
      await page.waitForFunction(({open,before})=>{
        const el=document.querySelector('[data-reader-recent]');
        return el?.open===open&&el.__catalogueTestToggles>before;
      },{open,before},{timeout:10000});
      assert.equal(await resume.evaluate(el=>document.activeElement===el),true,'summary retains keyboard focus');
      if(!open)assert.equal(await links.first().isVisible(),false,'closed disclosure hides its passage links');
    };
    const expectedRecent=[routeFor('manas-7-130'),routeFor('gita-2-48')];
    const waitRecentReady=async(expected)=>{
      await page.waitForFunction(expected=>{
        const el=document.querySelector('[data-reader-recent]');
        const nodes=[...(el?.querySelectorAll('li a')||[])];
        return el?.open&&el.querySelector('[role=status]')?.textContent.trim()==='2 editions ready to resume.'
          && nodes.length===expected.length&&nodes.every((a,i)=>
            a.href===expected[i]&&a.getClientRects().length>0&&getComputedStyle(a).visibility==='visible');
      },expected,{timeout:10000});
      assert.deepEqual(await links.evaluateAll(els=>els.map(a=>a.href)),expected);
    };
    if(width===320){
      const abortIndex=route=>route.abort();
      await ctx.route('**/assets/saved-passages.json',abortIndex);
      await toggleRecent(true,true);
      await recent.getByRole('status').filter({hasText:'Passage links are unavailable.'}).waitFor();
      await toggleRecent(false);
      await ctx.unroute('**/assets/saved-passages.json',abortIndex);
    }
    await toggleRecent(true,true);
    await waitRecentReady(expectedRecent);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),initial,'view and filtering never mutate Reader marks');
    if(width===320){
      requests.length=0;
      await ctx.setOffline(true);
      // Exercise repeated user-visible close/reopen actions on the cached
      // index, including both pointer and keyboard paths. A genuinely stuck
      // disclosure or a missing link must still fail the bounded wait.
      for(let cycle=0;cycle<3;cycle++){
        await toggleRecent(false,cycle===1);
        await toggleRecent(true,cycle===1);
        await waitRecentReady(expectedRecent);
        assert.equal(await resume.evaluate(el=>document.activeElement===el),true,'offline reopening keeps summary focus');
      }
      assert.ok(!requests.some(u=>u.endsWith('/assets/saved-passages.json')),'already-loaded exact passage links work without another index request offline');
      await ctx.setOffline(false);
      await waitRecentReady(expectedRecent);
      await resume.focus();await page.keyboard.press('Tab');
      assert.equal(await links.first().evaluate(el=>document.activeElement===el),true,'first resumed passage is keyboard reachable');
      await resume.focus();
    }
    for(const mode of ['abp-light','abp-dark']){
      await page.evaluate(m=>document.body.setAttribute('data-md-color-scheme',m),mode);
      await waitRecentReady(expectedRecent);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      // Measure the same current DOM snapshot in one browser task. The app
      // legitimately replaces link nodes during refresh; a detached handle
      // between separate Playwright boundingBox calls is not a size reading.
      const measurements=await recent.evaluate(el=>[
        el.querySelector('summary'),...el.querySelectorAll('li a'),
        el.querySelector('.hdc-reader-recent-manage')
      ].map(node=>{
        if(!node)return null;
        const r=node.getBoundingClientRect();
        return {visible:node.getClientRects().length>0&&getComputedStyle(node).visibility==='visible',height:r.height,width:r.width};
      }));
      assert.equal(measurements.length,4,'summary, two passage links and Saved Shelf are present');
      for(const box of measurements){
        assert.ok(box&&box.visible&&box.width>=44&&box.height>=44,
          'visible recent-edition 44px touch target '+width+' '+mode+': '+JSON.stringify(box));
      }
    }
    await page.evaluate(()=>document.documentElement.classList.add('abp-hc','abp-text-3'));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'recent books high contrast enlarged text overflow');
    // Actual passage navigation and marking unread select the previous marked
    // passage in the same edition, not a stale history entry.
    await links.nth(1).click();
    await page.waitForURL(routeFor('gita-2-48'));
    assert.equal(await page.locator('#gita-2-48').count(),1);
    await page.getByRole('button',{name:'Mark passage unread',exact:true}).click();
    await page.goto(root+'reader/');await recent.waitFor();
    await recent.locator('summary').click();
    await recent.getByRole('status').filter({hasText:'2 editions ready to resume.'}).waitFor();
    assert.deepEqual((await links.evaluateAll(els=>els.map(a=>a.href))).sort(),[routeFor('manas-7-130'),routeFor('gita-2-47')].sort());
    // Corrupt or forged history must never yield an unverified link. Simulate
    // a different-tab mark, an external path and a valid-looking wrong chapter.
    await page.evaluate(k=>{
      const state=JSON.parse(localStorage.getItem(k));
      state.passages['forged-1']={read:true};
      state.history.push({id:'forged-1',path:'/devotional/reader/bhagavad-gita/chapter-2/',at:new Date().toISOString()});
      state.history.push({id:'gita-2-47',path:'https://example.invalid/reader/bhagavad-gita/chapter-2/',at:new Date().toISOString()});
      state.history.push({id:'gita-2-47',path:'/devotional/reader/ramcharitmanas/chapter-7/',at:new Date().toISOString()});
      localStorage.setItem(k,JSON.stringify(state));
      window.dispatchEvent(new StorageEvent('storage',{key:k}));
    },key);
    await recent.getByRole('status').filter({hasText:'2 editions ready to resume.'}).waitFor();
    assert.deepEqual((await links.evaluateAll(els=>els.map(a=>a.href))).sort(),[routeFor('manas-7-130'),routeFor('gita-2-47')].sort());
    const gitaLink=recent.locator('li a[href='+JSON.stringify(routeFor('gita-2-47'))+']');
    assert.equal(await gitaLink.count(),1);
    await gitaLink.focus();
    assert.equal(await gitaLink.evaluate(el=>document.activeElement===el),true);
    await page.evaluate(k=>{
      const state=JSON.parse(localStorage.getItem(k));
      state.read=false;
      state.bookmark=false;
      localStorage.setItem(k,JSON.stringify(state));
      window.dispatchEvent(new StorageEvent('storage',{key:k}));
    },key);
    await recent.getByRole('status').filter({hasText:'1 edition ready to resume.'}).waitFor();
    assert.deepEqual(await links.evaluateAll(els=>els.map(a=>a.href)),[routeFor('manas-7-130')]);
    assert.equal(await recent.locator('summary').evaluate(el=>document.activeElement===el),true,'removed resume link returns keyboard focus to the disclosure');
    await links.first().focus();
    assert.equal(await links.first().evaluate(el=>document.activeElement===el),true);
    await page.evaluate(k=>{localStorage.setItem(k,'bad json');window.dispatchEvent(new StorageEvent('storage',{key:k}));},key);
    await recent.getByRole('status').filter({hasText:'Saved reading marks are unavailable in this browser.'}).waitFor();
    assert.equal(await links.count(),0);
    assert.equal(await recent.locator('summary').evaluate(el=>document.activeElement===el),true,'removed resume link returns keyboard focus to the disclosure');
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),'bad json');
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log('PASS Reader title, hosted language, partial translation/authentic coverage, intersection, keyboard, clear, privacy and responsive touch targets: '+width);
  }
  const noJS=await browser.newContext({viewport:{width:320,height:844},javaScriptEnabled:false,serviceWorkers:'block'});
  const staticPage=await noJS.newPage();
  await noJS.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort());
  await staticPage.goto(root+'reader/');
  assert.equal(await staticPage.locator('[data-reader-catalogue-filter]').isVisible(),false);
  assert.equal(await staticPage.locator('[data-reader-recent]').count(),0);
  const cards=staticPage.locator('[data-reader-edition]');
  assert.equal(await cards.count(),await cards.filter({visible:true}).count());
  await staticPage.locator('[data-reader-edition="bhagavad-gita"] h3 a').click();
  await staticPage.waitForURL(root+'reader/bhagavad-gita/');
  await noJS.close();
  console.log('PASS no-script fallback: all original edition links remain visible and usable');
}finally{await browser.close();preview.kill()}
