/* Exercise the approved HTML entry point and real MkDocs destinations, with no remote dependencies. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.HDC_PLAYWRIGHT || "playwright");
const build = resolve(process.env.HDC_SITE_DIR || "site");
const mime = {".html":"text/html;charset=utf-8", ".css":"text/css", ".js":"text/javascript", ".json":"application/json",
  ".webp":"image/webp", ".png":"image/png", ".svg":"image/svg+xml", ".webmanifest":"application/manifest+json", ".xml":"application/xml"};
const prefix = "/devotional/";
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
  const local = decodeURIComponent(url.pathname.slice(prefix.length));
  const filename = resolve(build, !local || local.endsWith("/") ? local + "index.html" : local);
  if (!filename.startsWith(build + sep)) return res.writeHead(404).end();
  try {
    if (!statSync(filename).isFile()) return res.writeHead(404).end();
  } catch { return res.writeHead(404).end(); }
  res.writeHead(200, {"Content-Type":mime[extname(filename)] || "application/octet-stream"});
  createReadStream(filename).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + prefix;
const browser = await chromium.launch({executablePath:process.env.HDC_CHROME || undefined});
try {
  for (const width of [320,390,1440]) {
    const p = await browser.newPage({viewport:{width,height:900}, serviceWorkers:"block"});
    const errors=[];
    p.on("pageerror", e=>errors.push(e.message));
    await p.route("**/*", r=>r.request().url().startsWith(base) ? r.continue() : r.abort());
    await p.goto(base,{waitUntil:"domcontentloaded"});
    assert(await p.locator("html[data-living-light-home]").isVisible());
    const hero = p.locator(".temple-shot img");
    await hero.evaluate(async e=>{await e.decode()});
    assert.equal(await hero.evaluate(e=>e.naturalWidth),1672);
    assert.equal(await p.locator('link[rel=manifest]').getAttribute("href"),"manifest.webmanifest");
    for (const mode of ["soft","dark"]) {
      if (mode==="dark") {
        await p.locator("#screen-comfort").click();
        await p.locator("#light-mode").click();
        await p.keyboard.press("Escape");
      }
      for (const key of ["darshan","find","library","reader","panchang"]) {
        await p.locator('.tabs a[href="#'+key+'"]').click();
        await p.waitForFunction(k=>document.documentElement.dataset.roomActive===k,key);
        assert.equal(await p.locator('.tabs a[aria-current]').getAttribute("href"),"#"+key);
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+" "+mode+" "+key);
      }
    }
    assert.deepEqual(errors,[]);
    await p.close();
  }
  const p = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  await p.route("**/*", r=>r.request().url().startsWith(base) ? r.continue() : r.abort());
  await p.goto(base);
  await p.locator("#diya").tap();
  assert.equal(await p.locator("#diya").getAttribute("aria-pressed"),"true");
  const t=await p.evaluate(()=>new Promise((resolve,reject)=>{
    const words=document.getElementById("diya-status"),start=performance.now();
    const timeout=setTimeout(()=>reject(new Error(words.textContent)),14000);
    const obs=new MutationObserver(()=>{
      if(words.textContent==="The flower offering is complete."){
        clearTimeout(timeout);obs.disconnect();resolve(performance.now()-start);
      }
    });
    obs.observe(words,{childList:true});
    document.getElementById("temple-bell").click();
  }));
  assert(t>=9900 && t<=11700,t);
  await p.emulateMedia({reducedMotion:"reduce"});
  await p.locator("#temple-bell").tap();
  assert.equal(await p.locator(".petal-layer .petal").count(),0);
  await p.locator('.tabs a[href="#find"]').tap();
  await p.locator("#udhc-query").fill("Hanuman Chalisa");
  await p.locator("#udhc-query").press("Enter");
  await p.waitForURL(u=>u.pathname===prefix+"find/"&&u.searchParams.get("w")==="Hanuman Chalisa");
  await p.waitForFunction(()=>document.querySelector("#abp-q")?.value==="Hanuman Chalisa");
  assert(await p.locator(".sc-room-gateway .sc-enter-tool").isVisible());
  await p.goto(base+"library/");
  await p.locator(".sc-room-rail").getByRole("link",{name:"Bhagavad Gita"}).tap();
  await p.waitForURL(base+"reader/bhagavad-gita/");
  assert.equal(await p.locator("[data-book-contents] a").count(),18);
  await p.goto(base+"panchang/");
  assert(await p.locator("#abp-panchang-location-full").count());
  const calendarJump=p.locator('.sc-room-gateway a[aria-current="page"]').first();
  assert.equal(await calendarJump.evaluate(el=>new URL(el.href).hash),'#sc-main-tools');
  const full=await p.goto(base+"full-site-tools.html");
  assert(full.ok());
  assert(await p.locator('meta[name="robots"][content="noindex,follow"]').count());
  assert(await p.locator("#udhc-query").isVisible());
  console.log("PASS exact HTML home, working tools, original Reader, responsive layout and",Math.round(t),"ms offering");
} finally {
  await browser.close();
  server.close();
}
