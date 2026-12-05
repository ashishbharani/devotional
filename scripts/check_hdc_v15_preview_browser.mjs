import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { SearchEngine } from '../docs/javascripts/search-core.mjs';

const preview = path.resolve(process.argv[2] ?? '');
const read = async file => JSON.parse(await readFile(path.join(preview, file), 'utf8'));
const edition = process.argv[3] === '--edition';
const site = edition ? path.resolve(process.env.HDC_TEST_SITE || 'site') : path.join(preview, 'site');
const readSite = async file => JSON.parse(await readFile(path.join(site, file), 'utf8'));
let included;
if (edition) {
  const byCategory = new Map();
  const records = Object.entries(await read('additions.json'));
  for (const [cwid, source] of records) {
    if (!byCategory.has(source.category)) byCategory.set(source.category, {cwid, source});
  }
  included = [...byCategory.values()];
  assert.equal(records.length, (await read('edition-summary.json')).added);
} else {
  const manifest = await read('preview-summary.json');
  assert.equal(manifest.strict_build, 'passed');
  included = await read('category-43-included.json');
}
const compactBytes = await readFile(path.join(site, 'assets/works-index.json'));
const compact = JSON.parse(compactBytes);
const index = await readSite('assets/universal-search.json');
assert.equal(createHash('sha256').update(compactBytes).digest('hex'), index.compactDigest);
const engine = new SearchEngine(compact, index);
const byId = new Map(compact.works.map((row, i) => [row[6], i]));
for (const {cwid, source} of included) {
  const i = byId.get(cwid);
  assert.ok(engine.search(source.title, { category: source.category }).hits.some(hit => hit.index === i), source.title);
  assert.ok(!engine.search(source.title, { category: source.category, tier: 'T2' }).hits.some(hit => hit.index === i), source.title);
}
console.log(`PASS search and unspecified Tier for ${included.length} representative additions`);

const port = '4381';
const previewServer = spawn(process.execPath, ['scripts/serve_header_preview.mjs'], {
  env: {...process.env, HDC_SITE_DIR: site, HDC_PREVIEW_PORT: port},
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  await Promise.race([
    once(previewServer.stdout, 'data'),
    once(previewServer, 'exit').then(([code]) => { throw new Error(`Preview server exited with ${code}`); }),
  ]);
  browser = await chromium.launch();
  const base = `http://127.0.0.1:${port}/devotional/`;
  const sample = included.find(item => item.source.category === 43);
  const old = compact.works[0];
  for (const [width, scheme] of [[320, 'abp-dark'], [1440, 'abp-light']]) {
    const page = await browser.newPage({ viewport: {width, height: 900}, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/https?:\/\//, request => {
      if (request.request().url().startsWith(base)) return request.continue();
      return request.abort();
    });
    await page.goto(base + 'master-index/');
    await page.locator('body').evaluate((body, color) => body.setAttribute('data-md-color-scheme', color), scheme);
    const category = page.getByRole('link', {name: /Astra, Shastra & Divyastra/i}).first();
    await category.waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({path: path.join(preview, `master-index-${width}.png`)});
    await page.goto(base + 'find/?' + new URLSearchParams({w: sample.source.title, category: '43'}));
    const result = page.locator('#abp-results tr').filter({hasText: sample.source.title}).first();
    await result.waitFor();
    const next = await result.locator('.where a').getAttribute('href');
    assert.match(next, /\/categories\/43-/);
    await page.goto(new URL(next, page.url()).href);
    await page.locator(`[data-work-id="${sample.cwid}"]`).first().waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.goto(base + compact.places[old[5]][0].split('#')[0] + '#work-' + old[6]);
    await page.locator(`[id="work-${old[6]}"]`).waitFor();
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`PASS ${width}px: Category 43 index, filtered search, work destination, historical deep link`);
  }
} finally {
  await browser?.close();
  previewServer.kill();
}
