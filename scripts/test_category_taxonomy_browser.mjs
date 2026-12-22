// Real emitted master index and Find picker, preserving canonical values and
// original English. Optional source overlay only for isolated pre-build tests.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {spawn} from "node:child_process";
import {chromium} from "playwright";
const dict=JSON.parse(await readFile("docs/assets/i18n.json","utf8"));
const n=dict.categoryNames.hi.length;
const languages=Object.keys(dict.categoryNames);
const port=Number(process.env.HDC_TAXONOMY_PORT||4369);
const base="http://127.0.0.1:"+port+"/devotional/";
const server=spawn(process.execPath,["scripts/serve_header_preview.mjs"],{env:{...process.env,HDC_PREVIEW_PORT:String(port)},stdio:["ignore","pipe","inherit"]});
await new Promise((resolve,reject)=>{server.stdout.on("data",d=>{if(String(d).includes("ready")||String(d).includes("http"))resolve()});server.on("exit",reject)});
const browser=await chromium.launch({...(process.env.HDC_CHROME||process.env.PANCHANG_BROWSER?{executablePath:process.env.HDC_CHROME||process.env.PANCHANG_BROWSER}:{}),args:["--no-sandbox"]});
let checks=0;
try{
 for(const width of [320,1440]){
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
 await context.route("https://**/*",r=>r.abort());
 const page=await context.newPage();
 for(const route of ["master-index/","find/"]){
  await page.goto(base+route,{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>Boolean(window.abpI18n?.locales?.en?.strings?.home));
  const select=route==="find/";
  const selector=select?'#abp-cat option[value]:not([value=""])':'[data-category-name]';
  const read=()=>page.locator(selector).evaluateAll((nodes,select)=>nodes.map(node=>({num:Number(select?node.value:node.dataset.categoryName),label:node.textContent,lang:node.closest("[lang]")?.lang,href:select?null:node.closest("a")?.getAttribute("href")})),select);
  await page.evaluate(()=>window.abpI18n.applyLanguage("en"));
  const original=await read();
  assert.equal(original.length,n);
  assert.deepEqual(original.map(x=>x.num),Array.from({length:n},(_,i)=>i+1));
  if(select) await page.locator("#abp-cat").evaluate(el=>el.value=String(43));
  for(const code of languages){
   await page.evaluate(c=>window.abpI18n.applyLanguage(c),code);
   const values=await read();
   for(const [i,value] of values.entries()){
    assert.equal(value.num,i+1);
    assert.equal(value.href,original[i].href);
    assert.equal(value.lang,code);
    assert.equal(value.label,select?`${i+1}. ${dict.categoryNames[code][i]}`:dict.categoryNames[code][i]);
    checks++;
   }
   if(select)assert.equal(await page.locator("#abp-cat").inputValue(),"43");
  }
  await page.evaluate(()=>window.abpI18n.applyLanguage("en"));
  assert.deepEqual(await read(),original);
 }
 await context.close();
 console.log(`PASS ${width}px: index & Find 43 categories × nine languages, same IDs and links, selection retained, exact English restore`);
 }
 console.log("PASS "+checks+" localized visible taxonomy labels");
}finally{await browser.close();server.kill()}
