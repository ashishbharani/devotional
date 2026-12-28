/* Exact favourites and Saved Shelf application scripts, mock-only records. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium } from "playwright";
const script = await readFile(new URL("../docs/javascripts/abp-favourites.js", import.meta.url));
const shelf = await readFile(new URL("../docs/javascripts/hdc-saved-shelf.js", import.meta.url));
const index = JSON.parse(await readFile(process.env.HDC_WORKS_INDEX || new URL("../site/assets/works-index.json", import.meta.url), "utf8"));
const html = `<!doctype html><html lang="en"><body>
<div id="abp-favourites-page"><input id="abp-favourites-search"><select id="abp-favourites-category"></select>
<select id="abp-favourites-language"></select><select id="abp-favourites-form"></select>
<ul id="abp-favourites-list"></ul><p id="abp-favourites-status"></p><p id="abp-favourites-empty"></p></div>
<div data-saved-shelf hidden><ul data-shelf-bookmarks></ul><p data-shelf-bookmark-status></p>
<ul data-shelf-routines></ul><p data-shelf-routine-status></p><ul data-shelf-favourites></ul><p data-shelf-favourite-status></p></div>
<script>window.abpSiteRoot=new URL('/devotional/',location.href);
window.abpFirebase={projectId:"udhc-devotional",observe:f=>{window.publish=state=>f({...state,projectId:"udhc-devotional"});window.publish({ready:true,user:null});},readFavourites:async()=>window.records,writeFavourites:async()=>{}};
window.make=(id,location,youtube)=>({id,title:'Synthetic '+id,category:'Fixture',group:'Test',language:'English',form:'Prayer',tier:'T2',location,youtube,savedAt:10});
window.hdcLocalState={createReader:()=>({check:()=>({passages:{}})})};window.hdcSavedRoutines=()=>[];window.hdcDailyRoutineCount=()=>0;</script>
<script src="/devotional/javascripts/abp-favourites.js"></script>
<script src="/devotional/javascripts/hdc-saved-shelf.js"></script></body></html>`;
const server=createServer((request,response)=>{
  const source=request.url.endsWith('/abp-favourites.js')?script:request.url.endsWith('/hdc-saved-shelf.js')?shelf:null;
  response.writeHead(200,{"Content-Type":source?"application/javascript; charset=utf-8":"text/html; charset=utf-8"});
  response.end(source||html);
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port, base=origin+"/devotional/";
const browser=await chromium.launch({executablePath:process.env.HDC_CHROME||undefined,args:["--no-sandbox"]});
try {
  const page=await browser.newPage(), errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
  await page.goto(base+"favourites/");
  await page.waitForFunction(async()=>Array.isArray(await abpFavourites.savedWorks()));
  // Exhaustively validate every published catalogue destination and outbound
  // recording/search URL against the guarded routing; no external requests.
  const locations=index.places.map(place=>place[0]);
  const listen=index.works.map(work=>work[1]===0
    ?"https://www.youtube.com/results?search_query="+encodeURIComponent(work[0]).replace(/%20/g,"+")
    :work[1]);
  for(let start=0;start<locations.length;start+=1000) {
    const failures=await page.evaluate(values=>values.filter(path=>abpFavourites.catalogueHref(path)!==new URL(path,abpSiteRoot).href),locations.slice(start,start+1000));
    assert.deepEqual(failures,[]);
  }
  let exactListen=0, normalizedListen=0;
  for(let start=0;start<listen.length;start+=2000) {
    const receipt=await page.evaluate(values=>{
      let exact=0, normalized=0;const failures=[];
      for(const value of values) {
        const actual=abpFavourites.listenHref(value);
        if(actual===value)exact++;
        else if(actual===new URL(value).href)normalized++;
        else failures.push(value);
      }
      return {exact,normalized,failures};
    },listen.slice(start,start+2000));
    assert.deepEqual(receipt.failures,[]);
    exactListen+=receipt.exact;normalizedListen+=receipt.normalized;
  }
  console.log(`PASS all ${locations.length} canonical locations and ${listen.length} recording/search URL forms; ${exactListen} byte-identical, ${normalizedListen} browser-normalized.`);
  const relative="categories/01-deities-sub-deities-and-divine-forms/ganesha/part-2/#stotram";
  const legacy=[
    relative,
    "/devotional/"+relative,
    base+relative,
    relative.replace("/#","/index.html#"),
    relative.replace("#stotram","#work-HDL2-CWID-ABC_12"),
    "categories/01-deities-sub-deities-and-divine-forms/ganesha",
  ];
  const legacyListen=[
    "https://www.youtube.com/results?search_query=Test%2B+work&sp=X",
    "https://youtube.com/watch?v=abcdefgh123&t=10",
    "https://m.youtube.com/watch?v=abcdefgh123",
    "https://youtu.be/abcdefgh123?si=old",
    "https://www.youtube.com/shorts/abcdefgh123",
    "https://www.youtube.com/live/abcdefgh123",
    "https://www.youtube.com/playlist?list=PL_test",
    "https://www.youtube.com/@sample_channel/videos",
  ];
  assert.deepEqual(await page.evaluate(values=>values.map(x=>abpFavourites.catalogueHref(x)),legacy),legacy.map(x=>new URL(x,base).href));
  assert.deepEqual(await page.evaluate(values=>values.map(x=>abpFavourites.listenHref(x)),legacyListen),legacyListen);
  const invalidLoc=[
    "http://[","javascript:void(0)","data:text/html,safe-test","https://example.invalid/",
    "//example.invalid/devotional/categories/01-one/test/","#malformed","",
    "/other-project/categories/01-one/test/","/devotional/categories/../../other-project/",
    "/devotional/categories/01-one/test/%2f%2e%2e/",relative+"%zz",
    relative.replace("#stotram","?bad=1#stotram"),
  ];
  const invalidListen=[
    "http://[","javascript:void(0)","data:text/html,safe-test","https://example.invalid/",
    "http://www.youtube.com/watch?v=abcdefgh123","https://www.youtube.com.evil.invalid/results?search_query=test",
    "https://www.youtube.com@example.invalid/results?search_query=test",
    "https://user:pass@www.youtube.com/results?search_query=test",
    "https://www.youtube.com:444/results?search_query=test",
    "https://www.youtube.com/redirect?q=https://example.invalid/",
    "https://www.youtube.com/attribution_link?u=https://example.invalid/",
    "https://youtu.be/redirect?q=https://example.invalid/",
    "https://www.youtube.com/watch?v=https://example.invalid/",
    "//www.youtube.com/results?search_query=test","",
  ];
  assert.deepEqual(await page.evaluate(values=>values.map(x=>abpFavourites.catalogueHref(x)),invalidLoc),invalidLoc.map(()=>base+"find/"));
  assert.deepEqual(await page.evaluate(values=>values.map(x=>abpFavourites.listenHref(x)),invalidListen),invalidListen.map(()=>null));
  console.log("PASS safe relative, absolute, path-rooted, index.html and row-anchor legacy forms; direct YouTube videos, searches, playlists and known channel paths; malformed, redirect and foreign origins rejected.");
  // Exercise actual DOM rendering rather than only helper functions. Invalid
  // links must not erase the record, drop the entire list, or leave a script
  // href. The unsafe values are inert strings; no hazardous link is clicked.
  await page.evaluate(({invalidLoc,invalidListen,relative,validListen})=>{
    records=[
      make("valid",relative,validListen),
      ...Array.from({length:Math.max(invalidLoc.length,invalidListen.length)},(_,i)=>make("invalid-"+i,invalidLoc[i%invalidLoc.length],invalidListen[i%invalidListen.length]))
    ];
    publish({ready:true,user:{uid:"SYNTHETIC"}});
  },{invalidLoc,invalidListen,relative,validListen:legacyListen[0]});
  const expected=1+Math.max(invalidLoc.length,invalidListen.length);
  await page.waitForFunction(n=>document.querySelectorAll("#abp-favourites-list li").length===n&&document.querySelectorAll("[data-shelf-favourites] li").length===n,expected);
  const rendered=await page.locator("#abp-favourites-list li").evaluateAll(items=>items.map(li=>({
    title:li.querySelector(".abp-work-title").textContent,location:li.querySelector(".abp-work-title").href,
    recording:li.querySelector(".abp-favourites-page__actions a").href,
    target:li.querySelector(".abp-favourites-page__actions a").getAttribute("target"),
  })));
  for(const row of rendered) {
    if(row.title==="Synthetic valid"){
      assert.equal(row.location,new URL(relative,base).href);assert.equal(row.recording,legacyListen[0]);assert.equal(row.target,"_blank");
    } else {
      assert.equal(row.location,base+"find/");assert.equal(row.recording,base+"find/");assert.equal(row.target,null);
    }
  }
  const savedShelf=await page.locator("[data-shelf-favourites] li a").evaluateAll(items=>items.map(a=>({title:a.textContent,href:a.href})));
  assert.equal(savedShelf.find(row=>row.title==="Synthetic valid").href,new URL(relative,base).href);
  assert.ok(savedShelf.filter(row=>row.title!=="Synthetic valid").every(row=>row.href===base+"find/"));
  const originals=await page.evaluate(()=>abpFavourites.savedWorks());
  assert.equal(originals.length,expected);
  assert.equal(originals.find(x=>x.id==="invalid-0").location,invalidLoc[0]);
  assert.equal(originals.find(x=>x.id==="invalid-1").youtube,invalidListen[1]);
  assert.deepEqual(errors,[]);
  console.log(`PASS all ${expected} mixed saved records visibly retained, originals unchanged, valid destinations preserved, invalid favourites and Saved Shelf navigation safely point to Find.`);
}finally{
  await browser.close();await new Promise(resolve=>server.close(resolve));
}
