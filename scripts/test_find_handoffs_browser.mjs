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
    if (width === 390) await context.addInitScript(() => {
      const key = 'test-find-return-trace';
      const get = Storage.prototype.getItem;
      const set = Storage.prototype.setItem;
      const record = (event, value) => {
        try {
          const trace = JSON.parse(get.call(sessionStorage,key) || '[]');
          trace.push({event,value,path:location.pathname,y:scrollY});
          set.call(sessionStorage,key,JSON.stringify(trace.slice(-30)));
        } catch { /* diagnostics cannot affect browser behavior */ }
      };
      for (const method of ['getItem','setItem','removeItem']) {
        const original = Storage.prototype[method];
        Storage.prototype[method] = function(name,...args) {
          const result = original.call(this,name,...args);
          if (name === 'dhc:find-return') record(method,method === 'getItem' ? result : args[0]);
          return result;
        };
      }
      window.addEventListener('popstate', () => record('popstate', history.state), true);
      const nativeScroll = window.scrollTo;
      window.scrollTo = function(...args) {
        record('scrollTo',args);
        return nativeScroll.apply(window,args);
      };
    });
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
      // The real result link must land on this work, and a fresh guest may
      // open the very same URL without any preceding Find history.
      const resultLink = result.locator('.where > a');
      if (width === 390) {
        await resultLink.evaluate(link => {
          link.scrollIntoView({block:'center',behavior:'instant'});
          link.addEventListener('click', () => {
            // Record the real location at activation, independent of the app's history marker.
            sessionStorage.setItem('test-find-origin-y',String(window.scrollY));
          }, {capture:true,once:true});
        });
      }
      await resultLink.click();
      await page.waitForURL(url => url.pathname === source.pathname && url.hash === source.hash);
      const target = page.locator(`[id="${source.hash.slice(1)}"]`);
      await target.waitFor({state:'attached'});
      await page.goBack();
      await page.waitForURL(url => url.pathname === new URL('find/',base).pathname && url.searchParams.get('w') === phrase);
      assert.equal(await page.locator('#abp-q').inputValue(),phrase);
      await result.waitFor();
      assert.equal(await result.count(),1);
      if (width === 390) {
        const fromY = await page.evaluate(() => Number(sessionStorage.getItem('test-find-origin-y')));
        assert(fromY > 0,'the work link was opened away from the top');
        try {
          await page.waitForFunction(y => Math.abs(window.scrollY - y) <= 2,fromY);
        } catch (error) {
          const diagnosis = await page.evaluate(() => ({
            currentY:scrollY, availableY:document.scrollingElement.scrollHeight - innerHeight,
            navType:performance.getEntriesByType('navigation')[0]?.type,
            trace:JSON.parse(sessionStorage.getItem('test-find-return-trace') || '[]')
          }));
          console.error('Find cross-page scroll mismatch:',JSON.stringify({expectedY:fromY,...diagnosis}));
          throw error;
        }
        console.log('PASS cross-page Find return keeps the result scroll position');
        // Make the previous scroll position deterministic across viewports.
        // In particular, the empty result state is normally too short to
        // observe whether the restored search actually called scrollTo.
        const previousY = await page.evaluate(() => {
          const spacer = document.createElement('div');
          spacer.style.height = '1000px';
          document.body.append(spacer);
          window.scrollTo({top:420,behavior:'instant'});
          const y = window.scrollY;
          const nativeScroll = window.scrollTo.bind(window);
          window.__findRestoredY = null;
          window.scrollTo = (...args) => {
            if (args[0]?.behavior === 'instant') window.__findRestoredY = args[0].top;
            return nativeScroll(...args);
          };
          const field = document.querySelector('#abp-q');
          field.value = '';
          field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
          return y;
        });
        assert(previousY > 0);
        await page.waitForURL(url => !url.searchParams.has('w'));
        await page.evaluate(() => window.history.back());
        await page.waitForURL(url => url.searchParams.get('w') === phrase);
        await result.waitFor();
        await page.waitForFunction(y => window.__findRestoredY === y,previousY);
        const guestContext = await browser.newContext({javaScriptEnabled:false, viewport:{width,height:844}, serviceWorkers:'block'});
        try {
          const guest = await guestContext.newPage();
          assert((await guest.goto(source.href)).ok());
          assert.equal(new URL(guest.url()).hash,source.hash);
          await guest.locator(`[id="${source.hash.slice(1)}"]`).waitFor({state:'attached'});
        } finally { await guestContext.close(); }
      }

    } finally {
      release();
      await context.close();
    }
    console.log('PASS header-to-Find, exact work landing and browser Back at '+width+'px');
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
