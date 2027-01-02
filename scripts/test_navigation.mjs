import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const site = path.resolve(process.env.HDC_TEST_SITE || 'site');
const edition = JSON.parse(await readFile(new URL('../data/hdc-v15-edition.json', import.meta.url), 'utf8'));
const allCategories = `Browse All ${edition.category_count} Categories`;
let canonicalCategoryRows;
const missingRoute = 'reader/bhagavad-gita/nonexistent-test-passage/';
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/devotional/')) return res.writeHead(404).end();
    if (url.pathname === '/devotional/' + missingRoute) {
      const body = await readFile(path.join(site, '404.html'));
      return res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end(body);
    }
    let file = path.resolve(site, decodeURIComponent(url.pathname.slice(12)));
    if (!file.startsWith(site + path.sep) && file !== site) return res.writeHead(403).end();
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.xml': 'text/xml' };
    let payload = await readFile(file);
    // Material's sitemap route keys need the exact loopback origin, including its assigned port.
    if (file === path.resolve(site, 'sitemap.xml')) {
      payload = payload.toString().replaceAll('https://ashishbharani.github.io/devotional/', base);
    }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    res.end(payload);
  } catch { console.error('Missing test asset:', req.url); res.writeHead(404).end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/devotional/`;
const browser = await chromium.launch(process.env.HDC_NAV_CHROME ? {executablePath: process.env.HDC_NAV_CHROME} : {});
const shots = process.env.NAV_SCREENSHOTS;
if (shots) await mkdir(shots, { recursive: true });
// Every cross-route click/back witness waits for an actual Material document$
// completion matched against the destination HTTP source, not expected aria or
// a sleep. Full-document navigations use their actual load and content marker.
// Hash-only pager/anchor transitions still exercise native anchor behavior.
// Only the explicitly tested full Panchang room normalizes its bare link to
// its selected civil date. Other routes retain their exact URL contract.
function settledFullPanchang(expected){
 const view=document.querySelector('[data-panchang-view="full"]');
 const input=view?.querySelector('[data-panchang-date]');
 const date=input?.value;
 if(!date||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)||!input.validity.valid)return false;
 const civil=new Date(date+"T00:00:00Z");
 if(!Number.isFinite(civil.getTime())||civil.toISOString().slice(0,10)!==date)return false;
 const url=new URL(expected);url.searchParams.set("date",date);
 return view.dataset.panchangReady==="ready"&&
   view.querySelector('[data-panchang-status]')?.dataset.state==="ready"&&location.href===url.href;
}
async function witnessRoute(page,address,trigger,{label=null,requireRetained=false,panchangDate=false}={}){
 const before=new URL(page.url()),target=new URL(address,before);
 assert.equal(target.origin,new URL(base).origin,"route witness remains on actual loopback site");
 if(panchangDate)assert.equal(target.href,base+"panchang/","civil-date normalization is exclusive to the bare full Panchang route");
 const crossRoute=before.pathname!==target.pathname||before.search!==target.search;
 if(!crossRoute){
  await trigger();await page.waitForURL(target.href);
  console.log("DIAGNOSTIC native same-route anchor",JSON.stringify({from:before.href,to:target.href}));
  assert(!requireRetained,"explicit cross-route retained-document gate needs a different route");
  return;
 }
 const targetPage=new URL(target.href);targetPage.hash="";
 const response=await page.request.get(targetPage.href);
 assert.equal(response.status(),200,"route witness requires actual HTTP 200 source");
 const html=await response.text();
 const witness=await page.evaluate(({html,targetRoute})=>{
  const normalized=s=>(s||"").replace(/\s+/g," ").trim();
  const marker=doc=>({title:normalized(doc.title),heading:normalized(doc.querySelector(".md-content h1, main h1")?.textContent)});
  const expected=marker(new DOMParser().parseFromString(html,"text/html"));
  const d={token:crypto.randomUUID(),targetRoute,expected,events:[],subscription:null};
  const snap=kind=>{
   const event={kind,at:Math.round(performance.now()*100)/100,route:location.pathname+location.search,marker:marker(document),current:[...document.querySelectorAll("#abp-navigation [aria-current]")].map(a=>[a.textContent.trim(),a.getAttribute("aria-current")])};
   d.events.push(event);return event;
  };
  d.snap=snap;window.__dhcGeneralRouteWitness=d;snap("before-click");
  if(typeof document$!=="undefined"&&typeof document$.subscribe==="function"){
   d.subscription=document$.subscribe(()=>{
    snap("document-event");
    queueMicrotask(()=>snap("document-event-settled"));
   });
  }
  return {token:d.token,expected};
 },{html,targetRoute:target.pathname+target.search});
 await trigger();
 let settledRoute=target.pathname+target.search;
 try{
  if(panchangDate){
   // The app deliberately replaces the bare URL with its rendered civil
   // date. Observe the exact final URL and actual ready view in one bounded
   // wait; the transient bare URL may have appeared before our first poll.
   await page.waitForFunction(settledFullPanchang,target.href,{timeout:30000});
   const selected=await page.locator('[data-panchang-view="full"] [data-panchang-date]').inputValue();
   const expected=new URL(target);expected.searchParams.set("date",selected);
   assert.equal(page.url(),expected.href,"exact settled full Panchang URL matches selected civil date");
   const actual=new URL(page.url());settledRoute=actual.pathname+actual.search;
  }else await page.waitForURL(target.href);
 }catch(error){
  if(panchangDate)console.log("DIAGNOSTIC Panchang route wait failed",JSON.stringify(await page.evaluate(()=>{
   const root=document.querySelector('[data-panchang-view="full"]');
   return {url:location.href,ready:root?.dataset.panchangReady,status:root?.querySelector('[data-panchang-status]')?.dataset.state,
    date:root?.querySelector('[data-panchang-date]')?.value,events:window.__dhcGeneralRouteWitness?.events};
  }).catch(e=>({observationError:String(e)}))));
  throw error;
 }
 const immediate=label?await page.locator("#abp-navigation").getByRole("link",{name:label,exact:true,includeHidden:true}).getAttribute("aria-current"):null;
 const retained=await page.evaluate(token=>window.__dhcGeneralRouteWitness?.token===token,witness.token);
 let completed=false,evidence;
 if(retained){
  try{
   await page.waitForFunction(({route,settledRoute,expected})=>window.__dhcGeneralRouteWitness?.events.some(e=>e.kind==="document-event-settled"&&(e.route===route||e.route===settledRoute)&&e.marker.title===expected.title&&e.marker.heading===expected.heading),{route:target.pathname+target.search,settledRoute,expected:witness.expected},{timeout:5000});
   completed=true;
  }catch(e){if(e?.name!=="TimeoutError")throw e;}
  evidence=await page.evaluate(token=>{
   const d=window.__dhcGeneralRouteWitness;if(!d||d.token!==token)return {retained:false};
   d.snap("after-bounded-document-event");d.subscription?.unsubscribe();
   const result={retained:true,targetRoute:d.targetRoute,expected:d.expected,events:d.events};delete window.__dhcGeneralRouteWitness;return result;
  },witness.token);
 }else{
  await page.waitForLoadState("domcontentloaded");
  const marker=await page.evaluate(()=>{
   const normalized=s=>(s||"").replace(/\s+/g," ").trim();
   return {title:normalized(document.title),heading:normalized(document.querySelector(".md-content h1, main h1")?.textContent)};
  });
  completed=marker.title===witness.expected.title&&marker.heading===witness.expected.heading;
  evidence={retained:false,expected:witness.expected,actual:marker};
 }
 console.log("DIAGNOSTIC cross-route completion",JSON.stringify({from:before.href,to:target.href,label,immediate,completed,...evidence}));
 assert(completed,"actual destination document and HTTP-source content marker must complete");
 if(requireRetained)assert(retained,"actual Material route must retain the document");
 // No expected aria value was polled; unchanged caller assertions now run.
}

try {
  await checkCatalogueWorkControls();
  if (process.env.HDC_CATALOGUE_WORK_ONLY === "1") {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
    process.exit(0);
  }
  await checkCatalogueControls();
  if (process.env.HDC_NAV_LIVING_PAGER_ONLY === "1") {
    // Living Light Home has its own qualified navigation; the unchanged
    // standard Material Home/navigation suite runs on the strict base-grade
    // profile separately. Exercise every canonical pager assertion here too.
    const livingPager = await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
    try { await checkCanonicalPager(livingPager); }
    finally { await livingPager.close(); }
    await browser.close();
    await new Promise(resolve => server.close(resolve));
    process.exit(0);
  }
  for (const width of [320,360,390,414,768,1024,1280,1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.stack));
    await page.route('https://fonts.googleapis.com/**', route => route.fulfill({contentType:'text/css',body:''}));
    await page.goto(base);
    const nav = page.locator('#abp-navigation');
    const sections = nav.locator('.abp-navigation__section');
    assert.deepEqual(await nav.locator('.abp-navigation__item > a, .abp-navigation__item > button').allTextContents().then(xs => xs.map(x => x.replace('▾','').trim())), ['HOME','TODAY PANCHANG','DEVOTIONAL WORKS','SCRIPTURES & BOOKS','TOOLS','ABOUT']);
    assert.equal(await nav.locator('a[href*="categories/"]').count(), 0);
    const mobile = width < 1200;
    if (mobile) {
      const dock = page.locator('.hdc-bottom-navigation');
      if(await dock.locator('[data-dock-route]').count()) {
        assert.deepEqual(await dock.locator(':scope > :is(a,button) > span:not(.hdc-icon)').allTextContents(), ['Home','Panchang','Find','Reader','Library','Tools']);
        assert.match(await dock.getByRole('link',{name:'Find',exact:true}).getAttribute('href'),/\/find\/$/);
        assert.match(await dock.getByRole('link',{name:'Reader',exact:true}).getAttribute('href'),/\/reader\/$/);
      }
      const tools = dock.locator('button[data-open-section]');
      await tools.click();
      assert.equal(await tools.getAttribute('aria-expanded'),'true');
      await page.keyboard.press('Escape');
      assert.equal(await tools.getAttribute('aria-expanded'),'false');
      assert.equal(await tools.evaluate(el=>document.activeElement===el),true,'Escape restores focus to the actual dock opener');
      await page.locator('.abp-menu-toggle').click();
      assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).overflow), 'hidden');
      await nav.locator('.abp-menu-close').focus();
      await page.keyboard.press('Shift+Tab');
      assert.ok(await page.evaluate(()=>document.activeElement.closest('#abp-navigation')!==null),'drawer traps focus with mobile utilities');
      await page.keyboard.press('Tab');
      assert.equal(await nav.locator('.abp-menu-close').evaluate(el=>el===document.activeElement),true,'drawer wraps its actual final enabled control');
    }
    await sections.nth(1).click();
    assert.equal(await sections.nth(1).getAttribute('aria-expanded'), 'true');
    if (shots) await page.screenshot({path:path.join(shots, `navigation-menu-${width}.png`)});
    await sections.nth(0).click();
    assert.equal(await sections.nth(1).getAttribute('aria-expanded'), 'false');
    const box = await nav.locator('.abp-navigation__submenu:not([hidden])').boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width + 1);
    await page.keyboard.press('Escape');
    if (mobile) {
      assert.equal(await page.locator('.abp-menu-toggle').getAttribute('aria-expanded'), 'false');
      await page.locator('.abp-menu-toggle').click();
      await page.locator('.abp-menu-shade').click({ position: { x: width - 5, y: 300 } });
      await page.locator('.abp-menu-toggle').click();
    }
    await sections.nth(1).focus();
    await page.keyboard.press('Enter');
    // Diagnostic only: preserve initial aria state and the real Material document event.
    // Do not use a delay or wait on the expected aria value. A completed event must
    // independently identify the destination and the replacement content.
    const route = new URL(base + 'master-index/').pathname;
    const transitionWitness = await page.evaluate(({route, minimum}) => {
      const d = {route, minimum, events: [], token: crypto.randomUUID(), subscription: null};
      const snapshot = (kind) => {
        const n = document.querySelector('#abp-navigation');
        const home = n?.querySelector('.abp-navigation__item:first-child > a');
        const category = [...(n?.querySelectorAll('a[href]') || [])].find(a => new URL(a.href).pathname === route);
        const data = {kind, at: Math.round(performance.now() * 100) / 100, path: location.pathname,
          home: home?.getAttribute('aria-current') ?? null,
          category: category?.getAttribute('aria-current') ?? null,
          contentLinks: document.querySelectorAll('main a[href*="categories/"]').length};
        d.events.push(data); return data;
      };
      d.snapshot = snapshot;
      window.__dhcNavTransitionDiag = d;
      snapshot('before-click');
      d.observer = new MutationObserver(() => snapshot('nav-aria-mutation'));
      const initial = document.querySelector('#abp-navigation');
      // Observe nav attribute changes only. A replaced nav is captured by the route event separately.
      if (initial) d.observer.observe(initial, {subtree:true, attributes:true, attributeFilter:['aria-current']});
      if (typeof document$ !== 'undefined' && typeof document$.subscribe === 'function') {
        d.subscription = document$.subscribe(() => {
          const e = snapshot('document-event');
          // Record after every synchronous document$ subscriber has been called.
          queueMicrotask(() => snapshot('document-event-settled'));
          if (e.path === d.route && e.contentLinks >= d.minimum) d.destinationEvent = e;
        });
      }
      return d.token;
    }, {route, minimum: edition.category_count});
    await nav.getByRole('link', { name: allCategories, exact: true }).click();
    await page.waitForURL(base + 'master-index/');
    assert.ok(await page.locator('main a[href*="categories/"]').count() >= edition.category_count);
    const immediateHome = await nav.getByRole('link', {name:'HOME',exact:true,includeHidden:true}).getAttribute('aria-current');
    console.log('DIAGNOSTIC original HOME assertion immediately after URL/content', JSON.stringify({width, immediateHome}));
    let eventObserved = false;
    // If this was a real full reload, record it explicitly; only a retained document
    // is eligible for the Material document$ event diagnosis.
    if (await page.evaluate(token => window.__dhcNavTransitionDiag?.token === token, transitionWitness)) {
      try {
        await page.waitForFunction(({route, minimum}) =>
          window.__dhcNavTransitionDiag?.events.some(e =>
            e.kind === 'document-event-settled' && e.path === route && e.contentLinks >= minimum),
          {route, minimum: edition.category_count}, {timeout: 5000});
        eventObserved = true;
      } catch (error) {
        if (error?.name !== 'TimeoutError') throw error;
      }
    }
    const evidence = await page.evaluate(token => {
      const d = window.__dhcNavTransitionDiag;
      if (!d || d.token !== token) return {retained:false};
      d.snapshot('after-bounded-document-event');
      d.observer.disconnect(); d.subscription?.unsubscribe();
      const ev = {retained:true, events:d.events, destinationEvent:d.destinationEvent ?? null};
      delete window.__dhcNavTransitionDiag;
      return ev;
    }, transitionWitness);
    console.log('DIAGNOSTIC original route transition evidence', JSON.stringify({width, eventObserved, ...evidence}));
    // Exact original assertions remain; the diagnostic only observes real lifecycle.
    if (evidence.retained) assert.equal(eventObserved, true, 'Real retained Material document must complete its destination event');
    assert.equal(await nav.getByRole('link', {name:'HOME',exact:true,includeHidden:true}).getAttribute('aria-current'), null);
    assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).overflow === 'hidden'), false);
    await witnessRoute(page,base,()=>page.goBack());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.evaluate(() => scrollTo(0, 500));
    assert.ok((await page.locator('.abp-navigation-shell').boundingBox()).y >= -1, 'sticky header remains onscreen');
    await page.evaluate(() => scrollTo(0, 0));
    if (shots) await page.screenshot({path:path.join(shots, `navigation-${width}.png`)});
    assert.deepEqual(errors, [], `${width}: no runtime errors`);
    await context.close();
    console.log(`PASS navigation ${width}px: keyboard, accordion, outside/ESC close, links, back, overflow`);
  }
  for (const [width, javaScriptEnabled] of [[390, true], [1440, true], [390, false]]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 }, javaScriptEnabled, serviceWorkers: 'block'
    });
    try {
      const errorPage = await context.newPage();
      const navigation = errorPage.locator('#abp-navigation');
      const labels = () => navigation.locator('.abp-navigation__item > a, .abp-navigation__item > button').allTextContents();
      await errorPage.goto(base);
      const homeLabels = await labels();
      assert.ok(homeLabels.length > 0, 'start page has a navigation bar');
      const missing = await errorPage.goto(base + missingRoute);
      assert.equal(missing.status(), 404);
      assert.equal(await errorPage.getByRole('heading', {name:'Page not found', exact:true}).count(), 1);
      if (javaScriptEnabled) await errorPage.locator('#abp-navigation[data-ready="true"]').waitFor({state:'attached'});
      assert.deepEqual(await labels(), homeLabels, 'error pages preserve the shared navigation labels and order');
      assert.equal(await errorPage.locator('#abp-navigation [aria-current], .hdc-bottom-navigation [aria-current]').count(), 0, 'a missing nested URL must not mark a room as current');
      const recovery = errorPage.getByRole('link', {name:'Return to the homepage', exact:true});
      assert.equal(await recovery.evaluate(el => el.href), base);
      await witnessRoute(errorPage,base,()=>recovery.click());
    } finally {
      await context.close();
    }
  }
  console.log('PASS nested 404: shared navigation, neutral active state, and Home recovery with and without JavaScript');
  // Real page controls must not sit behind the fixed mobile dock at enlarged text size.
  const enlarged=await browser.newContext({viewport:{width:390,height:720},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await enlarged.newPage();
    await page.goto(base+'tools/');
    await page.locator('.hdc-bottom-navigation').waitFor({state:'visible'});
    await page.addStyleTag({content:'html { font-size: 200% !important; }'});
    await page.keyboard.press('Tab');
    const placed=await page.evaluate(() => {
      const dock=document.querySelector('.hdc-bottom-navigation').getBoundingClientRect();
      const scrolling=document.scrollingElement;
      for (const link of document.querySelectorAll('main article a[href]')) {
        if (link.tabIndex<0 || link.closest('[inert], [hidden]') ||
            getComputedStyle(link).visibility!=='visible') continue;
        const b=link.getBoundingClientRect();
        const top=scrollY+b.top-dock.top-3;
        if (!b.width || !b.height || b.height>=dock.top-10 || top<0 ||
            top+b.height+16>scrolling.scrollHeight-innerHeight ||
            b.right<=dock.left || b.left>=dock.right) continue;
        window.scrollTo({top,behavior:'instant'});
        const overlapped=link.getBoundingClientRect();
        if (overlapped.top>=dock.bottom || overlapped.bottom<=dock.top) continue;
        link.focus({preventScroll:true});
        if (document.activeElement!==link) continue;
        return {overlap:true,focused:true,keyboard:link.matches(':focus-visible')};
      }
      return null;
    });
    assert.deepEqual(placed,{overlap:true,focused:true,keyboard:true},'the real keyboard target starts overlapped by the dock');
    await page.waitForFunction(() => {
      const box=document.activeElement.getBoundingClientRect();
      const dock=document.querySelector('.hdc-bottom-navigation').getBoundingClientRect();
      return document.activeElement.matches('main article a:focus-visible') && box.top>=0 && box.bottom<dock.top;
    },null,{timeout:4000});
  } finally {
    await enlarged.close();
  }
  console.log('PASS enlarged phone text: focused Tools link is scrolled above the sticky dock');
  const landscape=await browser.newContext({
    viewport:{width:844,height:390}, hasTouch:true, reducedMotion:'reduce', serviceWorkers:'block'
  });
  try {
    const page=await landscape.newPage();
    await page.goto(base+'reader/bhagavad-gita/chapter-1/');
    const dock=page.locator('.hdc-bottom-navigation');
    const current=dock.locator('[data-dock-route][href$="reader/"]');
    await current.waitFor();
    assert.equal(await current.getAttribute('aria-current'),'location');
    const underlined=link=>link.locator(':scope > span:not(.hdc-icon)').evaluate(el=>getComputedStyle(el).textDecorationLine);
    assert.equal(await underlined(current),'underline','current room has a static non-color label cue');
    assert.equal(await underlined(dock.getByRole('link',{name:'Home',exact:true})),'none');
    await page.locator('.abp-menu-toggle').tap();
    const drawer=page.locator('#abp-navigation');
    assert.equal(await drawer.evaluate(el=>el.scrollHeight>el.clientHeight),true);
    for (const section of await drawer.locator('.abp-navigation__section').all()) {
      await section.focus();
      await page.keyboard.press('Enter');
      const panel=drawer.locator('#'+await section.getAttribute('aria-controls'));
      for (const link of await panel.getByRole('link').all()) {
        await link.scrollIntoViewIfNeeded();
        const box=await link.boundingBox();
        assert.ok(box.y>=-1 && box.y+box.height<=391,'submenu link reachable inside the landscape viewport');
      }
    }
    const about=drawer.getByRole('link',{name:'Foreword',exact:true});
    await witnessRoute(page,base+'foreword/',()=>about.tap(),{label:'Foreword'});
  } finally {
    await landscape.close();
  }
  console.log('PASS landscape drawer scrolling, keyboard opening, touch link, and static active-room cue');
  const page = await browser.newPage({ viewport: {width:1440,height:900} });
  await page.goto(base);
  for (const [section, label, route] of [[1,allCategories,'master-index/'], [0,'Today’s Panchang','panchang/'], [3,'Foreword','foreword/']]) {
    await page.locator('.abp-navigation__section').nth(section).click();
    await witnessRoute(page,base+route,()=>page.locator('#abp-navigation').getByRole('link',{name:label,exact:true}).click(),{label,panchangDate:route==='panchang/'});
    assert.equal(await page.locator('#abp-navigation').getByRole('link', {name:label,exact:true,includeHidden:true}).getAttribute('aria-current'), 'page');
  }
  await witnessRoute(page,base,()=>page.locator('#abp-navigation').getByRole('link',{name:'HOME',exact:true}).click(),{label:'HOME'});
  const links = await page.locator('#abp-navigation a').evaluateAll(els => els.map(el => el.href));
  for (const link of new Set(links)) {
    assert.ok(link.startsWith(base));
    const response = await page.goto(link);
    assert.equal(response.status(), 200, link);
    await page.reload();
    assert.equal(await page.locator('#abp-navigation [aria-current="page"]').count() >= 1, true, link);
  }
  await page.goto(base + 'master-index/');
  const categories = await checkMasterCategoryRoots(page);
  assert.equal(categories.length, edition.category_count);
  await checkFestivalCategoryContext();
  for (const link of categories) assert.equal((await page.request.get(link)).status(), 200);
  for (const link of [categories[0],categories[20],categories[41]]) {
    await page.goto(link);
    assert.equal(await page.locator('.abp-crumbs').count(), 1);
    assert.ok(await page.locator('.abp-navigation__item.is-active').innerText().then(x => x.includes('DEVOTIONAL WORKS')));
  }
  if (await page.locator('#abp-navigation a[href$="/reader/"]').count()) {
    await page.goto(base + 'reader/bhagavad-gita/chapter-1/');
    const readerLink=page.locator('#abp-navigation a[href$="/reader/"]');
    await page.waitForFunction(()=>document.querySelector('#abp-navigation a[href$="/reader/"]')?.getAttribute('aria-current')==='location');
    assert.equal(await readerLink.getAttribute('aria-current'),'location','Reader descendants retain their registered parent');
    assert.ok(await readerLink.evaluate(el=>el.closest('.abp-navigation__item').classList.contains('is-active')));
    assert.equal(await readerLink.evaluate(el=>getComputedStyle(el).textDecorationLine),'underline');
    const dockReader=page.locator('.hdc-bottom-navigation [data-dock-route][href$="reader/"]');
    assert.equal(await dockReader.getAttribute('aria-current'),'location');
    assert.equal(await page.locator('.hdc-bottom-navigation button[data-open-section]').getAttribute('aria-current'),null);
    const homeLink = page.locator('#abp-navigation').getByRole('link', {name:'HOME',exact:true});
    assert.equal(await homeLink.evaluate(el => el.href),base,'Home may be a relative link on a nested route');
    assert.equal(await homeLink.getAttribute('aria-current'),null,'Home is not a catch-all parent route');
  }
  await page.goto(base + 'find/');
  await page.locator('#abp-q').fill('Hanuman Chalisa');
  await page.waitForFunction(() => document.querySelectorAll('#abp-results tr').length > 0);
  assert.ok((await page.locator('#abp-results').innerText()).includes('Hanuman Chalisa'));
  await page.goto(base);
  await page.locator('.md-search__input').fill('Hanuman');
  await page.waitForFunction(() => document.querySelectorAll('.md-search-result__item').length > 0);
  console.log(`PASS all navigation routes, nested refresh, active states, ${edition.category_count} category links, work and global search`);
  await checkCanonicalPager(page);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}

// The master index contains a dynamic festival panel in addition to the
// canonical category bars. Check both contracts, not a timing-dependent
// count of every link whose pathname happens to contain categories/.
async function expectedCategoryRows(){
 if(canonicalCategoryRows)return canonicalCategoryRows;
 const data=JSON.parse(await readFile(new URL('../data/collection.json',import.meta.url),'utf8'));
 const slug=s=>s.toLowerCase().replaceAll('&',' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)||'section';
 canonicalCategoryRows=data.categories.map(c=>({id:String(c.num),href:new URL('categories/'+String(c.num).padStart(2,'0')+'-'+slug(c.title)+'/',base).href}));
 assert.equal(canonicalCategoryRows.length,edition.category_count);
 assert.equal(new Set(canonicalCategoryRows.map(c=>c.id)).size,edition.category_count);
 assert.equal(new Set(canonicalCategoryRows.map(c=>c.href)).size,edition.category_count);
 return canonicalCategoryRows;
}
function assertCanonicalCategoryRows(actual,expected){
 assert.equal(actual.length,edition.category_count);
 assert.deepEqual(actual,expected,'Exact canonical category IDs, order and root URLs');
}
async function checkMasterCategoryRoots(page){
 const expected=await expectedCategoryRows();
 const actual=await page.locator('main .abp-catbars > a.abp-catbar').evaluateAll(els=>els.map(a=>({id:a.querySelector('[data-category-name]')?.dataset.categoryName??null,href:a.href})));
 assertCanonicalCategoryRows(actual,expected);
 const categories=actual.map(row=>row.href);
 const categorySet=new Set(categories);
 const broad=await page.locator('main a[href*="categories/"]').evaluateAll(els=>els.map(a=>({href:a.href,festival:!!a.closest('[data-living-festival]'),related:a.hasAttribute('data-living-season-read')||a.hasAttribute('data-living-explore'),bar:a.matches('.abp-catbars > a.abp-catbar')})));
 for(const extra of broad.filter(row=>!categorySet.has(row.href))){
  assert(extra.festival&&extra.related&&!extra.bar,'Unexpected non-category-bar link: '+extra.href);
  const url=new URL(extra.href);
  assert(url.origin===new URL(base).origin&&url.pathname.startsWith(new URL(base).pathname+'categories/')&&!url.username&&!url.password&&!url.search&&!url.hash,'Festival link must be local catalogue content');
  assert.equal((await page.request.get(extra.href)).status(),200,extra.href);
 }
 return categories;
}
async function checkFestivalCategoryContext(){
 const expected=await expectedCategoryRows();
 // Fail closed on a missing, duplicated, renumbered or rerouted category.
 for(const corrupted of [expected.slice(1),[...expected,expected[0]],expected.map((v,i)=>i===0?{...v,id:'44'}:v),expected.map((v,i)=>i===0?{...v,href:expected[1].href}:v)]){
  assert.throws(()=>assertCanonicalCategoryRows(corrupted,expected));
 }
 const context=await browser.newContext({viewport:{width:390,height:900},timezoneId:'UTC',serviceWorkers:'block',reducedMotion:'reduce'});
 try{
  await context.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}};},Date.parse('2026-12-31T01:39:41Z'));
  await context.route('https://fonts.googleapis.com/**',route=>route.fulfill({contentType:'text/css',body:''}));
  const p=await context.newPage(),errors=[];p.on('pageerror',error=>errors.push(error.stack));
  await p.goto(base+'master-index/');
  // Disabled/base-only builds do not expose the festival feature. The
  // canonical root contract above remains mandatory in every mode.
  if(await p.locator('[data-living-festival]').count()){
   await p.waitForFunction(()=>document.querySelector('[data-living-season-evidence]')?.dataset.event==='pongal-2027-chennai'&&document.querySelector('[data-living-season-read]')?.getAttribute('href')&&document.querySelector('[data-living-explore]')?.getAttribute('href'),{},{timeout:15000});
   const target=new URL('categories/01-deities-sub-deities-and-divine-forms/surya/',base).href;
   for(const selector of ['[data-living-season-read]','[data-living-explore]'])assert.equal(await p.locator(selector).evaluate(a=>a.href),target);
   const roots=await checkMasterCategoryRoots(p);
   assert.equal(roots.length,edition.category_count);
   const broad=await p.locator('main a[href*="categories/"]').evaluateAll(els=>[...new Set(els.map(a=>a.href))]);
   assert.equal(broad.length,edition.category_count+1,'Actual approved festival target remains a separate working link');
   assert(broad.includes(target)&&!roots.includes(target));
   assert.equal((await p.request.get(target)).status(),200,target);
   assert.deepEqual(errors,[]);
   console.log('PASS actual Pongal Surya links alongside all 43 canonical category bars; 44 broad links are not 44 categories');
  }else{
   assert.equal((await checkMasterCategoryRoots(p)).length,edition.category_count);
   assert.deepEqual(errors,[]);
  }
 }finally{await context.close();}
}

async function checkCanonicalPager(page) {
  const places = JSON.parse(await readFile(path.join(site, 'assets/works-index.json'), 'utf8')).places;
  const first = places[0][0], last = places.at(-1)[0];
  const middle = places.find((entry, i) => i && entry[0].split('#')[0] === places[i - 1][0].split('#')[0]);
  const boundary = places.find((entry, i) => i && entry[1] !== places[i - 1][1]);
  const legacy = JSON.parse(await readFile(new URL('../data/hdc-v15-legacy.json', import.meta.url), 'utf8'));
  const historical = Object.entries(legacy.pages).find(([, value]) => value.sections.some(([anchor]) => anchor.startsWith('nav-section-')));
  assert.ok(historical, 'the previous edition has a colliding section link to preserve');
  const oldAnchor = historical[1].sections.find(([anchor]) => anchor.startsWith('nav-section-'))[0];
  await page.goto(base + historical[0] + '#' + oldAnchor);
  assert.equal(await page.locator(`[id="${oldAnchor}"]`).count(), 1);
  for (const target of [first, middle[0], boundary[0], last]) {
    await page.goto(base + target);
    for (const refresh of [false, true]) {
      if (refresh) await page.reload();
      const pager = page.locator('.abp-pager[data-sections]');
      await pager.waitFor();
      const sections = JSON.parse(await pager.getAttribute('data-sections'));
      const current = sections.find(section => section.anchor === target.split('#')[1]);
      for (const [selector, key] of [['.abp-pager__p','previous'], ['.abp-pager__n','next']]) {
        const button = pager.locator(selector);
        if (current[key]) await assertEventuallyHref(button, '/devotional/' + current[key]);
        else assert.equal(await button.getAttribute('aria-disabled'), 'true');
      }
      assert.equal(await pager.locator('.abp-btn').count(), 4);
    }
  }
  await page.goto(base + middle[0]);
  const nextHref = await page.locator('.abp-pager__n').getAttribute('href');
  await witnessRoute(page,nextHref,()=>page.locator('.abp-pager__n').click());
  await assertEventuallyHref(page.locator('.abp-pager__p'), '/devotional/' + middle[0]);
  console.log('PASS canonical pager: direct entry, refresh, anchor click, category boundary, endpoints');
  for (const width of [320, 1440]) {
    await page.setViewportSize({width, height: 900});
    await page.locator('.abp-pager').scrollIntoViewIfNeeded();
    // Material may swap the content while an in-place pager link is settling.
    // Measure the four current controls together after the viewport layout.
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const metrics = await page.locator('.abp-pager[data-sections] .abp-btn').evaluateAll(nodes => nodes.map(node => ({
      label: node.textContent.trim(), className: node.className, height: node.getBoundingClientRect().height,
      minimum: getComputedStyle(node).minHeight, connected: node.isConnected,
    })));
    assert.equal(metrics.length, 4, `Four section-pager controls expected at ${width}px: ${JSON.stringify(metrics)}`);
    for (const control of metrics) {
      assert.ok(control.connected && control.height >= 44,
        `Section pager requires a 44px target at ${width}px (${page.url()}): ${JSON.stringify(control)}`);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (shots) await page.screenshot({path:path.join(shots, `section-pager-${width}.png`)});
  }
  // Exercise the real delegated Top link after replacing a Material route.
  await page.goto(base + boundary[0]);
  await page.evaluate(()=>{window.__dhcPagerDocumentWitness="same-document"});
  const beforeBoundary=page.url();
  const prior=await page.locator('.abp-pager__p').getAttribute('href');
  assert.notEqual(new URL(prior,page.url()).pathname,new URL(beforeBoundary).pathname);
  const servedSitemap = await page.request.get(base+'sitemap.xml');
  assert.equal(servedSitemap.status(),200,'Real loopback sitemap is available');
  const sitemapEntries = await page.evaluate(xml => {
    const parsed = new DOMParser().parseFromString(xml,'application/xml');
    if (parsed.querySelector('parsererror')) throw new Error('Invalid loopback sitemap XML');
    return Array.from(parsed.getElementsByTagNameNS('*','loc'),entry=>entry.textContent.trim());
  },await servedSitemap.text());
  for (const address of [beforeBoundary,new URL(prior,beforeBoundary).href]) {
    const route = new URL(address);
    route.hash = '';
    assert.ok(sitemapEntries.includes(route.href),`Pager instant-navigation route missing from actual served sitemap: ${route.href}`);
  }
  await witnessRoute(page,prior,()=>page.locator('.abp-pager__p').click(),{requireRetained:true});
  assert.equal(await page.evaluate(()=>window.__dhcPagerDocumentWitness),"same-document","Pager uses the retained document after instant navigation");
  for (const [width,reduced,still,method,behavior] of [[320,'reduce',false,'keyboard','auto'],[1440,'no-preference',true,'click','auto'],[1440,'no-preference',false,'click','smooth']]) {
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({reducedMotion:reduced});
    await page.evaluate(still=>{
      document.documentElement.classList.toggle("abp-still",still);
      window.__dhcPagerScroll=[];
      window.__dhcPagerPushes=0;
      window.__dhcPagerOriginalPush ||= history.pushState.bind(history);
      history.pushState=(...args)=>{
        window.__dhcPagerPushes++;
        return window.__dhcPagerOriginalPush(...args);
      };
      window.__dhcPagerOriginalScroll ||= window.scrollTo.bind(window);
      window.scrollTo=(...args)=>{
        if (args[0]?.top===0) window.__dhcPagerScroll.push(args[0].behavior);
        return window.__dhcPagerOriginalScroll(...args);
      };
    },still);
    const top=page.locator('.abp-pager__top');
    // Material 9.7.7 resolves fetched relative hrefs before injecting the
    // retained document. '#' and its exact absolute same-document empty
    // fragment are the only valid forms; the authored/no-JS href stays '#'.
    const rawTopHref=await top.getAttribute('href'),sameDocumentTop=new URL('#',page.url()).href;
    assert(rawTopHref==='#'||rawTopHref===sameDocumentTop,
      'Top permits only the literal native fragment or the exact Material-resolved same-document fragment');
    assert.equal(await top.evaluate(a=>a.href),sameDocumentTop,'Top resolves to the current route and query, with an empty fragment');
    assert.equal(await top.getAttribute('onclick'),null);
    await top.scrollIntoViewIfNeeded();
    const routeBefore=new URL(page.url());
    if(method==='keyboard'){await top.focus();await page.keyboard.press('Enter');}
    else await top.click();
    await page.waitForFunction(()=>scrollY<=1);
    assert.equal(await page.locator('.md-content h1').evaluate(h=>document.activeElement===h),true,"Top returns focus to the content heading");
    assert.ok(await page.evaluate(expected=>window.__dhcPagerScroll.includes(expected),behavior),"Top respects the actual motion setting");
    assert.equal(new URL(page.url()).pathname,routeBefore.pathname);
    assert.equal(new URL(page.url()).search,routeBefore.search);
    assert.equal(await page.evaluate(()=>window.__dhcPagerDocumentWitness),"same-document","Top does not reload the retained document");
    assert.equal(await page.evaluate(()=>window.__dhcPagerPushes),0,"Top does not trigger Material history navigation");
  }
  await page.evaluate(()=>{
    window.scrollTo=window.__dhcPagerOriginalScroll;history.pushState=window.__dhcPagerOriginalPush;
    delete window.__dhcPagerOriginalScroll;delete window.__dhcPagerScroll;delete window.__dhcPagerOriginalPush;delete window.__dhcPagerPushes;
  });
  const nativeTop=await browser.newPage({viewport:{width:320,height:900},javaScriptEnabled:false,serviceWorkers:'block'});
  await nativeTop.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await nativeTop.goto(base + middle[0]);
  const nativeLink=nativeTop.locator('.abp-pager__top');
  assert.equal(await nativeLink.getAttribute('href'),'#');
  assert.equal(await nativeLink.getAttribute('onclick'),null);
  await nativeLink.scrollIntoViewIfNeeded();
  await nativeLink.click();
  await nativeTop.waitForFunction(()=>scrollY<=1);
  await nativeTop.close();
  console.log('PASS delegated Back-to-top: retained route, keyboard, motion, focus and native no-JavaScript link');
}

async function assertEventuallyHref(control, expected) {
  await control.page().waitForFunction(({selector, expected}) => document.querySelector(selector)?.getAttribute('href') === expected,
    {selector: '.abp-pager ' + (await control.getAttribute('class')).split(' ').find(x => x.startsWith('abp-pager__')).replace(/^/, '.'), expected});
  assert.equal(await control.getAttribute('href'), expected);
}

async function checkCatalogueControls() {
  const category = 'categories/01-deities-sub-deities-and-divine-forms/';
  for (const [width, javaScriptEnabled, dark] of [[320, false, false], [390, true, true], [1440, false, false]]) {
    const context = await browser.newContext({
      viewport: {width, height: 900}, javaScriptEnabled, serviceWorkers: 'block', reducedMotion: 'reduce'
    });
    try {
      const page = await context.newPage();
      await page.goto(base + category);
      async function revealGaneshaForms() {
        // hooks/generate.py::page_category uses round1_preview_enabled().
        // Standard production base-grade does not enable Round 1, so forms
        // are intentionally direct visible links; the full Living profile
        // enables the deity browser and requires native closed disclosures.
        if (process.env.HDC_NAV_LIVING_PAGER_ONLY !== "1") {
          assert.equal(await page.locator('[data-deity-grid="category"]').count(), 0, 'standard base-grade direct catalogue profile');
          assert.equal(await page.locator('details.dhc-deity-disclosure').count(), 0);
          const forms = page.getByRole('navigation', {name: /^Forms of Ganesha$/i});
          assert.equal(await forms.count(), 1);
          const links = forms.getByRole('link');
          assert.ok(await links.count() > 10, 'actual Ganesha catalogue forms');
          return links;
        }
        const grid = page.locator('[data-deity-grid="category"]');
        const retainedForms = page.getByRole('navigation', {name: /^Forms of Ganesha$/i, includeHidden: true});
        await retainedForms.waitFor({state: 'attached'});
        assert.equal(await retainedForms.count(), 1, 'one exact Ganesha forms navigation in real catalogue DOM');
        const card = grid.locator(':scope > [data-gallery-name]').filter({has: retainedForms});
        assert.equal(await card.count(), 1, 'one exact Ganesha disclosure card');
        const disclosure = card.locator('details.dhc-deity-disclosure'), summary = disclosure.locator('summary.dhc-deity-summary');
        assert.equal(await disclosure.count(), 1);
        assert.equal(await disclosure.evaluate(el => el.open), false, 'initial native disclosure remains closed');
        assert.ok(!await retainedForms.isVisible(), 'Ganesha form links are not exposed before disclosure');
        if (javaScriptEnabled) {
          const filter = page.locator('.dhc-deity-filter-disclosure');
          if (!await filter.evaluate(el => el.open)) await filter.locator('summary').press('Enter');
          const search = filter.locator('[data-gallery-search]');
          await search.waitFor({state: 'visible'});
          await search.fill('Ganesha');
        }
        await card.waitFor({state: 'visible'});
        await summary.press('Enter');
        assert.equal(await disclosure.evaluate(el => el.open), true, 'native keyboard opens actual Ganesha card');
        const forms = card.getByRole('navigation', {name: /^Forms of Ganesha$/i});
        await forms.waitFor({state: 'visible'});
        assert.equal(await forms.count(), 1);
        const links = forms.getByRole('link');
        assert.ok(await links.count() > 10, 'actual Ganesha catalogue forms');
        // Independently exercise native activation via pointer, including no-JS.
        await summary.click();
        assert.equal(await disclosure.evaluate(el => el.open), false);
        assert.ok(!await forms.isVisible());
        await summary.click();
        assert.equal(await disclosure.evaluate(el => el.open), true);
        await forms.waitFor({state: 'visible'});
        assert.ok(await links.count() > 10, 'all exact Ganesha links survive native pointer reopen');
        return links;
      }
      const links = await revealGaneshaForms();
      const originalHrefs = await links.evaluateAll(es => es.map(el => el.href));
      const sample = links.first();
      if (dark) await page.locator('body').evaluate(el => el.setAttribute('data-md-color-scheme', 'abp-dark'));
      for (const control of (await links.all()).slice(0, 12)) {
        const box = await control.boundingBox();
        const minimum = width <= 600 ? 44 : 36;
        assert.ok(box && box.height >= minimum - 0.01 && box.width >= minimum - 0.01,
          `${width}px ${await control.textContent()}: ${box?.width}×${box?.height}px`);
        assert.equal(await control.evaluate(el => getComputedStyle(el).borderTopColor),
          dark ? 'rgb(117, 154, 202)' : 'rgb(85, 114, 145)');
      }
      const href = await sample.evaluate(el => el.href);
      await sample.locator('span[data-transliterate-ui]').evaluate(el => {
        // Mixed-script stress test on the real native link; restore before navigation.
        el.textContent = 'श्रीगणेशमङ्गलस्तोत्रमहागणपतिगणनाथस्तवनसंग्रह';
      });
      const metric = await sample.evaluate(el => {
        const box = el.getBoundingClientRect();
        const label = el.querySelector('span[data-transliterate-ui]');
        return [box.left, box.right, label.scrollWidth, label.clientWidth,
          document.documentElement.scrollWidth, document.documentElement.clientWidth];
      });
      assert.ok(metric[0] >= 0 && metric[1] <= width + 1 && metric[2] <= metric[3] + 1 &&
        metric[4] <= metric[5] + 1, `Indic label fits without clipping at ${width}: ${metric}`);
      await page.reload();
      const reloadedLinks = await revealGaneshaForms();
      assert.deepEqual(await reloadedLinks.evaluateAll(es => es.map(el => el.href)), originalHrefs, 'native reveal after reload preserves every original Ganesha form href and count');
      assert.equal(await reloadedLinks.first().evaluate(el => el.href), href, 'same original Ganesha form href after reload');
      await witnessRoute(page,href,()=>reloadedLinks.first().press('Enter'));
      const fragment = decodeURIComponent(new URL(href).hash.slice(1));
      assert.ok(await page.evaluate(id => !!document.getElementById(id), fragment),
        'keyboard reaches the original exact form anchor');
      console.log(`PASS catalogue controls ${width}px: readable target, palette, Indic wrapping and keyboard handoff (${javaScriptEnabled ? 'JS' : 'no JS'})`);
    } finally { await context.close(); }
  }
}

async function checkCatalogueWorkControls() {
  const category = "categories/01-deities-sub-deities-and-divine-forms/";
  for (const [width, touch, dark, javaScriptEnabled] of [
    [320, true, false, false], [390, true, true, true],
    [768, true, false, true], [1440, false, false, true]
  ]) {
    const context = await browser.newContext({
      viewport: {width, height: 900}, hasTouch: touch, isMobile: touch,
      javaScriptEnabled, serviceWorkers: "block", reducedMotion: "reduce"
    });
    try {
      await context.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(base + category + "ganesha/");
      if (dark) await page.locator("body").evaluate(el => el.setAttribute("data-md-color-scheme", "abp-dark"));
      const rows = page.locator("tbody tr[data-work-id]");
      assert.ok(await rows.count() > 15);
      if (javaScriptEnabled) await rows.first().locator("th.w > .abp-feedback-report").waitFor();
      const metrics = await rows.evaluateAll(nodes => nodes.slice(0, 15).map(row => {
        const link = row.querySelector("th.w > a");
        const save = row.querySelector("th.w > .abp-favourite");
        const source = row.querySelector("th.w > details > summary");
        const reporter = row.querySelector("th.w > .abp-feedback-report");
        const box = el => {const r = el.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height};};
        return {link:box(link),save:box(save),source:box(source),reporter:reporter?box(reporter):null,id:row.dataset.workId,href:link.href};
      }));
      const overlaps = (a,b) => Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x) > .1
        && Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y) > .1;
      for (const row of metrics) {
        const minimum = touch ? 44 : 24;
        const controls = [row.link,row.save,row.source,...(row.reporter?[row.reporter]:[])];
        for (const box of controls) {
          assert.ok(box.width >= minimum-.01 && box.height >= minimum-.01,
            `Work control target too small at ${width}px: ${JSON.stringify(row)}`);
          assert.ok(box.x >= 0 && box.x+box.width <= width+1);
        }
        for (let i=0;i<controls.length;i++) for (let j=i+1;j<controls.length;j++) {
          assert.ok(!overlaps(controls[i],controls[j]),
            `Work controls overlap at ${width}px: ${JSON.stringify(row)}`);
        }
        assert.match(row.href,/^https:\/\/www\.youtube\.com\/results\?/);
      }
      // Stress long unbroken Indic + Latin title on the actual row without
      // changing the catalogue source or its protected link.
      const first = rows.first(), title = first.locator(".abp-work-title");
      if (touch && javaScriptEnabled) {
        // Reproduce late insertion by temporarily detaching/reinserting the
        // actual reporter. Its neighbour must not jump beneath a tap.
        const geometry = await first.evaluate(row => {
          const link=row.querySelector("th.w > a"), save=row.querySelector("th.w > .abp-favourite");
          const reporter=row.querySelector("th.w > .abp-feedback-report"), source=row.querySelector("th.w > details > summary");
          const read=()=>[link,save,source].map(el=>{
            const r=el.getBoundingClientRect(), parent=row.getBoundingClientRect();
            return [r.x-parent.x,r.y-parent.y,r.width,r.height];
          });
          reporter.remove();
          const without=read();
          link.after(reporter);
          const withReport=read();
          return {without,withReport};
        });
        assert.deepEqual(geometry.withReport,geometry.without,
          `Late report control moved an existing target at ${width}px`);
      }
      const original = await title.textContent();
      const href = await first.locator("th.w > a").getAttribute("href");
      await title.evaluate(el => {el.textContent = "श्रीगणेशमङ्गलस्तोत्रमहागणपतिगणनाथस्तवनसंग्रहLongUnbrokenDevotionalWorkTitle";});
      await first.scrollIntoViewIfNeeded();
      const fit = await title.evaluate(el => ({
        text:el.scrollWidth <= el.clientWidth+1, doc:document.documentElement.scrollWidth<=innerWidth+1
      }));
      assert.ok(fit.text && fit.doc, `Long mixed-script title clips at ${width}px`);
      assert.equal(await first.locator("th.w > a").getAttribute("href"),href);
      await title.evaluate((el,s)=>{el.textContent=s;},original);
      const evidence = first.locator("th.w > details");
      await evidence.locator("summary").press("Enter");
      assert.ok(await evidence.evaluate(el=>el.open));
      assert.match(await evidence.innerText(),/YouTube search results, not a verified recording/);
      if (javaScriptEnabled && touch) {
        const favourite = first.locator("th.w > .abp-favourite");
        await favourite.tap();
        await first.locator("th.w > .abp-favourite[aria-pressed=true]").waitFor();
        await favourite.tap();
        await first.locator("th.w > .abp-favourite[aria-pressed=false]").waitFor();
      }
      console.log(`PASS isolated work, save and source controls at ${width}px (touch ${touch}, JS ${javaScriptEnabled})`);
    } finally { await context.close(); }
  }
}
