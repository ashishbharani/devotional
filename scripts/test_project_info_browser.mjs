import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const site = path.resolve('site');
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/devotional/')) return res.writeHead(404).end();
    let file = path.resolve(site, decodeURIComponent(url.pathname.slice(12)));
    if (!file.startsWith(site + path.sep) && file !== site) return res.writeHead(403).end();
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.pdf': 'application/pdf' };
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/devotional/`;
const browser = await chromium.launch();
const shots = process.env.PROJECT_SCREENSHOTS;
if (shots) await mkdir(shots, { recursive: true });
const checkContrast = async page => {
  const failures = await page.evaluate(() => {
    const rgb = color => color.startsWith('#')
      ? (color.length === 4 ? [...color.slice(1)].map(x => x + x).join('') : color.slice(1)).match(/../g).map(x => parseInt(x, 16))
      : color.match(/[\d.]+/g).slice(0, 3).map(Number);
    const luminance = color => rgb(color).map(x => {
      x /= 255;
      return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
    }).reduce((sum, x, i) => sum + x * [.2126, .7152, .0722][i], 0);
    const backgrounds = ['--abp-paper', '--abp-paper-2'].map(key => luminance(getComputedStyle(document.body).getPropertyValue(key).trim()));
    return [...document.querySelectorAll('.abp-project-info h1, .abp-project-info h2, .abp-project-info h3, .abp-project-info p, .abp-project-info a, .abp-project-footer a')].flatMap(el => {
      const foreground = luminance(getComputedStyle(el).color);
      const ratio = Math.min(...backgrounds.map(bg => (Math.max(foreground, bg) + .05) / (Math.min(foreground, bg) + .05)));
      return ratio < 4.5 ? [{ text: el.textContent.slice(0, 50), ratio }] : [];
    });
  });
  assert.deepEqual(failures, [], 'official-page text meets 4.5:1 on both theme surfaces');
};
try {
  for (const width of [320, 768, 1440]) {
    for (const scheme of ['abp-light', 'abp-dark']) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
      // Exercise the hash/DOM race even on fast local machines: ordinary full
      // navigations are untouched; only Material's background fetch is delayed.
      let disclaimerFetches = 0;
      await page.route(base + 'disclaimer/', async request => {
        if (request.request().resourceType() === 'fetch') {
          disclaimerFetches += 1;
          await new Promise(resolve => setTimeout(resolve, 200));
        }
        await request.continue();
      });
      const archivedLegal = await page.goto(base + 'assets/pdfs/disclaimer.pdf');
      assert.equal(archivedLegal.status(), 404, 'retired legal PDF is not published');
      const withheld = await page.goto(base + 'contribution/');
      assert.equal(withheld.status(), 404, 'direct contribution URL is not published');
      for (const route of ['foreword', 'about', 'disclaimer']) {
        await page.goto(base + route + '/');
        await page.locator('body').evaluate((el, value) => el.setAttribute('data-md-color-scheme', value), scheme);
        assert.equal(await page.locator('main h1').count(), 1);
        assert.equal(await page.locator('iframe').count(), 0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${route} ${width}: overflow`);
        assert.equal(await page.locator('a[href$=".pdf"], iframe, object, embed').count(), 0, 'full content is native, not a PDF link/embed');
        if (route === 'disclaimer') {
          assert.equal(await page.locator('h3[id^="clause-"]').count(), 125);
          assert.equal(await page.locator('h2[id^="part-"]').count(), 18);
          for (const anchor of ['appendix-a', 'appendix-b', 'appendix-c', 'appendix-d', 'clause-125']) assert.equal(await page.locator('#' + anchor).count(), 1);
          const operative = await page.locator('.abp-project-info').innerText();
          assert.match(operative, /Effective 1 December 2026/i);
          assert.doesNotMatch(operative, /SHA-256|canonical text|deployment checklist|Version 3\.1|legal architecture|draft-rule caution/i);
          await page.locator('.abp-info-contents summary').click();
          // Same-route hash navigation may be native. Material only owes a
          // replacement emission when it actually fetches this document.
          const fetchesBefore = disclaimerFetches;
          await page.evaluate(() => {
            const state = window.__projectNavigation = {
              emissions: 0, timeOrigin: performance.timeOrigin, started: false,
            };
            const nativeFetch = window.fetch;
            window.fetch = function(input, ...args) {
              const requested = new URL(input instanceof Request ? input.url : input, location.href);
              if (requested.origin === location.origin && requested.pathname === location.pathname)
                state.started = true;
              return Reflect.apply(nativeFetch, this, [input, ...args]);
            };
            state.restore = () => { window.fetch = nativeFetch; };
            let armed = false;
            window.document$.subscribe(() => {
              if (armed) window.__projectNavigation.emissions += 1;
            });
            armed = true; // Ignore the current document's synchronous replay.
          });
          await page.locator('.abp-info-contents a[href$="#clause-70"]').click();
          await page.waitForURL(url => url.hash === '#clause-70');
          const started = await page.evaluate(() => new Promise(resolve => {
            // Observe the first rendering turn after the click's microtasks.
            requestAnimationFrame(() => resolve(window.__projectNavigation.started));
          }));
          if (started || disclaimerFetches > fetchesBefore) {
            await page.waitForFunction(() => window.__projectNavigation.emissions > 0);
          }
          await page.evaluate(() => window.__projectNavigation.restore());
          assert.ok(await page.evaluate(() => performance.timeOrigin === window.__projectNavigation.timeOrigin),
            'a same-page clause jump must not reload the document');
          try {
            await page.waitForFunction(() => {
              const target = document.getElementById('clause-70');
              const header = document.querySelector('.abp-navigation-shell');
              if (!target) return false;
              const box = target.getBoundingClientRect();
              return box.height > 0 && box.top >= (header?.getBoundingClientRect().bottom || 100) && box.top < innerHeight;
            });
          } catch(error) {
            const state=await page.evaluate(()=>{
              const target=document.getElementById('clause-70'), header=document.querySelector('.abp-navigation-shell');
              const box=target?.getBoundingClientRect(), bar=header?.getBoundingClientRect();
              return {hash:location.hash, scrollY, viewport:[innerWidth,innerHeight],
                target:box&&{top:box.top,height:box.height}, headerBottom:bar?.bottom,
                margin:target&&getComputedStyle(target).scrollMarginTop,
                active:document.activeElement?.id, materialEvents:window.__projectNavigation?.emissions};
            });
            throw Error('Clause 70 remained outside its required unobscured viewport: '+JSON.stringify(state),{cause:error});
          }
          assert.match(await page.locator('.abp-project-info').innerText(), /divinehinducosmos@gmail\.com/);
        }
        if (route === 'about' || route === 'contribution') {
          const image = page.locator(route === 'about' ? '.abp-author-portrait' : '.abp-contribution-qr');
          await image.waitFor();
          assert.ok(await image.evaluate(el => el.complete && el.naturalWidth > 0));
        }
        const footerLinks = page.locator('.abp-project-footer a');
        assert.deepEqual((await footerLinks.allTextContents()).map(text => text.trim()), ['About Me', 'Foreword', 'Catalogue updates', 'Disclaimer & Terms', 'Legal & Compliance Centre', 'Privacy Policy']);
        const footerCount = await footerLinks.count();
        // Seed the second link, then enter the first with a real keyboard action.
        // Programmatic focus after a pointer action need not match :focus-visible.
        // Check every link's actual Tab order, active element and painted ring.
        await footerLinks.nth(1).focus();
        await page.keyboard.press('Shift+Tab');
        for (let index = 0; index < footerCount; index++) {
          const focusControl = footerLinks.nth(index);
          const focusState = await focusControl.evaluate(el => ({
            active: document.activeElement === el,
            visible: el.matches(':focus-visible'),
            outline: getComputedStyle(el).outlineStyle,
            outlineWidth: parseFloat(getComputedStyle(el).outlineWidth),
            activeElement: document.activeElement?.outerHTML.slice(0, 300),
          }));
          const message = `${route} ${width} ${scheme} footer ${index}: ${JSON.stringify(focusState)}`;
          assert.equal(focusState.active, true, `keyboard Tab order: ${message}`);
          assert.equal(focusState.visible, true, `keyboard focus-visible: ${message}`);
          assert.notEqual(focusState.outline, 'none', `visible keyboard focus: ${message}`);
          assert.ok(focusState.outlineWidth >= 2, `painted focus ring: ${message}`);
          assert.ok((await focusControl.boundingBox()).height >= 44);
          if (index < footerCount - 1) await page.keyboard.press('Tab');
        }
        assert.match(await page.locator('.md-copyright').textContent(), /Ashish Bharani/);
        assert.equal(await page.locator('.abp-pager__n.is-disabled').count(), 0, 'reading-order pager retained');
        await checkContrast(page);
        await page.evaluate(() => scrollTo(0, 0));
        if (shots) await page.screenshot({ path: path.join(shots, `${route}-${scheme}-${width}.png`), fullPage: false });
        if (shots && route === 'disclaimer') {
          await page.locator('#clause-70').scrollIntoViewIfNeeded();
          await page.screenshot({ path: path.join(shots, `disclaimer-contact-${scheme}-${width}.png`), fullPage: false });
        }
        await page.locator('html').evaluate(el => el.classList.add('abp-hc'));
        await checkContrast(page);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      }
      await page.goto(base);
      if (shots && scheme === 'abp-light' && width !== 768) {
        // Homepage source is otherwise unchanged. Hide only the new footer for a before/after comparison.
        await page.locator('.abp-project-footer').evaluate(el => { el.hidden = true; el.style.display = 'none'; });
        await page.screenshot({ path: path.join(shots, `home-footer-before-${width}.png`), fullPage: true });
        await page.locator('.abp-project-footer').evaluate(el => { el.hidden = false; el.style.removeProperty('display'); });
        await page.screenshot({ path: path.join(shots, `home-footer-after-${width}.png`), fullPage: true });
      }
      if (width < 1200) await page.locator('.abp-menu-toggle').click();
      await page.locator('.abp-navigation__section').last().click();
      const aboutLinks = page.locator('#abp-navigation .abp-navigation__submenu').last().locator('a');
      assert.deepEqual((await aboutLinks.allTextContents()).map(s => s.trim()), ['Foreword', 'About Me', 'Disclaimer & Terms', 'Legend', 'Reconciliation Rules']);
      await aboutLinks.filter({ hasText: /^About Me$/ }).click();
      await page.waitForURL(base + 'about/');
      assert.equal(await page.locator('.abp-project-footer').getByRole('link', { name: 'Contribution', exact: true }).count(), 0);
      await page.locator('.abp-project-footer').getByRole('link', { name: 'Disclaimer & Terms', exact: true }).click();
      await page.waitForURL(base + 'disclaimer/');
      assert.equal(await page.locator('main h1').textContent(), 'Disclaimer & Terms');
      await page.locator('.abp-project-footer').getByRole('link', { name: 'Legal & Compliance Centre', exact: true }).click();
      await page.waitForURL(base + 'legal/');
      await page.locator('main h1').filter({ hasText: 'Legal, Privacy & Compliance Centre' }).waitFor();
      const legalRoutes = ['', 'terms/', 'disclaimer/', 'privacy/', 'browser/', 'copyright/', 'editorial/', 'grievance/', 'security/', 'contributions/', 'rights/'];
      for (const legalRoute of legalRoutes) {
        const response = await page.goto(base + 'legal/' + legalRoute);
        assert.equal(response.status(), 200, 'native legal route ' + legalRoute);
        await page.locator('body').evaluate((el, value) => el.setAttribute('data-md-color-scheme', value), scheme);
        assert.equal(await page.locator('main h1').count(), 1, 'one heading: ' + legalRoute);
        assert.equal(await page.locator('main iframe, main object, main embed').count(), 0, 'native policy: ' + legalRoute);
        assert.doesNotMatch(await page.locator('main').innerText(), /SHA-256|cryptographic hash|deployment checklist|Version 3\.1|upon approved publication/i);
        assert.equal(await page.locator('main a[href$="disclaimer.pdf"]').count(), 0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'legal page overflow: ' + legalRoute + ' ' + width);
      }
      await page.goto(base + 'favourites/');
      assert.equal(await page.locator('#account a[href$="legal/privacy/"]').count(), 1);
      assert.equal(await page.locator('#account a[href$="legal/rights/"]').count(), 1);
      await page.locator('.abp-project-footer').getByRole('link', { name: 'Privacy Policy', exact: true }).click();
      await page.waitForURL(base + 'legal/privacy/');
      await page.locator('main h1').filter({ hasText: 'Privacy and personal data protection policy' }).waitFor();
      assert.deepEqual(errors, [], `${width} ${scheme}: runtime errors`);
      await context.close();
      console.log(`PASS native pages ${width}px ${scheme}: full content, clauses, images, focus, footer, ABOUT, instant navigation`);
    }
  }
} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
