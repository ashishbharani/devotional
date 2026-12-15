import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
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
const read = path => base + 'reader/' + path;
const sourceText = async (book, id) => {
  const edition = JSON.parse(await readFile('data/reader-additions/' + book + '.json', 'utf8'));
  return edition.chapters.flatMap(chapter => chapter.passages).find(passage => passage.id === id).text;
};
const withBreaks = locator => locator.evaluate(element =>
  [...element.childNodes].map(node => node.nodeName === 'BR' ? '\n' : node.textContent).join(''));
async function context(options) {
  const result = await browser.newContext({serviceWorkers: 'block', ...options});
  await result.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  return result;
}

try {
  const first = [
    ['ashtavakra-gita', 'ashtavakra-1-1'], ['brahma-sutra', 'brahma-sutra-1-1-1'],
    ['devi-mahatmya', 'devi-mahatmya-1-1'], ['hatha-yoga-pradipika', 'hatha-yoga-1-1'],
    ['katha-upanishad', 'katha-1-1'], ['patanjali-yoga-sutras', 'yoga-1-1'],
    ['prashna-upanishad', 'prashna-1-1'], ['taittiriya-upanishad', 'taittiriya-1-1-1'],
    ['yamuna-catuhshloki', 'yamuna-catuhshloki-1'], ['yamuna-stotraratna', 'yamuna-stotraratna-1'],
  ];
  const noJs = await context({javaScriptEnabled: false, viewport: {width: 320, height: 800}});
  const plain = await noJs.newPage();
  for (const [book, id] of first) {
    const expected = await sourceText(book, id);
    const response = await plain.goto(read(`${book}/chapter-1/#${id}`));
    assert(response.ok(), book);
    const verse = plain.locator('#' + id);
    const native = verse.locator(':scope > .hdc-verse[lang="sa-Deva"]');
    assert(await native.isVisible(), book);
    assert.match(await native.textContent(), /[\u0900-\u097f]/u);
    assert.equal(await verse.getAttribute('data-reader-source-sha256'), createHash('sha256').update(expected).digest('hex'));
    const source = verse.locator('[data-reader-transliteration]');
    const summary = source.locator('summary');
    assert.equal(await source.evaluate(element => element.open), false);
    assert((await summary.boundingBox()).height >= 44);
    await summary.focus();
    await plain.keyboard.press('Enter');
    assert.equal(await withBreaks(source.locator('[lang="sa-Latn"]')), expected);
    assert(await plain.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), book);
  }
  for (const [route, book, id] of [
    ['hatha-yoga-pradipika/chapter-2/part-3/', 'hatha-yoga-pradipika', 'hatha-yoga-2-68'],
    ['yamuna-stotraratna/chapter-1/', 'yamuna-stotraratna', 'yamuna-stotraratna-10'],
  ]) {
    await plain.goto(read(route + '#' + id));
    const verse = plain.locator('#' + id);
    assert.match(await verse.locator('[data-reader-script-hold]').textContent(), /Source IAST retained/);
    assert.equal(await withBreaks(verse.locator(':scope > [lang="sa-Latn"]')), await sourceText(book, id));
  }
  await plain.goto(read('taittiriya-upanishad/chapter-2/#taittiriya-2-5-1'));
  assert.equal(await plain.locator('#taittiriya-2-5-1 [lang="und-Latn"]').textContent(), 'TaittU_2,5.1');
  await plain.goto(read('bhagavad-gita/chapter-2/#gita-2-47'));
  const meaning = plain.locator('#gita-2-47 + noscript');
  await meaning.getByText('Reviewed English translation', {exact: true}).click();
  const pack = await (await plain.request.get(base + 'assets/reader-translations/bhagavad-gita/en.json')).json();
  assert.equal(await meaning.locator('[lang=en]').textContent(), pack.translations['gita-2-47'].text);
  assert.equal(await plain.locator('noscript [lang=hi]').count(), 0);
  await noJs.close();
  console.log('PASS no-JavaScript phone: all ten witnesses, keyboard source disclosure, exact hashes, both held readings, editorial marker, and reviewed English');

  for (const width of [320, 1440]) {
    const view = await context({viewport: {width, height: 850}});
    const page = await view.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(read('patanjali-yoga-sutras/chapter-1/#yoga-1-1'));
    const first = page.locator('#yoga-1-1');
    const script = first.locator(':scope > .hdc-verse');
    assert.equal(await script.textContent(), 'अथ योगानुशासनम्');
    await page.locator('[data-reader-options] > summary').click();
    const search = page.locator('[data-reader-query]');
    await search.fill('योगानुशासनम्');
    assert(await first.isVisible());
    assert(await page.locator('#yoga-1-2').isHidden());
    await search.fill('yogānuśāsanam');
    assert(await first.isVisible());
    assert(await first.locator('[data-reader-transliteration] [lang="sa-Latn"]').isVisible());
    await search.fill('');
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {configurable: true, value: null}));
    await page.locator('[data-reader-copy-full]').click();
    const copy = await page.locator('[data-reader-full-fallback] textarea').inputValue();
    assert.match(copy, /अथ योगानुशासनम्/);
    assert.match(copy, /Devanagari rendered from this edition’s source IAST/);
    assert.match(copy, /#yoga-1-1/);
    await page.locator('[data-reader-parallel]').selectOption('hi');
    await page.waitForFunction(() => document.querySelector('[data-reader-translation-status]').textContent.includes('No reviewed translations'));
    assert.equal(await script.textContent(), 'अथ योगानुशासनम्');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
    await view.close();
    console.log(`PASS ${width}px: search Devanagari and source IAST, copy credited rendering, unavailable Hindi does not change the script`);
  }
} finally {
  await browser.close();
  server.kill();
}
