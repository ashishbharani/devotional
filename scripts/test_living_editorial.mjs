import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream, statSync} from "node:fs";
import {resolve, sep, extname} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const build=resolve(process.env.HDC_SITE_DIR||"site");
const mime={".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".woff2":"font/woff2",".webp":"image/webp",".png":"image/png"};
const server=createServer((req,res)=>{
  const u=new URL(req.url,"http://local");
  if(!u.pathname.startsWith("/devotional/"))return res.writeHead(404).end();
  const p=decodeURIComponent(u.pathname.slice("/devotional/".length));
  const f=resolve(build,p.endsWith("/")||!p?p+"index.html":p);
  if(!f.startsWith(build+sep))return res.writeHead(404).end();
  try{if(!statSync(f).isFile())return res.writeHead(404).end();}
  catch{return res.writeHead(404).end();}
  res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});
  createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port+"/devotional/";
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined});
const legal=["legal/","disclaimer/","legal/browser/","legal/contributions/","legal/copyright/","legal/disclaimer/","legal/editorial/","legal/grievance/","legal/privacy/","legal/rights/","legal/security/","legal/terms/"];
try{
 for(const width of [320,390,1440]){
  const p=await browser.newPage({viewport:{width,height:870},serviceWorkers:"block",deviceScaleFactor:1.5});
  await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  for(const [route,title] of [["about/","About Divine Hindu Cosmos"],["foreword/","Foreword"],["legal/","Legal, Privacy & Compliance Centre"]]){
   const response=await p.goto(base+route);assert(response.ok());
   assert(await p.locator(".ll-editorial-body").getByRole("heading",{name:title,exact:true}).isVisible());
   for(const mode of ["abp-light","abp-dark"]){
    await p.evaluate(m=>document.body.setAttribute("data-md-color-scheme",m),mode);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+" "+width+" "+mode);
   }
   if(width===390&&process.env.HDC_EDITORIAL_EVIDENCE){
    await p.evaluate(()=>document.body.setAttribute("data-md-color-scheme","abp-light"));
    await p.screenshot({path:process.env.HDC_EDITORIAL_EVIDENCE+"/"+route.slice(0,-1)+".jpg",type:"jpeg",quality:92});
   }
  }
  if(width===390){
   for(const route of legal){
    assert((await p.goto(base+route)).ok());
    assert(await p.locator("[data-legal-policy-body] h1").isVisible(),route);
   }
   await p.goto(base+"disclaimer/");
   const fragment=p.locator('[data-legal-policy-body] #clause-73');
   assert(await fragment.count());
   await p.locator('.abp-info-contents summary').click();
   await p.locator('.abp-info-contents a[href$="#clause-73"]').click();
   await p.waitForURL(/#clause-73$/);
   await p.goto(base);
   for(const route of ["about/","foreword/","legal/"])assert(await p.locator('.foundation a[href="'+route+'"]').count());
  }
  await p.close();
 }
 console.log("PASS About, Foreword, all 12 legal routes, clause links and 3 responsive widths in both modes");
  for (const [width, js] of [[320, false], [390, true], [768, true], [1440, true]]) {
    const p = await browser.newPage({ viewport: {width, height: 900}, javaScriptEnabled: js, serviceWorkers: "block" });
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    await p.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const home = await p.goto(base, {waitUntil: "domcontentloaded"});
    assert(home.ok());
    assert(await p.locator("#ghat-home-title").isVisible(), "approved home not installed");
    await p.locator("footer.foundation").getByRole("link", {name:"All site tools",exact:true}).click();
    await p.waitForURL(base + "tools/");
    const footer = p.getByRole("navigation", {name: "About this project", exact: true});
    assert.equal(await footer.getByRole("link", {name:"Help",exact:true}).count(), 1);
    await footer.getByRole("link", {name:"Help",exact:true}).click();
    await p.waitForURL(base + "help/");
    assert(await p.getByRole("heading", {level:1,name:"Help using Divine Hindu Cosmos",exact:true}).isVisible());
    assert(await p.getByRole("heading", {name:"Report a problem",exact:true}).isVisible());
    const text = p.locator("main");
    assert.match(await text.innerText(), /not a guaranteed recording/);
    assert.match(await text.innerText(), /Installing the site does not download all books/i);
    assert.equal(await text.getByRole("link", {name:"Suggestion / Report Issue",exact:true}).evaluate(a => a.href), base+"tools/feedback/");
    assert.equal(await footer.getByRole("link",{name:"Help",exact:true}).getAttribute("aria-current"), "page");
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1), width+" Help overflows viewport");
    assert.equal(await p.locator('meta[name=robots]').count(),0);
    await text.getByRole("link", {name:"Technical maintenance notes",exact:true}).click();
    await p.waitForURL(base+"maintenance/");
    assert(await p.getByRole("heading",{level:1,name:"Technical maintenance notes",exact:true}).isVisible());
    assert.equal(await p.locator('meta[name=robots]').getAttribute("content"),"noindex,follow");
    assert.equal(await p.locator("main").getByRole("link",{name:"Public release workflows",exact:true}).getAttribute("href"), "https://github.com/ashishbharani/devotional/actions");
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1), width+" Maintenance overflows viewport");
    assert.equal((await p.request.get(base+"development/RELEASE_QA/")).status(),404, "withheld development archive was republished");
    await p.locator("main").getByRole("link",{name:"visitor Help",exact:true}).click();
    await p.waitForURL(base+"help/");
    await p.locator("#sc-main-tools").getByRole("link",{name:"About Divine Hindu Cosmos",exact:true}).click();
    await p.waitForURL(base+"about/");
    assert.equal(await p.locator("main").getByRole("link",{name:"Help",exact:true}).count(),0, "Help must not be in pinned About article");
    assert(await footer.getByRole("link",{name:"Help",exact:true}).isVisible());
    assert.deepEqual(errors,[]);
    await p.close();
  }
  const context = await browser.newContext({serviceWorkers: "block"});
  const index = await (await context.request.get(base+"search/search_index.json")).json();
  assert(index.docs.some(row => row.location==="help/"));
  assert(!index.docs.some(row => /^maintenance\/|^development\//.test(row.location)));
  const sitemap = await (await context.request.get(base+"sitemap.xml")).text();
  assert.match(sitemap,/\/devotional\/help\//);
  assert.doesNotMatch(sitemap,/\/devotional\/maintenance\//);
  await context.close();
  console.log("PASS visitor Help reachable from approved Home via Tools, separate noindex maintenance out of search/sitemap, protected About article and development archive, at 320/no-JS, 390, 768 and 1440.");
}finally{await browser.close();server.close();}
