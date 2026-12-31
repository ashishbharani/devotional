import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const site = path.resolve(process.env.HDC_TEST_SITE || 'site');
const edition = JSON.parse(await readFile(new URL('../data/hdc-v15-edition.json', import.meta.url), 'utf8'));
const allCategories = `Browse All ${edition.category_count} Categories`;
const missingRoute = 'reader/bhagavad-gita/nonexistent-test-passage/';
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/devotional/')) return res.writeHead(404).end();
    if (url.pathname === '/devotional/' + missingRoute) {
      const body = await readFile(path.join(site, '404.html'));
      return res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end(body);
    }
    let file = path.resolve(site, decodeURIComponent(url.pathname.slice(12)));
    if (!file.startsWith(site + path.sep) && file !== site) return res.writeHead(403).end();
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.xml': 'text/xml' };
    let payload = await readFile(file);
    // Material's sitemap route keys need the exact loopback origin, including its assigned port.
    if (file === path.resolve(site, 'sitemap.xml')) {
      payload = payload.toString().replaceAll('https://ashishbharani.github.io/devotional/', base);
    }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    res.end(payload);
  } catch { console.error('Missing test asset:', req.url); res.writeHead(404).end('Not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/devotional/`;
const browser = await chromium.launch(process.env.HDC_NAV_CHROME ? {executablePath: process.env.HDC_NAV_CHROME} : {});

const data=JSON.parse(await readFile(new URL('../data/collection.json',import.meta.url),'utf8'));
const slugify=s=>s.toLowerCase().replaceAll("&"," and ").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80)||"section";
const expected=data.categories.map(c=>new URL("categories/"+String(c.num).padStart(2,"0")+"-"+slugify(c.title)+"/",base).href).sort();
assert.equal(expected.length,43);
const expectedSet=new Set(expected);assert.equal(expectedSet.size,43);
const report=[];
const safeMedia=/\.(?:mp3|wav|ogg|oga|opus|mp4|webm|m4a|flac|m3u8|mpd|aac|aiff|mid|midi|mov|vtt)(?:$|[?#])/i;
function emit(x){report.push(x);console.log("CATEGORY_CAUSAL",JSON.stringify(x));}
try{
 for(const width of [390,1440]){
  const c=await browser.newContext({viewport:{width,height:900},timezoneId:"UTC",serviceWorkers:"block"});
  await c.route("**/*",r=>{const a=r.request(),u=new URL(a.url()),h=a.headers();return u.origin===new URL(base).origin&&!safeMedia.test(u.pathname)&&!["media","track"].includes(a.resourceType())&&!/\b(?:audio|video)\//i.test(h.accept||"")?r.continue():r.abort()});
  await c.addInitScript(stamp=>{const D=Date;window.Date=class extends D{constructor(...args){super(...(args.length?args:[stamp]))}static now(){return stamp}};},Date.parse("2026-12-31T01:39:41Z"));
  const page=await c.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const snap=async tag=>{
   const result=await page.evaluate(()=>{
    const rows=Array.from(document.querySelectorAll('main a[href*="categories/"]'),a=>({url:a.href,raw:a.getAttribute("href"),text:a.textContent.trim().slice(0,150),bar:a.matches(".abp-catbars .abp-catbar"),festival:!!a.closest("[data-living-festival]"),attrs:[...a.attributes].map(x=>x.name),visible:!!a.getClientRects().length&&!a.closest("[hidden]")}));
    const bars=Array.from(document.querySelectorAll("main .abp-catbars > a.abp-catbar"),a=>({url:a.href,num:a.querySelector("[data-category-name]")?.dataset.categoryName}));
    const festival=document.querySelector("[data-living-season-evidence]")?.dataset.event??null;
    return {rows,bars,festival,hasIndex:document.querySelector(".abp-catbars")!==null,path:location.pathname};
   });
   const broad=[...new Set(result.rows.map(a=>a.url))].sort(),bars=result.bars.map(a=>a.url).sort();
   const extras=result.rows.filter(a=>!expectedSet.has(a.url));
   emit({width,tag,broad:broad.length,bars:bars.length,extras,festival:result.festival,categoryIDs:result.bars.map(a=>a.num),errors:errors.slice()});
   assert.deepEqual(bars,expected,"All 43 actual generated category bars match source exact set");
   assert.equal(new Set(result.bars.map(a=>a.num)).size,43);
   for(const a of extras){assert(a.festival&&!a.bar,"Unexpected non-festival or category-bar extra");const r=await page.request.get(a.url);assert.equal(r.status(),200,a.url);}
   return {extras,broad};
  };
  await page.goto(base+"master-index/",{waitUntil:"domcontentloaded"});await page.locator(".abp-catbars").waitFor();
  const immediate=await snap("initial");
  await page.waitForFunction(()=>document.querySelector("[data-living-season-read]")?.getAttribute("href")||document.querySelector("[data-living-status]")?.textContent.includes("No applicable"),{},{timeout:15000});
  const settled=await snap("actual-festival-settled");
  assert(settled.extras.length>0,"Expected actual dynamic festival link on failure date, not invented");
  assert.equal(settled.broad.length,44,"Actual old broad selector reproduces failure");
  for(const link of expected)assert.equal((await page.request.get(link)).status(),200,link);
  assert.deepEqual(errors,[]);
  await c.close();
 }
 emit({scope:"diagnosticOnly",noPublication:true,exactCanonicalBars:43,reproducedBroadSelector:44});
}finally{await browser.close();await new Promise(r=>server.close(r))}
