import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const root='http://127.0.0.1:4354/devotional/';
const parallelEnabled=['HDC_READER_ADDITIONS','HDC_CINEMATIC_REVIEW','HDC_ROUND1_PREVIEW'].every(key=>process.env[key]==='1');
async function selectInterface(page) {
  const readerLanguage=page.locator('[data-reader-parallel]');
  assert.equal(await readerLanguage.count(),parallelEnabled?1:0,'reading-language controls must match release flags');
  if (parallelEnabled) {
    assert.equal(await readerLanguage.inputValue(),'original','original text remains the privacy-preserving default');
    assert.equal(await page.locator('[data-reader-translation]:visible').count(),0);
    await readerLanguage.selectOption('interface');
  }
}

const manifest=JSON.parse(await readFile('data/reader-books/manifest.json','utf8'));
const book=JSON.parse(await readFile('data/reader-books/bhagavad-gita.json','utf8'));
const first=book.chapters[0].passages[0],second=book.chapters[0].passages[1],third=book.chapters[0].passages[2];
const sourceHash=value=>createHash('sha256').update(value).digest('hex');
const sourceSha256=manifest.outputs['bhagavad-gita.json'];
const sample='परीक्षण-केवल अनुवाद: धृतराष्ट्र ने संजय से पूछा।';
const path='assets/reader-translations/bhagavad-gita/hi.json';
const index={schema:1,books:{'bhagavad-gita':{languages:{
  hi:{path,sourceSha256,reviewedPassages:1,totalPassages:701}
}}}};
const pack={schema:1,book:'bhagavad-gita',language:'hi',status:'reviewed',sourceSha256,
  review:{reviewer:'SYNTHETIC TEST ONLY',reviewedOn:'2026-11-05',
    evidence:'https://example.test/test',rightsNote:'Synthetic test'},
  translations:{[first.id]:{sourceSha256:sourceHash(first.text),text:sample}}
};
const englishSample='Synthetic English fixture: Dhritarashtra asked Sanjaya.';
const englishThird='Synthetic historical edition fixture.';
const englishPack={...pack,language:'en',translations:{
  [first.id]:{sourceSha256:sourceHash(first.text),text:englishSample},
  [third.id]:{sourceSha256:sourceHash(third.text),text:englishThird}
}};
index.books['bhagavad-gita'].languages.en={
  path:'assets/reader-translations/bhagavad-gita/en.json',sourceSha256,
  reviewedPassages:2,totalPassages:701
};
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{
  env:{...process.env,HDC_PREVIEW_PORT:'4354'},stdio:['ignore','pipe','inherit']
});
await new Promise((resolve,reject)=>{
  server.stdout.once('data',resolve);server.once('error',reject);
});
const browser=await chromium.launch({
  ...(process.env.PANCHANG_BROWSER?{executablePath:process.env.PANCHANG_BROWSER}:{})
});
try {
  for(const width of [320,1440]) {
    const context=await browser.newContext({viewport:{width,height:940},serviceWorkers:'block'});
    const page=await context.newPage(),errors=[],packRequests=[],external=[];
    await context.route('**/*',route=>{
      if(route.request().url().startsWith(root))return route.continue();
      external.push(new URL(route.request().url()).origin);return route.abort();
    });
    // Record the language at the actual text mutation, not after the
    // asynchronous generic translation observer could repair an inherited tag.
    await page.addInitScript(()=>{
      const descriptor=Object.getOwnPropertyDescriptor(Node.prototype,'textContent');
      window.__readerLanguageWrites=[];
      Object.defineProperty(Node.prototype,'textContent',{...descriptor,set(value){
        if(this.matches?.('[data-reader-translation-status], [data-reader-translation] > summary')){
          window.__readerLanguageWrites.push({kind:this.hasAttribute('data-reader-translation-status')?'status':'summary',
            language:this.closest('[lang]')?.lang||document.documentElement.lang,
            explicit:this.getAttribute('lang'),translate:this.getAttribute('translate'),value:String(value)});
        }
        descriptor.set.call(this,value);
      }});
    });
    page.on('pageerror',error=>errors.push(error.message));
    await context.route('**/assets/reader-translations/index.json',route=>
      route.fulfill({contentType:'application/json',body:JSON.stringify(index)}));
    await context.route('**/assets/reader-translations/bhagavad-gita/hi.json',route=>{
      packRequests.push(route.request().url());
      return route.fulfill({contentType:'application/json',body:JSON.stringify(pack)});
    });
    await context.route('**/assets/reader-translations/bhagavad-gita/en.json',route=>
      route.fulfill({contentType:'application/json',body:JSON.stringify(englishPack)}));
    await page.goto(root+'reader/bhagavad-gita/chapter-1/#gita-1-1');
    await page.waitForFunction(()=>window.abpI18n&&document.querySelector('.abp-language-btn:not(:disabled)'));
    const original=await page.locator('#gita-1-1 .hdc-verse').innerText();
    assert.equal(await page.locator('#gita-1-1 .hdc-verse').getAttribute('translate'),'no');
    await selectInterface(page);
    await page.waitForFunction(()=>document.querySelector('#gita-1-1 [data-reader-translation-text]')?.textContent==='Synthetic English fixture: Dhritarashtra asked Sanjaya.');
    assert.equal(await page.locator('#gita-1-1 [data-reader-translation-text]').getAttribute('lang'),'en');
    await page.evaluate(()=>window.abpI18n.applyLanguage('hi'));
    await page.waitForFunction(()=>!document.querySelector('#gita-1-1 [data-reader-translation]').hidden);
    assert.equal(await page.locator('#gita-1-1 [data-reader-translation-text]').innerText(),sample);
    assert.equal(await page.locator('#gita-1-1 [data-reader-translation] summary').innerText(),await page.evaluate(()=>window.abpI18n.t('readerTranslationTitle')));
    assert.equal(await page.locator('#gita-1-1 [data-reader-translation-text]').getAttribute('lang'),'hi');
    assert.equal(await page.locator('#gita-1-2 [data-reader-translation]').isVisible(),false);
    assert.equal(await page.locator('#gita-1-1 .hdc-verse').innerText(),original);
    assert.equal(await page.locator('[data-reader-translation-status]').textContent(),await page.evaluate(()=>window.abpI18n.t('readerPageCoverage')+' '+(1).toLocaleString('hi')+'/'+document.querySelectorAll('[data-reader-passage][data-reader-source-sha256]').length.toLocaleString('hi')));
    await page.locator('[data-reader-options] > summary').click();
    await page.locator('[data-reader-query]').fill('परीक्षण-केवल');
    assert.equal(await page.locator('#gita-1-1').isVisible(),true);
    assert.equal(await page.locator('#gita-1-2').isVisible(),false);
    await page.locator('[data-reader-query]').fill('');
    await page.evaluate(()=>window.abpI18n.applyLanguage('mr'));
    await page.waitForFunction(()=>document.querySelector('[data-reader-translation-status]')?.textContent===window.abpI18n?.t('readerMissing'));
    assert.equal(await page.locator('#gita-1-1 [data-reader-translation]').isVisible(),false);
    await page.evaluate(()=>window.abpI18n.applyLanguage('hi'));
    await page.waitForFunction(()=>!document.querySelector('#gita-1-1 [data-reader-translation]').hidden);
    assert.equal(packRequests.length,1,'one selected pack, reused across language switches');
    await page.evaluate(()=>window.abpI18n.applyLanguage('en'));
    await page.waitForFunction(()=>document.querySelector('#gita-1-1 [data-reader-translation-text]')?.textContent==='Synthetic English fixture: Dhritarashtra asked Sanjaya.');
    assert.equal(await page.locator('#gita-1-1 [data-reader-translation-text]').innerText(),englishSample);
    assert.equal(await page.locator('#gita-1-1 [data-reader-translation-text]').getAttribute('lang'),'en');
    assert.equal(await page.locator('#gita-1-2 [data-reader-translation]').isVisible(),false);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.equal(await page.locator('#gita-1-1 .hdc-verse').innerText(),original);
    if(parallelEnabled){
      const status=page.locator('[data-reader-translation-status]'),reading=page.locator('[data-reader-parallel]');
      const assertLabel=async(kind,value,language)=>{
        const writes=await page.evaluate(({kind,value})=>window.__readerLanguageWrites.filter(row=>row.kind===kind&&row.value===value),{kind,value});
        assert.ok(writes.length,'actual text mutation witness '+kind);
        assert.deepEqual(writes.map(({language,explicit,translate})=>[language,explicit,translate]).at(-1),[language,language,'no']);
      };
      await page.evaluate(()=>window.abpI18n.applyLanguage('ta'));
      await page.waitForFunction(()=>document.querySelector('[data-reader-translation-status]')?.textContent===window.abpI18n.t('readerMissing'));
      await reading.selectOption('original');
      const originalOnly='Showing original text only. No Reader translation was requested.';
      assert.equal(await status.textContent(),originalOnly);
      await assertLabel('status',originalOnly,'en');
      assert.equal(await page.locator('[data-reader-translation]:visible').count(),0);
      await reading.selectOption('en');
      await page.waitForFunction(()=>document.querySelector('#gita-1-3 [data-reader-translation-text]')?.textContent==='Synthetic historical edition fixture.');
      // This is a generated real historical context, not fabricated metadata.
      const historical=page.locator('#gita-1-3 [data-reader-translation-context="en"]');
      assert.equal(await historical.count(),1,'reviewed chapter-one historical context');
      assert.equal(await historical.isVisible(),true);
      const title=await historical.getAttribute('data-reader-translation-title');
      assert.equal(title,'Historical English translation');
      assert.equal(await page.locator('#gita-1-3 [data-reader-translation] summary').textContent(),title);
      await assertLabel('summary',title,'en');
      const generic=await page.evaluate(()=>window.abpI18n.t('readerTranslationTitle'));
      assert.equal(await page.locator('#gita-1-1 [data-reader-translation] summary').textContent(),generic);
      await assertLabel('summary',generic,'ta');
      assert.equal(await page.locator('#gita-1-3 [data-reader-translation-text]').getAttribute('lang'),'en');
      assert.equal(await status.getAttribute('lang'),'ta');
      const coverage=await page.evaluate(()=>window.abpI18n.t('readerPageCoverage')+' '+(2).toLocaleString('ta')+'/'+document.querySelectorAll('[data-reader-passage][data-reader-source-sha256]').length.toLocaleString('ta'));
      assert.equal(await status.textContent(),coverage);await assertLabel('status',coverage,'ta');
      const held=page.locator('#gita-1-2 .hdc-verse');
      assert.equal(await page.locator('#gita-1-2 [data-reader-translation]').isVisible(),false);
      assert.equal(await held.getAttribute('translate'),'no');
      assert.equal(await held.getAttribute('lang'),'sa');
      assert.equal(await page.locator('#gita-1-2').getAttribute('data-reader-source-sha256'),sourceHash(second.text));
      await reading.selectOption('hi');
      await page.waitForFunction(()=>document.querySelector('#gita-1-1 [data-reader-translation-text]')?.textContent.includes('परीक्षण-केवल'));
      assert.equal(await page.locator('#gita-1-1 [data-reader-translation-text]').getAttribute('lang'),'hi');
      assert.equal(await page.locator('#gita-1-1 [data-reader-translation] summary').getAttribute('lang'),'ta');
      assert.equal(await page.locator('#gita-1-3 [data-reader-translation]').isVisible(),false);
      assert.equal(await status.getAttribute('lang'),'ta');
      await reading.selectOption('interface');
      await page.waitForFunction(()=>document.querySelector('[data-reader-translation-status]')?.textContent===window.abpI18n.t('readerMissing'));
      const missing=await status.textContent();await assertLabel('status',missing,'ta');
      assert.equal(await page.locator('[data-reader-translation]:visible').count(),0);
      assert.equal(await page.locator('#gita-1-1 .hdc-verse').innerText(),original);
    }
    assert.deepEqual(external,[],'guest Reader switches must not contact external providers');
    assert.deepEqual(errors,[]);
    await context.close();
  }
  const bad=await browser.newContext({serviceWorkers:'block'}),p=await bad.newPage(),badExternal=[];
  await bad.route('**/*',route=>{
    if(route.request().url().startsWith(root))return route.continue();
    badExternal.push(new URL(route.request().url()).origin);return route.abort();
  });
  await bad.route('**/assets/reader-translations/index.json',route=>
    route.fulfill({contentType:'application/json',body:JSON.stringify(index)}));
  await bad.route('**/assets/reader-translations/bhagavad-gita/hi.json',route=>
    route.fulfill({contentType:'application/json',body:JSON.stringify({
      ...pack,sourceSha256:'0'.repeat(64)
    })}));
  await p.goto(root+'reader/bhagavad-gita/chapter-1/');
  await p.waitForFunction(()=>window.abpI18n&&document.querySelector('.abp-language-btn:not(:disabled)'));
  await selectInterface(p);
  await p.evaluate(()=>window.abpI18n.applyLanguage('hi'));
  await p.waitForFunction(()=>document.querySelector('[data-reader-translation-status]')?.textContent===window.abpI18n?.t('readerError'));
  assert.equal(await p.locator('[data-reader-translation]:visible').count(),0);
  assert.equal(await p.locator('[data-reader-translation-status]').getAttribute('lang'),'hi');
  assert.equal(await p.locator('[data-reader-translation-status]').getAttribute('translate'),'no');
  assert.deepEqual(badExternal,[]);
  await bad.close();
  console.log('PASS Reader translated passages: Hindi and English packs, protected originals, missing-language fallback, exact source hashes, search, 320/1440px and language restoration');
} finally {
  await browser.close();
  server.kill();
}
