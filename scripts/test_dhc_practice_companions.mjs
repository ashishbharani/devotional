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
const next=p.locator("[data-puja-next]"), prev=p.locator("[data-puja-prev]"), stepTitle=p.locator("[data-puja-title]");
await next.dblclick({delay:40});
assert.match(await stepTitle.innerText(),/Step 2 of 5/,"rapid double click advances exactly one step");
assert.equal(await p.evaluate(()=>document.activeElement?.hasAttribute("data-puja-title")),true);
await p.locator("[data-puja-start]").click();
assert.match(await stepTitle.innerText(),/Step 2 of 5/,"active start continues rather than resets");
await prev.focus();await p.keyboard.press("Enter");
assert.match(await stepTitle.innerText(),/Step 1 of 5/,"Previous works immediately after Next");
for(let i=0;i<5;i++){
 await next.focus();await p.keyboard.press("Enter");
 assert.match(await stepTitle.innerText(),i===4?/Practice complete/:new RegExp("Step "+(i+2)+" of 5"));
 await p.waitForTimeout(420); // deliberately separate activations, not a double tap
}
await next.click();
assert.equal(await p.evaluate(()=>document.activeElement?.hasAttribute("data-puja-start")),true);
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
// Touch activation uses real browser touch events, not synthetic dispatchEvent.
for(const width of [320,768]){
 const touch=await browser.newContext({viewport:{width,height:850},hasTouch:true,isMobile:true,reducedMotion:"reduce",serviceWorkers:"block"});
 try{
  await touch.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const mobile=await touch.newPage();await mobile.goto(base+"tools/puja-companion/");
  const start=mobile.locator("[data-puja-start]"),head=mobile.locator("[data-puja-title]"),forward=mobile.locator("[data-puja-next]"),back=mobile.locator("[data-puja-prev]");
  await start.tap();
  const twice=async control=>{
   // Scroll again after heading focus changes the viewport. Locator.tap
   // still sends real touchscreen input rather than dispatching DOM events.
   const start=Date.now();
   await control.tap();await control.tap();
   assert.ok(Date.now()-start<400,"fixture received two quick touch activations");
  };
  await twice(forward);assert.match(await head.innerText(),/Step 2 of 5/);
  await mobile.waitForTimeout(420);await forward.tap();assert.match(await head.innerText(),/Step 3 of 5/);
  await twice(back);assert.match(await head.innerText(),/Step 2 of 5/);
  await mobile.locator("[data-puja-exit]").tap();assert.equal(await mobile.locator("[data-puja-guide]").isVisible(),false);
  await start.tap();assert.match(await head.innerText(),/Step 1 of 5/);
  assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }finally{await touch.close();}
}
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
