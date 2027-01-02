import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const engine=process.env.ENGINE,base="https://ashishbharani.github.io/devotional/";
const browser=await ({chromium,firefox,webkit}[engine]).launch();
const ready=p=>p.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready",null,{timeout:60000});
const data=async p=>Object.fromEntries(await Promise.all(["location","date","sunrise","moonrise","moonset"].map(async x=>[x,(await p.locator("[data-panchang-field='"+x+"']").first().innerText()).trim()])));
try{for(const width of [320,1440]){
 const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce",serviceWorkers:"block"});
 await ctx.route("**/*",r=>{const q=r.request();return q.url().startsWith(base)&&["GET","HEAD"].includes(q.method())&&q.resourceType()!=="media"&&!/\.(mp3|m4a|aac|ogg|oga|wav|flac|opus|mp4|webm)(?:[?#]|$)/i.test(q.url())?r.continue():r.abort()});
 const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
 try{
  const res=await p.goto(base+"panchang/?date=2026-10-03");assert.equal(res.status(),200);await ready(p);
  const original=await data(p);assert.match(original.location,/Delhi/);assert.equal(original.date.replaceAll(",",""),"Saturday 3 October 2026");assert.equal(await p.locator("[data-panchang-date]").inputValue(),"2026-10-03");assert.equal(new URL(p.url()).searchParams.get("date"),"2026-10-03");assert.match(original.sunrise,/\d+:\d{2}/);
  const settings=p.locator("[data-hdc-panchang-settings]").first();if(!await settings.evaluate(e=>e.open))await settings.locator(":scope > summary").press("Enter");
  await p.locator("[data-panchang-location]").fill("Mumbai, Maharashtra");
  await p.waitForFunction(()=>document.querySelector("[data-panchang-field='location']")?.textContent.includes("Mumbai"));await ready(p);
  const city=await data(p);assert.match(city.location,/Mumbai/);assert.notEqual(city.sunrise,original.sunrise);
  await p.locator("[data-panchang-date]").fill("2026-01-10");await p.locator("[data-panchang-date]").dispatchEvent("change");
  await p.waitForFunction(()=>document.querySelector("[data-panchang-field='date']")?.textContent.replaceAll(",","").includes("10 January 2026"));await ready(p);
  const changedDate=await data(p);assert.equal(changedDate.date.replaceAll(",",""),"Saturday 10 January 2026");assert.equal(await p.locator("[data-panchang-date]").inputValue(),"2026-01-10");assert.match(changedDate.location,/Mumbai/);assert.match(await p.locator("[data-panchang-tithis]").innerText(),/Vriddhi/);assert.notDeepEqual([city.moonrise,city.moonset],[changedDate.moonrise,changedDate.moonset]);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"daily horizontal overflow");
  assert.equal(new URL(p.url()).searchParams.get("date"),"2026-01-10");
  await p.goto(base+"hindu-calendar/?date=2026-10-03");await ready(p);assert.equal(await p.locator(".abp-panchang-calendar__card").count(),31);assert.equal(await p.locator("[data-calendar-month]").inputValue(),"10");assert.equal(await p.locator("[data-panchang-location]").inputValue(),"Mumbai, Maharashtra");
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"calendar horizontal overflow");
  assert.deepEqual(errors,[]);console.log("PANCHANG_CROSS_ENGINE_PASS "+JSON.stringify({engine,width,original,city,changedDate,calendarDays:31}));
 }finally{await ctx.close();}
}}finally{await browser.close();}
