import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require=createRequire(import.meta.url);
const {chromium}=require("playwright");
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const site=path.resolve(process.env.PANCHANG_TEST_SITE||path.join(root,"site"));
const types={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".css":"text/css",".svg":"image/svg+xml",".woff2":"font/woff2",".webp":"image/webp",".png":"image/png",".xml":"application/xml"};
const server=createServer(async(req,res)=>{
  try{
    const relative=decodeURIComponent(new URL(req.url,"http://localhost").pathname).replace(/^\/devotional\/?/,"");
    const dir=process.env.PANCHANG_TEST_SOURCE&&/^assets\/panchang\//.test(relative)?path.join(root,"docs"):site;
    let file=path.resolve(dir,relative);
    if(file!==dir&&!file.startsWith(dir+path.sep)){res.writeHead(403).end();return;}
    if((await stat(file)).isDirectory())file=path.join(file,"index.html");
    res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream"});
    res.end(await readFile(file));
  }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base=`http://127.0.0.1:${server.address().port}/devotional/`;
const browser=await chromium.launch({headless:true,...(process.env.PANCHANG_BROWSER?{executablePath:process.env.PANCHANG_BROWSER}:{})});
const tromso={id:"public-tromso-fixture",name:"Tromsø, Norway (synthetic)",latitude:69.6492,longitude:18.9553,altitude:0,timezone:"Europe/Oslo",timezoneOffset:120,source:"search"};
const delhi={id:"delhi",name:"Delhi, India",latitude:28.6139,longitude:77.209,altitude:216,timezone:"Asia/Kolkata",timezoneOffset:330};
const languages=["en","hi","mr","gu","bn","pa","te","kn","ml","ta"];

// Actual delayed primary/alternate module imports exercise the loading gate,
// fail-closed boot, retry, and genuine keyboard entry without modifying the
// product or its astronomical calculations. Keep the original probes below.
function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return {promise,release};
}
function bounded(promise,label) {
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+" timed out")),30000);})]).finally(()=>clearTimeout(timer));
}
const calendarControls = "[data-calendar-navigation] :is(button,select,input)";
async function disabledCalendar(page) {
  const controls=page.locator(calendarControls);
  assert.equal(await controls.count(),5);
  assert.equal(await page.locator(calendarControls+":disabled").count(),5);
  const year=page.locator("[data-calendar-year]");
  const initial=await year.inputValue();
  await year.evaluate(field=>field.focus());
  assert.equal(await year.evaluate(field=>document.activeElement===field),false);
  await page.getByRole("button",{name:"Back to month dates",exact:true}).press("Enter");
  assert.equal(await page.locator("[data-calendar-navigation]").evaluate(group=>document.activeElement===group),true);
  await page.keyboard.type("2026");
  assert.equal(await year.inputValue(),initial,"Disabled year must not accept early input.");
}
async function waitExactPolarCalendar(page,year) {
  await page.waitForFunction(year=>{
    const root=document.querySelector("[data-panchang-view=calendar]");
    const status=root?.querySelector("[data-panchang-status]");
    const yearInput=root?.querySelector("[data-calendar-year]");
    const monthInput=root?.querySelector("[data-calendar-month]");
    const first=root?.querySelector("[data-panchang-polar-day]");
    return root?.dataset.panchangReady==="ready" && yearInput?.value===String(year) && monthInput?.value==="6" &&
      !yearInput.disabled && !monthInput.disabled && status?.textContent.includes("0/30 dates calculated") &&
      first?.getAttribute("href")?.endsWith("panchang/?date="+year+"-06-01");
  },year,{timeout:30000});
  assert.equal(await page.locator(calendarControls+":enabled").count(),5);
  assert.match(await page.locator("[data-panchang-status]").innerText(),/0\/30 dates calculated; 30 sunrise-based dates unavailable; 0 calculation errors/);
  assert.equal(await page.locator(".abp-panchang-calendar__day.is-unavailable[data-panchang-polar-day]").count(),30);
  assert.equal(await page.locator("[data-calendar-tithi-marker]").count(),0);
  const date=new URL(page.url()).searchParams.get("date");
  assert.ok(date.startsWith(year+"-06-"),"The actual calendar URL must agree with the requested year and month");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
}
async function delayedCalendar(width) {
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
  await context.route("**/*",r=>r.request().url().startsWith(base)||r.request().url().startsWith("data:")?r.continue():r.abort());
  await context.addInitScript(state=>localStorage.setItem("abp-panchang-settings-v1",JSON.stringify({location:state,convention:"amanta"})),tromso);
  const primary=gate(),alternate=gate(),primarySeen=gate(),alternateSeen=gate();
  await context.route("**/assets/panchang/panchang-app.mjs",async r=>{primarySeen.release();await primary.promise;await r.abort();});
  await context.route("**/assets/panchang/panchang-app.retry.mjs",async r=>{alternateSeen.release();await alternate.promise;await r.continue();});
  const page=await context.newPage();
  try {
    await page.goto(base+"hindu-calendar/?date=2026-06-21",{waitUntil:"domcontentloaded"});
    await bounded(primarySeen.promise,"Primary calendar import");
    assert.equal(await page.locator("[data-panchang-view=calendar]").getAttribute("data-panchang-ready"),"loading");
    await disabledCalendar(page);
    primary.release();
    const retry=page.locator("[data-panchang-boot-retry]");
    await retry.waitFor();
    assert.equal(await page.locator("[data-panchang-view=calendar]").getAttribute("data-panchang-ready"),"error");
    assert.equal(await retry.isEnabled(),true);
    await disabledCalendar(page);
    await retry.press("Enter");
    await bounded(alternateSeen.promise,"Alternate calendar import");
    assert.equal(await page.locator("[data-panchang-view=calendar]").getAttribute("data-panchang-ready"),"loading");
    await disabledCalendar(page);
    alternate.release();
    await waitExactPolarCalendar(page,2026);
    await page.locator("[data-calendar-year]").fill("2027");
    await page.locator("[data-calendar-year]").press("Tab");
    await waitExactPolarCalendar(page,2027);
    await page.locator("[data-calendar-year]").fill("2026");
    await page.locator("[data-calendar-year]").press("Tab");
    await waitExactPolarCalendar(page,2026);
    await page.getByRole("button",{name:"Back to month dates",exact:true}).press("Enter");
    assert.equal(await page.locator("[data-calendar-month]").evaluate(field=>document.activeElement===field),true);
    console.log("PASS actual delayed calendar initialization, disabled early input, boot error/retry, year 2026→2027→2026, exact dated polar links and keyboard focus",width);
  } finally {primary.release();alternate.release();await context.close();}
}
async function noScriptCalendar() {
  const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:900}});
  await context.route("**/*",r=>r.request().url().startsWith(base)||r.request().url().startsWith("data:")?r.continue():r.abort());
  try {
    const page=await context.newPage();
    await page.goto(base+"hindu-calendar/?date=2026-06-21");
    assert.equal(await page.locator(calendarControls+":disabled").count(),5);
    assert.equal(await page.getByText("Monthly calendar calculations require JavaScript.",{exact:false}).isVisible(),true);
    const link=page.getByRole("link",{name:"Back to month dates",exact:true});
    assert.equal(await link.getAttribute("href"),"#abp-calendar-month");
    await link.press("Enter");
    await page.waitForURL(base+"hindu-calendar/?date=2026-06-21#abp-calendar-month",{waitUntil:"commit"});
    assert.equal(await page.locator("#abp-calendar-month").isVisible(),true);
    assert.equal(await page.getByRole("link",{name:"Daily Panchang",exact:true}).count(),1);
    console.log("PASS no-script calendar controls inactive with explicit explanation and intact native fallback links");
  }finally{await context.close();}
}
async function exhaustedCalendar() {
  const context=await browser.newContext({viewport:{width:320,height:900},serviceWorkers:"block"});
  await context.route("**/*",r=>r.request().url().startsWith(base)||r.request().url().startsWith("data:")?r.continue():r.abort());
  await context.route("**/assets/panchang/panchang-app.mjs",r=>r.abort());
  await context.route("**/assets/panchang/panchang-app.retry.mjs",r=>r.abort());
  const page=await context.newPage();
  try {
    await page.goto(base+"hindu-calendar/?date=2026-06-21");
    const retry=page.locator("[data-panchang-boot-retry]");
    await retry.waitFor();
    await retry.press("Enter");
    await page.waitForFunction(()=>document.querySelector("[data-panchang-view=calendar]")?.dataset.panchangReady==="error"&&!document.querySelector("[data-panchang-boot-retry]"),null,{timeout:30000});
    await disabledCalendar(page);
    assert.equal(await page.getByRole("link",{name:"Daily Panchang",exact:true}).count(),1);
    console.log("PASS exhausted calendar import remains fail-closed with accessible group and navigation links");
  }finally{await context.close();}
}

