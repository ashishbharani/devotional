import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=process.env.HDC_PREVIEW_URL || 'http://127.0.0.1:8921/devotional/';
const data=JSON.parse(await readFile((process.env.HDC_SITE_DIR||'site')+'/assets/works-index.json','utf8'));
const legacy=data.works.find(w=>w[4]&&w[0].length>10);
const pseudo=(loc)=>loc.evaluate(el=>getComputedStyle(el,'::before').content);
const assertUnprefixed=async cell=>{
  assert.equal((await cell.textContent()).trim(),'India');
  assert.match(await pseudo(cell),/^(none|normal)$/,'no synthetic Country prefix precedes the country name');
};
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try{
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const page=await ctx.newPage();
  await page.goto(base+'find/?w=Hanuman+Chalisa');
  const results=page.locator('#abp-results tr'),country=page.getByRole('combobox',{name:'Country'});
  await results.first().waitFor();
  assert.match(await results.first().innerText(),/Hanuman Chalisa/);
  assert.equal(await page.getByRole('columnheader',{name:'Country',exact:true}).count(),1);
  assert.equal(await page.getByRole('columnheader',{name:'Tier',exact:true}).count(),0);
  const filters=page.locator('#abp-advanced-filters');
  assert.equal(await filters.evaluate(el=>el.open),false,'results first; advanced fields initially collapsed');
  assert.equal(await country.isVisible(),false);
  await filters.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await filters.evaluate(el=>el.open),true);
  await country.selectOption('IN');
  await page.waitForURL(u=>u.searchParams.get('country')==='IN');
  assert.equal(await page.locator('#abp-active-filters').textContent(),'(1)');
  const finderCell=results.first().locator('td.tier');
  await assertUnprefixed(finderCell);
  if(width<700) assert.doesNotMatch(await pseudo(results.first().locator('td.lang')),/^(none|normal)$/,'other useful card labels remain');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  const legacyUrl=new URL('find/',base);
  legacyUrl.searchParams.set('w',legacy[0]); legacyUrl.searchParams.set('tier',legacy[4]);
  await page.goto(legacyUrl.href);
  await results.first().waitFor();
  const note=page.locator('#abp-legacy-tier-note');assert.ok(await note.isVisible());
  await note.getByRole('button',{name:'Remove old filter'}).focus();await page.keyboard.press('Enter');
  assert.equal(new URL(page.url()).searchParams.has('tier'),false);
  assert.equal(await note.isVisible(),false);
  assert.equal(await country.evaluate(el=>el===document.activeElement),true);
  await page.goto(new URL(data.places[legacy[5]][0].split('#')[0],base).href);
  const cell=page.locator('tr[data-work-id] td[data-label="Country"]').first();
  await assertUnprefixed(cell);
  await page.locator('html').evaluate(el=>el.classList.add('abp-cards'));
  await assertUnprefixed(cell);
  assert.doesNotMatch(await pseudo(page.locator('tr[data-work-id] td[data-i18n-label="language"]').first()),/^(none|normal)$/,'card mode preserves other labels');
  assert.equal(await page.locator('td[data-label="Tier"]').count(),0);
  const sourceHeading=page.locator('th[data-i18n="country"]').first();assert.equal((await sourceHeading.textContent()).trim(),'Country');
  await ctx.close();
  console.log(`PASS country table and finder, legacy bookmark and keyboard clear at ${width}px`);
 }
}finally{await browser.close();}
