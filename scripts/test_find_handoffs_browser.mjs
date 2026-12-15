import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.HDC_PREVIEW_URL || 'http://127.0.0.1:4310/devotional/';
const browser = await chromium.launch({executablePath:process.env.HDC_CHROME || undefined});
const outbound = '**/{works-index,universal-search}.json*';
function assertFind(url, expected) {
  const actual = new URL(url);
  assert.equal(actual.pathname, new URL('find/',base).pathname);
  assert.equal(actual.searchParams.get('w'),expected);
}
try {
  for (const width of [320,390,1440]) {
    const context = await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
    await context.route('**/*',route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    let release;
    const waitForFailure = new Promise(resolve => { release = resolve; });
    await context.route(outbound, async route => { await waitForFailure; await route.abort(); });
    const page = await context.newPage();
    const phrase = 'Śrī Hanumān Chālīsā';
    try {
      await page.goto(base);
      const openSearch = page.locator('label.md-header__button[for="__search"]');
      if (await openSearch.isVisible()) await openSearch.click();
      const input = page.locator('[data-md-component="search-query"]');
      await input.fill('Old text');
      await input.fill(phrase);
      const direct = page.locator('.abp-universal-overlay > a');
      await direct.waitFor();
      assert.equal(await page.locator('.abp-universal-overlay > a').count(),1);
      assertFind(await direct.getAttribute('href'),phrase);
      await direct.focus();
      release();
      await page.getByText('Quick suggestions are unavailable.',{exact:false}).waitFor();
      assert.equal(await direct.evaluate(el => document.activeElement === el),true);
      await direct.press('Enter');
      await page.waitForURL(url => url.pathname.endsWith('/find/'));
      assertFind(page.url(),phrase);
      // Find now renders the reviewed catalogue sources in one canonical row,
      // rather than duplicating the original-language shortcut.
      const result = page.locator('#abp-results [data-work-result]');
      await result.waitFor();
      assert.equal(await result.count(), 1);
      assert.match(await result.textContent(), /Original Awadhi/);
      const source = new URL(await result.locator('.where > a').getAttribute('href'), base);
      assert.equal(source.pathname, new URL('categories/01-deities-sub-deities-and-divine-forms/hanuman/', base).pathname);
      assert.equal(source.hash, '#work-HDL2-CWID-25F980F2BD34A2107382');
      const recordingSearch = result.locator('a[target="_blank"]');
      assert.equal(await recordingSearch.count(), 1);
      assert.equal(await recordingSearch.innerText(), 'Search recordings on YouTube');
      assert.match(await recordingSearch.getAttribute('aria-label'), /^Hanuman Chalisa\b/);
      assert.equal(await recordingSearch.getAttribute('href'),
        'https://www.youtube.com/results?search_query=Hanuman+Chalisa');
    } finally {
      release();
      await context.close();
    }
    console.log('PASS header-to-Find handoff with unavailable suggestions at '+width+'px');
  }
  const context = await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});
  const page = await context.newPage();
  for (const path of ['', 'a-z/','explore/','ask-library/']) {
    await page.goto(base+path);
    const form = page.locator('form:has(input[name=w])');
    const query = 'गीता २.४७';
    await form.locator('input[name=w]').fill(query);
    await form.locator('button[type=submit]').click();
    await page.waitForURL(url => url.pathname.endsWith('/find/'));
    assertFind(page.url(),query);
    assert.match(await page.locator('.abp-finder noscript').innerHTML(), /href="..\/master-index\/"/);
  }
  await context.close();
  console.log('PASS four native Find handoffs and category fallback without JavaScript');
} finally {await browser.close();}
