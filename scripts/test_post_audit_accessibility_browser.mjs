/* Post-audit regression: real calculated labels, scrollable legal table, and
   hit-tested catalogue actions. No credentials or external requests. */
import assert from "node:assert/strict";
import {captureResponsiveFailure} from "./qa-responsive-evidence.mjs";
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.HDC_PLAYWRIGHT || "playwright");
const root = resolve(process.env.HDC_SITE_DIR || "site"), prefix = "/devotional/";
const mime = {".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp",".png":"image/png",".woff2":"font/woff2",".wasm":"application/wasm"};
const server = createServer((req,res) => {
  const url = new URL(req.url,"http://localhost");
  if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
  const relative = decodeURIComponent(url.pathname.slice(prefix.length));
  const file = resolve(root,!relative||relative.endsWith("/") ? relative+"index.html" : relative);
  if (!file.startsWith(root+sep)) return res.writeHead(403).end();
  try { if (!statSync(file).isFile()) return res.writeHead(404).end(); } catch { return res.writeHead(404).end(); }
  res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream"});
  createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base = "http://127.0.0.1:"+server.address().port+prefix;
let browser;
const widths=(process.env.HDC_A11Y_WIDTHS||"320,390,1440").split(",").map(Number);
const launch=()=>chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const screenshots = process.env.HDC_A11Y_SCREENSHOTS;
if(screenshots) await mkdir(screenshots,{recursive:true});
const ready = p=>p.waitForFunction(()=>document.querySelector("[data-panchang-status]")?.dataset.state==="ready",null,{timeout:60000});
const overflow = p=>p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
const open = async(p,route)=>assert((await p.goto(base+route,{waitUntil:"domcontentloaded"})).ok(),route);
function noSplit(el) {
  const rects = [];
  for (const n of el.childNodes) {
    if (n.nodeType!==Node.TEXT_NODE) continue;
    for (const m of n.textContent.matchAll(/\S+/gu)) {
      const r = document.createRange();
      r.setStart(n,m.index); r.setEnd(n,m.index+m[0].length);
      rects.push([m[0],new Set([...r.getClientRects()].map(x=>Math.round(x.y))).size]);
    }
  }
  return {text:el.textContent,words:rects,width:el.clientWidth,scroll:el.scrollWidth};
}
async function legal(page,label) {
  await open(page,"legal/privacy/");
  const region=page.getByRole("region",{name:/Processing choices at a glance/});
  await region.waitFor({state:"visible"});
  assert.equal(await region.locator("table tr").count(),8,label+" intact rows and headings");
  assert.equal(await region.locator("table thead th").count(),3,label+" intact column headers");
  assert.equal(await region.locator("table td").count(),21,label+" intact data cells");
  assert.equal(await region.getAttribute("tabindex"),"0");
  await region.focus();
  await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab");
  assert(await region.evaluate(e=>document.activeElement===e),label+" actual keyboard re-enters region");
  assert(await region.evaluate(e=>{const s=getComputedStyle(e);return parseFloat(s.outlineWidth)>=2&&s.outlineStyle!=="none";}),label+" keyboard focus ring");
  const g=await region.evaluate(e=>({w:e.clientWidth,sw:e.scrollWidth,innerScrollers:[...e.querySelectorAll(".md-typeset__scrollwrap")].filter(x=>getComputedStyle(x).overflowX==="auto"&&x.scrollWidth>x.clientWidth+1).length}));
  assert.equal(g.innerScrollers,0,label+" no nested keyboard-inaccessible scroller");
  if(g.sw>g.w+2){
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(()=>document.querySelector(".abp-policy-table-scroll").scrollLeft>0,null,{timeout:5000});
    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(()=>document.querySelector(".abp-policy-table-scroll").scrollLeft===0,null,{timeout:5000});
  }
  assert(await overflow(page)<=1,label+" no page overflow");
  console.log("PASS legal region",label,JSON.stringify(g));
}
const exactValues=new Map();
async function daily(page,label,date="2026-12-22") {
  await open(page,"panchang/?date="+date); await ready(page);
  const cards=page.locator(".hdc-panchang-glance dd");
  const rec=await cards.evaluateAll(els=>els.map(e=>e.textContent));
  assert.equal(rec.length,3);
  assert.equal(rec[1],date==="2026-12-22"?"Shukla Trayodashi":"Krishna Trayodashi",label+" audited real tithi");
  if(date==="2026-04-15") assert.equal(rec[2],"Purva Bhadrapada",label+" long Nakshatra");
  if(!exactValues.has(date)) exactValues.set(date,rec);
  assert.deepEqual(rec,exactValues.get(date),label+" responsive CSS does not change values");
  const measures=[];
  for(const card of await cards.all()){
    const m=await card.evaluate(noSplit); measures.push(m);
    assert(m.words.every(([,n])=>n<=1),label+" never splits a sacred word: "+JSON.stringify(m));
    assert(m.scroll<=m.width+1,label+" value fits card");
  }
  assert(await overflow(page)<=1,label+" no page overflow");
  if(screenshots){
    await page.screenshot({path:screenshots+"/daily-"+date+"-"+label+".png"});
  }
  console.log("PASS Panchang glance",date,label,JSON.stringify(measures));
}
async function calendar(page,label){
  await open(page,"hindu-calendar/?date=2026-12-22");await ready(page);
  const group=page.getByRole("group",{name:"Hindu monthly calendar",exact:true});
  assert.equal(await group.count(),1,label+" named semantic group");
  const cards=group.locator(".abp-panchang-calendar__card");
  assert.equal(await cards.count(),31,label+" actual month computed");
  const link=group.locator("a[href*='date=2026-12-22']");
  assert.equal(await link.count(),1); assert.match(await link.getAttribute("aria-label"),/Nakshatra/);
  const summary=link.locator("..").locator("summary").first();
  await summary.focus(); await page.keyboard.press("Enter");
  assert(await summary.locator("..").evaluate(e=>e.open),label+" accessible disclosure opened");
  await page.keyboard.press("Enter");
  assert(!(await summary.locator("..").evaluate(e=>e.open)),label+" accessible disclosure closed");
  await link.focus(); await page.keyboard.press("Enter");
  await page.waitForURL("**/panchang/?date=2026-12-22"); await ready(page);
  assert.equal(await page.locator("[data-panchang-date]").inputValue(),"2026-12-22");
  assert(await overflow(page)<=1);
  console.log("PASS actual calendar",label,31);
}
const ganesha="categories/01-deities-sub-deities-and-divine-forms/ganesha/";
async function hitTest(locator,label,touch) {
  await locator.evaluate(e=>e.scrollIntoView({block:"center",inline:"center"}));
  await locator.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const r=await locator.evaluate((e,touch)=>{
    const b=e.getBoundingClientRect();
    // The 44px touch targets must expose their central square. A compact
    // 26px fine-pointer control intentionally has rounded corners, so check
    // its central axes and dimensions rather than require square corners.
    const points=touch?[[-11,-11],[0,-11],[11,-11],[-11,0],[0,0],[11,0],[-11,11],[0,11],[11,11]]:[[0,-11],[-11,0],[0,0],[11,0],[0,11]];
    return {w:b.width,h:b.height,points:points.map(([x,y])=>{const hit=document.elementFromPoint(b.x+b.width/2+x,b.y+b.height/2+y);return e===hit||e.contains(hit)})};
  },touch);
  assert(r.w>=(touch?43.5:24)&&r.h>=(touch?43.5:24),label+" target size "+JSON.stringify(r));
  assert(r.points.every(Boolean),label+" unobscured central target "+JSON.stringify(r));
}
async function literalUiLabels(browser) {
  const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  const markup = '<b data-dhc-sink-probe>Literal & अक्षर</b>';
  const attribute = '" data-dhc-sink-attr="';
  const textKeys = new Set(["language","localTranslationScope","titleTransliterationNote","readingAccessibility","textSize","comfortableReading","comfortableReadingHint","displayOptions","highContrast","highContrastHint","readableSpacing","spacingHint","underlineLinks","underlineHint","stopAnimations","motionHint","disableShortcuts","shortcutsHint","reset","done","menu","none"]);
  const attributeKeys = new Set(["close","normalText","largeText","largerText","largestText"]);
  try {
    await page.route("**/*", async route => {
      const url = route.request().url();
      if (!url.startsWith(base)) return route.abort();
      if (url !== base + "assets/i18n.json") return route.continue();
      const response = await route.fetch();
      const data = await response.json();
      data.localeNames.en = markup;
      for (const section of data.sections) section.keys.forEach((key,index) => {
        if (textKeys.has(key)) section.values.en[index] = markup;
        if (attributeKeys.has(key)) section.values.en[index] = attribute;
      });
      return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(data)});
    });
    await open(page,ganesha);
    await page.waitForFunction(() => window.abpI18n?.t("language") === '<b data-dhc-sink-probe>Literal & अक्षर</b>');
    await page.locator(".abp-menu-toggle").click();
    assert.equal(await page.locator(".abp-menu-toggle").getAttribute("aria-expanded"),"true");
    await page.locator("#abp-navigation.is-open .hdc-mobile-utilities .abp-language-btn").click();
    const language = page.locator(".abp-language-dialog");
    await language.waitFor();
    assert.equal(await language.locator("#abp-language-title").textContent(),markup);
    assert.equal(await language.locator('[data-lang="en"] span').textContent(),markup);
    assert.equal(await language.locator(".abp-language-dialog__close").getAttribute("aria-label"),attribute);
    assert.equal(await language.locator("[data-dhc-sink-probe],[data-dhc-sink-attr]").count(),0);
    await language.locator(".abp-language-dialog__close").click();
    await page.locator("#abp-navigation.is-open .abp-menu-close").click();
    assert.equal(await page.locator(".abp-menu-toggle").getAttribute("aria-expanded"),"false");
    await page.locator(".abp-a11y-btn").click();
    const panel = page.locator(".abp-a11y-dialog");
    await panel.waitFor();
    assert.equal(await panel.locator("#abp-a11y-title").textContent(),markup);
    assert.equal(await panel.locator('input[name="abp-size"][value="0"]').getAttribute("aria-label"),attribute);
    assert.equal(await panel.locator("[data-dhc-sink-probe],[data-dhc-sink-attr]").count(),0);
    await panel.locator("[data-close]").click();
    assert(await page.locator(".abp-a11y-btn").evaluate(el=>document.activeElement===el));
    const empty=await page.evaluate(() => {
      const table=document.createElement("table");
      table.className="abp-table";
      const cell=table.insertRow().insertCell();
      cell.className="is-empty";
      document.body.append(table);
      window.abpEnhanceTables();
      return {text:cell.querySelector(".abp-sr").textContent,injected:cell.querySelectorAll("[data-dhc-sink-probe],[data-dhc-sink-attr]").length};
    });
    assert.deepEqual(empty,{text:markup,injected:0});
    console.log("PASS local synthetic translation values remain literal across dialogs, attributes and table labels");
  } finally { await page.close(); }
}
try {
  browser=await launch();
  await literalUiLabels(browser);
  await browser.close(); browser=null;
  for(const width of widths) for(const mode of ["light","dark"]) for(const text of [0,3]) {
    if(browser)await browser.close();
    browser=await launch();
    const label=width+"-"+mode+"-"+text;
    const touch=width<768;
    const p=await browser.newPage({viewport:{width,height:width===320?700:900},hasTouch:touch,isMobile:touch,serviceWorkers:"block",reducedMotion:"reduce"});
    try{
    const errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await p.addInitScript(({mode,text})=>{localStorage.setItem("dhc-blend-display",mode);localStorage.setItem("abp-a11y",JSON.stringify({text,motion:true}))},{mode,text});
    await daily(p,label);
    assert.equal(await p.locator("body").getAttribute("data-md-color-scheme"),mode==="dark"?"abp-dark":"abp-light",label+" actual active color mode");
    await daily(p,label,"2026-04-15");
    await legal(p,label);
    // Independently exercise populated month and keyboard navigation at both ends.
    if((width===320&&mode==="light"&&text===0)||(width===1440&&mode==="dark"&&text===3))await calendar(p,label);
    if(text===0) {
      await open(p,ganesha);
      const row=p.locator("tr:has(.abp-feedback-report):has(.abp-favourite)").first();
      await row.waitFor();
      if(touch&&width===320&&mode==="light"){
        // On the audited narrow viewport, distinguish a target hidden at the
        // viewport boundary from an intrinsically undersized clickable target.
        const axePath=process.env.HDC_AXE_PATH;
        let targets=[];
        if(axePath){
          await p.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
          await p.waitForFunction(()=>scrollY===0);
          await p.waitForTimeout(650);
          await p.addScriptTag({path:axePath});
          targets=await p.evaluate(async()=>{const a=await axe.run({runOnly:{type:"rule",values:["target-size"]}});return a.violations.flatMap(v=>v.nodes.map(n=>n.target[0]))});
          console.log("axe target-size flags at initial viewport",targets.length);
        }
        // Always recheck the two previously reported rows independently of axe.
        targets=[...new Set([...targets,...["HDL2-CWID-FBA66DBFF5639DDE1591","HDL2-CWID-462AE186830332EF3894"].flatMap(id=>[".abp-feedback-report",".abp-favourite"].map(sel=>"#work-"+id+" "+sel))])];
        for(const sel of targets) await hitTest(p.locator(sel),label+" "+sel,true);
        const report=row.locator(".abp-feedback-report");
        // A real Tab arrival while the action is near the fixed dock must
        // leave the focus target visible, not just programmatically reachable.
        await report.focus(); await p.keyboard.press("Shift+Tab");
        await report.evaluate(e=>{
          const b=e.getBoundingClientRect(),dock=document.querySelector(".hdc-bottom-navigation").getBoundingClientRect();
          scrollBy({top:b.top-dock.top+8,behavior:"instant"});
        });
        await p.keyboard.press("Tab");
        await p.waitForFunction(()=>document.activeElement?.classList.contains("abp-feedback-report"));
        await p.waitForFunction(()=>{const e=document.activeElement,b=e.getBoundingClientRect();return b.bottom<=document.querySelector(".hdc-bottom-navigation").getBoundingClientRect().top-4});
        assert(await report.evaluate(e=>document.activeElement===e),"catalogue keyboard arrival is visible");
        await report.tap(); await p.locator(".abp-feedback-dialog[open]").waitFor();
        await p.keyboard.press("Escape"); await p.locator(".abp-feedback-dialog[open]").waitFor({state:"hidden"});
        const save=row.locator(".abp-favourite"), state=await save.getAttribute("aria-pressed");
        await save.tap(); await p.waitForFunction(({id,old})=>document.querySelector('#work-'+id+' .abp-favourite')?.getAttribute("aria-pressed")!==old,{id:(await row.getAttribute("id")).replace("work-",""),old:state});
        await save.tap(); await p.waitForFunction(({id,old})=>document.querySelector('#work-'+id+' .abp-favourite')?.getAttribute("aria-pressed")===old,{id:(await row.getAttribute("id")).replace("work-",""),old:state});
        console.log("PASS all reported/scoped controls",targets.length,"and guest touch interactions");
      }
      for(const sel of [".abp-feedback-report",".abp-favourite"])await hitTest(row.locator(sel),label+" "+sel,touch);
      if(process.env.HDC_AXE_PATH&&(width===320||width===1440)&&mode==="light"){
        for(const [route,rule] of [["legal/privacy/","scrollable-region-focusable"],["hindu-calendar/","aria-prohibited-attr"]]){
          await open(p,route);if(route==="hindu-calendar/")await ready(p);
          await p.addScriptTag({path:process.env.HDC_AXE_PATH});
          const failures=await p.evaluate(async rule=>(await axe.run({runOnly:{type:"rule",values:[rule]}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),rule);
          assert.deepEqual(failures,[],label+" axe "+rule);
        }
      }
    }
    assert.deepEqual(errors,[],label+" page errors");
    }catch(e){await captureResponsiveFailure(p,"a11y-"+label,e);throw e;}finally{await p.close();}
  }
  if(browser)await browser.close();
  browser=await launch();
  const nojs=await browser.newPage({viewport:{width:320,height:700},isMobile:true,hasTouch:true,javaScriptEnabled:false,serviceWorkers:"block"});
  await nojs.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await legal(nojs,"320-noJS"); await nojs.close();
  console.log("PASS all",widths.length*4,"selected responsive theme/text combinations and no-JavaScript legal table");
}finally{if(browser)await browser.close();server.close();}
