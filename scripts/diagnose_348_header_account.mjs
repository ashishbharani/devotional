import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||'playwright');
const server=spawn(process.execPath,['scripts/serve_header_preview.mjs'],{env:{...process.env,HDC_PREVIEW_PORT:'4318'},stdio:['ignore','pipe','inherit']});
await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('error',no);});
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const localRoot='http://127.0.0.1:4318/devotional/';
const root=process.env.HDC_DIAG_PRODUCTION==='1'?'https://ashishbharani.github.io/devotional/':localRoot;
const labels=['Darshan','Find','Library','Reader','Panchang','Tools'];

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
  await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==new URL(root).origin)return route.abort();if(/\.(?:mp3|ogg|wav|m4a|mp4|webm|flac|aac)(?:$|[/?#])/i.test(u.pathname))return route.abort();if(root===localRoot)return route.continue();const target=new URL(u.pathname+u.search,localRoot);const response=await route.fetch({url:target.href,maxRedirects:0});return route.fulfill({response});});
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
  const sample=async phase=>{const data=await p.evaluate(()=>{const rect=e=>{let r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};const m=document.querySelector('.abp-menu-toggle'),b=m?.getBoundingClientRect();const controls=[...document.querySelectorAll('.hdc-header .md-header__inner :is(a,button,label)')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>{let r=e.getBoundingClientRect();return {tag:e.tagName,id:e.id,classes:String(e.className),parent:String(e.parentElement?.className||''),text:(e.textContent||'').trim().slice(0,60),rect:rect(e),overlap:!!b&&!(r.right<=b.left+.5||r.bottom<=b.top+.5||r.top>=b.bottom-.5),display:getComputedStyle(e).display,position:getComputedStyle(e).position,hidden:e.hidden,disabled:e.disabled};});return {url:location.pathname,viewport:innerWidth,menu:m&&rect(m),controls,configured:window.abpFirebase?.configured,project:window.abpFirebase?.projectId,accountReady:document.querySelector('.abp-account')?.hasAttribute('data-account-ready'),legacyFallback:!!document.querySelector('.ll-header-sign-in'),accountCount:document.querySelectorAll('.abp-account-btn').length};});console.log('HEADER-DIAGNOSTIC '+JSON.stringify({label:process.env.HDC_DIAG_LABEL,production:process.env.HDC_DIAG_PRODUCTION==='1',width,phase,...data}));};
  await sample('after-handoff-immediate');
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await sample('after-two-frames');
  await p.goto(root+'tools/');
  await sample('fresh-direct-entry');
  await p.goto(root+'favourites/#account');
  await p.waitForFunction(()=>window.abpFirebase&&document.querySelector('[data-account-panel-sign-in]')&&!document.querySelector('[data-account-panel-sign-in]').disabled);
  console.log('ACCOUNT-DIAGNOSTIC '+JSON.stringify(await p.evaluate(()=>({label:null,width:innerWidth,configured:window.abpFirebase.configured,project:window.abpFirebase.projectId,buttonHidden:document.querySelector('[data-account-panel-sign-in]').hidden,status:document.querySelector('[data-account-panel-status]').textContent,notice:!!document.querySelector('[data-hdc-fresh-account-notice]')}))));
  if(await p.evaluate(()=>window.abpFirebase.configured)){
   await p.evaluate(()=>{window.signInInvocations=0;window.abpFirebase.signIn=async()=>{window.signInInvocations++;throw Object.assign(new Error('synthetic blocked popup'),{code:'auth/popup-blocked'});};});
   await p.locator('#account').getByRole('button',{name:'Sign in with Google',exact:true}).click();
   await p.waitForFunction(()=>document.querySelector('[data-account-panel-status]').textContent.includes('popup'));
   assert.equal(await p.evaluate(()=>window.signInInvocations),1);
  }
  assert.equal(externalAuth,0,'no external Firebase request');
  await ctx.close();
 }
} finally {await browser.close();server.kill();}
