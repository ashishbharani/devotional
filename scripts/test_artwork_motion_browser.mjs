import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

const server = spawn(process.execPath, ['scripts/serve_header_preview.mjs'], {
  env: {...process.env, HDC_PREVIEW_PORT: '0'}, stdio: ['ignore', 'pipe', 'inherit'],
});
const base = await new Promise((resolve, reject) => {
  server.stdout.once('data', data => resolve(String(data).match(/http:\/\/\S+/)?.[0]));
  server.once('error', reject);
});
const browser = await chromium.launch({executablePath: process.env.HDC_CHROME || undefined});

async function context(options) {
  const view = await browser.newContext({serviceWorkers: 'block', ...options});
  await view.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  return view;
}

try {
  for (const width of [320, 1440]) {
    const view = await context({viewport: {width, height: 900}, hasTouch: width === 320});
    const page = await view.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + 'tools/');
    await page.getByRole('link', {name: 'Devotional Art Gallery', exact: true}).click();
    await page.getByRole('heading', {name: 'Devotional Art Gallery', level: 1}).waitFor();
    const rows=JSON.parse(readFileSync(new URL('../hooks/deity_gallery_collection.json', import.meta.url),'utf8'));
    assert.equal(await page.locator('.dhc-art-grid').count(), 1);
    assert.equal(await page.locator('.dhc-art-grid figure').count(), rows.length);
    await page.locator('[data-gallery-search]').fill('Nataraja');
    await page.getByRole('link', {name: 'View Lord Shiva Nataraja', exact: true}).click();
    await page.getByRole('heading', {name: 'Lord Shiva Nataraja', level: 1}).waitFor();
    const image = page.locator('.dhc-art-view img').first();
    assert.equal(await image.evaluate(async el => {
      await el.decode();
      const box = el.getBoundingClientRect();
      // Responsive width descriptors density-correct naturalWidth (272 at
      // 320px in the actual public baseline), not the encoded file size.
      const expected = /nataraja-(640|1254)\.webp$/.exec(new URL(el.currentSrc).pathname)?.[1];
      const asset = await createImageBitmap(await (await fetch(el.currentSrc)).blob());
      const decoded = asset.width === Number(expected) && asset.height === Number(expected);
      asset.close();
      const full = el.closest('figure').querySelector('a');
      return decoded && el.naturalWidth > 0 && el.naturalWidth === el.naturalHeight &&
        Math.abs(box.width - box.height) < 1 && getComputedStyle(el).objectFit === 'contain' &&
        new URL(full.href).pathname.endsWith('/assets/images/deities/nataraja-1254.webp');
    }), true);
    assert.match(await page.locator('.dhc-art-view figcaption').first().textContent(), /Ashish Bharani approved/);
    const scale = page.getByLabel('Artwork zoom');
    await scale.selectOption('200');
    assert((await scale.boundingBox()).height >= 44);
    const stage = page.getByRole('region', {name: 'Pannable artwork'});
    await stage.focus();
    await page.waitForFunction(() => document.querySelector('[data-art-image]')?.naturalWidth>0);
    assert(await stage.locator('[data-art-image]').evaluate(async el => {
      await el.decode();
      const encoded = await createImageBitmap(await (await fetch(el.currentSrc)).blob());
      const exact = new URL(el.currentSrc).pathname.endsWith('/assets/images/deities/nataraja-1254.webp') && encoded.width === 1254 && encoded.height === 1254;
      encoded.close();
      return exact;
    }));
    const before = await stage.evaluate(el => el.scrollLeft);
    await page.keyboard.press('ArrowLeft');
    assert((await stage.evaluate(el => el.scrollLeft)) < before);
    assert(await stage.evaluate(el => el.matches(':focus-visible') && el.scrollWidth > el.clientWidth));
    await scale.selectOption('100');
    assert(await stage.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
    await view.close();
  }

  const plain = await context({javaScriptEnabled: false});
  const stillPage = await plain.newPage();
  await stillPage.goto(base + 'tools/art-gallery/nataraja/');
  assert(await stillPage.locator('.dhc-art-view img').first().isVisible());
  assert(await stillPage.getByRole('link', {name: 'Back to Devotional Art Gallery'}).isVisible());
  await plain.close();
  console.log('PASS #73, #74, #75: unified credited gallery, complete image, keyboard pan, 320px and desktop layout, and no-script full view');

  const motionContext = await context({viewport: {width: 320, height: 880}, reducedMotion: 'no-preference'});
  const home = await motionContext.newPage();
  const errors = [];
  home.on('pageerror', error => errors.push(error.message));
  await home.goto(base + '#darshan');
  const open = home.getByRole('button', {name: 'Screen comfort', exact: true});
  await open.click();
  const motion = home.getByLabel('Motion intensity');
  assert.equal(await motion.inputValue(), 'immersive');
  await motion.selectOption('gentle');
  assert(await home.locator('html[data-gentle-motion]').count());
  assert(await home.getByRole('button', {name: 'Replay room lighting'}).isHidden());
  await home.keyboard.press('Escape');
  const flowers = home.getByRole('button', {name: 'Offer flowers'});
  await flowers.click();
  await home.getByText('Flower offering made.', {exact: true}).waitFor();
  assert.equal(await home.locator('#darshan .petal').count(), 0);
  await home.reload();
  await open.click();
  assert.equal(await motion.inputValue(), 'gentle');
  await home.getByRole('switch', {name: 'Easy Mode'}).check();
  assert.equal(await motion.inputValue(), 'still');
  assert(await motion.isDisabled());
  await home.getByRole('switch', {name: 'Easy Mode'}).uncheck();
  assert.equal(await motion.inputValue(), 'gentle');
  await home.emulateMedia({reducedMotion: 'reduce'});
  await home.locator('#home-motion-intensity:disabled').waitFor();
  assert.equal(await motion.inputValue(), 'still');
  await home.emulateMedia({reducedMotion: 'no-preference'});
  await home.locator('#home-motion-intensity:enabled').waitFor();
  assert.equal(await motion.inputValue(), 'gentle');
  await motion.selectOption('still');
  await home.goto(base + 'tools/');
  assert(await home.locator('html.abp-still').count());
  await home.goto(base + '#darshan');
  await open.click();
  assert.equal(await motion.inputValue(), 'still');
  await motion.selectOption('immersive');
  await home.keyboard.press('Escape');
  await flowers.click();
  assert((await home.locator('#darshan .petal').count()) > 0);
  assert(await home.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(errors, []);
  await motionContext.close();
  console.log('PASS #77: three motion levels, actual lighter effects, navigation persistence, Easy Mode and live system override');
} finally {
  await browser.close();
  server.kill();
}
