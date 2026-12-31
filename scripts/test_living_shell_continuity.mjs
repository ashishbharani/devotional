import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'4318'},stdio:['ignore','pipe','inherit']});
await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const root='http://127.0.0.1:4318/devotional/';
const labels=['Darshan','Find','Library','Reader','Panchang','Tools'];
const freshAccount=process.env.HDC_FRESH_FIREBASE_ACCOUNT==='1';
const productionRoot='https://ashishbharani.github.io/devotional/';

async function assertPrimaryHomeDarshan(page, label){
 const rail=page.locator('nav:is(.ll-primary-rail,.ll-mobile-rooms):visible');
 const home=page.locator('.hdc-header :is(.md-logo,.hdc-brand-home):visible');
 assert.equal(await rail.count(),1,label+' one visible primary rail');
 assert.equal(await home.count(),1,label+' one visible Home brand target');
 assert.deepEqual(await rail.locator('a').evaluateAll(xs=>xs.map(x=>x.dataset.livingRoom)),['darshan','find','library','reader','panchang','tools'],label+' six consistent destinations');
 const darshan=rail.locator('a[data-living-room="darshan"]');
 for(const [target,href] of [[home,root],[darshan,root+'#darshan']]){
  assert.ok(await target.isVisible(),label+' visible '+href);
  assert.equal(new URL(await target.getAttribute('href'),page.url()).href,href);
  assert.equal(await target.getAttribute('target'),'_self');
  await target.scrollIntoViewIfNeeded();
  const box=await target.boundingBox();
  assert.ok(box&&box.width>=43.5&&box.height>=43.5,label+' 44px target '+JSON.stringify(box));
  assert.ok(await target.evaluate(e=>{const b=e.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return hit===e||e.contains(hit);}),label+' unobscured target '+href);
 }
 const menu=page.locator('.abp-menu-toggle:visible');
 if(await menu.isVisible()){
  const [h,m]=await Promise.all([home.boundingBox(),menu.boundingBox()]);
  assert.ok(h.x+h.width<=m.x+.5||m.x+m.width<=h.x+.5||h.y+h.height<=m.y+.5||m.y+m.height<=h.y+.5,label+' Home/menus do not overlap');
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' no horizontal overflow');
}
try{
 for(const width of [320,390,768,1440]){
  const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
  let externalAuth=0;
  await ctx.route('https://www.gstatic.com/firebasejs/**',r=>{externalAuth++;return r.abort();});
  await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
  const p=await ctx.newPage();
  await p.goto(root);
  const top=p.locator('.taskbar');
  assert.deepEqual(await top.locator('.tabs a').evaluateAll(xs=>xs.map(x=>x.textContent.replace(/^[^A-Za-z]+/,'').trim())),labels);
  const headerSignIn=top.getByRole('link',{name:'Sign in',exact:true});
  assert.ok(await headerSignIn.isVisible());
  assert.ok((await headerSignIn.boundingBox()).height>=44);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Home overflow');
  await top.getByRole('link',{name:'Tools',exact:true}).click();
  await p.waitForURL(root+'tools/');
  assert.ok(await p.locator('.ll-tools-grid').isVisible());
  if(width<1200){
   await p.goto(root+'library/');
   await p.locator('.hdc-bottom-navigation').getByRole('link',{name:'Tools',exact:true}).click();
   await p.waitForURL(root+'tools/');
  }
  for(const [route,active] of [['find/','Find'],['library/','Library'],['reader/','Reader'],['panchang/','Panchang'],['tools/','Tools'],['tools/puja-companion/','Tools'],['japa-counter/','Tools'],['reader/bhagavad-gita/chapter-2/','Reader']]){
   await p.goto(root+route);
   const nav=p.getByRole('navigation',{name:'Sanctuary navigation'});
   const expected=labels;
   assert.equal(await nav.count(),1,route+' exactly one visible primary navigation');
   assert.deepEqual(await nav.locator('a').allTextContents().then(xs=>xs.map(x=>x.trim())),expected,route);
   for(const word of expected){
    const destination=nav.getByRole('link',{name:word,exact:true});
    assert.ok(await destination.locator('.hdc-icon').isVisible() &&
      await destination.getByText(word,{exact:true}).isVisible(),route+' '+word+' pairs a visible icon and word');
   }
   const home=p.locator('.hdc-header :is(.md-logo,.hdc-brand-home):visible');
   assert.equal(await home.count(),1,route+' one visible Home brand target');
   assert.equal(new URL(await home.getAttribute('href'),p.url()).href,root);
   assert.equal(await home.getAttribute('target'),'_self');
   const homeBox=await home.boundingBox();assert(homeBox&&homeBox.width>=44-.5&&homeBox.height>=44-.5,route+' Home touch target');
   const homeHit=await home.evaluate(e=>{const b=e.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {ok:hit===e||e.contains(hit),hit:hit?.className,events:getComputedStyle(e).pointerEvents};});
   assert.ok(homeHit.ok,JSON.stringify({width,route,homeHit}));
   assert.equal(new URL(await nav.getByRole('link',{name:'Darshan',exact:true}).getAttribute('href'),p.url()).href,root+'#darshan');
   assert.equal(await p.locator('#abp-navigation').isVisible(),false,route+' directory closed by default');
   assert.equal(await p.locator('nav.hdc-core-journey[aria-label="Explore Divine Hindu Cosmos"]').count(),0,route+' repeated core strip');
   assert.equal(await p.locator('.md-header__inner :is(.ll-header-sign-in,.abp-account-btn):visible').count(),1,route+' single header account control');
   assert.equal((await nav.locator('[aria-current]').innerText()).trim(),active,route);
   const measured=await nav.locator('a').evaluateAll(xs=>xs.map(x=>x.getBoundingClientRect().height));
   assert.ok(measured.every(h=>h>=44),route);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow');
  }
  // Darshan has exactly the same direct target on every device. Home keeps
  // its former direct navigation, using the logo/compact brand title.
  await p.goto(root+'library/');
  await p.getByRole('navigation',{name:'Sanctuary navigation'}).getByRole('link',{name:'Darshan',exact:true}).click();
  await p.waitForURL(root+'#darshan');await p.locator('#darshan .sanctuary').waitFor({state:'visible'});
  assert.equal(await p.locator('#welcome').isVisible(),false);
  await p.goto(root+'library/');
  await p.locator('.hdc-header :is(.md-logo,.hdc-brand-home):visible').click();
  await p.waitForURL(root);await p.locator('#ghat-home-title').waitFor({state:'visible'});
  assert.equal(await p.locator('#darshan').isVisible(),false);
  // Click actual links, not only fresh page loads: Material may replace
  // content without replacing the persistent rails.
  await p.goto(root+'reader/bhagavad-gita/chapter-2/');
  const primary=p.getByRole('navigation',{name:'Sanctuary navigation'});
  await primary.getByRole('link',{name:'Find',exact:true}).click();
  await p.waitForURL(root+'find/');
  await p.waitForFunction(()=>document.querySelector('[data-living-room="find"][aria-current="page"]'));
  assert.equal((await primary.locator('[aria-current]').innerText()).trim(),'Find');
  await p.goBack();
  await p.waitForURL(root+'reader/bhagavad-gita/chapter-2/');
  await p.waitForFunction(()=>document.querySelector('[data-living-room="reader"][aria-current="location"]'));
  assert.equal((await primary.locator('[aria-current]').innerText()).trim(),'Reader');
  // The drawer and either primary rail must agree on room gateways, without
  // intercepting direct canonical links or the active canonical page state.
  for(const room of ['library','panchang']){
   await p.goto(root+room+'/');
   const canonical=p.getByRole('navigation',{name:'Sanctuary navigation'});
   await p.waitForFunction(k=>[...document.querySelectorAll('[data-living-room="'+k+'"]')].some(a=>a.getClientRects().length&&a.hash==='#'+k),room);
   assert.equal(await canonical.locator('[aria-current]').getAttribute('aria-current'),'page');
   const expected=root+'#'+room;
   assert.equal(await canonical.locator('[aria-current]').evaluate(a=>a.href),expected);
   await p.getByRole('button',{name:'Open menu',exact:true}).click();
   const drawer=p.locator('#abp-navigation');
   // Some labels are longer than the tab words; use the exact preserved URI.
   const exact=drawer.locator('a[data-hdc-gateway-canonical="'+root+room+'/"]');
   assert(await exact.count()>0,room+' directory gateway');
   const chosen=exact.first();
   if(!await chosen.isVisible()){
    const section=chosen.locator('xpath=ancestor::li[contains(@class,"abp-navigation__item")][1]/button');
    await section.click();
   }
   assert.equal(await chosen.evaluate(a=>a.href),expected);
   await chosen.click();await p.waitForURL(expected);
   await p.waitForFunction(k=>document.documentElement.dataset.roomActive===k,room);
  }
  await p.goto(root+'tools/puja-companion/');
  await p.getByRole('navigation',{name:'Tool navigation'}).getByRole('link',{name:'All tools'}).click();
  await p.waitForURL(root+'tools/');
  const toggle=p.getByRole('button',{name:'Open menu',exact:true});
  const menuLabel=toggle.locator('.abp-menu-toggle-word');
  const menuIcon=toggle.locator('.abp-menu-toggle-icon');
  assert.equal(await menuLabel.innerText(),'Open menu');
  assert.ok(await menuLabel.isVisible() && await menuIcon.isVisible(),'visible action words accompany the menu icon');
  assert.equal(await menuIcon.getAttribute('aria-hidden'),'true','assistive technology hears the words, not the icon');
  const [hit,word,icon]=await Promise.all([toggle,menuLabel,menuIcon].map(el=>el.boundingBox()));
  assert.ok(hit.height>=44 && hit.width>=44,'menu keeps a 44px touch target');
  for(const part of [word,icon]){
   assert.ok(part.x>=hit.x-.5 && part.y>=hit.y-.5 &&
     part.x+part.width<=hit.x+hit.width+.5 && part.y+part.height<=hit.y+hit.height+.5,`menu content stays in its target at ${width}px: ${JSON.stringify({hit,part})}`);
  }
  if(width<1200){
   const logo=await p.locator('.hdc-header .md-logo').boundingBox();
   assert.ok(hit.x>=width/2 && hit.x+hit.width<=width+.5,'compact menu is on the right edge');
   if(logo) assert.ok(logo.x+logo.width<=hit.x+.5 || hit.y+hit.height<=logo.y+.5,'compact menu does not overlap a visible Home logo');
   for(const control of await p.locator('.hdc-header .md-header__inner :is(a,button,label):visible').all()){
    const box=await control.boundingBox();
    if(box) assert.ok(box.x+box.width<=hit.x+.5 || box.y+box.height<=hit.y+.5 || box.y>=hit.y+hit.height-.5,'compact menu does not overlap primary header controls');
   }
  }
  await toggle.focus();
  await p.keyboard.press('Enter');
  await p.locator('#abp-navigation').getByRole('link',{name:'Darshan',exact:true}).waitFor();
  if(width<1200){const drawer=await p.locator('#abp-navigation').boundingBox();assert.ok(Math.abs(drawer.x+drawer.width-width)<=1,'compact directory opens against the right edge');}
  assert.ok(await p.locator('#abp-navigation .abp-navigation__item').first().isVisible());
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('#abp-navigation').isVisible(),false);
  assert.ok(await toggle.evaluate(el=>document.activeElement===el),'directory restores opener focus');
  await p.goto(root+'favourites/#account');
  assert.equal(externalAuth,0,'No provider activity during guest navigation');
  await p.waitForFunction(()=>window.abpFirebase && !document.querySelector('[data-account-panel-sign-in]').disabled);
  // The new immutable production configuration intentionally fails closed
  // on this loopback origin. Check the real guest fallback here and exercise
  // the same popup fixture on the authorized origin with every byte intercepted
  // from this local immutable site; never send traffic to the live provider.
  if(freshAccount){
   assert.deepEqual(await p.evaluate(()=>({configured:window.abpFirebase.configured,project:window.abpFirebase.projectId,hidden:document.querySelector('[data-account-panel-sign-in]').hidden,notice:!!document.querySelector('[data-hdc-fresh-account-notice]'),status:document.querySelector('[data-account-panel-status]').textContent})),{configured:false,project:null,hidden:true,notice:true,status:'Google sign-in is unavailable. You can still browse and save favourites on this device.'});
   const guestLink=p.locator('.md-header__inner .ll-header-sign-in:visible');
   assert.ok(await guestLink.isVisible(),'guest fallback remains available');
   assert.equal(new URL(await guestLink.getAttribute('href'),p.url()).href,root+'favourites/#account');
   const active=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    let externalProvider=0;
    await active.route('**/*',async route=>{
     const u=new URL(route.request().url());
     if(u.origin!==new URL(productionRoot).origin){
      if(u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/'))externalProvider++;
      if(u.hostname==='fonts.googleapis.com')return route.fulfill({body:'',contentType:'text/css'});
      return route.abort();
     }
     assert.ok(u.pathname.startsWith('/devotional/'),'only the immutable site is intercepted');
     if(/\.(?:mp3|ogg|wav|m4a|mp4|webm|flac|aac)(?:$|[/?#])/i.test(u.pathname))return route.abort();
     const response=await route.fetch({url:new URL(u.pathname+u.search,root).href,maxRedirects:0});
     return route.fulfill({response});
    });
    const accountPage=await active.newPage();await accountPage.goto(productionRoot+'favourites/#account');
    await accountPage.waitForFunction(()=>window.abpFirebase?.configured&&document.querySelector('[data-account-panel-sign-in]')&&!document.querySelector('[data-account-panel-sign-in]').disabled);
    assert.equal(await accountPage.evaluate(()=>window.abpFirebase.projectId),'divine-hindu-cosmos');
    assert.ok(await accountPage.locator('[data-hdc-fresh-account-notice]').isVisible());
    await accountPage.evaluate(()=>{window.signInInvocations=0;window.abpFirebase.signIn=async()=>{window.signInInvocations++;throw Object.assign(new Error('synthetic blocked popup'),{code:'auth/popup-blocked'});};});
    await accountPage.locator('#account').getByRole('button',{name:'Sign in with Google',exact:true}).click();
    await accountPage.waitForFunction(()=>document.querySelector('[data-account-panel-status]').textContent.includes('popup'));
    assert.equal(await accountPage.evaluate(()=>window.signInInvocations),1);
    assert.equal(externalProvider,0,'intercepted authorized-origin fixture never contacts provider');
   }finally{await active.close();}
  }else{
  await p.evaluate(()=>{window.signInInvocations=0;window.abpFirebase.signIn=async()=>{window.signInInvocations++;throw Object.assign(new Error('synthetic blocked popup'),{code:'auth/popup-blocked'});};});
  await p.locator('#account').getByRole('button',{name:'Sign in with Google',exact:true}).click();
  await p.waitForFunction(()=>document.querySelector('[data-account-panel-status]').textContent.includes('popup'));
  assert.equal(await p.evaluate(()=>window.signInInvocations),1);
  }
  assert.equal(externalAuth,0,'Fixture never signs into a real account');
  await ctx.close();
  console.log(`PASS ${width}px shared rail, active destinations, direct Tools, return and optional sign-in`);
 }

 // Boundary matrix reuses one real document per input profile, exercising
 // both sides of the logo and rail thresholds without rebuilding the site.
 for(const [touch,height,widths] of [
  [false,950,[320,350,351,360,375,380,381,390,414,430,600,768,820,1024,1199,1200,1201,1219,1220,1221,1280,1440,1920,2560]],
  [true,390,[320,380,381,600,844,1024,1199,1200,1201,1219,1220]],
 ]){
  const boundary=await browser.newContext({viewport:{width:widths[0],height},hasTouch:touch,isMobile:touch,serviceWorkers:'block',reducedMotion:'reduce'});
  try{
   await boundary.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort());
   const q=await boundary.newPage();await q.goto(root+'library/');
   await q.waitForFunction(()=>window.abpI18n?.locales?.hi && document.querySelector('#abp-navigation[data-ready]'));
   for(const width of widths){
    await q.setViewportSize({width,height});
    await q.evaluate(()=>document.fonts.ready);
    await assertPrimaryHomeDarshan(q,`boundary ${width}x${height} ${touch?'touch':'mouse'}`);
   }
  }finally{await boundary.close();}
 }
 // 200% reflow-equivalent widths are CSS viewport sizes, not a claim of
 // native browser zoom. Test real visual-viewport/pinch scaling separately.
 const zoom=await browser.newContext({viewport:{width:640,height:950},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce',forcedColors:'active'});
 try{
  await zoom.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort());
  const q=await zoom.newPage();await q.goto(root+'library/');
  await q.waitForFunction(()=>!!document.querySelector('#abp-navigation[data-ready]'));
  await q.setViewportSize({width:320,height:475});
  await assertPrimaryHomeDarshan(q,'320px 200% reflow-equivalent and forced colors');
  await q.setViewportSize({width:640,height:950});
  const cdp=await zoom.newCDPSession(q);
  await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2});
  await q.waitForFunction(()=>window.visualViewport?.scale>=1.99);
  assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'pinch-scale layout remains contained');
  await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
  await q.waitForFunction(()=>window.visualViewport?.scale<=1.01);
  await assertPrimaryHomeDarshan(q,'restored pinch scale');
 }finally{await zoom.close();}
 // Boundary keyboard/touch journeys use actual visible brand and dock targets.
 for(const [width,touch] of [[320,false],[380,true],[381,true],[1200,false],[1219,false],[1220,false],[1440,false]]){
  const journey=await browser.newContext({viewport:{width,height:850},hasTouch:touch,isMobile:touch,serviceWorkers:'block',reducedMotion:'reduce'});
  try{
   await journey.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort());
   const q=await journey.newPage();await q.goto(root+'library/');
   await q.waitForFunction(()=>!!document.querySelector('#abp-navigation[data-ready]'));
   await assertPrimaryHomeDarshan(q,`journey ${width}`);
   const activate=async target=>{
    if(touch)await target.tap();
    else{await target.focus();assert.ok(await target.evaluate(e=>document.activeElement===e));await q.keyboard.press('Enter');}
   };
   await activate(q.getByRole('navigation',{name:'Sanctuary navigation'}).locator('a[data-living-room="darshan"]'));
   await q.waitForURL(root+'#darshan');await q.locator('#darshan .sanctuary').waitFor({state:'visible'});
   await q.goBack();await q.waitForURL(root+'library/');
   await activate(q.locator('.hdc-header :is(.md-logo,.hdc-brand-home):visible'));
   await q.waitForURL(root);await q.locator('#ghat-home-title').waitFor({state:'visible'});
   assert.equal(await q.locator('#darshan').isVisible(),false);
   await q.goBack();await q.waitForURL(root+'library/');
   await q.goForward();await q.waitForURL(root);
   await q.reload();await q.locator('#ghat-home-title').waitFor({state:'visible'});
   if([1200,1219,1220].includes(width)){
    await q.goBack();await q.waitForURL(root+'library/');
    await q.locator('.hdc-header :is(.md-logo,.hdc-brand-home):visible').click();
    await q.waitForURL(root);await q.locator('#ghat-home-title').waitFor({state:'visible'});
   }
  }finally{await journey.close();}
 }
 console.log('PASS exact boundary rail and Home/Darshan geometry, touch/keyboard journeys, forced colors, reflow and pinch-scale restoration');
 // Real short landscape uses the same compact breakpoint with a coarse pointer.
 const landscape=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'});
 await landscape.route('https://www.gstatic.com/firebasejs/**',r=>r.abort());
 await landscape.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 const lp=await landscape.newPage();await lp.goto(root+'tools/');
 const lt=lp.getByRole('button',{name:'Open menu',exact:true});await lt.waitFor();
 const lb=await lt.boundingBox();assert.ok(lb.x>=422&&lb.x+lb.width<=844.5&&lb.width>=44&&lb.height>=44);
 await lt.focus();await lp.keyboard.press('Enter');
 const ld=await lp.locator('#abp-navigation').boundingBox();assert.ok(Math.abs(ld.x+ld.width-844)<=1);
 await lp.keyboard.press('Escape');assert.ok(await lt.evaluate(el=>document.activeElement===el));
 assert.ok(await lp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await landscape.close();
 console.log('PASS short landscape compact menu and focus return');
 // Each visible utility has readable localized words on touch layouts. The
 // native control remains the hit target, including at the largest text size.
 for(const [width,height] of [[320,850],[350,850],[351,850],[375,850],[380,850],[381,850],[390,850],[768,850],[844,390]]){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort());
  const p=await ctx.newPage();await p.goto(root+'find/');
  await p.waitForFunction(()=>window.abpI18n?.locales?.hi?.strings?.textSize && document.querySelector('.abp-a11y-btn .hdc-compact-utility-label'));
  const util=[['.abp-a11y-btn','.hdc-compact-utility-label','textSize'],['.md-header__option label:visible','.hdc-compact-utility-label','displayOptions'],['.hdc-install-header','.hdc-install-label','installApp'],['label.md-header__button[for="__search"]','.hdc-compact-utility-label','search']];
  for(const scale of [0,3]){
   await p.evaluate(scale=>{localStorage.setItem('abp-a11y',JSON.stringify({text:scale}));window.dispatchEvent(new Event('pageshow'));},scale);
   for(const code of ['en','hi','mr','gu','bn','pa','te','kn','ml','ta']){
    await p.evaluate(code=>window.abpI18n.applyLanguage(code),code);
    for(const [selector,words,key] of util){
     const target=p.locator(selector).first(),label=target.locator(words);
     assert.ok(await target.isVisible()&&await label.isVisible(),`${width} ${code} ${key} visible`);
     assert.equal(await label.innerText(),await p.evaluate(key=>window.abpI18n.t(key),key));
     const [hit,part]=await Promise.all([target,label].map(x=>x.boundingBox()));
     assert.ok(hit.width>=44-.5&&hit.height>=44-.5,`${width} ${code} ${key} target`);
     assert.ok(part.x>=hit.x-.5&&part.y>=hit.y-.5&&part.x+part.width<=hit.x+hit.width+.5&&part.y+part.height<=hit.y+hit.height+.5,`label inside target ${width}/${code}/${scale}/${key}: ${JSON.stringify({hit,part})}`);
     assert.ok(await label.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1),`${width} ${code} no clipped label`);
    }
    await assertPrimaryHomeDarshan(p,`${width} ${code} text=${scale}`);
    const signIn=p.locator(freshAccount?'.md-header__inner .ll-header-sign-in:visible':'.md-header__inner .abp-account-btn:visible > span:last-child');
    assert.ok(await signIn.isVisible()&&await signIn.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1),`${width} ${code} Sign in label remains readable`);
    if(freshAccount){
     assert.equal(new URL(await signIn.getAttribute('href'),p.url()).href,root+'favourites/#account');
     const b=await signIn.boundingBox();
     assert.ok(b.width>=43.5&&b.height>=43.5, 'guest account shortcut retains its 44px target');
    }
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${width} ${code} overflow`);
   }
  }
  await p.evaluate(()=>{window.abpI18n.applyLanguage('en');localStorage.setItem('abp-a11y',JSON.stringify({text:0}));window.dispatchEvent(new Event('pageshow'));});
  await p.locator('.abp-a11y-btn').tap();await p.locator('.abp-a11y-dialog[open]').waitFor();await p.locator('.abp-a11y-dialog [data-close]').tap();
  const scheme=await p.locator('body').getAttribute('data-md-color-scheme');
  await p.locator('.md-header__option label:visible').tap();
  await p.waitForFunction(scheme=>document.body.dataset.mdColorScheme!==scheme,scheme);
  await p.locator('label.md-header__button[for="__search"]').tap();await p.waitForFunction(()=>document.querySelector('#__search').checked&&document.activeElement===document.querySelector('.md-search__input'));
  await ctx.close();
  console.log(`PASS ${width}x${height} all ten compact utility languages, default/largest text and actual touch actions`);
 }
 // A separate controlled guest test exercises the exact self-hosted font
 // sources, Unicode-range loading and offline repeat visits, without real sign-in.
 const fontCtx=await browser.newContext({serviceWorkers:'allow',viewport:{width:390,height:850},reducedMotion:'reduce'});
 const externalFonts=new Set();
 await fontCtx.route('**/*',r=>{
  const url=r.request().url();
  if(url.startsWith(root))return r.continue();
  if(/fonts\.(googleapis|gstatic)\.com/.test(url))externalFonts.add(url);
  return r.abort();
 });
 try{
  const fontPage=await fontCtx.newPage();
  await fontPage.goto(root+'find/');
  await fontPage.evaluate(()=>navigator.serviceWorker.ready);
  await fontPage.reload();
  await fontPage.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const loadFonts=async()=>fontPage.evaluate(async()=>{
   const checks=[['400 18px "Noto Sans"','Devotional'],['400 18px "Noto Sans"','ॐ नमः शिवाय'],['italic 400 18px "Noto Sans"','Devotional'],['600 18px "Noto Serif"','Devotional']];
   const results=await Promise.all(checks.map(async ([descriptor,text])=>{
    const faces=await document.fonts.load(descriptor,text);
    return faces.length>0&&faces.every(face=>face.status==='loaded');
   }));
   await document.fonts.ready;
   const seen=performance.getEntriesByType('resource').map(r=>r.name).filter(n=>n.includes('/assets/fonts/noto-34569f797ac87e42/')&&n.endsWith('.woff2'));
   return {results,seen};
  });
  const loaded=await loadFonts();
  assert.deepEqual(loaded.results,[true,true,true,true]);
  assert.ok(loaded.seen.length>=4,JSON.stringify(loaded));
  assert.ok(loaded.seen.every(url=>url.startsWith(root)));
  // Fetch the loaded local subset URLs once from the controlled page. The
  // worker writes only already-used assets to runtime cache, not all fonts.
  await fontPage.evaluate(async urls=>{await Promise.all(urls.map(url=>fetch(url)));},loaded.seen);
  await fontPage.waitForFunction(async urls=>(await Promise.all(urls.map(url=>caches.match(url)))).every(Boolean),loaded.seen);
  await fontCtx.setOffline(true);
  await fontPage.reload();
  assert.deepEqual((await loadFonts()).results,[true,true,true,true]);
  assert.equal(await fontPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  assert.deepEqual([...externalFonts],[]);
  console.log('PASS actual same-origin Latin/Devanagari Noto font loads and offline controlled repeat visit, no Google Fonts requests');
 }finally{await fontCtx.close();}
 const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:850}});
 const p=await ctx.newPage();
 for(const room of ['library','panchang']){
  await p.goto(root+'reader/bhagavad-gita/chapter-2/');
  const nav=p.getByRole('navigation',{name:'Sanctuary navigation'});
  const link=nav.locator('a[data-living-room="'+room+'"]');
  assert.equal(await link.evaluate(a=>a.href),root+room+'/');
  await link.click();await p.waitForURL(root+room+'/');
  assert(await p.locator(room==='library'?'[data-hdc-library]':'#abp-panchang-location-full').count());
 }
 await p.goto(root+'reader/bhagavad-gita/chapter-2/');
 await p.getByRole('navigation',{name:'Sanctuary navigation'}).getByRole('link',{name:'Tools',exact:true}).click();
 await p.waitForURL(root+'tools/');
 await p.locator('.ll-nav-noscript summary').click();
 await p.locator('.ll-nav-noscript').getByRole('link',{name:'Devotional Works',exact:true}).waitFor();
 await p.locator('.ll-header-sign-in').click();
 await p.waitForURL(root+'favourites/#account');
 await p.locator('#account').getByText('Optional sign-in needs JavaScript.',{exact:false}).waitFor();
 assert.equal(await p.locator('[data-account-panel-sign-in]').isVisible(),false);
 await ctx.close();
 console.log('PASS no-JS navigation and honest optional account fallback');
 for(const width of [320,381]){
  const staticCtx=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:850},serviceWorkers:'block'});
  try{
   const q=await staticCtx.newPage();await q.goto(root+'library/');
   const home=q.locator('.hdc-header :is(.md-logo,.hdc-brand-home):visible');
   const darshan=q.locator('nav:is(.ll-primary-rail,.ll-mobile-rooms):visible a[data-living-room="darshan"]');
   assert.equal(await home.count(),1);assert.equal(await darshan.count(),1);
   assert.equal(new URL(await home.getAttribute('href'),q.url()).href,root);
   assert.equal(new URL(await darshan.getAttribute('href'),q.url()).href,root+'#darshan');
   await home.click();await q.waitForURL(root);
  }finally{await staticCtx.close();}
 }
 console.log('PASS native no-JS compact Home action and direct Darshan anchor at logo boundary');
}finally{await browser.close();server.kill();}
