import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const server = spawn(process.execPath, ['scripts/serve_header_preview.mjs'], {
  env: {...process.env, HDC_PREVIEW_PORT: '0'}, stdio: ['ignore', 'pipe', 'inherit'],
});
const base = await new Promise((resolve, reject) => {
  server.stdout.once('data', data => resolve(String(data).match(/http:\/\/\S+/)?.[0]));
  server.once('error', reject);
});
const browser = await chromium.launch({executablePath: process.env.HDC_CHROME || undefined});
const chapter = number => base + `reader/bhagavad-gita/chapter-${number}/`;
const key = 'hdc-reader-chapter-queue-v1';
try {
  for (const width of [320, 1440]) {
    const context = await browser.newContext({viewport: {width, height: 900}, serviceWorkers: 'block'});
    // Synthetic playback only: never transfer audio/media bytes, even locally.
    await context.route('**/*', route => {
      const req = route.request();
      const url = new URL(req.url());
      const audioPath = /\/(?:audio|recordings?|recitations?)\//i.test(url.pathname) || /\.(?:mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|mp4)(?:$|\/)/i.test(url.pathname);
      return req.url().startsWith(base) && req.resourceType() !== 'media' && !audioPath ? route.continue() : route.abort();
    });
    await context.addInitScript(() => {
      window.played = 0;
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {value: function(text) { this.text = text; }});
      Object.defineProperty(window, 'speechSynthesis', {value: {
        getVoices: () => [{lang: 'sa', localService: true}],
        speak(utterance) { window.played++; utterance.onstart(); },
        cancel() {},
      }});
      HTMLMediaElement.prototype.play = () => { window.played++; return Promise.resolve(); };
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(chapter(1));
    const reader = page.locator('[data-reader-listen]');
    await reader.locator(':scope > summary').click();
    await reader.locator('[data-listen-device] > summary').click();
    const queue = reader.locator('[data-listen-queue]');
    await queue.locator('summary').click();
    const select = queue.getByLabel('Chapter to queue');
    const add = queue.getByRole('button', {name: 'Add chapter'});
    assert.equal(await select.locator('option').count(), 18);
    assert.equal(await select.inputValue(), '1');
    assert((await add.boundingBox()).height >= 44);
    await add.focus();
    await page.keyboard.press('Enter');
    await select.selectOption('2');
    await add.click();
    await add.click();
    assert.match(await queue.locator('[role=status]').textContent(), /already queued/);
    await queue.getByRole('button', {name: 'Move earlier: Chapter 2'}).click();
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Move later: Chapter 2');
    assert.deepEqual(await queue.locator('li a').allTextContents(), ['Open Chapter 2', 'Open Chapter 1']);
    assert.equal(await page.evaluate(() => window.played), 0);
    await queue.getByRole('link', {name: 'Open Chapter 2', exact: true}).click();
    await page.waitForURL(chapter(2) + '#reader-chapter-queue');
    await queue.getByRole('link', {name: 'Open next queued chapter'}).waitFor();
    assert.equal(await reader.getByLabel('Start from').inputValue(), 'first');
    assert.equal(await page.evaluate(() => window.played), 0, 'Opening a queued chapter cannot start playback');
    await reader.getByRole('button', {name: 'Play', exact: true}).click();
    assert.equal(await page.evaluate(() => window.played), 1);
    await queue.getByRole('link', {name: 'Open next queued chapter'}).click();
    await page.waitForURL(chapter(1) + '#reader-chapter-queue');
    await queue.getByRole('button', {name: 'Remove: Chapter 2'}).click();
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).chapters, key), [1]);
    await page.reload();
    await queue.getByRole('link', {name: 'Open Chapter 1', exact: true}).waitFor();
    assert.equal(await queue.locator('li').count(), 1);
    assert.equal(await page.evaluate(() => window.played), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${width}px queue add, reorder, next chapter, removal, reload and explicit playback`);
  }
} finally {
  await browser.close();
  server.kill();
}
