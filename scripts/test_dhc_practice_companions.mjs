import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createReadStream, statSync} from "node:fs";
import {resolve, sep, extname} from "node:path";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT||"playwright");
const build=resolve(process.env.HDC_SITE_DIR||"site");
const mime={".html":"text/html;charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".wasm":"application/wasm",".json":"application/json",".woff2":"font/woff2",".webp":"image/webp",".png":"image/png"};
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


try{
const p=await browser.newPage({viewport:{width:390,height:850},reducedMotion:"reduce",serviceWorkers:"block"});
const errors=[];
p.on("pageerror", e=>errors.push(e.message));
await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
await p.goto(base+"tools/",{waitUntil:"domcontentloaded"});
const nav=p.getByRole("navigation",{name:"Site tools",exact:true});
await nav.getByRole("link",{name:"Puja Companion",exact:true}).click();
await p.waitForURL("**/puja-companion/");
const puja = p.locator("[data-dhc-puja]");
const roundOne = process.env.HDC_ROUND1_PREVIEW === "1";
const prepLabels = roundOne ? [
  "Clear a stable space for the items you plan to use.",
  "Set out the image or murti you normally use, if you use one.",
  "Set out a flower or petals if you want to offer them.",
  "Set out fruit or another offering if customary.",
  "If lighting a diya, place it in a heat-safe holder. Skip it if you cannot tend it safely.",
  "If you follow a particular observance, check which offerings, chants or steps your family or temple uses.",
] : [
  "A clean, stable space for your image or murti",
  "A flower or petals, if available",
  "A diya and heat-safe holder, if using a flame",
  "Fruit or another offering, if customary",
];
assert.equal(await puja.getByRole("checkbox").count(), prepLabels.length);
for (const label of prepLabels) assert.equal(await puja.getByRole("checkbox", {name:label,exact:true}).count(), 1, label);
await puja.getByRole("checkbox", {name:prepLabels[0],exact:true}).check();
assert.match(await p.locator("[data-puja-progress]").innerText(),new RegExp("1 of " + prepLabels.length + "\\b"));
await p.locator("[data-puja-start]").click();
assert.match(await p.locator("[data-puja-title]").innerText(),/Step 1 of 5/);
assert.equal(await p.evaluate(()=>document.activeElement?.hasAttribute("data-puja-title")),true);
for(let i=0;i<5;i++)await p.locator("[data-puja-next]").click();
assert.match(await p.locator("[data-puja-title]").innerText(),/Practice complete/);
await p.locator("[data-puja-next]").click();
assert.equal(await p.evaluate(()=>document.activeElement?.hasAttribute("data-puja-start")),true);
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
await p.goto(base+"reader/companion/",{waitUntil:"domcontentloaded"});
await p.locator("#sc-query").fill("2:47");
await p.getByRole("button",{name:"Find passages"}).click();
const result=p.locator("[data-sc-results] a").first();
await result.waitFor();
assert.match(await result.getAttribute("href"),/reader\/bhagavad-gita\/chapter-2\/#gita-2-47$/);
await p.locator("[data-sc-results] button").first().click();
assert.equal(await p.locator("[data-sc-compare] li").count(),1);
await p.locator("#sc-query").fill("999:999");await p.getByRole("button",{name:"Find passages"}).click();
await p.getByText("No matches in the opening excerpts.",{exact:false}).waitFor();
assert.equal(await p.locator("[data-sc-compare] li").count(),1);
await p.goto(base+"tools/recitation-studio/",{waitUntil:"domcontentloaded"});
await p.getByRole("link",{name:"Open Recitation Studio"}).click();
await p.waitForURL("**/recitation-studio.html");
assert(await p.getByRole("heading",{name:"Recitation Studio"}).isVisible());
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
assert.deepEqual(errors,[]);
await p.close();
console.log("PASS real Tools entry, Ganesha checklist/guide, original passage anchor/compare/no match, and Recitation Studio");
}finally{await browser.close();server.close();}
