import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.HDC_PREVIEW_URL||'http://127.0.0.1:8912/devotional/';
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try {
 for(const width of [320,390,768]){
  const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const page=await ctx.newPage();
  for(const route of ['library/','panchang/']){
   await page.goto(base+route,{waitUntil:'domcontentloaded'});
   const target=route==='library/'?page.locator('.abp-book[data-book] a[href],.abp-book a[href]').first():page.getByText('Change location and calendar settings',{exact:true}).first();
   await target.waitFor({timeout:10000});
   await page.keyboard.press('Tab');
   await target.evaluate(el=>{
    el.focus({preventScroll:true});
    const dock=document.querySelector('.hdc-bottom-navigation').getBoundingClientRect(),r=el.getBoundingClientRect();
    window.scrollBy({top:r.bottom-dock.top-20,behavior:'instant'});
   });
   await page.waitForFunction(()=>{
    const dock=document.querySelector('.hdc-bottom-navigation'),a=document.activeElement;
    return a&&a.getBoundingClientRect().bottom<=dock.getBoundingClientRect().top-4;
   },null,{timeout:3500});
   assert.equal(await target.evaluate(el=>document.activeElement===el),true);
  }
  await ctx.close();
 }
 console.log('PASS: focused Library and Panchang controls are not obstructed by the mobile dock.');
}finally{await browser.close();}
