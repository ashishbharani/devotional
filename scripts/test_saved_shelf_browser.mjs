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
const path = 'tools/saved-shelf/';
const gita = 'reader/bhagavad-gita/chapter-2/#gita-2-47';
const manas = 'reader/ramcharitmanas/chapter-7/part-6/#manas-7-130';
const ganesha = 'categories/01-deities-sub-deities-and-divine-forms/ganesha/';
try {
  for (const [width, scheme, hasTouch] of [[320, 'abp-light', true], [1440, 'abp-dark', false]]) {
    const context = await browser.newContext({viewport: {width, height: 900}, hasTouch, serviceWorkers: 'block', reducedMotion: 'reduce'});
    const external = [];
    await context.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(base)) return route.continue();
      external.push(url);
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto(base + 'tools/');
    await page.getByRole('link', {name: 'Personal Saved Shelf', exact: true}).click();
    await page.waitForURL(base + path);
    await page.getByText('No favourite works saved yet.').waitFor();
    assert(await page.getByText('No Reader bookmarks saved yet.').isVisible());
    assert(await page.getByText('No devotional routines saved yet.').isVisible());

    for (const passage of [gita, manas]) {
      await page.goto(base + passage);
      await page.getByRole('button', {name: 'Bookmark passage', exact: true}).click();
      assert.equal(await page.locator('[data-bookmark]').getAttribute('aria-pressed'), 'true');
    }
    await page.goto(base + 'journeys/');
    await page.getByRole('textbox', {name: 'Routine name'}).fill('Evening reading');
    await page.getByRole('combobox', {name: 'Duration'}).selectOption('10');
    await page.getByRole('button', {name: 'Save as new routine'}).dblclick();
    await page.getByText('Routine library saved in this browser only.', {exact: false}).waitFor();
    assert.deepEqual((await page.evaluate(()=>globalThis.hdcSavedRoutines())).map(row=>row.name), ['Evening reading'], 'Rapid repeat save creates only one named routine');
    await page.goto(base + 'tools/my-devotional-routine/');
    await page.getByRole('checkbox', {name: 'Read a scripture passage'}).check();
    await page.getByRole('button', {name: 'Save routine', exact: true}).click();
    await page.getByText('Routine saved.', {exact: true}).waitFor();
    await page.goto(base + ganesha);
    const favourite = page.locator('.abp-favourite').first();
    assert.equal(await favourite.locator('span').innerText(), '♡', 'Unsaved favourite uses an outline, not colour alone');
    await favourite.click();
    await page.waitForFunction(() => document.querySelector('.abp-favourite')?.getAttribute('aria-pressed') === 'true');
    assert.equal(await favourite.locator('span').innerText(), '♥', 'Saved favourite uses a filled heart, not colour alone');
    await page.goto(base + 'favourites/');
    const savedTitle = await page.locator('#abp-favourites-list li a.abp-work-title').innerText();
    await page.getByRole('link', {name: 'Open your Personal Saved Shelf'}).click();
    await page.waitForURL(base + path);
    await page.evaluate(s => document.body.setAttribute('data-md-color-scheme', s), scheme);
    const shelf = page.locator('[data-saved-shelf]');
    const roomRail = page.locator(hasTouch ? '.hdc-bottom-navigation.ll-mobile-rooms' : '.ll-primary-rail');
    const coreLinks = roomRail.locator('a[data-living-room]');
    assert.equal(await coreLinks.count(), 6);
    assert(await coreLinks.evaluateAll(links => links.every(link => [...link.children].some(label =>
      label.tagName === 'SPAN' && !label.classList.contains('hdc-icon') &&
      Boolean(label.textContent.trim()) && label.getClientRects().length && getComputedStyle(label).visibility !== 'hidden'
    ))), 'Every room icon is paired with a visible word');
    const currentRoom = roomRail.locator('a[aria-current="location"]');
    assert.equal(await currentRoom.count(), 1);
    assert.equal(await currentRoom.getAttribute('data-living-room'), 'tools');
    assert(await currentRoom.evaluate(el => getComputedStyle(el).textDecorationLine.includes('underline')),
      'The active room is underlined, not signalled by colour alone');
    assert.equal(await page.locator('main h1').count(), 1);
    assert.deepEqual(await shelf.getByRole('heading', {level: 2}).allTextContents(), ['Reader bookmarks', 'Devotional routines', 'Favourite works']);
    const bookmarkedLinks = shelf.locator('[data-shelf-bookmarks] a');
    await bookmarkedLinks.nth(1).waitFor();
    assert.deepEqual(await bookmarkedLinks.evaluateAll(links => links.map(a => a.href)), [base + gita, base + manas]);
    assert(await shelf.getByRole('link', {name: 'Daily checklist', exact: true}).isVisible());
    await shelf.getByRole('link', {name: savedTitle, exact: true}).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    const manage = shelf.getByRole('link', {name: 'Manage My Favourites'});
    await manage.focus();
    assert(await manage.evaluate(el => el.matches(':focus-visible')));
    assert((await manage.boundingBox()).height >= (hasTouch ? 44 : 24));
    const listLinks = await shelf.locator('li a').evaluateAll(links => links.map(link => link.getBoundingClientRect().height));
    assert(listLinks.every(height => height >= (hasTouch ? 44 : 24)), 'saved items have accessible tap targets');
    for (const highContrast of [false, true]) {
      const contrast = await shelf.evaluate((root, highContrast) => {
        document.documentElement.classList.toggle('abp-hc', highContrast);
        const luminance = value => value.match(/[\d.]+/g).slice(0, 3).map(Number).reduce((sum, channel, index) => {
          const v = channel / 255;
          return sum + [0.2126, 0.7152, 0.0722][index] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        }, 0);
        const surface = luminance(getComputedStyle(root).backgroundColor);
        return [...root.querySelectorAll('li a, h2, p')].map(node => {
          const ink = luminance(getComputedStyle(node).color);
          return (Math.max(surface, ink) + 0.05) / (Math.min(surface, ink) + 0.05);
        });
      }, highContrast);
      assert(contrast.every(ratio => ratio >= 4.5), `${scheme} high contrast=${highContrast}: shelf text contrast ${Math.min(...contrast)}`);
    }

    const other = await context.newPage();
    await other.goto(base + manas);
    await bookmarkedLinks.nth(1).focus();
    assert(await bookmarkedLinks.nth(1).evaluate(el => document.activeElement === el));
    await other.getByRole('button', {name: 'Remove bookmark', exact: true}).click();
    await page.getByText('1 Reader bookmark.', {exact: true}).waitFor();
    assert.equal(await bookmarkedLinks.count(), 1);
    assert.deepEqual(await bookmarkedLinks.evaluateAll(links => links.map(a => a.href)), [base + gita]);
    const bookmarkHeading = shelf.getByRole('heading', {name: 'Reader bookmarks', exact: true});
    assert(await bookmarkHeading.evaluate(el => document.activeElement === el), 'Cross-tab removal returns focus to the bookmark section');
    await shelf.getByRole('link', {name: 'Evening reading', exact: true}).click();
    await page.waitForURL(url => url.pathname.endsWith('/journeys/') && url.hash.startsWith('#routine='));
    assert.equal(await page.getByRole('textbox', {name: 'Routine name'}).inputValue(), 'Evening reading');
    assert.equal(await page.getByRole('combobox', {name: 'Duration'}).inputValue(), '10');
    await page.goto(base + '404.html');
    assert(await page.getByRole('heading', {name: 'Page not found', exact: true}).isVisible());
    assert(await page.getByRole('button', {name: 'Find a work', exact: true}).isVisible());
    assert(await page.getByRole('link', {name: 'Browse devotional categories', exact: true}).isVisible());
    console.log(`PASS ${width}px ${scheme}: visible icon words, underlined active room, favourite shape and labelled error recovery`);
    assert(external.every(url => !url.includes('firebase')), 'guest shelf does not restore a cloud account');
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${width}px ${scheme}: real bookmarks, cross-tab removal, named routine, checklist, guest favourite, focus, tap targets and contrast`);
  }
} finally {
  await browser.close();
  server.kill();
}
