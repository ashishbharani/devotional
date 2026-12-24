import assert from 'node:assert/strict';
const SOURCES = {
  diwali: ['https://www.incredibleindia.gov.in/en/uttar-pradesh/ayodhya/ram-ki-paidi','https://www.incredibleindia.gov.in/en/festivals-and-events/chhattisgarh/diwali-in-chhattisgarh'],
  ganesh: ['https://www.incredibleindia.gov.in/en/festivals-and-events/maharashtra/ganesh-chaturthi','https://www.incredibleindia.gov.in/en/festivals-and-events/goa/ganesh-chavath-goa'],
  shiva: ['https://www.incredibleindia.gov.in/en/festivals-and-events/maharashtra/mahashivratri','https://isha.sadhguru.org/en/wisdom/article/significance-of-mahashivratri'],
  harvest: ['https://madurai.nic.in/festivals-and-events/','https://assam.gov.in/about-us/399'],
};
export async function checkFamilyCompare(page) {
  const compare=page.locator('main article [data-family-compare]');
  assert.equal(await compare.count(),1);
  assert.equal(await compare.locator('details > summary').count(),4);
  assert.equal(await compare.locator('input,textarea,select,form,script,iframe,audio,video,img').count(),0);
  assert.equal(await compare.locator('.hdc-family-compare__reflection li').count(),3);
  const snapshot=()=>page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
  const before=await snapshot(); const requests=[];
  const record=req=>requests.push(req.url());page.on('request',record);
  try {
    for(const [id,links] of Object.entries(SOURCES)) {
      const details=compare.locator(`[data-compare-pair="${id}"]`);
      const summary=details.locator('summary');
      await summary.focus();assert.equal(await summary.evaluate(el=>document.activeElement===el),true);
      if(!(await details.evaluate(el=>el.open)))await summary.press('Enter');
      await page.waitForFunction(id=>document.querySelector(`[data-compare-pair="${id}"]`)?.open,id);
      assert.equal(await compare.locator('details[open]').count(),1);
      assert.deepEqual(await details.locator('.hdc-family-compare__side a').evaluateAll(els=>els.map(el=>el.href)),links);
      assert.equal(await details.locator('.hdc-family-compare__side').count(),2);
      if(id==='harvest'){
        const calendar=details.locator('[data-family-calendar]');
        assert.equal(await calendar.count(),1);
        assert.equal(await calendar.evaluate(el=>new URL(el.href).pathname),'/devotional/hindu-calendar/');
        assert(await calendar.evaluate(el=>el.getBoundingClientRect().height>=44));
        assert.match(await details.innerText(),/separate local accounts, not interchangeable festival customs or dates/);
      }
      for(const link of await details.locator('.hdc-family-compare__side a').all())assert(await link.evaluate(el=>el.getBoundingClientRect().height>=44));
      assert(await summary.evaluate(el=>el.getBoundingClientRect().height>=44));
      for(const report of await details.locator(".abp-feedback-report").all())assert(await report.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44;}));
      assert(await details.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      const rects=await details.locator('.hdc-family-compare__side').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,height:r.height}}));
      if(page.viewportSize().width<=768)assert(rects[1].y>=rects[0].y+rects[0].height-1);else assert(Math.abs(rects[0].y-rects[1].y)<1&&rects[1].x>rects[0].x);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    assert.equal(await snapshot(),before,'native comparison did not write browser storage');
    assert.deepEqual(requests.filter(url=>Object.values(SOURCES).flat().includes(url)),[],'no source opened by selecting pair');
  } finally { page.off('request',record); }
  for(const id of ['shiva','harvest']){
    const details=compare.locator(`[data-compare-pair="${id}"]`);
    if(!(await details.evaluate(el=>el.open)))await details.locator('summary').press('Enter');
    await page.emulateMedia({media:'print'});
    assert.equal(await compare.locator('details[open]').count(),1);
    assert.equal(await compare.locator('details:visible').count(),1);
    for(const link of await details.locator('.hdc-family-compare__side a').all()){
      assert(await link.evaluate(el=>getComputedStyle(el,'::after').content.includes(el.href)));
    }
    assert(await compare.locator('.hdc-family-compare__reflection').isVisible());
    await page.emulateMedia({media:'screen'});
  }
}
