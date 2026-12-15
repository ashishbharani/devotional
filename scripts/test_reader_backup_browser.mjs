import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const server = spawn(process.execPath, ['scripts/serve_header_preview.mjs'], {
  env: {...process.env, HDC_PREVIEW_PORT: '0'}, stdio: ['ignore', 'pipe', 'inherit'],
});
const base = await new Promise((resolve, reject) => {
  server.stdout.once('data', data => resolve(String(data).match(/http:\/\/\S+/)?.[0]));
  server.once('error', reject);
});
const browser = await chromium.launch({executablePath: process.env.HDC_CHROME || undefined});
const key = 'hdc-reader-v1';
const gita = 'reader/bhagavad-gita/chapter-2/';
const shelf = 'tools/saved-shelf/';
const seed = (page, value) => page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [key, value]);
const stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const file = data => ({name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))});

try {
  const source = await browser.newContext({serviceWorkers: 'block'});
  await source.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  const from = await source.newPage();
  await from.goto(base + gita + '#gita-2-47');
  await from.getByRole('button', {name: 'Bookmark passage', exact: true}).click();
  await from.getByRole('button', {name: 'Mark passage read', exact: true}).click();
  await from.goto(base + gita + '#gita-2-48');
  await from.getByRole('button', {name: 'Bookmark passage', exact: true}).click();
  await from.getByRole('button', {name: 'Mark passage read', exact: true}).click();
  await from.evaluate(() => {
    const key = 'hdc-reader-v1';
    const value = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({...value, privateField: 'synthetic secret'}));
    localStorage.setItem('hdc-journey-state-v1', JSON.stringify({journal: 'private fixture journal'}));
  });
  await from.goto(base + shelf);
  const downloaded = from.waitForEvent('download');
  await from.getByRole('button', {name: 'Download Reader backup'}).click();
  const download = await downloaded;
  assert.equal(download.suggestedFilename(), 'divine-hindu-cosmos-reader-backup.json');
  const backup = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.deepEqual(backup, {format: 'divine-hindu-cosmos-reader', version: 1,
    passages: [['gita-2-47', true, true], ['gita-2-48', true, true]], resume: 'gita-2-48'});
  await source.close();

  const target = await browser.newContext({viewport: {width: 320, height: 880}, hasTouch: true, serviceWorkers: 'block'});
  await target.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  const to = await target.newPage();
  const errors = [];
  to.on('pageerror', error => errors.push(error.message));
  await to.goto(base + shelf);
  await to.evaluate(() => document.body.setAttribute('data-md-color-scheme', 'abp-dark'));
  const label = to.getByLabel('Choose a Reader backup file');
  const confirm = to.getByRole('button', {name: 'Import reviewed changes'});
  const done = to.locator('[data-backup-status]');
  const local = {bookmark: false, size: 1.25, spacing: 2.2,
    passages: {'gita-2-48': {read: false, extra: 'keep'}}, extension: 'retain'};
  await seed(to, local);
  await to.evaluate(() => localStorage.setItem('hdc-journey-state-v1', '{"journal":"keep target note"}'));

  for (const invalid of [{...backup, journal: 'no'}, {...backup, version: 2},
      {...backup, passages: [['../../outside', true, false]]}, {...backup, passages: [...backup.passages, backup.passages[0]]}]) {
    await label.setInputFiles(file(invalid));
    await to.getByText(/unsupported format/).waitFor();
    assert(await confirm.isHidden());
    assert.deepEqual(await stored(to), local);
  }
  await label.setInputFiles({name: 'too-large.json', mimeType: 'application/json', buffer: Buffer.alloc(2 * 1024 * 1024 + 1)});
  await to.getByText(/unsupported format/).waitFor();
  assert.deepEqual(await stored(to), local);

  await label.setInputFiles(file(backup));
  await confirm.waitFor();
  assert.match(await to.locator('[data-backup-summary]').textContent(), /Add 1 bookmark and 1 read mark. Keep 2 choices/);
  assert.deepEqual(await stored(to), local, 'reading the file cannot apply the import');
  assert((await confirm.boundingBox()).height >= 44);
  await to.getByRole('button', {name: 'Cancel import'}).click();
  assert.match(await done.textContent(), /cancelled/);
  assert.deepEqual(await stored(to), local);

  await label.setInputFiles(file(backup));
  await confirm.waitFor();
  const concurrent = {...local, extension: 'changed from a second tab'};
  const other = await target.newPage();
  await other.goto(base + shelf);
  await seed(other, concurrent);
  await confirm.click();
  assert.match(await done.textContent(), /after review/);
  assert.deepEqual(await stored(to), concurrent);
  await other.close();

  await to.evaluate(key => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v) {
      if (k === key) throw new DOMException('Testing storage limit', 'QuotaExceededError');
      return setItem.call(this, k, v);
    };
    window.restoreStorage = () => { Storage.prototype.setItem = setItem; };
  }, key);
  await label.setInputFiles(file(backup));
  await confirm.click();
  assert.match(await done.textContent(), /could not save/);
  assert.deepEqual(await stored(to), concurrent);
  assert.equal(await to.locator('[data-shelf-bookmarks] a').count(), 0);
  await to.evaluate(() => window.restoreStorage());

  await label.setInputFiles(file(backup));
  await confirm.waitFor();
  await confirm.focus();
  await to.keyboard.press('Enter');
  await to.getByText(/Reading position restored/).waitFor();
  const imported = await stored(to);
  assert.equal(imported.bookmark, false, 'explicit legacy removal wins');
  assert.equal(imported.read, true);
  assert.equal(imported.lastPassage, 'gita-2-48');
  assert.equal(imported.lastReadingPath, new URL(gita, base).pathname);
  assert.equal(imported.size, 1.25);
  assert.equal(imported.spacing, 2.2);
  assert.equal(imported.extension, concurrent.extension);
  assert.deepEqual(imported.passages['gita-2-48'], {read: false, bookmark: true, extra: 'keep'});
  assert.equal(await to.evaluate(() => localStorage.getItem('hdc-journey-state-v1')), '{"journal":"keep target note"}');
  await to.goto(base + 'reader/');
  await to.getByRole('link', {name: 'Continue reading: Bhagavad Gita 2.48'}).click();
  await to.waitForURL(base + gita + '#gita-2-48');
  assert.equal(await to.locator('[data-bookmark]').getAttribute('aria-pressed'), 'true');
  assert.equal(await to.locator('[data-read]').getAttribute('aria-pressed'), 'false');
  await to.goto(base + shelf);
  await label.setInputFiles(file(backup));
  await to.getByText('This backup has no new Reader changes to save.').waitFor();
  assert(await confirm.isDisabled());
  assert.equal(await to.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  const fresh = await target.newPage();
  await fresh.goto(base + shelf);
  await fresh.evaluate(key => localStorage.removeItem(key), key);
  await fresh.getByLabel('Choose a Reader backup file').setInputFiles(file({...backup, passages: [], resume: 'brahma-sutra-1-1-1'}));
  await fresh.getByRole('button', {name: 'Import reviewed changes'}).click();
  await fresh.getByText(/Reading position restored/).waitFor();
  await fresh.goto(base + 'reader/');
  const brahma = fresh.getByRole('link', {name: 'Continue reading: Brahma Sutra'});
  await brahma.click();
  await fresh.waitForURL(url => url.pathname.endsWith('/reader/brahma-sutra/chapter-1/') && url.hash === '#brahma-sutra-1-1-1');
  assert(await fresh.locator('[id="brahma-sutra-1-1-1"]').isVisible());
  assert.deepEqual(errors, []);
  await target.close();
  console.log('PASS actual Reader download and import, validation, cancellation, second-tab conflict, quota recovery, explicit local choices and private journal exclusion');
} finally {
  await browser.close();
  server.kill();
}
