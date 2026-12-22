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
 await testFeedbackClearance();
}finally{await browser.close();}

// At enlarged text, the floating feedback action can cover focused content
// on tablet and desktop, independently of the bottom navigation dock.
async function testFeedbackClearance() {
 for (const width of [768,1024,1440]) {
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
   await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
   await ctx.addInitScript(()=>localStorage.setItem('abp-a11y',JSON.stringify({text:3,motion:true})));
   const page=await ctx.newPage();
   for (const route of ['library/','panchang/']) {
    await page.goto(base+route,{waitUntil:'domcontentloaded'});
    const feedback=page.locator('.abp-feedback-float');
    await feedback.waitFor({state:'visible'});
    await page.waitForFunction(()=>document.documentElement.classList.contains('abp-text-3'));
    assert.equal(await feedback.evaluate(el=>getComputedStyle(el).position),'fixed');
    const first=page.locator('main .md-content__inner :is(a[href],button,input,select,summary):visible').first();
    await first.focus();
    let checked=0;
    for (const [key,count] of [['Tab',34],['Shift+Tab',30]]) {
     for (let i=0;i<count;i++) {
      await page.keyboard.press(key);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const sample=await page.evaluate(()=>{
       const el=document.activeElement, floating=document.querySelector('.abp-feedback-float');
       if(!el?.closest('.md-content__inner')||!floating)return null;
       const r=el.getBoundingClientRect(), f=floating.getBoundingClientRect(), css=getComputedStyle(el);
       if(r.width<4||r.height<4||css.visibility!=='visible')return null;
       const gap=Math.max(6,(parseFloat(css.outlineWidth)||0)+(parseFloat(css.outlineOffset)||0));
       const overlap=getComputedStyle(floating).visibility==='visible'&&
        r.left-gap<f.right&&r.right+gap>f.left&&r.top-gap<f.bottom&&r.bottom+gap>f.top;
       return {overlap,label:(el.innerText||el.getAttribute('aria-label')||el.id||el.tagName).trim().slice(0,80)};
      });
      if(sample){checked++; assert(!sample.overlap,`${width}px ${route}: feedback overlays ${sample.label}`);}
     }
    }
    assert(checked>=25,`${width}px ${route}: meaningful keyboard coverage`);
   }
   console.log(`PASS: enlarged Library and Panchang focus clears floating feedback at ${width}px.`);
  } finally { await ctx.close(); }
 }
}
