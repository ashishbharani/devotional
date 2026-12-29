import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve, extname, sep} from 'node:path';
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';

execFileSync(process.execPath,['scripts/test_route_features_node.cjs'],{stdio:'inherit'});
execFileSync(process.execPath,['scripts/test_gita_picker_readiness_node.cjs'],{stdio:'inherit'});

const root = resolve('site');
const types = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.xml':'text/xml','.wasm':'application/wasm'};
let rejectOrigin = false;
const server = createServer(async (req, res) => {
  if (rejectOrigin) { req.socket.destroy(); return; }
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://local.test').pathname);
    if (!path.startsWith('/devotional/')) throw new Error('Wrong prefix');
    let file = resolve(root, path.slice('/devotional/'.length));
    if (file !== root && !file.startsWith(root + sep)) throw new Error('Outside site');
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    let payload = await readFile(file);
    if (file === resolve(root, 'sitemap.xml')) {
      payload = payload.toString().replaceAll('https://ashishbharani.github.io/devotional/', base);
    }
    res.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store'});
    res.end(payload);
  } catch {
    res.writeHead(404); res.end();
  }
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const base = 'http://127.0.0.1:' + server.address().port + '/devotional/';
const index = '/devotional/search/search_index.json';
const large = new Set([index,'/devotional/assets/works-index.json','/devotional/assets/universal-search.json','/devotional/assets/universal-search-lite.json']);
const browser = await chromium.launch(process.env.HDC_CHROMIUM_EXECUTABLE ? {executablePath:process.env.HDC_CHROMIUM_EXECUTABLE,args:['--no-sandbox']} : {});
async function context(options = {}, blockCatalogue = false) {
  const c = await browser.newContext({viewport:{width:390,height:844},...options});
  await c.route('**/*', r => {
    const url = new URL(r.request().url());
    if (url.origin !== new URL(base).origin || (blockCatalogue && large.has(url.pathname) && url.pathname !== index)) return r.abort();
    return r.continue();
  });
  return c;
}
async function query(page) {
  await page.locator('label[for="__search"]:visible').first().click();
  await page.locator('[data-md-component="search-query"]').pressSequentially('panchang',{delay:50});
  await page.getByRole('link',{name:'Search the catalogue for “panchang”',exact:true}).waitFor();
  const results = page.locator('[data-md-component="search-result"]');
  const result = results.locator('a[href*="h=panchang"]').first();
  await result.waitFor({timeout:20000});
  return result;
}
try {
  // A first native fragment previously caused a second Material document
  // injection, stealing focus before the next trusted keyboard action.
  // The local server already maps sitemap canonical URLs to this exact origin.
  const seasonRoute=base+'tools/seasonal-practice/';
  const seasonalState=async p=>p.evaluate(()=>({same:window.__seasonArticle===document.querySelector('main article'),origin:performance.timeOrigin,hash:location.hash,active:document.activeElement?.id||null,length:history.length,pop:window.__seasonPop,documents:window.__seasonDocs}));
  const markSeason=async p=>p.evaluate(()=>{window.__seasonArticle=document.querySelector('main article');window.__seasonPop=0;window.__seasonDocs=0;if(!window.__seasonMarkInstalled){window.__seasonMarkInstalled=true;window.addEventListener('popstate',()=>window.__seasonPop++);window.document$?.subscribe(()=>window.__seasonDocs++);}});
  const seasonLink=(p,id)=>p.getByRole('navigation',{name:'Jump to a season'}).getByRole('link',{name:new RegExp('^'+id+' ·','i')});
  async function jumpSeason(p,id,pointer=false,replacesForward=false){
    const link=seasonLink(p,id);
    assert.equal(new URL(await link.getAttribute('href'),p.url()).hash,'#'+id);
    const start=await seasonalState(p);
    if(pointer)await link.click();else{await link.focus();assert(await link.evaluate(e=>e===document.activeElement));await p.keyboard.press('Enter');}
    await p.waitForURL(u=>u.hash==='#'+id,{waitUntil:'commit',timeout:4000});
    await p.waitForFunction(id=>document.activeElement===document.querySelector('main article h2#'+CSS.escape(id))&&document.activeElement.isConnected,id,{timeout:4000});
    const end=await seasonalState(p);assert(end.same);assert.equal(end.origin,start.origin);
    assert.equal(end.hash,'#'+id);assert.equal(end.active,id);assert.equal(end.length,start.length+(replacesForward?0:1));assert.equal(end.pop,start.pop+1);assert.equal(end.documents,start.documents);
    assert(await p.locator('h2#'+id).evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.top<innerHeight;}));
  }
  for(const held of [true,false]){
    const c=await context({viewport:{width:1440,height:850},serviceWorkers:'block'}),p=await c.newPage();
    let release,started,pending,timer;const gate=new Promise(r=>release=r),first=new Promise(r=>started=r);
    const sitemap=base+'sitemap.xml';
    const handler=route=>{pending=(async()=>{started();await gate;await route.continue();})();return pending;};
    try{
      if(held)await p.route(sitemap,handler,{times:1});
      const ready=p.waitForResponse(r=>r.url()===sitemap);
      await p.goto(seasonRoute,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>!!window.document$);
      if(held){try{await Promise.race([first,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('held sitemap request absent')),10000);})]);}finally{clearTimeout(timer);}}
      else{assert((await ready).ok());await p.waitForFunction(url=>performance.getEntriesByType('resource').some(e=>e.name===url&&e.responseEnd>0),sitemap);}
      await markSeason(p);await jumpSeason(p,'shishira');
      if(held){const link=seasonLink(p,'vasanta');await link.focus();assert(await link.evaluate(e=>e===document.activeElement));const before=await seasonalState(p);release();if(pending)await pending;assert((await ready).ok());await p.waitForFunction(url=>performance.getEntriesByType('resource').some(e=>e.name===url&&e.responseEnd>0),sitemap);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const after=await seasonalState(p);assert(after.same);assert.equal(after.pop,before.pop);assert.equal(after.documents,before.documents);assert(await link.evaluate(e=>e===document.activeElement));}
      await jumpSeason(p,'vasanta');await jumpSeason(p,'grishma',true);
      const origin=await p.evaluate(()=>performance.timeOrigin);await p.goBack();await p.waitForURL(u=>u.hash==='#vasanta');await p.goForward();await p.waitForURL(u=>u.hash==='#grishma');assert((await seasonalState(p)).same);assert.equal(await p.evaluate(()=>performance.timeOrigin),origin);
      // Real normalized-sitemap instant cross-page injection, neither a full
      // reload nor same-page hash event. Then another native jump on the
      // injected seasonal document proves the mixed history path.
      await p.getByRole('link',{name:/published puja time references/}).press('Enter');await p.waitForURL(base+'panchang/');await p.getByRole('link',{name:'Read festival stories and regional traditions'}).waitFor();assert.equal(await p.evaluate(()=>performance.timeOrigin),origin);assert(!(await seasonalState(p)).same);
      await p.getByRole('link',{name:'Read festival stories and regional traditions'}).press('Enter');await p.waitForURL(seasonRoute+'#festival-journeys');await p.locator('h2#festival-journeys').waitFor({state:'visible'});assert.equal(await p.evaluate(()=>performance.timeOrigin),origin);
      await markSeason(p);await jumpSeason(p,'hemanta');await jumpSeason(p,'sharada');await jumpSeason(p,'grishma',true);
      await p.goBack();await p.waitForURL(u=>u.hash==='#sharada');assert((await seasonalState(p)).same);assert.equal(await p.evaluate(()=>window.navigation.canGoForward),true);
      // A new native fragment after Back clears the single forward entry and
      // adds the replacement, so total history length remains unchanged.
      await jumpSeason(p,'varsha',false,true);assert.equal(await p.evaluate(()=>window.navigation.canGoForward),false);
      assert.equal(await p.evaluate(()=>performance.timeOrigin),origin);
      console.log('PASS seeded Material native fragments, exact focus/history and true instant cross-page',held?'cold held sitemap':'ready sitemap');
    }finally{release();if(pending)await pending;await c.close();}
  }
  const guest = await context({serviceWorkers:'block'});
  const page = await guest.newPage();
  const requests = [];
  page.on('request', r=>requests.push(new URL(r.url()).pathname));
  await page.goto(base+'find/', {waitUntil:'load'});
  assert.match(await page.locator('script[src*="bundle.hdc-lazy-"]').getAttribute('src'), /bundle[.]hdc-lazy-[0-9a-f]{16}[.]min[.]js$/);
  await page.waitForTimeout(1400);
  assert.equal(requests.filter(p=>large.has(p)).length, 0, 'idle cold page requested a search index');
  const findPreloads = ["universal-search.js","section-pager.js","navigation.js","dhc-room-resume.js","abp-transliterate.js","abp-i18n.js","reader-translations.js","abp-firebase-config.js","hdc-personal-routine.js","hdc-practice-time.js","hdc-weekly-devotion.js","hdc-private-notes.js","hdc-saved-shelf.js","hdc-reader-backup.js","hdc-reading-plans.js","hdc-offline-shelf.js","hdc-artwork-detail.js"];
  const preloadPaths = findPreloads.map(name => '/devotional/javascripts/' + name);
  const authored = page.locator('link[rel="preload"][as="script"][href*="/javascripts/"]');
  const found = await authored.evaluateAll((links,expected)=>links.map(link=>({
    path:new URL(link.href).pathname,media:link.media
  })).filter(link=>expected.includes(link.path)),preloadPaths);
  assert.deepEqual(found.map(link=>link.path),preloadPaths,'Find-only classic preload group and order');
  assert(found.every(link=>link.media==='(scripting: enabled)'),'no-JS browsers should not preload scripts');
  for(const path of preloadPaths)assert.equal(requests.filter(p=>p===path).length,1,'one cold request for '+path);
  for(const path of ['index.html','library/index.html','reader/index.html','panchang/index.html','tools/index.html']){
    const html=await readFile(resolve(root,path),'utf8');
    const authoredPreloads=[...html.matchAll(/<link rel="preload" as="script" href="([^"]+)" media="\(scripting: enabled\)">/g)].map(m=>m[1]);
    for(const name of findPreloads)assert(!authoredPreloads.some(href=>href.endsWith('/'+name)),'Find-only preload leaked to '+path);
  }

  const sheets = requests.filter(p=>/\/stylesheets\/hdc-preview-[0-9a-f]{16}\.css$/.test(p));
  assert.equal(sheets.length,1,'cold Material startup must not fetch the same bundled stylesheet twice');
  const sharedSheet = page.locator('link[rel="stylesheet"][href*="hdc-preview-"]');
  const originalHref=await sharedSheet.getAttribute('href');
  assert.ok(originalHref.startsWith('/devotional/stylesheets/'),'root-relative address is stable across nested navigation');
  // Exercise the existing direct contextual Library link (not a primary
  // animated room gateway), actual Material instant navigation and Back.
  // The shared stylesheet must stay mounted and requested once.
  await page.evaluate(()=>{ window.__hdcSharedSheetWitness = 'same document'; });
  const forms=page.locator('.hdc-find-forms');
  await forms.locator(':scope > summary').click();
  const scripture=forms.locator('details[name="find-devotional-form"] > summary').filter({hasText:/^Scripture$/});
  assert.equal(await scripture.count(),1,'one contextual Scripture disclosure');
  await scripture.click();
  const libraryNav=forms.getByRole('link',{name:'Open Scriptures and Books Library',exact:true});
  assert.ok(await libraryNav.isVisible(),'visible direct contextual Library navigation');
  assert.equal(await libraryNav.evaluate(a=>a.href),base+'library/','contextual link retains exact full application destination');
  await libraryNav.click();
  await page.waitForURL(base+'library/');
  await page.locator('#hdc-library-query').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.__hdcSharedSheetWitness),'same document');
  assert.equal(await sharedSheet.getAttribute('href'),originalHref);
  await page.goBack();await page.waitForURL(base+'find/');
  await page.locator('#abp-q').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>window.__hdcSharedSheetWitness),'same document');
  assert.equal(requests.filter(p=>/\/stylesheets\/hdc-preview-[0-9a-f]{16}\.css$/.test(p)).length,1,'instant Library/Back does not reload the shared stylesheet');
  for(const path of preloadPaths)assert.equal(requests.filter(p=>p===path).length,1,'instant Library/Back does not reload '+path);


  const first = await query(page);
  assert.equal(requests.filter(p=>p===index).length,1);
  const highlightURL = new URL(await first.getAttribute('href'),page.url());
  await page.goto(highlightURL.href);
  await page.locator('[data-md-component="content"] mark').first().waitFor({timeout:15000});
  await guest.close();
  console.log('PASS: cold request boundary, deliberate first query and direct highlighted result');
  // The owner-selected primary room navigation is a different, real
  // document journey. Test it in a fresh guest so it cannot mask or alter
  // the same-document stylesheet and preload request assertions above.
  const gatewayGuest=await context({serviceWorkers:'block'});
  try{
    const gatewayPage=await gatewayGuest.newPage();
    await gatewayPage.goto(base+'find/',{waitUntil:'load'});
    const primaryLibrary=gatewayPage.locator('.hdc-bottom-navigation a[data-living-room="library"]');
    await gatewayPage.waitForFunction(()=>document.querySelector('.hdc-bottom-navigation a[data-living-room="library"]')?.hash==='#library');
    assert.ok(await primaryLibrary.isVisible(),'visible primary mobile Library gateway');
    assert.equal(await primaryLibrary.evaluate(a=>a.href),base+'#library');
    assert.equal(await primaryLibrary.getAttribute('target'),'_self');
    await gatewayPage.evaluate(()=>{ window.__hdcGatewayDocumentWitness='inner document'; });
    await primaryLibrary.click();
    await gatewayPage.waitForURL(base+'#library');
    await gatewayPage.waitForFunction(()=>document.documentElement.dataset.roomActive==='library');
    assert.equal(await gatewayPage.evaluate(()=>window.__hdcGatewayDocumentWitness),undefined,'animated gateway is a distinct full Home document');
    assert.ok(await gatewayPage.locator('#library').isVisible());
    const fullLibrary=gatewayPage.locator('#library .gal-copy .action.primary');
    assert.equal(await fullLibrary.evaluate(a=>a.href),base+'library/');
    await fullLibrary.click();
    await gatewayPage.waitForURL(base+'library/');
    await gatewayPage.locator('#hdc-library-query').waitFor({state:'visible'});
    await gatewayPage.goBack();await gatewayPage.waitForURL(base+'#library');
    await gatewayPage.waitForFunction(()=>document.documentElement.dataset.roomActive==='library');
    await gatewayPage.goBack();await gatewayPage.waitForURL(base+'find/');
    await gatewayPage.locator('#abp-q').waitFor({state:'visible'});
  }finally{await gatewayGuest.close();}
  console.log('PASS: real primary mobile animated Library gateway, canonical full CTA and Back history');

  // Exercise the actual Material overlay and native toggle, not a mocked Escape.
  for (const width of [320,390,1440]) {
    const focusContext = await context({serviceWorkers:'block',viewport:{width,height:900},hasTouch:width<500},true);
    try {
      const focusPage = await focusContext.newPage();
      await focusPage.goto(base+'find/',{waitUntil:'load'});
      const opener = focusPage.locator('label.md-header__button[for="__search"]');
      const queryBox = focusPage.locator('.md-search__input');
      const scrollArea = focusPage.locator('.md-search__scrollwrap');
      assert.equal(await scrollArea.getAttribute('tabindex'),'-1','Closed search must not expose an invisible scroll tab stop');
      for(let step=0;step<12;step++){
        await focusPage.keyboard.press('Tab');
        assert.equal(await focusPage.evaluate(()=>!document.getElementById('__search').checked && document.activeElement.matches('.md-search__scrollwrap')),false,'No keyboard focus on the closed search scroll area');
      }
      const mobile = await opener.isVisible();
      const previous = mobile ? opener : focusPage.locator('.md-header__inner a.md-logo').first();
      for (const gesture of (mobile ? ['Enter','tap','Space'] : ['click','click'])) {
        if (gesture === 'tap') await opener.tap();
        else if (mobile) await opener.press(gesture);
        else { await previous.focus(); await queryBox.click(); }
        await queryBox.fill('gita');
        await focusPage.waitForFunction(() => document.getElementById('__search').checked);
        assert.equal(await scrollArea.getAttribute('tabindex'),'0','Open search retains its native scroll focus');
        await focusPage.locator('.md-search-result__list a[href]').first().waitFor({timeout:20000});
        await focusPage.keyboard.press('ArrowDown');
        assert.equal(await focusPage.locator(':focus').evaluate(el=>el.matches('.md-search-result__link, .md-search-result__more summary')),true,'Native search arrow-key result access');
        assert.equal(await focusPage.locator('#__search').isChecked(),true,'Arrow-key result navigation must keep search open');
        await focusPage.keyboard.press('Escape');
        await focusPage.waitForFunction(() => !document.getElementById('__search').checked);
        assert.equal(await scrollArea.getAttribute('tabindex'),'-1','Closed search removes invisible scroll focus again');
        await focusPage.locator(':focus').and(previous).waitFor({state:'attached',timeout:4000});
        assert.equal(await queryBox.inputValue(),'gita');
      }
    } finally { await focusContext.close(); }
  }
  console.log('PASS: Escape preserves query and restores exact keyboard focus at phone and desktop widths');

  const installed = await context({},true);
  const offline = await installed.newPage();
  await offline.goto(base+'reader/');
  await offline.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, {timeout:60000});
  assert.equal(await offline.evaluate(async p => !!(await caches.match(new URL(p,location.origin))),index),true);
  await installed.setOffline(true);
  assert.equal(await offline.evaluate(() => navigator.onLine), false, 'emulation put the original document offline');
  // Some Chromium releases reset navigator.onLine in the new renderer on
  // reload even though Playwright's context still reports offline. Close the
  // origin transport as well, so neither the document nor the first query
  // can be satisfied by the server or the HTTP cache.
  rejectOrigin = true;
  try {
    await assert.rejects(installed.request.get(base+'?qa-origin-probe=offline', {timeout:3000,maxRetries:0}), /socket hang up|ECONNRESET/);
    const reload = await offline.reload();
    assert.ok(reload?.ok() && reload.fromServiceWorker(), 'offline reload must come from the service worker');
    assert.equal(await offline.evaluate(() => !!navigator.serviceWorker.controller), true);
    await query(offline);
  } finally {
    rejectOrigin = false;
  }
  await installed.close();
  console.log('PASS: first header search in an offline page controlled by the installed worker');

  const instant = await context({serviceWorkers:'block',viewport:{width:768,height:900}},true);
  const chapter = await instant.newPage();
  await chapter.goto(base+'reader/bhagavad-gita/chapter-1/');
  await chapter.waitForFunction(() => !!window.document$ && performance.getEntriesByType('resource')
    .some(entry => entry.name.endsWith('/sitemap.xml') && entry.responseEnd > 0));
  const before = await chapter.evaluate(() => performance.timeOrigin);
  await chapter.getByRole('link',{name:/Next reading page/i}).first().click();
  await chapter.waitForURL('**/reader/bhagavad-gita/chapter-2/');
  await chapter.locator('#gita-2-47').waitFor({state:'attached'});
  assert.equal(await chapter.evaluate(()=>performance.timeOrigin),before);
  await query(chapter);
  await instant.close();
  console.log('PASS: first native query after Material instant Reader navigation (optional deep suggestions isolated)');

  const noJS = await context({serviceWorkers:'block',javaScriptEnabled:false});
  const fallback = await noJS.newPage();
  const noScriptRequests = [];
  fallback.on('request',r=>noScriptRequests.push(new URL(r.url()).pathname));
  await fallback.goto(base+'find/',{waitUntil:'load'});
  await fallback.getByRole('heading',{level:1}).waitFor();
  await fallback.locator('a[href*="master-index"]').first().waitFor({state:'attached'});
  assert(!noScriptRequests.some(p=>preloadPaths.includes(p)),'no-JS Find must not fetch dormant script preloads');
  await noJS.close();
  console.log('PASS: no-JavaScript Find heading and master index fallback');
  // The existing worker must retain the same ordinary script/route cache,
  // but a permitted explicit full search remains unavailable offline if its
  // catalogue has never been requested. No preload changes that boundary.
  const installedFind=await context({},true);
  const cachedFind=await installedFind.newPage();
  await cachedFind.goto(base+'find/');
  await cachedFind.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:60000});
  await cachedFind.reload({waitUntil:'networkidle'});
  const cached=await cachedFind.evaluate(async ({paths,base})=>({
    page:!!(await caches.match(base+'find/')),
    scripts:await Promise.all(paths.map(async path=>!!(await caches.match(new URL(path,location.origin))))),
    deep:await Promise.all(['works-index.json','universal-search-lite.json','universal-search.json'].map(async name=>!!(await caches.match(base+'assets/'+name))))
  }),{paths:preloadPaths,base});
  assert(cached.page && cached.scripts.every(Boolean),'ordinary Find cache retains page and preloaded scripts');
  assert(cached.deep.every(value=>!value),'cold Find does not cache a full catalogue');
  await installedFind.setOffline(true);
  rejectOrigin=true;
  try {
    const r=await cachedFind.reload({waitUntil:'domcontentloaded'});
    assert(r?.ok() && r.fromServiceWorker(),'offline Find reload uses its normal cached page');
    await cachedFind.locator('#abp-q').fill('Hanuman Chalisa');
    await cachedFind.getByRole('button',{name:'Search full catalogue',exact:true}).click();
    await cachedFind.getByRole('button',{name:'Retry search',exact:true}).waitFor();
    assert.equal(await cachedFind.locator('#abp-q').inputValue(),'Hanuman Chalisa','offline search preserves the original query');
  } finally {rejectOrigin=false;await installedFind.close();}
  console.log('PASS: Find-only preload cache and no-JS boundary; offline retry retains query');

  const featureFiles=['abp-ask-library.js','abp-directory.js','abp-gita-picker.js'];
  const featureRoutes=['ask-library/','a-z/','tools/'];
  const featureRoots=['[data-ask-library]','.abp-directory','[data-gita-picker]'];
  const act=async(p,i)=>{
    if(i===0){await p.locator('[data-ask-library][data-ready]').waitFor(); await p.getByRole('button',{name:'Hanuman Chalisa in Hindi',exact:true}).click(); await p.getByRole('link',{name:'View catalogue reference',exact:true}).waitFor();}
    else if(i===1){await p.locator('.abp-directory[data-ready]').waitFor(); await p.locator('.abp-directory [data-letter="A"]').click(); await p.locator('#abp-directory-results li').first().waitFor({timeout:30000}); assert.equal(await p.locator('.abp-directory [data-letter="A"]').getAttribute('aria-pressed'),'true');}
    else {
      const root=p.locator('[data-gita-picker][data-gita-ready]');
      await root.waitFor({state:'attached'});
      const chooser=root.locator('[data-gita-open]'), controls=root.locator('[data-gita-controls]');
      // A cached selection may be restoring asynchronously. Observe ready
      // controls or the enabled native opener, never a transient visible button.
      await p.waitForFunction(()=>{
        const picker=document.querySelector('[data-gita-picker][data-gita-ready]');
        if(!picker)return false;
        const opener=picker.querySelector('[data-gita-open]'), panel=picker.querySelector('[data-gita-controls]');
        return !panel.hidden || (!opener.hidden && !opener.disabled) ||
          picker.querySelector('[data-gita-status]').textContent.includes('Could not load verses');
      });
      assert(!((await root.locator('[data-gita-status]').textContent())||'').includes('Could not load verses'),'Gita restore must not fail silently');
      if(await controls.evaluate(panel=>panel.hidden))await chooser.click();
      await root.locator('[data-gita-chapter] option').first().waitFor({state:'attached'});
      await controls.waitFor({state:'visible'});
      await root.locator('[data-gita-chapter]').selectOption('2');
      await root.locator('[data-gita-verse]').selectOption('gita-2-47');
      assert.match(await root.locator('[data-gita-link]').getAttribute('href'),/#gita-2-47$/);
    }
  };
  const direct=await context({serviceWorkers:'block'});
  try {for(let i=0;i<3;i++){
    const p=await direct.newPage(), seen=[]; p.on('request',r=>seen.push(new URL(r.url()).pathname));
    await p.goto(base+featureRoutes[i],{waitUntil:'load'});
    assert.equal(seen.filter(u=>u.endsWith('/'+featureFiles[i])).length,1);
    for(let j=0;j<3;j++)if(i!==j)assert.equal(seen.filter(u=>u.endsWith('/'+featureFiles[j])).length,0);
    await act(p,i);await p.close();
  }}finally{await direct.close();}
  const journeys=await context({serviceWorkers:'block'}),jp=await journeys.newPage(),seen=[],jerrors=[];
  jp.on('request',r=>seen.push(new URL(r.url()).pathname));jp.on('pageerror',e=>jerrors.push(e.message));
  let navOrigin;
  const navigate=async(p,path,marker)=>{await p.evaluate(url=>{const a=document.createElement('a');a.id='route-feature-qa';a.href=url;a.textContent='Route qualification';document.querySelector('.md-content__inner').append(a);},base+path);await p.locator('#route-feature-qa').click();await p.waitForURL(base+path);await p.locator(marker).waitFor({state:'attached'});assert.equal(await p.evaluate(()=>performance.timeOrigin),navOrigin,'expected Material instant navigation to '+path);};
  try{
    await jp.goto(base+'find/',{waitUntil:'load'});await jp.waitForFunction(()=>!!window.document$&&performance.getEntriesByType('resource').some(e=>e.name.endsWith('/sitemap.xml')&&e.responseEnd>0));
    assert(!seen.some(u=>featureFiles.some(n=>u.endsWith('/'+n))),'cold unrelated route requests no feature module');
    await jp.evaluate(()=>{window.__routeFeatureLoads=[];document.addEventListener('load',e=>{if(e.target?.tagName==='SCRIPT')window.__routeFeatureLoads.push(e.target.src)},true)});
    const origin=await jp.evaluate(()=>performance.timeOrigin);navOrigin=origin;
    let release,started,pending;const gate=new Promise(r=>release=r),first=new Promise(r=>started=r);
    const routePattern='**/javascripts/abp-ask-library.js';
    const handler=route=>{pending=(async()=>{await gate;await route.continue();})();started();return pending;};
    await jp.route(routePattern,handler);
    try{await navigate(jp,featureRoutes[0],featureRoots[0]);let timer;try{await Promise.race([first,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('feature request was not intercepted')),15000);})]);}finally{clearTimeout(timer);}await navigate(jp,'find/','#abp-q');await navigate(jp,featureRoutes[0],featureRoots[0]);assert.equal(seen.filter(u=>u.endsWith('/'+featureFiles[0])).length,1);}finally{release();if(pending)await pending;await jp.unroute(routePattern,handler);}
    await jp.locator('[data-ask-library][data-ready]').waitFor();await act(jp,0);
    const pattern='**/javascripts/abp-directory.js';await jp.route(pattern,r=>r.abort());
    await navigate(jp,featureRoutes[1],featureRoots[1]);await jp.getByRole('button',{name:'Retry loading controls',exact:true}).waitFor();await jp.unroute(pattern);await jp.getByRole('button',{name:'Retry loading controls',exact:true}).click();await jp.locator('.abp-directory[data-ready]').waitFor();await act(jp,1);
    assert.equal(seen.filter(u=>u.endsWith('/'+featureFiles[1])).length,2);
    await navigate(jp,featureRoutes[2],featureRoots[2]);await jp.waitForFunction(()=>window.__routeFeatureLoads.some(s=>s.endsWith('/abp-gita-picker.js')));await act(jp,2);
    await navigate(jp,'library/','main h1');await jp.goBack();await jp.waitForURL(base+featureRoutes[2]);await jp.locator(featureRoots[2]).waitFor({state:'attached'});await act(jp,2);await jp.goForward();await jp.waitForURL(base+'library/');
    assert.equal(await jp.evaluate(()=>performance.timeOrigin),origin,'all selected route transitions remain Material in-place');
    assert.deepEqual(featureFiles.map(n=>seen.filter(u=>u.endsWith('/'+n)).length),[1,2,1]);assert.deepEqual(jerrors,[]);
  }finally{await journeys.close();}
  console.log('PASS: direct and instant feature loading, rapid navigation, retry, Back/Forward, no duplicates');
  const kept=await context(),kp=await kept.newPage();
  try{
    await kp.goto(base+'find/');await kp.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:60000});
    for(const n of [...featureFiles,'abp-route-features.js'])assert(await kp.evaluate(async url=>!!(await caches.match(url)),base+'javascripts/'+n),'cold installed shell retains '+n);
    for(let i=0;i<3;i++){await kp.goto(base+featureRoutes[i],{waitUntil:'load'});await act(kp,i);}
    for(const route of featureRoutes)assert(await kp.evaluate(async url=>!!(await caches.match(url)),base+route),'visited route cached '+route);
    await kept.setOffline(true);rejectOrigin=true;
    for(let i=0;i<3;i++){const result=await kp.goto(base+featureRoutes[i],{waitUntil:'load'});assert(result?.ok()&&result.fromServiceWorker(),'cached feature works offline');await act(kp,i);}
  }finally{rejectOrigin=false;await kept.close();}
  console.log('PASS: initial offline shell unchanged; visited Ask, A–Z and Gita controls work with origin unavailable');

} finally {
  await browser.close();
  server.close();
}

