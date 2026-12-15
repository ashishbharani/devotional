import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const server = spawn(process.execPath, ['scripts/serve_header_preview.mjs'], {
  env: {...process.env, HDC_PREVIEW_PORT: '0'}, stdio: ['ignore', 'pipe', 'inherit'],
});
const base = await new Promise((resolve, reject) => {
  server.stdout.once('data', data => resolve(String(data).trim().split(' ').at(-1)));
  server.once('error', reject);
  server.once('exit', code => reject(new Error(`Preview server exited: ${code}`)));
});
const browser = await chromium.launch({executablePath: process.env.HDC_CHROME || undefined});
const listenUrl = 'https://www.youtube.com/results?search_query=Hanuman+Chalisa';
const canonicalId = 'HDL2-CWID-25F980F2BD34A2107382';
const sourcePages = [1150, 2115, 2278, 3677, 5120, 6377, 6964, 7168];
const readEnabled = process.env.HDC_EXPECT_READER === '1';

try {
  for (const width of [320, 768, 1440]) {
    const page = await browser.newPage({viewport:{width, height:850}, serviceWorkers:'block', reducedMotion:'reduce'});
    await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    await page.goto(base+'find/?w=Hanuman+Chalisa');
    const results = page.locator('#abp-results');
    const unified = results.locator('[data-work-result]');
    await unified.waitFor();
    assert.equal(await unified.count(), 1);
    assert.equal(await results.locator('tr').count(), 4, 'only the eight reviewed IDs combine');
    assert.equal(await results.locator('tr:not([data-work-result]) .lang').filter({hasText:'Sanskrit'}).count(), 1);
    assert.equal(await results.locator('tr:not([data-work-result]) .form').filter({hasText:'Chalisa Homa / Yajna'}).count(), 2);
    assert.equal(await results.locator('tr:not([data-work-result]) .abp-reading-link').count(), 0);
    assert.equal(await page.locator('#abp-exact-source').isVisible(), false, 'no duplicate result in the shortcut');
    assert.equal(await unified.locator('a[target="_blank"]').getAttribute('href'), listenUrl);
    assert.equal(await unified.locator('a[target="_blank"]').innerText(), 'Search recordings on YouTube');
    const sanskrit = results.locator('tr:not([data-work-result])').filter({has:page.locator('.lang').filter({hasText:'Sanskrit'})});
    assert.equal(await sanskrit.locator('a[target="_blank"]').getAttribute('href'),
      'https://www.youtube.com/results?search_query=Hanuman+Chalisa+Sanskrit+Devotional+%282024%29');
    const read = unified.locator('.abp-reading-link');
    assert.equal(await read.count(), Number(readEnabled));
    if (readEnabled) assert.equal(await read.getAttribute('href'), base+'reader/hanuman-chalisa/chapter-1/');
    const primary = unified.locator('.where > a');
    assert.match(await primary.getAttribute('href'), new RegExp('/hanuman/#work-'+canonicalId+'$'));
    const toggle = unified.getByText('Other source entries (7)', {exact:true});
    await toggle.focus();
    await page.keyboard.press('Enter');
    const sources = unified.locator('.where details li a');
    assert.equal(await sources.filter({visible:true}).count(), 7);
    const alternatives = await sources.evaluateAll(links => links.map(link => [link.href, Number(link.textContent.split('p. ').at(-1))]));
    assert.deepEqual(alternatives.map(([, p]) => p).sort((a,b)=>a-b), sourcePages.slice(1));
    assert((await toggle.boundingBox()).height >= 44);
    assert((await primary.boundingBox()).height >= 44);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1));
    if (width === 320) {
      for (const url of [await primary.getAttribute('href'), ...alternatives.map(([url])=>url)]) {
        const response = await page.request.get(url);
        assert(response.ok(), url);
        const anchor = 'id="'+new URL(url).hash.slice(1)+'"';
        const row = (await response.text()).split(anchor)[1]?.split('</tr>', 1)[0];
        assert(row?.includes(`href="${listenUrl}"`), `The exact original search is reachable at ${url}`);
      }
      await page.goto(base+'find/?w=Hanuman+Chalisa&category=2&full=1');
      await unified.waitFor({timeout:55000});
      assert.match(await primary.getAttribute('href'), /\/categories\/02-/);
      assert.equal(await unified.locator('.where details li').count(), 1, 'sources respect the active category');
    }
    if (width === 768) {
      await page.goto(base+'find/?w=Bhagavad+Gita');
      const shortcut = page.locator('#abp-exact-source');
      const recording = shortcut.getByRole('link', {name:'Listen to Chapter 1 · Sanskrit recording', exact:true});
      if (readEnabled) {
        await recording.waitFor();
        const readPath = await shortcut.getByRole('link', {name:'Read original here', exact:true}).evaluate(link => link.href);
        assert.equal(readPath, base+'reader/bhagavad-gita/');
        const witness = shortcut.getByRole('link', {name:'Source · Reader edition manifest', exact:true});
        const manifest = await (await page.request.get(await witness.evaluate(link => link.href))).json();
        assert.equal(manifest.sources.gita.commit, 'c6fce39595445768876ddbb8d1268a9c935e1d2b');
        await recording.focus();
        await page.keyboard.press('Enter');
        await page.waitForURL(base+'tools/recording-shelf/#recording-gita-chapter-one');
        const audio = page.locator('[data-recording-shelf-audio]');
        await audio.waitFor();
        assert(await audio.evaluate(el => el.paused && !el.autoplay && el.preload === 'none'));
        assert(await page.getByText('Soorya Hebbar', {exact:false}).isVisible());
        assert.equal(await page.getByRole('link', {name:'CC BY-SA 4.0', exact:true}).getAttribute('href'),
          'https://creativecommons.org/licenses/by-sa/4.0/');
      } else {
        assert.equal(await recording.count(), 0);
        assert.equal((await page.request.get(base+'tools/recording-shelf/')).status(), 404);
      }
    }
    await page.close();
  }
  const page = await browser.newPage({javaScriptEnabled:false, viewport:{width:320,height:850}});
  await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  await page.goto(base+'find/?w=Hanuman+Chalisa');
  await page.getByRole('link',{name:'Browse the category index'}).click();
  await page.waitForURL(base+'master-index/');
  console.log('PASS verified work grouping, exact original searches, preserved variants, licensed Gita action gate, full-search filters, responsive keyboard and no-JS fallback');
} finally {
  await browser.close();
  server.kill();
}
