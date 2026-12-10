import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const server = process.env.HDC_SEASON_BASE ? null : spawn(process.execPath,['scripts/serve_header_preview.mjs'],{
 env:{...process.env,HDC_PREVIEW_PORT:'8917'},stdio:['ignore','pipe','inherit']
});
if (server) await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);});
const base = process.env.HDC_SEASON_BASE || 'http://127.0.0.1:8917/devotional/';
const browser = await chromium.launch({executablePath: process.env.HDC_CHROME || undefined});
try {
 const context = await browser.newContext({viewport:{width:390,height:844}, timezoneId:'America/Los_Angeles', reducedMotion:'reduce', serviceWorkers:'block'});
 await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
 const release = process.env.HDC_SEASON_RELEASE_CHECK === '1';
 if (!release) await context.route('**/assets/festivals/living-policy.json',r=>r.fulfill({json:{schema:1,enabled:true,previewEnabled:true}}));
 else {
  const served=await context.request.get(base+'assets/festivals/living-policy.json');
  assert.ok(served.ok());
  const policy=await served.json();
  assert.equal(policy.enabled,true);
  assert.equal(policy.previewEnabled,false);
 }
 const page = await context.newPage();
 const at = async (instant,path='panchang/')=>{
  await page.clock.setFixedTime(new Date(instant));
  await page.goto(base+path,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('[data-living-status]')?.textContent.match(/Automatic reviewed|disabled by|appearance selected|No applicable/));
  await page.locator('[data-living-puja][data-puja-state=ready]').waitFor({state:'attached'});
 };
 const panel=page.locator('[data-living-puja]'),city=page.locator('[data-puja-city]');
 for(const [instant,visible] of [['2027-02-27T18:29:59Z',false],['2027-02-27T18:30:00Z',true],['2027-03-07T18:29:59Z',true],['2027-03-07T18:30:00Z',false]]){
  await at(instant);
  if (visible) {
   await panel.waitFor({state:'visible'});
   assert.match(await panel.locator('[data-puja-coverage]').innerText(), /3 festival windows for Mumbai and New Delhi/);
   assert.match(await panel.innerText(), /not Panchang calculations or general observance dates/);
   await city.selectOption('unsupported');
   assert.match(await panel.locator('[data-puja-message]').innerText(), /No verified festival puja window/);
   assert.equal(await panel.locator('article').count(),0);
   await city.selectOption({label:'New Delhi'});
   assert.match(await panel.innerText(),/Shivaratri/i);
   assert.match(await panel.innerText(),/Published window:/);
   assert.match(await panel.innerText(),/after midnight/);
   assert.match(await panel.innerText(),/7 Mar 2027/i);
   assert.match(await panel.innerText(),/12:07\s*am/i);
   assert.match(await panel.innerText(),/12:57\s*am/i);
   assert.match(await panel.innerText(),/does not specify a single best minute/);
   assert.ok(await panel.getByRole('link').first().isVisible());
  } else {
   await panel.waitFor({state:'hidden'});
   assert.equal(await panel.locator('article').count(),0);
  }
 }
 await page.locator('[data-panchang-change-city]').click();
 assert.match(await page.locator('[data-puja-coverage-tip]').innerText(), /3 festival windows for Mumbai and New Delhi/);
 assert.equal(await panel.isVisible(),false,'Coverage metadata must not reveal gated times');

 await at('2027-10-23T06:00:00Z');
 await city.selectOption({label:'New Delhi'});
 assert.match(await panel.innerText(), /Diwali/i);
 await city.selectOption({label:'Mumbai'});
 assert.match(await panel.locator('[data-puja-message]').innerText(), /No verified festival puja window is currently open for this city/);
 assert.equal(await panel.locator('article').count(),0,'Never substitute Delhi for Mumbai');
 const season=page.locator('[data-living-season]');
 if(release){
  await at('2027-01-01T06:00:00Z','');
  assert.match(await season.innerText(),/Pongal.*Chennai/i);
  assert.equal(await page.locator('[data-living-previews]').isVisible(),false);
  assert.equal(await page.locator('[data-living-settings] > summary').innerText(),'Festival appearance');
  assert.equal(await panel.isVisible(),false);
 }
 for(const [instant,visible] of [['2026-10-22T18:29:59Z',false],['2026-10-22T18:30:00Z',true]]){
  await at(instant,'');
  assert.equal(await season.isVisible(),visible);
  if(visible){
   assert.match(await season.innerText(),/14 days/);
   assert.ok(await season.getByRole('link',{name:'Explore related devotional works'}).isVisible());
   assert.equal(await season.getByRole('link',{name:'Open local Panchang'}).getAttribute('href'),base+'panchang/');
   const evidence=season.locator('[data-living-season-evidence]');
   await evidence.getByText('Observance dates and sources').click();
   assert.match(await evidence.innerText(),/not puja timings/);
   assert.ok(await evidence.locator('time[datetime]').count());
   assert.ok(await evidence.getByRole('link').count());
   if (!release) {
    await season.getByRole('button',{name:'Festival settings'}).click();
    await page.getByText('Preview festival designs').click();
    await page.getByRole('button',{name:'Pongal',exact:true}).click();
    assert.match(await season.innerText(),/no festival date implied/);
    assert.equal(await season.locator('[data-living-season-links]').isVisible(),false);
    assert.equal(await evidence.isVisible(),false);
   }
   await season.getByRole('button',{name:'Festival settings'}).click();
   await page.getByRole('button',{name:'Restore original appearance now'}).click();
   assert.equal(await season.isVisible(),false);
   assert.equal(await page.locator('.hdc-living-scenery').count(),0);
   const select=page.locator('[data-living-mode]');
   await select.selectOption('auto');
   await season.waitFor({state:'visible'});
   assert.equal(await page.locator('.hdc-living-scenery svg').first().evaluate(el=>getComputedStyle(el).animationName),'none');
  }
 }
 await context.close();
 console.log('PASS: 14-day season, independent 7-day local puja opening and expiry, exact city/time/source, and original/reduced-motion controls');
} finally {await browser.close();server?.kill();}
