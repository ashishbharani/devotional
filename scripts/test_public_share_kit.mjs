import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || 'playwright');
const site = resolve(process.env.HDC_SITE_DIR || 'site');
const prefix = '/devotional/';
const canonicalBase = 'https://ashishbharani.github.io' + prefix;
const mime = { '.html': 'text/html;charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.json': 'application/json' };
const server = createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (!pathname.startsWith(prefix)) return res.writeHead(404).end();
  const relative = decodeURIComponent(pathname.slice(prefix.length));
  const target = resolve(site, relative.endsWith('/') || !relative ? relative + 'index.html' : relative);
  try {
    if (!target.startsWith(site + sep) || !statSync(target).isFile()) return res.writeHead(404).end();
  } catch { return res.writeHead(404).end(); }
  res.writeHead(200, { 'Content-Type': mime[extname(target)] || 'application/octet-stream' });
  createReadStream(target).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + prefix;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.HDC_CHROME || undefined });
  const scope = '[data-public-share-kit]';
  const routedPage = async opts => {
    const page = await browser.newPage({ ...opts, serviceWorkers: 'block' });
    await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
    return page;
  };
  const target = 'site-updates/';
  const canonical = canonicalBase + target;
  for (const width of [320, 390, 1440]) {
    const page = await routedPage({ viewport: { width, height: 850 } });
    await page.addInitScript(() => {
      window.shareCalls = [];
      window.clipboardWrites = [];
      Object.defineProperty(navigator, 'share', { configurable: true, value: async data => window.shareCalls.push(data) });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async text => window.clipboardWrites.push(text)
      } });
    });
    assert((await page.goto(base + target + '?token=not-for-sharing#written-note')).ok());
    const kit = page.locator(scope);
    await kit.getByRole('button', { name: 'Share', exact: true }).press('Enter');
    const shares = await page.evaluate(() => window.shareCalls);
    assert.equal(shares.length, 1);
    assert.equal(shares[0].url, canonical);
    assert(!JSON.stringify(shares).includes('not-for-sharing'));
    await kit.getByRole('button', { name: 'Copy link', exact: true }).click();
    assert.deepEqual(await page.evaluate(() => window.clipboardWrites), [canonical]);
    await kit.locator('summary').press('Enter');
    await kit.getByRole('button', { name: 'Copy caption', exact: true }).click();
    const caption = (await page.evaluate(() => window.clipboardWrites))[1];
    assert(caption.endsWith(canonical) && !caption.includes('written-note'));
    assert(await kit.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    for (const [name, size] of [['Download square card', [1080, 1080]], ['Download vertical card', [1080, 1920]]]) {
      const card = kit.getByRole('link', { name });
      assert.deepEqual(await card.evaluate(async a => {
        const img = new Image();
        img.src = a.href;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }), size);
      assert((await card.boundingBox()).height >= 44);
    }
    assert((await kit.getByRole('button', { name: 'Share', exact: true }).boundingBox()).height >= 44);
    if (process.env.HDC_SHARE_PREVIEW_DIR && width !== 320) {
      await kit.screenshot({ path: resolve(process.env.HDC_SHARE_PREVIEW_DIR, `share-${width}.png`) });
    }
    await page.close();
  }
  const fallback = await routedPage({ viewport: { width: 390, height: 850 } });
  await fallback.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async () => { throw new DOMException('Denied', 'NotAllowedError'); }
    } });
  });
  assert((await fallback.goto(base + target)).ok());
  assert(!(await fallback.locator('[data-share-native]').isVisible()));
  await fallback.getByRole('button', { name: 'Copy link', exact: true }).click();
  assert.equal(await fallback.locator('[data-share-url]').inputValue(), canonical);
  assert(await fallback.locator('[data-share-url]').evaluate(x => x === document.activeElement));
  for (const route of ['', '404.html', 'journeys/', 'reader/', 'tools/prayer-journal/', 'tools/saved-shelf/']) {
    assert((await fallback.goto(base + route)).ok(), route);
    assert.equal(await fallback.locator(scope).count(), 0, route);
  }
  await fallback.close();
  const noJS = await routedPage({ javaScriptEnabled: false });
  assert((await noJS.goto(base + target)).ok());
  await noJS.locator(scope + ' summary').click();
  assert(await noJS.locator('[data-share-url]').isVisible());
  assert.equal(await noJS.locator('[data-share-url]').inputValue(), canonical);
  assert(await noJS.getByRole('link', { name: 'Download square card' }).isVisible());
  console.log('PASS Share kit: 320/390/1440px, canonical-only native/copy, downloadable artwork, protected routes, keyboard and desktop/no-JS fallback.');
} finally {
  await browser?.close();
  server.close();
}
