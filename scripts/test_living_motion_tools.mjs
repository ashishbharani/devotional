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
  // A real gesture can scroll beyond the shrine during both effects. Only
  // transient graphics stop; audible bells retain their independent lifecycle.
  for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:width===390?760:850},hasTouch:width===390,serviceWorkers:"block",reducedMotion:"no-preference"});
    try{
      await page.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
      const errors=[];page.on("pageerror",error=>errors.push(error.message));
      await page.goto(base+"#darshan");
      await page.locator("#shrine-plate").evaluate(image=>image.decode());
      const ring=page.locator("#temple-bell"),offer=page.locator("#offer-flowers");
      const click=async locator=>{
        if(width!==390)return locator.click();
        if(locator!==ring&&locator!==offer)return locator.tap();
        // Genuine touchscreen coordinates: locator.tap auto-scrolls even an
        // already-visible target, unlike a real touch on that visible button.
        const box=await locator.boundingBox();
        assert(box&&box.y>=0&&box.y+box.height<=760);
        const x=box.x+box.width/2,y=box.y+box.height/2;
        assert(await locator.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),{x,y}));
        await page.touchscreen.tap(x,y);
      };
      const stableReveal=async()=>{
        await page.waitForFunction(()=>shrineArtworkVisible());
        // Wait for the existing explicitly requested mobile reveal to settle
        // before a second touch; don't ask Playwright to scroll a target.
        await page.evaluate(()=>new Promise((resolve,reject)=>{
          let last=scrollY,steady=0;const started=performance.now();
          function tick(){if(Math.abs(scrollY-last)<.5)steady++;else steady=0;last=scrollY;if(steady>=8)resolve();else if(performance.now()-started>1800)reject(Error("Mobile reveal did not settle"));else requestAnimationFrame(tick);}
          requestAnimationFrame(tick);
        }));
      };
      const effectsRunning=()=>page.waitForFunction(()=>document.querySelector("#original-bell").dataset.swing?.split(",").length===4&&document.querySelectorAll(".petal-layer .petal").length>0);
      const effectsStopped=()=>page.waitForFunction(()=>swingFrame===0&&!document.querySelector("#original-bell").dataset.swing&&!offeringActive&&!document.querySelectorAll(".petal-layer .petal").length);
      if(width===390){
        // Exercise the real phone control immediately below the invisible shrine.
        await page.evaluate(()=>scrollTo({top:scrollY+shrineArtwork.getBoundingClientRect().bottom+12,behavior:"instant"}));
        await page.waitForFunction(()=>!shrineArtworkVisible()&&document.querySelector("#temple-bell").getBoundingClientRect().top>0);
      }
      await click(ring);
      if(width===390)await stableReveal();
      await click(offer);await effectsRunning();
      assert.equal(await page.locator(".petal-layer").evaluate(el=>getComputedStyle(el).pointerEvents),"none");
      assert.equal(await page.locator("#original-bell").evaluate(el=>getComputedStyle(el).pointerEvents),"none");
      const generation=await page.evaluate(()=>audioGeneration);
      await page.evaluate(()=>{
        const witness=window.__dhcOffscreenWitness={offAt:null,stoppedAt:null};
        const started=performance.now();
        function tick(now){
          if(!shrineArtworkVisible()&&witness.offAt===null)witness.offAt=now;
          if(witness.offAt!==null&&swingFrame===0&&!offeringActive&&!document.querySelector(".petal")){
            witness.stoppedAt=now;return;
          }
          if(now-started<1800)requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
      await page.mouse.wheel(0,1800);
      await page.waitForFunction(()=>document.querySelector("#shrine-plate").getBoundingClientRect().bottom<0);
      // A bounded grace interval accommodates the existing smooth reveal and
      // browser scroll settling, never a complete 8/15-second hidden animation.
      await page.waitForFunction(()=>swingFrame===0&&!offeringActive&&!document.querySelector(".petal"),null,{timeout:1200});
      await effectsStopped();
      await page.waitForFunction(()=>window.__dhcOffscreenWitness.stoppedAt!==null);
      const latency=await page.evaluate(()=>window.__dhcOffscreenWitness.stoppedAt-window.__dhcOffscreenWitness.offAt);
      assert(latency<=350,"Offscreen graphics must stop promptly; observed "+latency+" ms");
      console.log("Measured graphics stop after leaving viewport:",width,Math.round(latency),"ms");
      assert.equal(await page.locator("#diya-status").innerText(),"Flower offering made.");
      assert.equal(await page.evaluate(()=>audioGeneration),generation,"Scrolling never stops deliberate audio");
      const offset=await page.evaluate(()=>scrollY);
      await page.waitForTimeout(1100);
      assert.equal(await page.evaluate(()=>scrollY),offset,"No decorative timer pulls the visitor back");
      if(width===390){
        // A second deliberate offering, independently initiated from below
        // the shrine, may reveal again. No previous bell animation is replayed.
        await page.evaluate(()=>scrollTo({top:scrollY+shrineArtwork.getBoundingClientRect().bottom+12,behavior:"instant"}));
        await page.waitForFunction(()=>!shrineArtworkVisible());
        await click(offer);await stableReveal();
        await page.waitForFunction(()=>offeringActive&&document.querySelectorAll(".petal-layer .petal").length>0);
        assert.equal(await page.evaluate(()=>swingFrame),0);
        await page.mouse.wheel(0,1800);await effectsStopped();
      }
      await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
      await page.waitForFunction(()=>document.querySelector("#shrine-plate").getBoundingClientRect().bottom>0);
      await effectsStopped();
      await page.waitForTimeout(1100);
      await effectsStopped();
      await click(ring);await click(offer);await effectsRunning();
      const visibleGeneration=await page.evaluate(()=>audioGeneration);
      await page.evaluate(()=>{
        Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});
        try{document.dispatchEvent(new Event("visibilitychange"));}
        finally{delete document.hidden;}
      });
      await effectsStopped();
      assert.equal(await page.evaluate(()=>audioGeneration),visibleGeneration,"Synthetic background signal cancels visuals, not requested audio");
      await page.waitForFunction(()=>performance.now()-latestRing>=560);
      await click(ring);await click(offer);await effectsRunning();
      await click(page.locator('.tabs a[href="#find"]'));
      await page.locator("#udhc-query").click();
      await page.locator("#udhc-query").pressSequentially("Hanuman Chalisa",{delay:20});
      assert.equal(await page.locator("#udhc-query").inputValue(),"Hanuman Chalisa");
      assert.equal(await page.locator("#udhc-query").evaluate(el=>el===document.activeElement),true);
      await effectsStopped();
      await page.locator("#udhc-query").press("Enter");
      await page.waitForURL(url=>url.pathname.endsWith("/find/")&&url.searchParams.get("w")==="Hanuman Chalisa");
      await page.goto(base+"#darshan");
      await page.locator("#shrine-plate").evaluate(image=>image.decode());
      // A document transition may restore a deep catalogue scroll offset.
      // Make the ritual artwork visibly present before initiating a new effect.
      await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
      await page.waitForFunction(()=>shrineArtworkVisible());
      await click(ring);await click(offer);
      try{await effectsRunning();}catch(error){
        throw Error("Ritual link fixture "+width+" "+JSON.stringify(await page.evaluate(()=>({visible:shrineArtworkVisible(),offset:scrollY,frame:swingFrame,offeringActive,room:currentRoom,hidden:document.hidden,status:document.querySelector("#diya-status").textContent})))+" "+error.message);
      }
      await click(page.locator('#darshan a').filter({hasText:"Ganesha prayers"}));
      await page.waitForURL(url=>url.pathname.endsWith("/categories/01-deities-sub-deities-and-divine-forms/ganesha/"));
      assert.deepEqual(errors,[]);
      console.log("PASS ritual offscreen/hidden graphics, scroll, intentional audio lifecycle and search at",width);
    }finally{await page.close();}
  }
  const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  for (const p of [phone]) await p.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await phone.goto(base+"#darshan",{waitUntil:"domcontentloaded"});
  await phone.waitForFunction(()=>document.querySelector("[data-living-arrival]"));
  assert.equal(await phone.locator("#diya").isVisible(),true);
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
  console.log("PASS finite site-wide light, persistent pause, Android-sized Tools grouping and reverse-to-forward Date Converter");
}finally{await browser.close();server.close();}
