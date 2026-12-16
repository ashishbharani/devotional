import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const base=process.env.HDC_PREVIEW_URL||'http://127.0.0.1:8912/devotional/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try {
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  const heavy=[];
  await ctx.route('**/*',r=>{
   const u=r.request().url();
   if(!u.startsWith(base))return r.abort();
   if(/\/(works-index|universal-search)\.json(?:\?|$)/.test(u)){heavy.push(u);return r.abort();}
   return r.continue();
  });
  const page=await ctx.newPage();
  await page.goto(base+'explore/?w=Shiva&category=1');
  const form=page.locator('[data-discovery] form');
  assert.equal(await form.locator('[name=w]').inputValue(),'Shiva');
  assert.equal(await form.locator('button[type=submit]').count(),1);
  assert.equal(await form.locator('[name=w]').evaluate(input => {
    const form = input.form, submit = form.querySelector('button[type=submit]');
    const browse = form.querySelector('[aria-labelledby=hdc-explore-start-title]');
    const filters = form.querySelector('[name=category]');
    return Boolean(submit.compareDocumentPosition(browse) & Node.DOCUMENT_POSITION_FOLLOWING)
      && Boolean(browse.compareDocumentPosition(filters) & Node.DOCUMENT_POSITION_FOLLOWING);
  }), true, 'Explore opens with search and gives early access to popular links before extended filters');
  assert.equal(await form.locator('[name=category]').inputValue(),'1');
  assert.ok(await form.locator('[name=language] option').count()>1);
  assert.ok(await form.locator('[name=form] option').count()>1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.getByRole('link',{name:'Browse by tradition',exact:true}).click();
  await page.waitForURL(/#documented-pathways$/);
  await page.locator('[data-discovery-pathway] summary').first().click();
  assert.ok(await page.locator('[data-discovery-pathway][open] a').first().isVisible());
  assert.equal(heavy.length,0,'browsing Explore never requests full catalogue assets');
  await form.getByRole('button',{name:'Search the existing collection',exact:true}).click();
  await page.waitForURL(/\/find\/\?/);
  assert.equal(new URL(page.url()).searchParams.get('category'),'1');
  assert.equal(new URL(page.url()).searchParams.get('w'),'Shiva');
  await ctx.close();
  console.log('PASS: Explore native filters, paths, search handoff and zero catalogue requests at '+width+'px');
 }

 // Guides are visible, ordinary links; no JavaScript or catalogue data needed.
 const guideContext = await browser.newContext({
  viewport:{width:320,height:844}, javaScriptEnabled:false, serviceWorkers:'block'
 });
 const guidePage = await guideContext.newPage();
 await guidePage.goto(base+'explore/');
 const guides = guidePage.locator('#collection-reading-guides');
 await guides.locator('summary').press('Enter');
 assert.equal(await guides.getAttribute('open'),'');
 const expected = ["guides/deities/","guides/rituals-and-worship/","guides/devotional-forms/","guides/festivals-and-observances/","guides/community-atlas/","guides/maheshwari/","guides/sacred-geography/","guides/sacred-shrines/","guides/scriptures-and-editions/","guides/manuscript-folios/","guides/saints-and-bhakti-poets/","guides/childrens-story-corner/"];
 const links = guides.getByRole('link');
 assert.equal(await links.count(),expected.length);
 const actual = [];
 for (const link of await links.all()) {
  assert.ok(await link.isVisible());
  actual.push(new URL(await link.getAttribute('href'),guidePage.url()).href);
 }
 assert.deepEqual(actual,expected.map(path=>new URL(path,base).href));
 await guides.getByRole('link',{name:'Community Traditions Atlas',exact:true}).press('Enter');
 await guidePage.waitForURL(new URL('guides/community-atlas/',base).href);
 assert.ok(await guidePage.getByRole('heading',{name:'Community Traditions Atlas',exact:true,level:1}).isVisible());
 await guidePage.goto(base+'explore/');
 const nativeSearch = guidePage.getByRole('search',{name:'Explore existing works'});
 await nativeSearch.getByRole('searchbox',{name:'Title, deity or phrase'}).fill('Hanuman Chalisa');
 await nativeSearch.getByRole('button',{name:'Search the existing collection',exact:true}).press('Enter');
 await guidePage.waitForURL(/\/find\/\?/);
 assert.equal(new URL(guidePage.url()).searchParams.get('w'),'Hanuman Chalisa');
 assert.ok(await guidePage.getByRole('link',{name:'Browse the category index',exact:true}).isVisible());
 assert.ok(await guidePage.locator('#abp-full-search').isHidden());
 await guideContext.close();
 console.log('PASS: 12 native Explore guide links and keyboard navigation with JavaScript disabled at 320px');
} finally {await browser.close();}
