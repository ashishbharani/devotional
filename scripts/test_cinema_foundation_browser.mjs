import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium} = await import(process.env.HDC_PLAYWRIGHT ? pathToFileURL(process.env.HDC_PLAYWRIGHT) : 'playwright');
const base = process.env.HDC_PREVIEW_URL || 'http://127.0.0.1:4471/devotional/';
const browser = await chromium.launch({executablePath:process.env.HDC_CHROMIUM, args:['--no-sandbox']});
try {
  for (const width of [320,390,768,1440]) {
    const page = await browser.newPage({viewport:{width,height:800}, isMobile:width<600,hasTouch:width<600});
    await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    await page.goto(base,{waitUntil:'domcontentloaded'});
    const easy = page.getByRole('button',{name:'Easy reading',exact:true});
    await easy.waitFor();
    const search = page.getByRole('searchbox',{name:'Search devotional works'});
    assert(await search.isVisible());
    assert(await page.locator('.udhc-hero-art img').evaluate(el => el.decode().then(()=>el.naturalWidth>0)));
    const dock = page.locator('.hdc-bottom-navigation');
    const dockVisible = await dock.isVisible();
    if (dockVisible) {
      const links = await dock.locator(':scope > :is(a,button)').evaluateAll((elements) => elements.map(e => [e.textContent.trim(),e.offsetWidth,e.offsetHeight]));
      assert.deepEqual(links.map(([x])=>x), ['Home','Panchang','Find','Reader','Library','Tools']);
      assert(links.every(([,w,h])=>w>=44&&h>=44),JSON.stringify(links));
      const labels = await dock.locator(':scope > :is(a,button) > span').evaluateAll(elements => elements.map(e => { const range = document.createRange(); range.selectNodeContents(e); return [e.textContent.trim(),range.getClientRects().length]; }));
      assert(labels.every(([,lines]) => lines === 1),JSON.stringify(labels));
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth<=document.documentElement.clientWidth+1), true);
    if (process.env.HDC_SCREENSHOTS && [390,1440].includes(width)) await page.screenshot({path:process.env.HDC_SCREENSHOTS+'/home-'+width+'.png',animations:'disabled'});
    await easy.click();
    await page.waitForFunction(() => document.documentElement.classList.contains('abp-text-2'));
    assert(await page.locator('[data-hdc-reading-status]').textContent());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth<=document.documentElement.clientWidth+1), true);
    assert(await page.evaluate(()=>document.documentElement.classList.contains('abp-still')));
    await easy.click();
    assert(await page.locator('dialog[open]').isVisible());
    await page.keyboard.press('Escape');
    const reader = dockVisible ? dock.getByRole('link',{name:'Reader',exact:true}) : page.getByRole('link',{name:'Read sacred texts',exact:true});
    await reader.click();
    await page.waitForURL(dockVisible?'**/reader/':'**/library/');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.documentElement.classList.contains('abp-text-2') && document.documentElement.classList.contains('abp-still'));
    await page.close();
    console.log('Passed:',width);
  }
  const preference = await browser.newPage({viewport:{width:390,height:800}});
  await preference.addInitScript(() => localStorage.setItem('abp-a11y', JSON.stringify({text:3,contrast:true,noshortcuts:true,custom:true})));
  await preference.goto(base,{waitUntil:'domcontentloaded'});
  await preference.getByRole('button',{name:'Easy reading',exact:true}).click();
  const saved = await preference.evaluate(() => JSON.parse(localStorage.getItem('abp-a11y')));
  assert.equal(saved.text,3);
  for (const k of ['contrast','noshortcuts','custom','spacing','underline','motion']) assert.equal(saved[k],true, k);
  console.log('Passed: preserves larger text, high contrast, keyboard choice and unknown preference');

  const still = await browser.newPage({viewport:{width:390,height:800},reducedMotion:'reduce'});
  await still.goto(base,{waitUntil:'domcontentloaded'});
  await still.locator('[data-hdc-reading-quick]').waitFor();
  assert.equal(await still.locator('[data-hdc-motion]').isVisible(),false);
  assert.equal(await still.locator('.hdc-threshold').evaluate(el=>getComputedStyle(el,'::after').animationName),'none');
  console.log('Passed: OS reduced motion');
} finally { await browser.close(); }
