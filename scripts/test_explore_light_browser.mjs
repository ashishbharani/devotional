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
} finally {await browser.close();}
