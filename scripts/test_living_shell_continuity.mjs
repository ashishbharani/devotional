import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'4318'},stdio:['ignore','pipe','inherit']});
await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const root='http://127.0.0.1:4318/devotional/';
const labels=['Darshan','Find','Library','Reader','Panchang','Tools'];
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
   const expected=width<1200?['Home','Find','Library','Reader','Panchang','Tools']:labels;
   assert.equal(await nav.count(),1,route+' exactly one visible primary navigation');
   assert.deepEqual(await nav.locator('a').allTextContents().then(xs=>xs.map(x=>x.trim())),expected,route);
   for(const word of expected){
    const destination=nav.getByRole('link',{name:word,exact:true});
    assert.ok(await destination.locator('.hdc-icon').isVisible() &&
      await destination.getByText(word,{exact:true}).isVisible(),route+' '+word+' pairs a visible icon and word');
   }
   assert.equal(await p.locator('#abp-navigation').isVisible(),false,route+' directory closed by default');
   assert.equal(await p.locator('nav.hdc-core-journey[aria-label="Explore Divine Hindu Cosmos"]').count(),0,route+' repeated core strip');
   assert.equal(await p.locator('.md-header__inner :is(.ll-header-sign-in,.abp-account-btn):visible').count(),1,route+' single header account control');
   assert.equal((await nav.locator('[aria-current]').innerText()).trim(),active,route);
   const measured=await nav.locator('a').evaluateAll(xs=>xs.map(x=>x.getBoundingClientRect().height));
   assert.ok(measured.every(h=>h>=44),route);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow');
  }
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
  await p.evaluate(()=>{window.signInInvocations=0;window.abpFirebase.signIn=async()=>{window.signInInvocations++;throw Object.assign(new Error('synthetic blocked popup'),{code:'auth/popup-blocked'});};});
  await p.locator('#account').getByRole('button',{name:'Sign in with Google',exact:true}).click();
  await p.waitForFunction(()=>document.querySelector('[data-account-panel-status]').textContent.includes('popup'));
  assert.equal(await p.evaluate(()=>window.signInInvocations),1);
  assert.equal(externalAuth,0,'Fixture never signs into a real account');
  await ctx.close();
  console.log(`PASS ${width}px shared rail, active destinations, direct Tools, return and optional sign-in`);
 }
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
 for(const [width,height] of [[320,850],[390,850],[768,850],[844,390]]){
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
    const signIn=p.locator('.md-header__inner .abp-account-btn:visible > span:last-child');
    assert.ok(await signIn.isVisible()&&await signIn.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1),`${width} ${code} Sign in label remains readable`);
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
}finally{await browser.close();server.kill();}
