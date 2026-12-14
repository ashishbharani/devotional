import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream, statSync} from "node:fs";
import {resolve, sep, extname} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const build=resolve(process.env.HDC_SITE_DIR||"site");
const mime={".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",".json":"application/json",".woff2":"font/woff2",".webp":"image/webp",".png":"image/png"};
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

const expected = new Set([
 "Divine Hindu Cosmos Correction",
 "Divine Hindu Cosmos Privacy Request",
 "Divine Hindu Cosmos Copyright Notice",
 "Divine Hindu Cosmos App Support",
 "Divine Hindu Cosmos Accessibility Report",
]);
try {
 for (const [width, js] of [[320,false],[390,true],[768,true],[1440,true]]) {
  const p=await browser.newPage({viewport:{width,height:850},javaScriptEnabled:js,serviceWorkers:"block"});
  const external=[];
  await p.route("**/*", r=>r.request().url().startsWith(base)
    ? r.continue()
    : (external.push(r.request().url()),r.abort()));
  assert((await p.goto(base+"about/?privateQuery=secret#private-fragment")).ok());
  await p.locator(".abp-project-footer").getByRole("link",{name:"Legal & Compliance Centre",exact:true}).click();
  await p.waitForURL(base+"legal/");
  await p.locator("[data-legal-policy-body]").getByRole("link",{name:"Get support",exact:true}).click();
  await p.waitForURL(base+"legal/support/");
  const body=p.locator("[data-legal-policy-body]");
  assert(await body.getByRole("heading",{name:"Get support",exact:true}).isVisible());
  assert.equal(await body.locator("form").count(),0);
  assert.equal(await body.locator("a[href^=mailto]").count(),5);
  const subjects=new Set();
  for(const href of await body.locator("a[href^=mailto]").evaluateAll(a=>a.map(x=>x.getAttribute("href")))){
   const url=new URL(href);
   assert.equal(url.pathname,"divinehinducosmos@gmail.com");
   assert.equal(url.hash,"");
   assert.deepEqual([...url.searchParams.keys()],["subject"]);
   subjects.add(url.searchParams.get("subject"));
  }
  assert.deepEqual(subjects,expected);
  for(const route of ["legal/editorial/","legal/rights/","legal/copyright/","legal/grievance/","legal/security/"]){
   const links = await body.locator("a").evaluateAll(a=>a.map(x=>x.href));
   assert(links.includes(base+route));
   assert((await p.request.get(base+route)).ok(), route);
  }
  for(const mode of ["abp-light","abp-dark"]){
   if(js)await p.evaluate(m=>document.body.setAttribute("data-md-color-scheme",m),mode);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  assert(!external.some(url=>url.includes("privateQuery")||url.includes("private-fragment")));
  await p.close();
 }
 console.log("PASS HDC-66 two footer taps, safe subject-only drafts, five original policy destinations, 320/no-JS, 390, 768, 1440 without overflow and both color modes");
} finally { await browser.close();server.close(); }
