import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const server = spawn(process.execPath, ['scripts/serve_header_preview.mjs'], {
  env: {...process.env, HDC_PREVIEW_PORT: '0'}, stdio: ['ignore', 'pipe', 'inherit'],
});
const base = await new Promise((resolve, reject) => {
  server.stdout.once('data', data => resolve(String(data).match(/http:\/\/\S+/)?.[0]));
  server.once('error', reject);
});
const browser = await chromium.launch({executablePath: process.env.HDC_CHROME || undefined});
const asset = number => `assets/reader-offline/bhagavad-gita-chapter-${number}.txt`;
const chapter = number => `reader/bhagavad-gita/chapter-${number}/`;
const cacheName = 'dhc-offline-shelf-v1:/devotional/';
const shelf = 'tools/offline-shelf/';
const cached = (page, number) => page.evaluate(async ([cacheName, url]) => (await caches.open(cacheName)).match(url).then(Boolean), [cacheName, base + asset(number)]);

try {
  const context = await browser.newContext({viewport: {width: 320, height: 870}, hasTouch: true, serviceWorkers: 'allow', reducedMotion: 'reduce'});
  await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + 'tools/');
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.getByRole('link', {name: 'Offline Shelf', exact: true}).click();
  await page.waitForURL(base + shelf);
  await page.getByText('Your Offline Shelf is empty.').waitFor();
  assert.equal(await cached(page, 1), false);

  for (const number of [1, 2, 3]) {
    await page.goto(base + chapter(number));
    const save = page.getByRole('button', {name: 'Save to Offline Shelf', exact: true});
    assert.equal(await cached(page, number), false, 'visiting the chapter does not save its offline text');
    assert.equal(await page.getByRole('link', {name: /Download Sanskrit chapter/}).count(), 0);
    assert.equal(await page.locator('[data-offline-save] a[download]').count(), 0);
    assert.equal(await save.getAttribute('data-offline-chapter'), String(number));
    await save.click();
    await page.getByText(`Bhagavad Gita chapter ${number} is saved on your Offline Shelf.`).waitFor();
    assert.equal(await cached(page, number), true);
  }
  await page.evaluate(async () => {
    const other = await caches.open('unrelated-fixture');
    await other.put(new URL('unrelated-fixture.txt', location.href), new Response('keep'));
    localStorage.setItem('hdc-reader-v1', '{"bookmark":true}');
  });
  await context.setOffline(true);
  await page.goto(base + 'does-not-exist/deep/');
  await page.getByRole('heading', {name: 'You are offline', exact: true}).waitFor();
  await page.getByRole('link', {name: 'Open Offline Shelf', exact: true}).click();
  await page.waitForURL(base + shelf);
  const firstText = await readFile(resolve(process.env.HDC_SITE_DIR || 'site', asset(1)), 'utf8');
  const firstBytes = Buffer.byteLength(firstText);
  await page.getByText(/3 chapters stored/).waitFor();
  const third = page.getByRole('button', {name: 'Open Bhagavad Gita chapter 3', exact: true});
  await third.focus();
  await page.keyboard.press('Enter');
  await page.locator('[data-offline-reading]').waitFor({state: 'visible'});
  assert.equal(await page.locator('[data-offline-reading-title]').evaluate(el => document.activeElement === el), true);
  // Another tab can remove the selected stored chapter while this shelf remains
  // open. Reproduce the shared cache change, then trigger the real focus refresh.
  await page.evaluate(async ([name, url]) => {
    const cache = await caches.open(name);
    if (!await cache.delete(url)) throw Error('third chapter fixture missing');
    window.dispatchEvent(new Event('focus'));
  }, [cacheName, base + asset(3)]);
  await page.getByText(/2 chapters stored/).waitFor();
  await page.locator('[data-offline-reading]').waitFor({state: 'hidden'});
  assert.equal(await page.locator('#offline-shelf-items').evaluate(el => document.activeElement === el), true);
  assert.equal(await cached(page, 1), true);
  assert.equal(await cached(page, 2), true);
  assert.equal(await cached(page, 3), false);
  const chapterOne = page.locator('[data-offline-items] li').filter({hasText: 'Bhagavad Gita chapter 1 ·'});
  assert((await chapterOne.innerText()).includes(`${firstBytes.toLocaleString()} bytes`));
  const open = page.getByRole('button', {name: 'Open Bhagavad Gita chapter 1', exact: true});
  assert((await open.boundingBox()).height >= 44);
  await open.focus();
  await page.keyboard.press('Enter');
  await page.locator('[data-offline-text]').waitFor();
  assert.equal(await page.locator('[data-offline-text]').textContent(), firstText);
  assert.equal(await page.locator('[data-offline-reading-title]').evaluate(el => document.activeElement === el), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  await page.getByRole('button', {name: 'Close chapter'}).click();
  assert.equal(await open.evaluate(el => document.activeElement === el), true);
  await page.getByRole('button', {name: 'Remove Bhagavad Gita chapter 1', exact: true}).click();
  await page.getByText(/1 chapter stored/).waitFor();
  assert.equal(await cached(page, 1), false);
  assert.equal(await cached(page, 2), true);
  // A failed shared-cache refresh also removes the focused list control. Only
  // the test context's exact offline cache access is faulted; other state remains.
  await page.getByRole('button', {name: 'Open Bhagavad Gita chapter 2', exact: true}).focus();
  await page.evaluate(name => {
    const original = CacheStorage.prototype.open;
    CacheStorage.prototype.open = function(cache) {
      if (cache === name) return Promise.reject(new Error('isolated unavailable-storage fixture'));
      return original.call(this, cache);
    };
    window.restoreOfflineShelfFixture = () => { CacheStorage.prototype.open = original; };
    window.dispatchEvent(new Event('focus'));
  }, cacheName);
  await page.getByText('Browser storage is unavailable.', {exact: true}).waitFor();
  assert.equal(await page.locator('#offline-shelf-items').evaluate(el => document.activeElement === el), true);
  await page.evaluate(() => {
    window.restoreOfflineShelfFixture();
    delete window.restoreOfflineShelfFixture;
    window.dispatchEvent(new Event('focus'));
  });
  await page.getByText(/1 chapter stored/).waitFor();
  assert.equal(await cached(page, 2), true);
  await page.getByText('Clear saved chapters', {exact: true}).click();
  const clear = page.getByRole('button', {name: 'Clear all stored chapters'});
  assert(await clear.isDisabled());
  const scopeId = await clear.getAttribute('aria-describedby');
  assert.equal(scopeId, 'offline-shelf-clear-scope');
  const scope = await page.locator('#offline-shelf-clear-scope').innerText();
  assert.match(scope, /only the offline copies stored on this shelf/);
  assert.match(scope, /keeps your bookmarks, reading progress, preferences and files/);
  await page.getByRole('checkbox', {name: 'Remove every chapter stored on this shelf'}).check();
  await clear.click();
  await page.getByText('Your Offline Shelf is empty.').waitFor();
  assert.equal(await cached(page, 2), false);
  assert(await page.evaluate(() => caches.has('unrelated-fixture')));
  assert.equal(await page.evaluate(() => localStorage.getItem('hdc-reader-v1')), '{"bookmark":true}');
  await page.reload();
  await page.getByText('Your Offline Shelf is empty.').waitFor();
  assert.deepEqual(errors, []);
  await context.close();

  const corrupted = await browser.newContext({serviceWorkers: 'block'});
  await corrupted.route('**/*', route => {
    const url = route.request().url();
    if (url === base + asset(1)) return route.fulfill({body: 'damaged fixture', contentType: 'text/plain'});
    return url.startsWith(base) ? route.continue() : route.abort();
  });
  const attempt = await corrupted.newPage();
  await attempt.goto(base + chapter(1));
  await attempt.getByRole('button', {name: 'Save to Offline Shelf', exact: true}).click();
  await attempt.getByText('The chapter could not be saved.', {exact: false}).waitFor();
  assert.equal(await cached(attempt, 1), false);
  await corrupted.close();
  console.log('PASS verified chapter bytes saved by explicit action, real offline reload and reading, per-item removal, confirmed clear, cache isolation, background-focus recovery and corrupt-download rejection');
} finally {
  await browser.close();
  server.kill();
}
