import assert from "node:assert/strict";
import {chromium} from "playwright";
const base=process.env.HDC_PREVIEW_URL || "http://127.0.0.1:8917/devotional/";
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
try{
 const browserCases=[[320,1,/temple-ghat-hero-640\.webp$/],[390,2,/temple-ghat-hero-960\.webp$/],[1440,1,/temple-ghat-hero\.webp$/]];
 for (const [width,dpr,source] of browserCases){
  const context=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:dpr,serviceWorkers:"block",reducedMotion:"reduce"});
  await context.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const page=await context.newPage();
  const heroImages=[];
  page.on("request",req=>{if(/temple-ghat-hero[^/]*\.webp$/.test(req.url()))heroImages.push(req.url());});
  await page.goto(base);
  assert.match(await page.locator(".udhc-hero-art img").evaluate(async img=>{await img.decode();return img.currentSrc;}),source);
  assert.equal(heroImages.length,1,"only one hero image should transfer");
  await page.goto(base+"panchang/?date=2026-10-03");
  const settings=page.locator("[data-hdc-panchang-settings]");
  await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready");
  assert.equal(await settings.evaluate(el=>el.open),false);
  assert.match(await page.locator(".hdc-panchang-orientation [data-panchang-field=location]").innerText(),/Delhi, India/);
  assert.match(await page.locator(".hdc-panchang-orientation [data-panchang-field=date]").innerText(),/3 October 2026/);
  const firstView=page.locator(".hdc-panchang-glance");
  assert.equal(await firstView.locator("dd").count(),3);
  assert.equal(await firstView.locator("dd").evaluateAll(nodes=>nodes.every(n=>n.textContent!=="—"&&n.textContent!=="Not available")),true);
  const box=await firstView.boundingBox();
  const dock=page.locator(".hdc-bottom-navigation");
  const bottom=await dock.isVisible()?(await dock.boundingBox()).y:844;
  assert.ok(box.y>=0&&box.y+box.height<=bottom,"all key timing tiles fit above the dock in the initial viewport");
  const changeCity=page.getByRole("button",{name:"Change city",exact:true});
  await changeCity.focus();await page.keyboard.press("Enter");
  const city=settings.locator("[data-panchang-location]");
  assert.equal(await settings.evaluate(el=>el.open),true);
  assert.equal(await city.evaluate(el=>document.activeElement===el),true);
  await city.fill("Mumbai, Maharashtra");
  await page.waitForFunction(()=>document.querySelector(".hdc-panchang-orientation [data-panchang-field=location]")?.textContent.includes("Mumbai"));
  await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
  assert.equal(await settings.locator("[data-panchang-timezone]").inputValue(),"Asia/Kolkata");
  await context.close();
  console.log(`PASS ${width}px at ${dpr}x: single correct hero asset, first-screen Panchang, real city/timezone update and no overflow`);
 }
}finally{await browser.close();}
