import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve, extname, sep} from 'node:path';
import {chromium} from 'playwright';

const root = resolve('site');
const types = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.xml':'text/xml','.wasm':'application/wasm'};
let rejectOrigin = false;
const server = createServer(async (req, res) => {
  if (rejectOrigin) { req.socket.destroy(); return; }
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://local.test').pathname);
    if (!path.startsWith('/devotional/')) throw new Error('Wrong prefix');
    let file = resolve(root, path.slice('/devotional/'.length));
    if (file !== root && !file.startsWith(root + sep)) throw new Error('Outside site');
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    let payload = await readFile(file);
    if (file === resolve(root, 'sitemap.xml')) {
      payload = payload.toString().replaceAll('https://ashishbharani.github.io/devotional/', base);
    }
    res.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store'});
    res.end(payload);
  } catch {
    res.writeHead(404); res.end();
  }
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const base = 'http://127.0.0.1:' + server.address().port + '/devotional/';
const index = '/devotional/search/search_index.json';
const large = new Set([index,'/devotional/assets/works-index.json','/devotional/assets/universal-search.json','/devotional/assets/universal-search-lite.json']);
const browser = await chromium.launch(process.env.HDC_CHROMIUM_EXECUTABLE ? {executablePath:process.env.HDC_CHROMIUM_EXECUTABLE,args:['--no-sandbox']} : {});
async function context(options = {}, blockCatalogue = false) {
  const c = await browser.newContext({viewport:{width:390,height:844},...options});
  await c.route('**/*', r => {
    const url = new URL(r.request().url());
    if (url.origin !== new URL(base).origin || (blockCatalogue && large.has(url.pathname) && url.pathname !== index)) return r.abort();
    return r.continue();
  });
  return c;
}
async function query(page) {
  await page.locator('label[for="__search"]:visible').first().click();
  await page.locator('[data-md-component="search-query"]').pressSequentially('panchang',{delay:50});
  await page.getByRole('link',{name:'Search the catalogue for “panchang”',exact:true}).waitFor();
  const results = page.locator('[data-md-component="search-result"]');
  const result = results.locator('a[href*="h=panchang"]').first();
  await result.waitFor({timeout:20000});
  return result;
}
try {
  const guest = await context({serviceWorkers:'block'});
  const page = await guest.newPage();
  const requests = [];
  page.on('request', r=>requests.push(new URL(r.url()).pathname));
  await page.goto(base+'find/', {waitUntil:'load'});
  assert.match(await page.locator('script[src*="bundle.hdc-lazy-"]').getAttribute('src'), /bundle[.]hdc-lazy-[0-9a-f]{16}[.]min[.]js$/);
  await page.waitForTimeout(1400);
  assert.equal(requests.filter(p=>large.has(p)).length, 0, 'idle cold page requested a search index');
  const sheets = requests.filter(p=>/\/stylesheets\/hdc-preview-[0-9a-f]{16}\.css$/.test(p));
  assert.equal(sheets.length,1,'cold Material startup must not fetch the same bundled stylesheet twice');
  const sharedSheet = page.locator('link[rel="stylesheet"][href*="hdc-preview-"]');
  const originalHref=await sharedSheet.getAttribute('href');
  assert.ok(originalHref.startsWith('/devotional/stylesheets/'),'root-relative address is stable across nested navigation');
  // Exercise actual instant navigation (not a fresh document) and the real
  // Back action. The shared stylesheet must stay mounted and requested once.
  await page.evaluate(()=>{ window.__hdcSharedSheetWitness = 'same document'; });
  const libraryNav=page.locator('.hdc-bottom-navigation a[href$="/library/"]');
  assert.ok(await libraryNav.isVisible(),'visible mobile Library navigation');
  await libraryNav.click();
  await page.waitForURL(base+'library/');
  await page.locator('#hdc-library-query').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.__hdcSharedSheetWitness),'same document');
  assert.equal(await sharedSheet.getAttribute('href'),originalHref);
  await page.goBack();await page.waitForURL(base+'find/');
  await page.locator('#abp-q').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.__hdcSharedSheetWitness),'same document');
  assert.equal(requests.filter(p=>/\/stylesheets\/hdc-preview-[0-9a-f]{16}\.css$/.test(p)).length,1,'instant Library/Back does not reload the shared stylesheet');


  const first = await query(page);
  assert.equal(requests.filter(p=>p===index).length,1);
  const highlightURL = new URL(await first.getAttribute('href'),page.url());
  await page.goto(highlightURL.href);
  await page.locator('[data-md-component="content"] mark').first().waitFor({timeout:15000});
  await guest.close();
  console.log('PASS: cold request boundary, deliberate first query and direct highlighted result');

  // Exercise the actual Material overlay and native toggle, not a mocked Escape.
  for (const width of [320,390,1440]) {
    const focusContext = await context({serviceWorkers:'block',viewport:{width,height:900},hasTouch:width<500},true);
    try {
      const focusPage = await focusContext.newPage();
      await focusPage.goto(base+'find/',{waitUntil:'load'});
      const opener = focusPage.locator('label.md-header__button[for="__search"]');
      const queryBox = focusPage.locator('.md-search__input');
      const mobile = await opener.isVisible();
      const previous = mobile ? opener : focusPage.locator('.md-header__inner a.md-logo').first();
      for (const gesture of (mobile ? ['Enter','tap','Space'] : ['click','click'])) {
        if (gesture === 'tap') await opener.tap();
        else if (mobile) await opener.press(gesture);
        else { await previous.focus(); await queryBox.click(); }
        await queryBox.fill('gita');
        await focusPage.waitForFunction(() => document.getElementById('__search').checked);
        await queryBox.press('Escape');
        await focusPage.waitForFunction(() => !document.getElementById('__search').checked);
        await focusPage.locator(':focus').and(previous).waitFor({state:'attached',timeout:4000});
        assert.equal(await queryBox.inputValue(),'gita');
      }
    } finally { await focusContext.close(); }
  }
  console.log('PASS: Escape preserves query and restores exact keyboard focus at phone and desktop widths');

  const installed = await context({},true);
  const offline = await installed.newPage();
  await offline.goto(base+'reader/');
  await offline.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, {timeout:60000});
  assert.equal(await offline.evaluate(async p => !!(await caches.match(new URL(p,location.origin))),index),true);
  await installed.setOffline(true);
  assert.equal(await offline.evaluate(() => navigator.onLine), false, 'emulation put the original document offline');
  // Some Chromium releases reset navigator.onLine in the new renderer on
  // reload even though Playwright's context still reports offline. Close the
  // origin transport as well, so neither the document nor the first query
  // can be satisfied by the server or the HTTP cache.
  rejectOrigin = true;
  try {
    await assert.rejects(installed.request.get(base+'?qa-origin-probe=offline', {timeout:3000,maxRetries:0}), /socket hang up|ECONNRESET/);
    const reload = await offline.reload();
    assert.ok(reload?.ok() && reload.fromServiceWorker(), 'offline reload must come from the service worker');
    assert.equal(await offline.evaluate(() => !!navigator.serviceWorker.controller), true);
    await query(offline);
  } finally {
    rejectOrigin = false;
  }
  await installed.close();
  console.log('PASS: first header search in an offline page controlled by the installed worker');

  const instant = await context({serviceWorkers:'block',viewport:{width:768,height:900}},true);
  const chapter = await instant.newPage();
  await chapter.goto(base+'reader/bhagavad-gita/chapter-1/');
  await chapter.waitForFunction(() => !!window.document$ && performance.getEntriesByType('resource')
    .some(entry => entry.name.endsWith('/sitemap.xml') && entry.responseEnd > 0));
  const before = await chapter.evaluate(() => performance.timeOrigin);
  await chapter.getByRole('link',{name:/Next reading page/i}).first().click();
  await chapter.waitForURL('**/reader/bhagavad-gita/chapter-2/');
  await chapter.locator('#gita-2-47').waitFor({state:'attached'});
  assert.equal(await chapter.evaluate(()=>performance.timeOrigin),before);
  await query(chapter);
  await instant.close();
  console.log('PASS: first native query after Material instant Reader navigation (optional deep suggestions isolated)');

  const noJS = await context({serviceWorkers:'block',javaScriptEnabled:false});
  const fallback = await noJS.newPage();
  await fallback.goto(base+'find/');
  await fallback.getByRole('heading',{level:1}).waitFor();
  await fallback.locator('a[href*="master-index"]').first().waitFor({state:'attached'});
  await noJS.close();
  console.log('PASS: no-JavaScript Find heading and master index fallback');
} finally {
  await browser.close();
  server.close();
}

