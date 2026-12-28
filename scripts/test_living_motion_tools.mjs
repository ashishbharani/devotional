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

try {
  const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  for (const p of [phone]) await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  const sceneURL=base+"javascripts/living-light-scene-motion.js";
  const sceneRequests=[];
  phone.on("request",request=>{if(request.url()===sceneURL)sceneRequests.push(request.url())});
  await phone.goto(base+"#darshan",{waitUntil:"domcontentloaded"});
  assert.equal(sceneRequests.length,1,"Home scene motion loads once");
  const ordering=await phone.evaluate(()=>{
    const scripts=[...document.scripts], scene=document.getElementById("scene-motion"), at=scripts.indexOf(scene);
    return {external:scene.getAttribute("src"),inline:scene.textContent,async:scene.hasAttribute("async"),defer:scene.hasAttribute("defer"),
      afterAtlas:scripts.slice(0,at).some(s=>s.getAttribute("src")==="javascripts/living-light-atlas.js"),
      afterLoader:scripts.slice(0,at).some(s=>s.textContent.includes("hero-loader.js")),
      beforeWorker:scripts.slice(at+1).some(s=>s.textContent.includes("navigator.serviceWorker.register"))};
  });
  assert.deepEqual(ordering,{external:"javascripts/living-light-scene-motion.js",inline:"",async:false,defer:false,afterAtlas:true,afterLoader:true,beforeWorker:true});

  await phone.waitForFunction(()=>document.querySelector("[data-living-arrival]"));
  assert.equal(await phone.locator("#diya").isVisible(),true);
  await phone.waitForFunction(()=>!document.querySelector("[data-living-arrival]"));
  await phone.locator("#screen-comfort").tap();
  await phone.locator("#replay-scene").tap();
  await phone.waitForFunction(()=>document.querySelector("[data-living-arrival]"));
  assert.equal(await phone.locator("#screen-comfort-dialog").evaluate(dialog=>dialog.open),false,"Replay closes the comfort dialog");

  await phone.locator("#offer-flowers").tap();
  assert.ok(await phone.locator(".petal-layer .petal").count());
  const keptFirstWave=await phone.evaluate(()=>{
    const offer=document.querySelector("#offer-flowers");
    offer.click();
    const original=document.querySelector(".petal-layer .petal");
    offer.click();
    return Boolean(original&&original.isConnected&&original===document.querySelector(".petal-layer .petal"));
  });
  assert.equal(keptFirstWave,true,"Rapid repeat clicks do not restart the active flower offering");
  await phone.evaluate(()=>{
    Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
  });
  assert.equal(await phone.locator(".petal-layer .petal").count(),0,"Backgrounding cancels the current flower animation");
  assert.equal((await phone.locator("#diya-status").innerText()).trim(),"Flower offering made.");
  await phone.locator("#offer-flowers").tap();
  assert.ok(await phone.locator(".petal-layer .petal").count(),"A deliberate new offering still animates");
  await phone.evaluate(()=>{location.hash="#library";});
  await phone.locator("#library").waitFor();
  assert.equal(await phone.locator(".petal-layer .petal").count(),0,"Leaving Darshan cancels the active flower animation");
  await phone.evaluate(()=>{location.hash="#darshan";});
  await phone.locator("#offer-flowers").waitFor();
  assert.equal(await phone.locator(".petal-layer .petal").count(),0,"Returning does not replay the interrupted effect");
  await phone.locator("#screen-comfort").tap();
  await phone.locator("#motion").tap();
  assert.equal(await phone.locator("html[data-still]").count(),1);
  await phone.keyboard.press("Escape");
  await phone.goto(base+"tools/",{waitUntil:"domcontentloaded"});
  assert.equal(sceneRequests.length,1,"Room handoffs and unrelated Tools do not load a second Home scene script");
  assert.equal(await phone.locator("html.abp-still").count(),1,"Pause must persist on internal pages");
  assert.equal(await phone.locator("html.ll-satin-arrival").count(),0);
  const tools=phone.getByRole("navigation",{name:"Site tools",exact:true});
  assert.equal(await tools.getByRole("heading").count(),5);
  const roundOneLinks = [
    ["Today’s Practice", "todays-practice/"],
    ["My Devotional Routine", "my-devotional-routine/"],
    ["Family Practice Cards", "family-practice-cards/"],
    ["Printable Puja Guides", "printable-puja-guides/"],
    ["Weekly Devotion", "weekly-devotion/"],
    ["Private Prayer Journal", "prayer-journal/"],
    ["First Visit", "first-visit/"],
    ["Personal Saved Shelf", "saved-shelf/"],
    ["Devotional Art Gallery", "art-gallery/"],
  ];
  const roundOne = process.env.HDC_ROUND1_PREVIEW === "1";
  const roundTwo = process.env.HDC_ROUND2_PREVIEW === "1";
  const recordingShelf = tools.getByRole("link", {name:"Licensed Recording Shelf", exact:true});
  assert.equal(await recordingShelf.count(), roundTwo ? 1 : 0, "Licensed Recording Shelf must follow the Round 2 release flag");
  if (roundTwo) {
    assert.equal(await recordingShelf.evaluate(el => el.href), new URL("tools/recording-shelf/", base).href);
  }
  const roundThreeLinks = [
    ["Official Online Darshan", "tools/online-darshan/"],
    ["Install on your phone or tablet", "tools/install-help/"],
    ["Source Explorer", "reader/source-explorer/"],
    ["Rights and Credits Register", "tools/rights-and-credits/"],
  ];
  const roundThree = process.env.HDC_ROUND3_PREVIEW === "1";
  for (const [label, slug] of roundThreeLinks) {
    const link = tools.getByRole("link", {name:label, exact:true});
    assert.equal(await link.count(), roundThree ? 1 : 0, label);
    if (roundThree) {
      assert.equal(await link.evaluate(el => el.href), new URL(slug, base).href, label);
    }
  }
  const offlineEnabled = roundOne && process.env.HDC_READER_ADDITIONS === "1" && process.env.HDC_CINEMATIC_REVIEW === "1";
  assert.equal(await tools.getByRole("link", {name:"Offline Shelf", exact:true}).count(), Number(offlineEnabled));
  const recipes = tools.getByRole("link", {name:"Festival Recipe Cards", exact:true});
  assert.equal(await recipes.evaluate(link => link.href), new URL("tools/festival-recipe-cards/", base).href);
  const soundscapeEnabled = process.env.HDC_PRACTICE_PREVIEW === "1";
  const soundscape = tools.getByRole("link", {name:"Temple Soundscape", exact:true});
  assert.equal(await soundscape.count(), Number(soundscapeEnabled), "Soundscape follows the practice gate");
  if (soundscapeEnabled) assert.equal(await soundscape.evaluate(el => el.href), new URL("tools/temple-soundscape/", base).href);
  assert.equal(await tools.getByRole("link").count(), 21 + (roundOne ? roundOneLinks.length : 0)
    + Number(offlineEnabled) + Number(soundscapeEnabled) + (roundTwo ? 1 : 0) + (roundThree ? roundThreeLinks.length : 0));
  for (const [label, slug] of roundOneLinks) {
    const link = tools.getByRole("link", {name:label, exact:true});
    assert.equal(await link.count(), roundOne ? 1 : 0, label);
    if (roundOne) {
      assert.equal(await link.evaluate(el => el.href), new URL("tools/" + slug, base).href, label);
    }
  }
  assert.equal(await tools.getByRole("link",{name:"Festival appearance",exact:true}).evaluate(link=>new URL(link.href).hash),"#festival-appearance");
  assert.equal(await phone.locator(".abp-sacred-intro>.abp-sacred-emblem").first().isVisible(),false);
  const seasonal = tools.getByRole("link", {name:"Seasonal Practice Calendar", exact:true});
  assert.equal(await seasonal.evaluate(link => link.href), new URL("tools/seasonal-practice/", base).href);
  const templeDirectory = tools.getByRole("link", {name:"Temple Directory", exact:true});
  assert.equal(await templeDirectory.count(), 1);
  assert.equal(await templeDirectory.evaluate(link => link.href), new URL("tools/temple-directory/", base).href);
  await templeDirectory.tap();
  await phone.getByRole("heading", {name:"Temple Directory", exact:true, level:1}).waitFor();
  for (const name of ["Shri Mata Vaishno Devi, Katra", "Shree Somnath Temple, Prabhas Patan",
    "Shri Mahakaleshwar Temple, Ujjain", "Shree Siddhivinayak Ganapati Mandir, Mumbai"]) {
    assert(await phone.getByRole("heading", {name, exact:true}).isVisible());
  }
  assert(await phone.getByRole("link", {name:"All tools", exact:true}).first().isVisible());
  for (const [width, javaScriptEnabled] of [[320, false], [768, true], [1440, true]]) {
    const visitor = await browser.newPage({viewport:{width,height:900},javaScriptEnabled,serviceWorkers:"block"});
    try {
      await visitor.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
      await visitor.goto(base+"tools/temple-directory/",{waitUntil:"domcontentloaded"});
      const jump = visitor.getByRole("link", {name:"Jump to accessible temple visits", exact:true});
      assert.equal(await jump.evaluate(link => new URL(link.href).hash), "#accessible-temple-visits");
      await jump.click();
      await visitor.waitForURL("**/#accessible-temple-visits");
      const access = visitor.getByRole("heading", {name:"Accessible temple visits",level:2,exact:true});
      assert.equal(await access.getAttribute("id"), "accessible-temple-visits");
      assert(await access.isVisible());
      const explorer = visitor.getByRole("link", {name:"Jump to the Pilgrimage Explorer",exact:true});
      await explorer.click();
      await visitor.waitForURL("**/#pilgrimage-explorer");
      assert(await visitor.getByRole("heading", {name:"Pilgrimage Explorer",level:2,exact:true}).isVisible());
      assert(await visitor.getByRole("heading", {name:"Katra to Shri Mata Vaishno Devi Bhawan",level:3,exact:true}).isVisible());
      const officialStops = visitor.getByRole("link", {name:"Explore nearby sites with the Somnath Trust",exact:true});
      assert.equal(await officialStops.getAttribute("href"), "https://somnath.org/nearest-places/");
      const content = visitor.getByRole("main").locator("article");
      assert.equal(await content.getByRole("link",{name:"Read the Trust’s accessibility FAQ",exact:true}).getAttribute("href"), "https://somnath.org/faq/");
      assert.equal(await content.getByRole("link",{name:"Read the Shrine Board’s alternative-track guidance",exact:true}).getAttribute("href"), "https://www.maavaishnodevi.org/blog/alternative-track");
      assert(await content.getByText(/Step-free routes, accessible seating and wheelchair availability are not verified here/).isVisible());
      assert(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    } finally {
      await visitor.close();
    }
  }
  assert(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  const utilityTests = [
    ["japa-counter/", /Japa \/ Devotional Counter/i, "Japa counter help"],
    ["tools/temple-directory/", /Temple Directory/i, "Help with this tool"],
    ...(roundThree ? [["tools/install-help/", /Install on your phone or tablet/i, "Installation help"]] : []),
    ...(offlineEnabled ? [["tools/offline-shelf/", /Offline Shelf/i, "Offline reading help"]] : [])
  ];
  for (const [width, javaScriptEnabled] of [[320, false], [390, true], [1440, true]]) {
    const visitor = await browser.newPage({viewport:{width,height:850},javaScriptEnabled,serviceWorkers:"block"});
    try {
      await visitor.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
      for (const [route, title, help] of utilityTests) {
        assert((await visitor.goto(base+route,{waitUntil:"load"})).ok());
        const main = visitor.getByRole("main");
        const content = main.getByRole("heading",{name:title,level:1});
        assert(await content.isVisible());
        assert(await main.getByRole("navigation",{name:"Tool navigation"}).getByRole("link",{name:"All tools",exact:true}).isVisible());
        const assist = main.getByRole("complementary",{name:help,exact:true});
        const report = assist.getByRole("link",{name:"Report an issue or suggest a change",exact:true});
        assert.equal(await report.evaluate(a=>a.href),base+"tools/feedback/");
        assert.equal(await visitor.locator(".sc-room-rail, .abp-feedback-float").count(),0,route);
        assert(await assist.evaluate(a=>Boolean(a.compareDocumentPosition(document.querySelector(".sc-room-main"))&Node.DOCUMENT_POSITION_PRECEDING)));
        assert(await report.evaluate(a=>a.getBoundingClientRect().height >= 44 && getComputedStyle(a).position !== "fixed"));
        assert(await visitor.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),route+" at "+width);
        await report.focus();
        await visitor.keyboard.press("Enter");
        if (javaScriptEnabled) {
          const form = visitor.getByRole("dialog",{name:"Help Improve the Divine Hindu Cosmos",exact:true});
          await form.waitFor({state:"visible"});
          await visitor.keyboard.press("Escape");
          await form.waitFor({state:"hidden"});
          assert.equal(await report.evaluate(a=>document.activeElement===a),true,route+" returns keyboard focus");
        } else {
          await visitor.waitForURL(base+"tools/feedback/");
          assert(await visitor.getByRole("heading",{name:"Suggestion / Report Issue",level:1,exact:true}).isVisible());
        }
      }
      if(javaScriptEnabled){
        await visitor.goto(base+"find/",{waitUntil:"load"});
        await visitor.locator(".abp-feedback-float").waitFor({state:"visible"});
        const toolLink = visitor.locator(".ll-primary-rail").getByRole("link",{name:"Tools",exact:true});
        if(await toolLink.isVisible()){
          await toolLink.click();
          await visitor.waitForURL(base+"tools/");
          await visitor.locator("[data-utility-feedback]").waitFor();
          await visitor.locator(".abp-feedback-float").waitFor({state:"detached"});
        }
      }
      console.log("PASS scoped utility help and keyboard feedback at "+width+"px (JS "+javaScriptEnabled+")");
    } finally { await visitor.close(); }
  }
  await phone.goto(base,{waitUntil:"domcontentloaded"});
  assert.equal(await phone.locator("html[data-still]").count(),1,"Pause must persist when returning home");
  await phone.locator("#screen-comfort").tap();
  await phone.locator("#motion").tap();
  await phone.keyboard.press("Escape");
  await phone.goto(base+"panchang/",{waitUntil:"domcontentloaded"});
  await phone.waitForFunction(()=>document.documentElement.classList.contains("ll-satin-arrival"));
  await phone.waitForFunction(()=>!document.documentElement.classList.contains("ll-satin-arrival"));
  await phone.emulateMedia({reducedMotion:"reduce"});
  await phone.goto(base+"tools/",{waitUntil:"domcontentloaded"});
  assert.equal(await phone.locator("html.ll-satin-arrival").count(),0);
  assert(await tools.getByRole("link",{name:"Date Converter",exact:true}).isVisible());
  await tools.getByRole("link",{name:"Date Converter",exact:true}).tap();
  await phone.waitForURL("**/date-converter/",{waitUntil:"domcontentloaded"});
  await phone.locator('input[value="hindu"]').check();
  await phone.locator("[data-convert-hindu-button]").click();
  await phone.waitForFunction(()=>document.querySelectorAll("[data-converter-matches] li").length>0,{},{timeout:90000});
  assert(await phone.locator("[data-converter-matches] li").count()>0);
  await phone.locator('input[value="gregorian"]').check();
  await phone.locator("[data-convert-gregorian]").fill("2026-12-11");
  await phone.locator("[data-convert-gregorian-button]").click();
  await phone.getByText("Date conversion complete.",{exact:true}).waitFor({timeout:30000});
  assert.equal(await phone.locator("[data-converter-matches] li").count(),0,"Forward result must not show old reverse results");
  assert(await phone.locator("[data-converter-output] dl dt").count()>0);
  await phone.locator('input[value="hindu"]').check();
  await phone.evaluate(()=>{
    document.querySelector("[data-convert-hindu-button]").click();
    document.querySelector('input[value="gregorian"]').click();
  });
  assert(await phone.getByText("Choose a date to convert.",{exact:true}).isVisible());
  await phone.waitForTimeout(650);
  assert(await phone.locator("[data-converter-output]").isHidden(),"An abandoned search must not re-open results");
  await phone.close();
  const narrow=await browser.newPage({viewport:{width:320,height:844},hasTouch:true,isMobile:true,serviceWorkers:"block",reducedMotion:"reduce"});
  await narrow.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await narrow.goto(base+"panchang/");
  const dock=narrow.locator(".hdc-bottom-navigation.ll-mobile-rooms");
  await dock.waitFor();
  await narrow.evaluate(()=>document.fonts.ready);
  const geometry=await dock.evaluate(nav=>{
    const links=[...nav.querySelectorAll("a[data-living-room]")], active=nav.querySelector('[data-living-room="panchang"][aria-current]');
    const shape=link=>{
      const label=link.querySelector("span:last-child"), range=document.createRange(); range.selectNodeContents(label);
      const box=link.getBoundingClientRect(), rects=[...range.getClientRects()];
      return {name:label.textContent.trim(), width:box.width,height:box.height,
        lines:new Set(rects.filter(r=>r.width>0).map(r=>r.top)).size,
        contained:rects.every(r=>r.left>=box.left-0.1&&r.right<=box.right+0.1)};
    };
    if(!active)throw Error("Panchang is not marked current");
    const after=links.map(shape), original=nav.style.gridTemplateColumns;
    nav.style.gridTemplateColumns="repeat(6,minmax(0,1fr))";
    const equalTracks=shape(active);
    nav.style.gridTemplateColumns=original;
    return {after,equalTracks,font:getComputedStyle(active.querySelector("span:last-child")).font};
  });
  assert.equal(geometry.after.length,6);
  assert(geometry.after.every(r=>r.width>=44&&r.height>=44&&r.lines===1&&r.contained),JSON.stringify(geometry));
  console.log("PASS 320px named room targets and unbroken Panchang label: "+JSON.stringify(geometry));
  await dock.screenshot({path:"work/panchang-dock-320.png"});
  await narrow.close();
  const noJS=await browser.newPage({viewport:{width:390,height:844},javaScriptEnabled:false,serviceWorkers:"block"});
  await noJS.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await noJS.goto(base+"#darshan");
  assert(await noJS.locator("#replay-scene").isHidden(),"No-JavaScript replay stays hidden");
  await noJS.close();
  const offline=await browser.newContext({serviceWorkers:"allow",reducedMotion:"no-preference"});
  try {
    const home=await offline.newPage();
    await home.goto(base+"#darshan",{waitUntil:"domcontentloaded"});
    await home.waitForFunction(()=>!document.getElementById("replay-scene").hidden);
    await home.evaluate(()=>navigator.serviceWorker.ready);
    await home.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
    assert(await home.evaluate(async url=>Boolean(await caches.match(url)),sceneURL),"Scene motion is in the install cache");
    await offline.setOffline(true);
    await home.reload({waitUntil:"domcontentloaded"});
    await home.waitForFunction(()=>!document.getElementById("replay-scene").hidden);
    assert.equal(await home.locator("script#scene-motion").getAttribute("src"),"javascripts/living-light-scene-motion.js");
    console.log("PASS scene motion parser order, one request, no-JavaScript fallback and offline Home");
  }finally{await offline.close();}
  console.log("PASS finite site-wide light, persistent pause, Android-sized Tools grouping and reverse-to-forward Date Converter");
}finally{await browser.close();server.close();}
