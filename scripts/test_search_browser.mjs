import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const site = path.resolve(process.env.HDC_SITE_DIR || 'site');
const baseline = process.env.SEARCH_BASELINE_SITE ? path.resolve(process.env.SEARCH_BASELINE_SITE) : null;
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const prefix = baseline && url.pathname.startsWith('/baseline/') ? '/baseline/' : '/devotional/';
    if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
    const root = prefix === '/baseline/' ? baseline : site;
    let file = path.resolve(root, decodeURIComponent(url.pathname.slice(prefix.length)));
    if (!file.startsWith(root + path.sep) && file !== root) return res.writeHead(403).end();
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/devotional/`;
const browser = await chromium.launch({executablePath: process.env.HDC_CHROME || undefined});
const screenshots = process.env.SEARCH_SCREENSHOTS;
if (screenshots) await mkdir(screenshots, { recursive: true });
try {
  for (const width of [320, 768, 1440]) for (const scheme of ['abp-light', 'abp-dark']) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const page = await context.newPage(), errors = [], indexes = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/assets\/(works-index|universal-search(?:-lite)?)\.json$/.test(r.url())) indexes.push(r.url()); });
    await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
    await page.goto(base + 'find/?w=bake+bihari');
    await page.locator('body').evaluate((el, value) => el.setAttribute('data-md-color-scheme', value), scheme);
    await page.waitForFunction(() => document.querySelector('#abp-results tr')?.textContent, { timeout: 30000 });
    assert.match(await page.locator('#abp-search-identities').textContent(), /Banke Bihari/);
    assert.match(await page.locator('#abp-search-related').textContent(), /Krishna/);
    assert.ok(await page.locator('#abp-results tr').count() > 0);
    assert.equal(await page.locator('main h1').count(), 1);
    if (screenshots && scheme === 'abp-light' && width !== 768) {
      await page.screenshot({ path: path.join(screenshots, `finder-after-${width}.png`) });
      if (baseline) {
        const before = await context.newPage();
        await before.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
        await before.goto(base.replace('/devotional/', '/baseline/') + 'find/?w=bake+bihari');
        await before.locator('body').evaluate(el => el.setAttribute('data-md-color-scheme', 'abp-light'));
        await before.waitForFunction(() => {
          const status = document.querySelector('#abp-status');
          return status && !/Loading/.test(status.textContent);
        });
        await before.screenshot({ path: path.join(screenshots, `finder-before-${width}.png`) });
        await before.close();
      }
    }
    const input = page.locator('#abp-q');
    await input.fill('शिव कवच'); await input.press('Enter');
    await page.waitForFunction(() => document.querySelector('#abp-search-identities')?.textContent.includes('Shiva'));
    assert.ok(await page.locator('#abp-results tr').count());
    assert.match(page.url(), /w=/);
    await input.fill('Balaji'); await input.press('Enter');
    await page.waitForFunction(() => document.querySelector('#abp-search-identities')?.textContent.includes('disambiguate'));
    assert.match(await page.locator('#abp-search-identities').textContent(), /Venkateswara/);
    assert.match(await page.locator('#abp-search-identities').textContent(), /Mehandipur/);
    const finderBeforeBack = await page.locator('.abp-finder').elementHandle();
    let redundantFindFetches = 0;
    const findQueryRoute = '**/devotional/find/?w=*';
    const delayInstantFetch = async route => {
      if (route.request().resourceType() !== 'document') {
        redundantFindFetches++;
        await new Promise(resolve => setTimeout(resolve, 450));
      }
      await route.continue();
    };
    await page.route(findQueryRoute, delayInstantFetch);
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('#abp-q')?.value === 'शिव कवच');
    await input.fill('Krishna'); await input.press('Enter');
    await page.waitForFunction(() => document.querySelector('#abp-search-identities')?.textContent.includes('Krishna'));
    await page.locator('#abp-results mark').first().waitFor();
    assert.equal(redundantFindFetches, 0, 'query history must not fetch Find as a new page');
    assert.ok(await finderBeforeBack.evaluate(el => el === document.querySelector('.abp-finder')),
      'the search field survives Back and immediate resubmission');
    await page.unroute(findQueryRoute, delayInstantFetch);
    const initial = await page.locator('#abp-results tr').count();
    await page.locator('#abp-more').click();
    assert.ok(await page.locator('#abp-results tr').count() > initial);
    await input.fill('bake bi');
    await page.locator('#abp-suggestions button').filter({ hasText: /Banke Bihari/ }).waitFor();
    const suggestionButton = page.locator('#abp-suggestions button').filter({ hasText: /Banke Bihari/ }).first();
    await page.keyboard.press('Tab'); // Enter keyboard modality after the pointer-driven pagination click.
    await suggestionButton.focus();
    assert.notEqual(await suggestionButton.evaluate(el => getComputedStyle(el).outlineStyle), 'none');
    await page.locator('#abp-suggestions button').filter({ hasText: /Banke Bihari/ }).first().click();
    await page.waitForFunction(() => document.querySelector('#abp-q')?.value === 'Banke Bihari');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const link = page.locator('#abp-results .where a').first();
    const target = new URL(await link.getAttribute('href'));
    assert.ok(target.pathname.startsWith('/devotional/categories/'));
    assert.equal(target.origin, new URL(base).origin, 'catalogue link remains on the local test server');
    // One retry only for ECONNRESET on this idempotent localhost GET; Playwright
    // does not retry HTTP failures. Retain the required real 200 and validate
    // the exact served route and fragment rather than accepting a redirect.
    const response = await context.request.get(target.href, { maxRetries: 1, maxRedirects: 0 });
    assert.equal(response.status(), 200);
    const served = new URL(response.url());
    assert.equal(served.origin + served.pathname + served.search, target.origin + target.pathname + target.search);
    if (target.hash) {
      assert(await page.evaluate(({html, anchor}) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        return !!doc.getElementById(anchor) || doc.getElementsByName(anchor).length > 0;
      }, { html: await response.text(), anchor: decodeURIComponent(target.hash.slice(1)) }),
      'the actual returned category HTML contains the linked fragment');
    }
    assert.equal(indexes.length, 2, 'indexes loaded once across queries');
    if (screenshots) await page.screenshot({ path: path.join(screenshots, `find-${scheme}-${width}.png`), fullPage: true });
    if (width===320 && scheme==='abp-light') {
      // Use real Find controls on the already-loaded full index, not raw engine calls.
      for (const [query,deity] of [['श्री कृष्ण','Krishna'],['శ్రీకృష్ణ','Krishna'],['ಶ್ರೀ ಕೃಷ್ಣ','Krishna'],['শ্রী কৃষ্ণ','Krishna'],['கிருஷ்ணா','Krishna'],['ഹനുമാൻ','Hanuman']]) {
        await input.fill(query);
        await input.press('Enter');
        await page.waitForFunction(({query,deity}) => new URL(location.href).searchParams.get('w')===query && document.querySelector('#abp-search-identities')?.textContent.includes(deity) && document.querySelectorAll('#abp-results tr').length>0, {query,deity},{timeout:30000});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),query);
      }
      assert.equal(indexes.length,2,'regional queries reuse the same catalogue assets');
      console.log('PASS audit regional identity searches through the mobile finder');
    }
    await input.fill('<script>alert("xss")</script>'); await input.press('Enter');
    await page.waitForTimeout(250);
    assert.equal(await page.locator('#abp-results script').count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS universal search browser: ${width}px ${scheme}, worker, aliases, native script, history, pagination, suggestions, safe links`);
  }
  // The shared header action must remain visible, useful, and reachable by keyboard.
  for (const width of [320, 768, 1440]) for (const scheme of ['abp-light', 'abp-dark']) {
    const touch = width < 1000;
    const context = await browser.newContext({
      viewport: { width, height: 900 }, hasTouch: touch, isMobile: touch,
      serviceWorkers: 'block', reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto(base + 'find/');
    await page.locator('body').evaluate((el, value) => el.setAttribute('data-md-color-scheme', value), scheme);
    const query = page.locator('.md-search__input');
    const clear = page.locator('[data-abp-search-clear]');
    if (width < 1000) await page.locator('.md-header__button[for="__search"]').click();
    await query.fill('hanuman');
    await page.waitForFunction(() => document.querySelector('[data-abp-search-clear]')?.tabIndex === 0);
    assert.equal(await clear.innerText(), 'Clear');
    const target = await clear.boundingBox();
    const field = await query.boundingBox();
    assert.ok(target && field && target.width >= 44 && target.height >= (touch ? 44 : 24));
    assert.ok(target.x >= 0 && target.x + target.width <= width);
    assert.ok(await query.evaluate(el => parseFloat(getComputedStyle(el).paddingInlineEnd)) >= target.width,
      'the query reserves enough room for the Clear label');
    await query.press('Tab');
    assert.ok(await clear.evaluate(el => el === document.activeElement));
    assert.notEqual(await clear.evaluate(el => getComputedStyle(el).outlineStyle), 'none');
    if (screenshots && scheme === 'abp-light' && width !== 768) {
      await page.screenshot({ path: path.join(screenshots, `header-search-clear-${width}.png`) });
    }
    await clear.press('Enter');
    await page.waitForFunction(() => {
      const query = document.querySelector('.md-search__input');
      const clear = document.querySelector('[data-abp-search-clear]');
      return query.value === '' && document.activeElement === query && clear.tabIndex === -1;
    });
    assert.equal(new URL(page.url()).pathname, '/devotional/find/');
    await context.close();
    console.log(`PASS header Clear: ${width}px ${scheme}, visible text, keyboard reset, focus and target size`);
  }
  // The ownership guard is only for same-page query history, not a normal
  // transition from Find to another document and Back.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.goto(base + 'find/?w=Hanuman+Chalisa');
    await page.locator('#abp-results tr').first().waitFor();
    await page.locator('.abp-project-footer a[href$="/foreword/"]').click();
    await page.waitForURL(/\/foreword\/$/);
    await page.locator('#abp-q').waitFor({ state: 'detached' });
    await page.goBack();
    await page.waitForURL(/\/find\/\?w=Hanuman\+Chalisa$/);
    await page.waitForFunction(() => document.querySelector('#abp-q')?.value === 'Hanuman Chalisa');
    await page.locator('#abp-results tr').first().waitFor();
    await page.goForward();
    await page.waitForURL(/\/foreword\/$/);
    await page.locator('#abp-q').waitFor({ state: 'detached' });
    await context.close();
    console.log('PASS cross-page Back and Forward remain under normal site navigation');
  }
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await context.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
    const page = await context.newPage(), full = [], lightweight = new Set();
    page.on('request', r => {
      if (/assets\/(works-index|universal-search(?:-lite)?)\.json$/.test(r.url())) full.push(r.url());
      const key = new URL(r.url()).pathname;
      if (/\/(?:assets\/exact-find\/[0-9a-f]{16}\/[0-9a-f]{2}|search\/search_index)\.json$/.test(key)) lightweight.add(key.slice('/devotional/'.length));
    });
    await page.goto(base + 'find/');
    const input = page.locator('#abp-q');
    assert.equal(full.length, 0, 'blank Find must not request the full index pair');
    assert.ok(await page.locator('label[for=abp-q]').isVisible());
    assert.equal(await page.locator('.abp-finder__controls').getByRole('button',{name:'Search',exact:true}).count(),1);
    assert.ok(await page.locator('#abp-full-search').isHidden(), 'blank Find has one primary search action');
    assert.equal(await input.evaluate(el => {
      const filter = document.querySelector('#abp-advanced-filters');
      return Boolean(el.compareDocumentPosition(filter) & Node.DOCUMENT_POSITION_FOLLOWING);
    }), true, 'filters follow the query and its primary action');
    await input.fill('हनुमान चालीसा');
    await page.locator('#abp-results tr').first().waitFor();
    const source = page.locator('#abp-exact-source');
    const unified = page.locator('#abp-results [data-work-result]');
    await unified.waitFor();
    assert.match(await unified.textContent(), /Original Awadhi/);
    assert.match(await unified.locator('.where > a').getAttribute('href'), /hanuman\/#work-HDL2-CWID-/);
    assert.equal(await unified.locator('a[target="_blank"]').getAttribute('href'), 'https://www.youtube.com/results?search_query=Hanuman+Chalisa');
    assert.match(await page.locator('#abp-results .where a').first().getAttribute('href'), /\/hanuman\//);
    await input.fill('show me Hanuman Chalisa in Hindi');
    await input.press('Enter');
    await page.waitForFunction(() => document.querySelector('#abp-exact-source')?.textContent.includes('No verified on-site Hindi translation'));
    assert.ok((await page.locator('#abp-q').inputValue()).includes('in Hindi'));
    await input.fill('Bhagavad Gita');
    await page.locator('#abp-exact-submit').click();
    const read = source.getByRole('link',{name:'Read original here'});
    await read.waitFor();
    assert.equal(await read.getAttribute('href'), '../reader/bhagavad-gita/');
    assert.match(await source.textContent(), /Original Sanskrit/);
    assert.equal(full.length, 0, 'both known-source journeys avoid the full index pair');
    const q = await [...lightweight].reduce(async (previous,name) => (await previous) +
      gzipSync(await readFile(path.join(site,name))).length, Promise.resolve(0));
    assert.ok(q < 1_000_000, 'transferred search-index inputs for both quick titles are under 1 MB gzip-equivalent');
    if (width === 390) {
      const fixture = JSON.parse(await readFile(new URL('./find-benchmark.json', import.meta.url), 'utf8'));
      for (const [query, expected, kind] of fixture.original) {
        await input.fill('');
        await Promise.all([source.waitFor({ state: 'hidden' }), unified.waitFor({state:'hidden'})]);
        await input.fill(query);
        if (kind === 'hanuman' && expected === 'Original Awadhi') {
          await unified.waitFor();
          assert.match(await unified.textContent(), /Original Awadhi/);
          assert.match(await unified.locator('.where > a').getAttribute('href'), /hanuman\/#work-HDL2-CWID-/);
          assert.equal(await unified.locator('a[target="_blank"]').getAttribute('href'), 'https://www.youtube.com/results?search_query=Hanuman+Chalisa');
          continue;
        }
        await page.waitForFunction(text => {
          const card = document.querySelector('#abp-exact-source');
          return card && !card.hidden && card.textContent.includes(text);
        }, expected);
        if (kind === 'hanuman') {
          assert.match(await source.getByRole('link', {name: 'View exact catalogue reference'}).getAttribute('href'), /hanuman\/#work-HDL2-CWID-/);
          assert.equal(await source.getByRole('link', {name: 'Search recordings on YouTube'}).getAttribute('href'), 'https://www.youtube.com/results?search_query=Hanuman+Chalisa');
        } else {
          assert.equal(await read.getAttribute('href'), '../reader/bhagavad-gita/');
        }
      }
      await input.fill('Bhagavad Gita');
      await read.waitFor();
      console.log('PASS 12 original-source benchmark queries with exact actions and honest language labels');
    }
    assert.equal(full.length, 0, 'benchmark shortcuts never load the full index pair');
    await page.getByRole('button',{name:'Search full catalogue'}).click();
    await page.waitForURL(/full=1/);
    assert.equal(full.length, 2, 'the explicit full search releases the intact full index pair');
    assert.ok(await page.locator('#abp-results tr').count());
    await context.close();
    console.log(`PASS quick Find, original-language source, preserved recording-search action and explicit full catalogue at ${width}px (${q} gzip-equivalent index bytes)`);
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.goto(base + 'find/');
  await page.locator('#abp-q').fill('Hanuman Chalisa');
  await page.waitForFunction(() => document.querySelectorAll('#abp-results tr').length > 0);
  assert.equal(await page.locator('#abp-q').inputValue(), 'Hanuman Chalisa', 'early input survives cold worker startup');
  await page.goto(base + 'find/?w=Hanuman&language=UnpublishedLanguage');
  await page.waitForFunction(() => document.querySelector('#abp-lang')?.selectedOptions[0]?.textContent.includes('Unavailable'));
  await page.waitForFunction(() => /^0 works/.test(document.querySelector('#abp-status')?.textContent || ''));
  assert.equal(await page.locator('#abp-results tr').count(), 0, 'unknown URL filters never silently become all languages');
  await page.goto(base + 'find/?w=Find+me+Hanuman+prayers+in+Hindi');
  await page.locator('.abp-intent-note').waitFor();
  assert.match(await page.locator('.abp-intent-note').textContent(), /hanuman.*Hindi/i);
  assert.ok(await page.locator('#abp-results tr').count());
  assert.ok((await page.locator('#abp-results .lang').allTextContents()).every(v => /Hindi/i.test(v)));
  await page.getByRole('button',{name:'Search original wording',exact:true}).click();
  await page.waitForURL(/literal=1/);
  await page.getByRole('button',{name:'Interpret natural-language query',exact:true}).waitFor();
  await page.goBack();
  await page.locator('.abp-intent-note').waitFor();
  assert.equal(new URL(page.url()).searchParams.has('literal'),false);
  await page.goto(base + 'find/?w=Hanuman&language=UnpublishedLanguage');
  await page.getByRole('button',{name:'Clear search filters',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('#abp-results tr').length>0);
  assert.equal(new URL(page.url()).searchParams.has('language'),false);
  await page.goto(base);
  await page.locator('[data-universal-search-form] input').fill('Bajrangbali');
  await page.locator('[data-universal-search-form] button').click();
  await page.waitForURL(/find\/\?w=Bajrangbali/);
  await page.waitForFunction(() => document.querySelector('#abp-search-identities')?.textContent.includes('Hanuman'));
  await page.goto(base + 'a-z/');
  await page.locator('[data-universal-search-form] input').fill('Pillaiyar');
  await page.locator('[data-universal-search-form] button').click();
  await page.waitForFunction(() => document.querySelector('#abp-search-identities')?.textContent.includes('Ganesha'));
  await context.close();
  console.log('PASS homepage and A–Z use the same canonical search engine');

  // The current source corpus has exhaustive link-pair checks elsewhere.
  // This synthetic, loopback-only fixture exercises the actual browser sinks
  // when a malformed cached index entry reaches Find or A–Z. Never follow a
  // hazardous address, contact a third party or use an actual saved account.
  {
    const boundaryContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const boundaryPage = await boundaryContext.newPage();
    const query = 'catalogue boundary fixture';
    const marker = '<em data-index-boundary-marker>fixture</em>';
    const validLocation = 'categories/01-deities-sub-deities-and-divine-forms/ganesha/part-2/#stotram';
    const validListen = 'https://www.youtube.com/results?search_query=Fixture%2B+work';
    const fixtures = [
      [validLocation, validListen, 1],
      ['javascript:void(0)', 'javascript:void(0)', marker],
      ['https://example.invalid/devotional/categories/01-one/', 'https://example.invalid/', marker],
      [new URL(base).protocol+'//user:pass@'+new URL(base).host+'/devotional/categories/01-one/', 'https://user:pass@www.youtube.com/results?search_query=fixture', marker],
      ['/devotional/categories/../../other-project/', 'https://www.youtube.com/redirect?q=https%3A%2F%2Fexample.invalid', marker],
      ['/devotional/categories/01-one/test/%2f%2e%2e/', 'https://www.youtube.com.evil.invalid/results?search_query=fixture', marker],
    ];
    const places = fixtures.map(([location,,category])=>[location,category,'Fixture › Prayer','01']);
    const works = fixtures.map(([,recording],i)=>['A fixture '+i,recording,0,0,'T2',i,'synthetic-boundary-'+i]);
    const exact = works.map(work=>[...work.slice(0,5),places[work[5]],...work.slice(6)]);
    const compact = {places,works,langs:['Sanskrit'],forms:['Prayer']};
    const compactRaw = JSON.stringify(compact);
    const index = {compactDigest:createHash('sha256').update(compactRaw).digest('hex'),forms:[{name:'Prayer'}],entities:[]};
    const nodes = fixtures.map(([url,,category],i)=>({url,category,name:'Fixture node '+i,kind:'category'}));
    const searchResult = {hits:works.map((_,index)=>({index,reason:'Synthetic boundary'})),identities:[],nodes,nodeCount:nodes.length,suggestions:[]};
    let syntheticWorkerRequests = 0;
    const denied = [];
    await boundaryContext.route('**/*',route=>{
      const address=route.request().url();
      if(!address.startsWith(base)||/\.(?:mp3|ogg|wav|m4a)(?:[?#]|$)/i.test(address)) {denied.push(address);return route.abort();}
      const pathname=new URL(address).pathname;
      if(pathname.includes('/assets/exact-find/'))return route.fulfill({json:{[query]:exact}});
      if(pathname.endsWith('/assets/works-index.json'))return route.fulfill({contentType:'application/json',body:compactRaw});
      if(/\/assets\/universal-search(?:-lite)?\.json$/.test(pathname))return route.fulfill({json:index});
      if(pathname.endsWith('/javascripts/search-worker.mjs')){
        syntheticWorkerRequests++;
        return route.fulfill({contentType:'text/javascript',body:
          'self.onmessage=({data})=>self.postMessage({id:data.id,result:data.type==="init"?true:'+JSON.stringify(searchResult)+'});'});
      }
      return route.continue();
    });
    const safeLocation = new URL(validLocation,base).href, fallback = base+'find/';
    const expectFind = async () => {
      await boundaryPage.waitForFunction(n=>document.querySelectorAll('#abp-results tr').length===n,fixtures.length);
      const rows = await boundaryPage.locator('#abp-results tr').evaluateAll(items=>items.map(row=>({
        location:row.querySelector('.where a')?.href,
        recording:row.querySelector('th.w a[target="_blank"]')?.getAttribute('href')||null,
        label:row.querySelector('.where small')?.textContent,
        marker:row.querySelector('[data-index-boundary-marker]')!==null,
      })));
      assert.equal(rows[0].location,safeLocation);
      assert.equal(rows[0].recording,validListen);
      assert.ok(rows[0].label.startsWith('1.'));
      for(const row of rows.slice(1)){
        assert.equal(row.location,fallback);
        assert.equal(row.recording,null);
        assert.ok(row.label.includes(marker));
        assert.equal(row.marker,false);
      }
    };
    try {
      assert((await boundaryPage.goto(base+'find/?w='+encodeURIComponent(query))).ok());
      await expectFind();
      await boundaryPage.locator('#abp-full-search').click();
      await boundaryPage.waitForFunction(n=>document.querySelectorAll('#abp-search-hierarchy li').length===n,fixtures.length);
      await expectFind();
      const hierarchy = await boundaryPage.locator('#abp-search-hierarchy li').evaluateAll(items=>items.map(row=>({
        location:row.querySelector('a').href,label:row.querySelector('small').textContent,marker:!!row.querySelector('[data-index-boundary-marker]')
      })));
      assert.equal(hierarchy[0].location,safeLocation);
      for(const row of hierarchy.slice(1)){assert.equal(row.location,fallback);assert.ok(row.label.includes(marker));assert.equal(row.marker,false);}
      assert.equal(syntheticWorkerRequests,1,'actual full search should use the synthetic local worker');
      await boundaryPage.locator('[data-md-component="search-query"]').evaluate(input=>{
        input.value='fixture';input.dispatchEvent(new Event('input',{bubbles:true}));
      });
      await boundaryPage.waitForFunction(()=>document.querySelectorAll('.abp-universal-overlay > div > a').length===5);
      const suggestions=await boundaryPage.locator('.abp-universal-overlay > div > a').evaluateAll(items=>items.map(a=>a.href));
      assert.deepEqual(suggestions,[safeLocation,...Array(4).fill(fallback)]);

      assert((await boundaryPage.goto(base+'a-z/?letter=A')).ok());
      await boundaryPage.waitForFunction(n=>document.querySelectorAll('#abp-directory-results li').length===n,fixtures.length);
      const entries=await boundaryPage.locator('#abp-directory-results li').evaluateAll(items=>items.map(li=>({
        location:li.querySelector('a').href,label:li.querySelector('small').textContent,marker:!!li.querySelector('[data-index-boundary-marker]')
      })));
      assert.equal(entries[0].location,safeLocation);
      for(const row of entries.slice(1)){assert.equal(row.location,fallback);assert.ok(row.label.includes(marker));assert.equal(row.marker,false);}
      assert.equal(denied.filter(address=>address.includes('example.invalid')||address.includes('evil.invalid')).length,0,'no hostile synthetic destination even requested');
      console.log('PASS malformed catalogue index: exact/full Find, hierarchy, header suggestions and A–Z preserve valid links, fence unsafe destinations and render category markup as literal text; external requests blocked.');
    } finally { await boundaryContext.close(); }
  }
  // A–Z selection state uses the actual UI handlers and a held synthetic
  // local index. No account, real catalogue mutation or audio/external fetch.
  for(const width of [320,1440]){
    const azContext=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
    const az=await azContext.newPage(),directory=base+'a-z/',indexURL=base+'assets/works-index.json';
    const compact={places:[['categories/01-one/test/#work',1,'Fixture › Prayer','01']],langs:['Sanskrit'],forms:['Prayer'],
      works:['A one','A two','A three','B one','B two','C one'].map((title,i)=>[title,0,0,0,'T2',0,'az-fixture-'+i])};
    let hits=0,notify;
    await azContext.addInitScript(indexURL=>{
      const fetchOriginal=window.fetch.bind(window);
      window.__azIndexConsumed=0;
      window.fetch=async(...args)=>{
        const response=await fetchOriginal(...args);
        if(response.url===indexURL&&response.ok){
          const json=response.json.bind(response);
          response.json=async(...params)=>{
            const result=await json(...params);window.__azIndexConsumed++;return result;
          };
        }
        return response;
      };
    },indexURL);
    await azContext.route('**/*',async route=>{
      const url=route.request().url();
      if(!url.startsWith(base)||/\.(?:mp3|ogg|wav|m4a)(?:[?#]|$)/i.test(url))return route.abort();
      if(url===indexURL){
        hits++;
        if(!notify)return route.fulfill({status:503,body:'Unexpected duplicate index request'});
        const pending=new Promise(resolve=>{const listener=notify;notify=undefined;listener(resolve);});
        const response=await pending;
        return route.fulfill({status:response.status,contentType:'application/json',json:response.data});
      }
      return route.continue();
    });
    const letter=l=>az.locator('.abp-directory [data-letter="'+l+'"]');
    const rows=()=>az.locator('#abp-directory-results .abp-work-title').allTextContents();
    const pressed=()=>az.locator('.abp-directory [aria-pressed="true"]').evaluateAll(nodes=>nodes.map(el=>el.dataset.letter));
    const waitIndex=()=>new Promise((resolve,reject)=>{
      assert.equal(notify,undefined,'one expected initial index request');
      const timer=setTimeout(()=>{notify=undefined;reject(new Error('A–Z index request not observed'));},10000);
      notify=release=>{clearTimeout(timer);resolve(release);};
    });
    // The waiter belongs only to the initial request, never a repeat. An
    // unexpected duplicate is a failure, not another unobserved network call.
    const expect=async(l,titles)=>{
      await az.waitForFunction(({l,titles})=>{
        const rows=[...document.querySelectorAll('#abp-directory-results .abp-work-title')].map(el=>el.textContent);
        return location.search==='?letter='+l&&rows.length===titles.length&&rows.every((x,i)=>x===titles[i]);
      },{l,titles});
      assert.deepEqual(await rows(),titles);assert.deepEqual(await pressed(),[l]);
      assert.equal(az.url(),directory+'?letter='+l);
      const status=await az.locator('#abp-directory-status').innerText();
      assert.match(status,new RegExp('^'+l+': '+titles.length+' '));
      assert.ok(await az.locator('#abp-directory-more').isHidden());
    };
    const fresh=async()=>{notify=undefined;await az.goto(directory);await az.locator('.abp-directory[data-ready]').waitFor();};
    const start=async(l)=>{const pending=waitIndex();await letter(l).press('Enter');return pending;};
    const settle=async(release,data=compact,status=200)=>{
      const before=await az.evaluate(()=>window.__azIndexConsumed);
      const response=az.waitForResponse(res=>res.url()===indexURL);
      release({status,data});const delivered=await response;await delivered.finished();
      if(status===200)await az.waitForFunction(n=>window.__azIndexConsumed===n,before+1);
      await az.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    };
    try{
      await fresh();
      const prior=hits,held=await start('A');
      await letter('B').press('Enter');
      assert.deepEqual(await pressed(),['B']);
      assert.deepEqual(await rows(),[]);
      await settle(held);
      await expect('B',['B one','B two']);
      const historyLength=await az.evaluate(()=>history.length);
      await letter('B').press('Enter');await expect('B',['B one','B two']);
      assert.equal(await az.evaluate(()=>history.length),historyLength,'reselecting the same letter does not duplicate history');
      assert.equal(hits,prior+1,'rapid cold letter changes share one index request');
      // Cached selections can also be dispatched synchronously in one task.
      await az.evaluate(()=>{document.querySelector('[data-letter="A"]').click();document.querySelector('[data-letter="C"]').click();});
      await expect('C',['C one']);
      assert.equal(hits,prior+1,'warm selection uses the same loaded index');
      await az.goBack();await expect('B',['B one','B two']);
      await az.goBack();await az.waitForFunction(()=>location.search===''&&!document.querySelector('.abp-directory [aria-pressed="true"]'));
      assert.deepEqual(await rows(),[],'Back skips superseded A and restores the initial directory');

      await fresh();
      // Model a same-document history entry before a cold letter selection,
      // then exercise actual browser Back while its index is in flight.
      await az.evaluate(()=>history.pushState({},'',location.href));
      const backHeld=await start('B');
      await az.evaluate(()=>history.back());
      await az.waitForFunction(()=>!document.querySelector('.abp-directory [aria-pressed="true"]'));
      await settle(backHeld);
      assert.equal(az.url(),directory);assert.deepEqual(await rows(),[]);assert.deepEqual(await pressed(),[]);
      assert.ok(await az.locator('#abp-directory-more').isHidden());

      for(const failure of [{status:503,data:{}},{status:200,data:{works:null}}]){
        await fresh();const failed=await start('B');await settle(failed,failure.data,failure.status);
        await az.waitForFunction(()=>document.querySelector('#abp-directory-status')?.textContent===window.abpI18n?.t('errorIndex'));
        assert.deepEqual(await rows(),[]);assert.deepEqual(await pressed(),['B']);assert.equal(az.url(),directory);
        const retry=await start('B');await settle(retry);await expect('B',['B one','B two']);
      }

      await fresh();const departed=await start('A');
      // Material can change the URL before replacing the old document. Hold
      // the old root in place to reproduce that exact route ownership race.
      await az.evaluate(target=>history.pushState({},'',target),base+'find/');
      await settle(departed);
      assert.equal(az.url(),base+'find/','late A–Z index cannot write a letter into a different route');
      assert.deepEqual(await rows(),[],'late response cannot repaint the departed directory');
      console.log('PASS A–Z latest selection, warm/cold keyboard, Back, route ownership and error recovery at '+width+'px');
    }finally{await azContext.close();}
  }
} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
