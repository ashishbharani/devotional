import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from "node:module";
const {chromium} = createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || "playwright");

const port = process.env.HDC_PREVIEW_PORT || '4394';
const base = `http://127.0.0.1:${port}/devotional/`;
const server = spawn(process.execPath, ['scripts/serve_header_preview.mjs'], {
  env: {...process.env, HDC_PREVIEW_PORT: port}, stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('error', reject);
    server.once('exit', code => reject(new Error(`Preview server exited: ${code}`)));
  });
  browser = await chromium.launch(process.env.HDC_CHROME ? {executablePath: process.env.HDC_CHROME} : {});
  for (const [width, javaScriptEnabled] of [[320, false], [390, true], [768, false], [1440, true]]) {
    const context = await browser.newContext({viewport: {width,height: 850}, javaScriptEnabled, reducedMotion: 'reduce', serviceWorkers: 'block'});
    await context.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const page = await context.newPage();
    assert.equal((await page.goto(base + 'panchang/')).status(), 200);
    const guide = page.locator('details[data-panchang-reading-guide]');
    const entry = guide.getByRole('link', {name: 'Learn one Panchang concept at a time'});
    const explainer = page.locator('details[data-panchang-timing-explainer]');
    if (process.env.HDC_PANCHANG_LEARNING_DISABLED === '1') {
      assert.equal(await explainer.count(), 0);
      assert.equal(await guide.locator('a[href*="panchang-learning"]').count(), 0);
      assert.equal((await page.goto(base + 'tools/panchang-learning/')).status(), 404);
    } else {
      assert.equal(await explainer.count(), 1);
      await explainer.locator('summary').press('Enter');
      for (const label of ['Calculated daily windows', 'Published festival puja windows', 'Before you use a time']) {
        assert(await explainer.getByText(label, {exact: true}).isVisible());
      }
      assert.match(await explainer.innerText(), /not a substitute/);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await explainer.locator('summary').press('Enter');
      await guide.locator('summary').press('Enter');
      await entry.click();
      await page.waitForURL(base + 'tools/panchang-learning/');
      const article = page.locator('main article');
      assert(await article.getByRole('heading', {name: 'Panchang Learning Mode', level: 1}).isVisible());
      assert.equal(await article.locator('details.abp-location-manual').count(), 5);
      for (const id of ['tithi', 'vara', 'nakshatra', 'yoga', 'karana']) {
        const item = article.locator('details#' + id);
        const summary = item.locator('summary');
        const example = item.getByText('Try an example:', {exact: true});
        assert.equal(await example.isVisible(), false);
        await summary.press('Enter');
        assert(await example.isVisible());
        await summary.press('Enter');
        assert.equal(await example.isVisible(), false);
      }
      assert.equal(await article.getByRole('link', {name: /India Meteorological Department/}).count(), 1);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await article.getByRole('link', {name: 'Today’s Panchang'}).click();
      await page.waitForURL(base + 'panchang/');
    }
    await context.close();
  }
  console.log('PASS Panchang lessons: phone, tablet, desktop and keyboard/no-script; disabled routes hidden when requested.');
} finally {
  await browser?.close();
  server.kill();
}
