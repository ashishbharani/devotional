import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],
  {env:{...process.env,HDC_PREVIEW_PORT:'4379'},stdio:['ignore','pipe','inherit']});
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
const browser=await chromium.launch(process.env.HDC_CHROME
  ? {executablePath:process.env.HDC_CHROME,args:['--no-sandbox','--disable-dev-shm-usage']} : {});
const base='http://127.0.0.1:4379/devotional/';
const chapter='reader/bhagavad-gita/chapter-1/', study='reader/bhagavad-gita/chapter-1-study/';
try {
  for (const [width,theme,js] of [[320,'abp-light',true],[390,'abp-dark',true],
      [768,'abp-light',true],[1440,'abp-dark',true],[390,'abp-light',false]]) {
    const ctx=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:js,serviceWorkers:'block'});
    const page=await ctx.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
    await page.goto(base+chapter,{waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('[data-reader-passage]').count(),47);
    const link=page.getByRole('link',{name:'English and Hindi study translations — provisional, not independently reviewed'});
    assert.equal(await link.count(),1); await link.press('Enter');
    await page.waitForURL(base+study); await page.locator('#study-gita-1-1').waitFor();
    if(js)await page.evaluate(t=>document.body.setAttribute('data-md-color-scheme',t),theme);
    assert.equal(await page.locator('[data-study-language="en"]').count(),47);
    assert.equal(await page.locator('[data-study-language="hi"]').count(),47);
    assert.match(await page.locator('main').innerText(),/not independently reviewed/i);
    assert.equal(await page.locator('article[id^="study-gita-1-"] .hdc-verse').count(),47);
    assert.equal(await page.locator('[data-reader-translation]').count(),0);
    const last=page.locator('#study-gita-1-47');
    await last.scrollIntoViewIfNeeded();
    assert(await last.isVisible());
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no page overflow');
    const toOriginal=last.getByRole('link',{name:'Original passage in Sacred Reader'});
    await toOriginal.press('Enter');
    await page.waitForURL(base+chapter+'#gita-1-47');
    assert(await page.locator('#gita-1-47').isVisible());
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(`PASS study/original native link, status, 94 translations, source, width ${width}, ${theme}, JS=${js}`);
  }
}finally{await browser.close();server.kill();}
