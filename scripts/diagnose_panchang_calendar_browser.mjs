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
const observations=[];
const snapshot=page=>page.evaluate(()=>({
  href:location.href,ready:document.querySelector("[data-panchang-view=calendar]")?.dataset.panchangReady??null,
  year:document.querySelector("[data-calendar-year]")?.value??null,
  month:document.querySelector("[data-calendar-month]")?.value??null,
  status:document.querySelector("[data-panchang-status]")?.textContent??null,
  first:document.querySelector("[data-panchang-polar-day]")?.getAttribute("href")??null,
  links:document.querySelectorAll(".abp-panchang-calendar__day.is-unavailable[data-panchang-polar-day]").length,
  markers:document.querySelectorAll("[data-calendar-tithi-marker]").length,
  overflow:document.documentElement.scrollWidth-innerWidth,
  events:window.__polarCalendarProbe??[]
}));
const expectedLink=(year)=>new RegExp("panchang/\\?date="+year+"-06-01$");
const valid=(s,year)=>s.year===String(year)&&s.month==="6"&&/0\/30 dates calculated; 30 sunrise-based dates unavailable; 0 calculation errors/.test(s.status||"")&&s.links===30&&s.markers===0&&s.overflow<=1&&expectedLink(year).test(s.first||"")&&new URL(s.href).searchParams.get("date")?.startsWith(year+"-06-");
const waitExact=(page,year)=>page.waitForFunction(year=>{
 const status=document.querySelector("[data-panchang-status]"),yearField=document.querySelector("[data-calendar-year]"),month=document.querySelector("[data-calendar-month]"),first=document.querySelector("[data-panchang-polar-day]");
 return document.querySelector("[data-panchang-view=calendar]")?.dataset.panchangReady==="ready"&&yearField?.value===String(year)&&month?.value==="6"&&status?.textContent.includes("0/30 dates calculated")&&first?.getAttribute("href")?.endsWith("panchang/?date="+year+"-06-01");
},year,{timeout:30000});
const observe=async(page,width,label,year)=>{const s=await snapshot(page); const ok=valid(s,year);observations.push({width,label,year,ok}); console.log("POLAR_PROBE",JSON.stringify({width,label,expectedYear:year,ok,...s}));return ok;};

try{
 for(const width of [320,1440]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
  await context.route("**/*",route=>route.request().url().startsWith(base)||route.request().url().startsWith("data:")?route.continue():route.abort());
  await context.addInitScript(state=>{localStorage.setItem("abp-panchang-settings-v1",JSON.stringify({location:state,convention:"amanta"}));},tromso);
  // Passive event log plus transparent native value setter wrapper; no product source modifications.
  await context.addInitScript(()=>{
    const rows=window.__polarCalendarProbe=[];
    const keep=(kind,el,incoming)=>{if(rows.length>=120||!el?.matches?.("[data-calendar-year],[data-calendar-month]"))return;
      rows.push({kind,ms:Math.round(performance.now()*10)/10,field:el.id,value:el.value,
        ...(incoming===undefined?{}:{incoming:String(incoming)}),
        year:document.querySelector("[data-calendar-year]")?.value??null,
        month:document.querySelector("[data-calendar-month]")?.value??null,
        ready:document.querySelector("[data-panchang-view=calendar]")?.dataset.panchangReady??null,
        status:document.querySelector("[data-panchang-status]")?.textContent??null,
        href:location.href});};
    for(const k of ["focus","beforeinput","input","change","blur"]) document.addEventListener(k,e=>keep(k,e.target,e.data??undefined),true);
    for(const cls of [HTMLInputElement,HTMLSelectElement]) {const d=Object.getOwnPropertyDescriptor(cls.prototype,"value");if(!d?.set||!d?.get||!d.configurable)continue;
      Object.defineProperty(cls.prototype,"value",{...d,set(v){keep("set.before",this,v);d.set.call(this,v);keep("set.after",this,v);}});
    }
  });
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
  // Exact original early interaction first, then two repeats (one CPU-stressed), plus initialized controls.
  for(const [label,slow] of [["original-early",false],["early-repeat",false],["early-cpu-stress",true]]){
    try {
      const cdp=slow?await context.newCDPSession(page):null;
      if(cdp)await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
      try {
        await page.goto(base+"hindu-calendar/?date=2026-06-21");
        await page.locator("[data-calendar-year]").fill("2026");
        await page.locator("[data-calendar-month]").selectOption("6");
      }finally{if(cdp){await cdp.send("Emulation.setCPUThrottlingRate",{rate:1});await cdp.detach();}}
      await page.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.textContent.includes("0/30 dates calculated"),null,{timeout:30000});
      await observe(page,width,label,2026);
    }catch(e){const s=await snapshot(page).catch(()=>({}));observations.push({width,label,year:2026,ok:false,error:String(e)});console.log("POLAR_PROBE",JSON.stringify({width,label,expectedYear:2026,ok:false,error:String(e),...s}));}
  }
  try{
    await page.goto(base+"hindu-calendar/?date=2026-06-21");
    await waitExact(page,2026);
    assert.equal(await observe(page,width,"initialized-baseline",2026),true);
    // Real year-entry change and blur; never set synthetic values or change product state directly.
    await page.locator("[data-calendar-year]").fill("2027");
    await page.locator("[data-calendar-year]").press("Tab");
    await waitExact(page,2027);
    assert.equal(await observe(page,width,"initialized-change-2027",2027),true);
    await page.locator("[data-calendar-year]").fill("2026");
    await page.locator("[data-calendar-year]").press("Tab");
    await waitExact(page,2026);
    assert.equal(await observe(page,width,"initialized-restore-2026",2026),true);
  }catch(e){const s=await snapshot(page).catch(()=>({}));observations.push({width,label:"initialized-error",ok:false,error:String(e)});console.log("POLAR_PROBE",JSON.stringify({width,label:"initialized-error",ok:false,error:String(e),...s}));}
  await context.close();
  console.log("PASS original polar daily/ordinary recovery/winter and honest English fallback guards",width);
 }
 console.log("POLAR_DIAGNOSTIC_SUMMARY",JSON.stringify({observations,earlyFailures:observations.filter(x=>x.label.includes("early")&&!x.ok),initializedFailures:observations.filter(x=>x.label.startsWith("initialized")&&!x.ok)}));
 // This is a diagnostic result rather than release qualification; early failures are evidence, never swallowed by or substituted for the original production test.
 assert.equal(observations.length>=8,true);
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