async function civilBoundaryBrowser(width, location, convention, dates, skippedDate) {
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
  await context.route("**/*",r=>r.request().url().startsWith(base)||r.request().url().startsWith("data:")?r.continue():r.abort());
  await context.addInitScript(state=>localStorage.setItem("abp-panchang-settings-v1",JSON.stringify(state)),{location,convention});
  const page=await context.newPage();
  const status=page.locator("[data-panchang-status]").first();
  const awaitState=state=>page.waitForFunction(state=>document.querySelector("[data-panchang-status]")?.dataset.state===state,state,{timeout:30000});
  try {
    // Both valid neighboring civil dates must be usable in the actual daily route.
    for (const date of dates) {
      await page.goto(base+"panchang/?date="+date);
      await page.waitForFunction(date=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready"&&document.querySelector("[data-panchang-date]")?.value===date&&document.querySelector("[data-panchang-tithis] li"),date,{timeout:30000});
      assert.equal(await page.locator("[data-panchang-date]").inputValue(),date);
      assert.ok(await page.locator("[data-panchang-tithis] li").count()>0);
      assert.ok(await page.locator("[data-panchang-muhurtas] dt").count()>0);
      assert.doesNotMatch(await page.locator("[data-panchang-field=sunrise]").first().innerText(),/Not available|Does not occur/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    if (skippedDate) {
      await page.goto(base+"panchang/?date="+skippedDate);
      await awaitState("unsupported");
      assert.match(await status.innerText(),/Civil date does not exist/);
      assert.equal(await status.getAttribute("lang"),"en");
      assert.equal(await page.getByRole("button",{name:"Retry calculation",exact:true}).count(),0);
      assert.equal(await page.locator("[data-panchang-tithis] li,[data-panchang-muhurtas] dt,[data-panchang-festivals] li").count(),0);
    }
    // The actual calendar displays exactly the expected usable/absent dates.
    await page.goto(base+"hindu-calendar/?date="+dates[0]);
    await page.waitForFunction(({date,state})=>document.querySelector("[data-panchang-status]")?.dataset.state===state&&[...document.querySelectorAll("a.abp-panchang-calendar__day")].some(a=>a.getAttribute("href")?.endsWith("panchang/?date="+date)),{date:dates[0],state:skippedDate?"partial":"ready"},{timeout:30000});
    if (skippedDate) {
      assert.match(await status.innerText(),/30\/31 dates calculated; 0 sunrise-based dates unavailable; 0 calculation errors; 1 nonexistent local civil date/);
      const skipped=page.locator("[data-panchang-skipped-day]");
      assert.equal(await skipped.count(),1);
      assert.match(await skipped.innerText(),/Civil date does not exist/);
      assert.equal(await skipped.getAttribute("href"),null);
      assert.equal(await skipped.locator("[data-calendar-festival],[data-calendar-tithi-marker],[data-calendar-review-marker]").count(),0);
    } else assert.equal(await page.locator(".abp-panchang-calendar__day.is-unavailable").count(),0);
    for(const date of dates) assert.equal(await page.locator("a.abp-panchang-calendar__day[href$='panchang/?date="+date+"']").count(),1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    // Gregorian conversion uses the same source and must not leak stale
    // results on a deterministic nonexistent date.
    await page.goto(base+"date-converter/?date="+dates[1]);
    await page.waitForFunction(date=>document.querySelector("[data-panchang-view=converter]")?.dataset.panchangReady==="ready"&&document.querySelector("[data-convert-gregorian]")?.value===date,dates[1],{timeout:30000});
    await page.locator("[data-convert-gregorian-button]").click();
    await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.textContent==="Date conversion complete.",null,{timeout:30000});
    assert.ok(await page.locator("[data-converter-output]").isVisible());
    if(skippedDate) {
      await page.locator("[data-convert-gregorian]").fill(skippedDate);
      await page.locator("[data-convert-gregorian-button]").click();
      await awaitState("unsupported");
      assert.match(await status.innerText(),/Civil date does not exist/);
      assert.equal(await page.locator("[data-converter-output]").isVisible(),false);
    }
    console.log("PASS actual civil boundaries, calendar and converter",width,location.timezone,convention);
  } finally {await context.close();}
}
async function lunarEraBrowser(width,convention) {
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
  await context.route("**/*",r=>r.request().url().startsWith(base)||r.request().url().startsWith("data:")?r.continue():r.abort());
  await context.addInitScript(state=>localStorage.setItem("abp-panchang-settings-v1",JSON.stringify(state)),{location:delhi,convention});
  const page=await context.newPage();
  const value=label=>page.locator("dt").filter({hasText:label}).locator("xpath=following-sibling::dd[1]").textContent();
  try {
    for(const [date,expected] of [["2026-03-19","2083"],["2027-04-06","2083"],["2027-04-07","2084"]]){
      await page.goto(base+"panchang/?date="+date);
      await page.waitForFunction(date=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready"&&document.querySelector("[data-panchang-date]")?.value===date&&document.querySelector("[data-panchang-tithis] li"),date,{timeout:30000});
      assert.equal(await value("Vikram Samvat (Chaitradi lunar)"),expected);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    await page.goto(base+"panchang/?date=2029-04-14");
    await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready"&&document.querySelector("[data-panchang-tithis] li"),null,{timeout:30000});
    assert.match(await value("Chaitradi lunar era"),/Unavailable:.*intercalation/);
    assert.equal(await page.locator("dt").filter({hasText:"Vikram Samvat (Chaitradi lunar)"}).count(),0);
    await page.goto(base+"date-converter/?date=2029-04-14");
    await page.waitForFunction(()=>document.querySelector("[data-panchang-view=converter]")?.dataset.panchangReady==="ready",null,{timeout:30000});
    await page.locator("[data-convert-gregorian]").fill("2029-04-14");
    await page.locator("[data-convert-gregorian-button]").click();
    await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="partial",null,{timeout:30000});
    assert.match(await page.locator("[data-panchang-status]").first().innerText(),/Chaitradi lunar era requires review/);
    assert.match(await value("Chaitradi lunar era"),/Unavailable:.*intercalation/);
    assert.ok(await page.locator("[data-converter-output]").isVisible());
    await page.locator('input[name="abp-converter-mode"][value="hindu"]').check();
    await page.locator("[data-hindu-year]").fill("2086");
    await page.locator("[data-hindu-month]").selectOption("0");
    await page.locator("[data-hindu-paksha]").selectOption("Shukla");
    await page.locator("[data-hindu-tithi]").fill("1");
    await page.locator("[data-convert-hindu-button]").click();
    await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="partial"&&document.querySelector("[data-panchang-status]")?.textContent.includes("lunar-era dates require review"),null,{timeout:90000});
    assert.match(await page.locator("[data-panchang-status]").first().innerText(),/Search incomplete/);
    assert.equal(await page.locator("[data-converter-matches] a[href$='2029-04-14']").count(),0);
    console.log("PASS actual Chaitradi lunar era daily, held Gregorian and reverse converter",width,convention);
  } finally { await context.close(); }
}
const sao={id:"public-sao-fixture",name:"São Paulo (synthetic)",latitude:-23.5505,longitude:-46.6333,altitude:0,timezone:"America/Sao_Paulo",timezoneOffset:-120,source:"search"};
const apia={id:"public-apia-fixture",name:"Apia (synthetic)",latitude:-13.8333,longitude:-171.75,altitude:0,timezone:"Pacific/Apia",timezoneOffset:840,source:"search"};
try{
 await delayedCalendar(320);
 await delayedCalendar(1440);
 await noScriptCalendar();
 await exhaustedCalendar();
 for(const width of [320,1440]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
  await context.route("**/*",route=>route.request().url().startsWith(base)||route.request().url().startsWith("data:")?route.continue():route.abort());
  await context.addInitScript(state=>{localStorage.setItem("abp-panchang-settings-v1",JSON.stringify({location:state,convention:"amanta"}));},tromso);
  const page=await context.newPage();
  const status=page.locator("[data-panchang-status]").first();
  const awaitState=state=>page.waitForFunction(state=>document.querySelector("[data-panchang-status]")?.dataset.state===state,state,{timeout:30000});
  await page.goto(base+"panchang/?date=2026-06-21");
  await awaitState("unsupported");
  assert.match(await status.innerText(),/Sunrise-based Panchang unavailable/);
  assert.equal(await status.getAttribute("lang"),"en");
  assert.equal(await status.getAttribute("role"),"status");
  assert.equal(await status.getAttribute("aria-live"),"polite");
  assert.equal(await page.getByRole("button",{name:"Retry calculation",exact:true}).count(),0);
  for(const field of ["sunrise","sunset"])assert.match(await page.locator(`[data-panchang-field="${field}"]`).first().innerText(),/Does not occur/);
  for(const field of ["moonrise","moonset"])assert.doesNotMatch(await page.locator(`[data-panchang-field="${field}"]`).first().innerText(),/Does not occur|Not available/);
  assert.equal(await page.locator("[data-panchang-tithis] li").count(),0);
  assert.equal(await page.locator("[data-panchang-festivals] li").count(),0);
  assert.equal(await page.locator("[data-panchang-muhurtas] dt").count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(width===320){
    await page.waitForFunction(()=>typeof window.abpI18n?.applyLanguage==="function");
    for(const language of languages){
      await page.evaluate(async language=>{await window.abpI18n.ready;await window.abpI18n.applyLanguage(language);},language);
      assert.equal(await status.getAttribute("lang"),"en",language+" fallback announced as English");
      assert.match(await status.innerText(),/Sunrise-based Panchang unavailable/);
    }
    await page.evaluate(()=>window.abpI18n.applyLanguage("en"));
  }
  // Switch to ordinary city within the same document: no stale unsupported state.
  await page.evaluate(async ({base,location})=>{const mod=await import(base+"assets/panchang/settings.mjs");mod.saveSettings({location,convention:"amanta"});},{base,location:delhi});
  await awaitState("ready");
  assert.ok(await page.locator("[data-panchang-tithis] li").count()>0);
  assert.equal(await status.getAttribute("lang"),null);
  // Return to polar location and winter date; stale normal ritual fields cleared.
  await page.evaluate(async ({base,location})=>{const mod=await import(base+"assets/panchang/settings.mjs");mod.saveSettings({location,convention:"amanta"});},{base,location:tromso});
  await page.locator("[data-panchang-date]").fill("2026-12-21");
  await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="unsupported" && document.querySelector("[data-panchang-field=moonrise]")?.textContent.includes("Does not occur"),null,{timeout:30000});
  for(const field of ["sunrise","sunset","moonrise","moonset"])assert.match(await page.locator(`[data-panchang-field="${field}"]`).first().innerText(),/Does not occur/);
  assert.equal(await page.locator("[data-panchang-tithis] li,[data-panchang-muhurtas] dt,[data-panchang-festivals] li").count(),0);
  await page.goto(base+"hindu-calendar/?date=2026-06-21");
  // Month controls may default to current month; explicitly select June 2026.
  await page.locator("[data-calendar-year]").fill("2026");
  await page.locator("[data-calendar-month]").selectOption("6");
  await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.textContent.includes("0/30 dates calculated"),null,{timeout:30000});
  assert.match(await status.innerText(),/0\/30 dates calculated; 30 sunrise-based dates unavailable; 0 calculation errors/);
  assert.equal(await page.locator(".abp-panchang-calendar__day.is-unavailable[data-panchang-polar-day]").count(),30);
  assert.match(await page.locator("[data-panchang-polar-day]").first().getAttribute("href"),/panchang\/\?date=2026-06-01/);
  assert.equal(await page.locator("[data-calendar-tithi-marker]").count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await context.close();
  console.log("PASS polar daily/ordinary recovery/winter/monthly and honest English fallback",width);
 }
 console.log("PASS all ten interface languages explicit English fallback and two responsive widths; no fabricated timings");
 for(const [width,location,convention] of [[320,sao,"amanta"],[390,sao,"purnimanta"],[1440,sao,"amanta"],[320,apia,"purnimanta"],[390,apia,"amanta"],[1440,apia,"purnimanta"]]){
   await civilBoundaryBrowser(width,location,convention,location===sao?["2018-11-03","2018-11-04"]:["2011-12-29","2011-12-31"],location===apia?"2011-12-30":null);
 }

 await lunarEraBrowser(320,"amanta");
 await lunarEraBrowser(1440,"purnimanta");
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
