import assert from "node:assert/strict";
import {chromium} from "playwright";
const base = process.env.HDC_PREVIEW_URL || "http://127.0.0.1:8912/devotional/";
const browser = await chromium.launch({executablePath: process.env.HDC_CHROME || undefined});
try {
  for (const [width,height] of [[320,760],[390,844],[1024,768],[1440,900]]) {
    const context = await browser.newContext({viewport:{width,height}, colorScheme:width===1440?"dark":"light", serviceWorkers:"block"});
    // This test is for local UI, not networked accounts or fonts.
    await context.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const mobile = width <= 650;
    let releaseArtwork;
    const artworkReady = new Promise(resolve => { releaseArtwork = resolve; });
    await context.route("**/temple-ghat-hero*.webp", async route => {
      await artworkReady;
      await route.continue();
    });
    const page = await context.newPage();
    const navigation = page.goto(base, {waitUntil:"domcontentloaded"});
    const primary = page.locator(".hdc-threshold__paths a").first();
    try {
      await primary.click({trial:true});
      assert.equal(await page.locator("[data-hdc-threshold]").getAttribute("data-hdc-cinematic"),null,
        "Native reading link is actionable while artwork is loading");
    } finally { releaseArtwork(); }
    await navigation;
    const hero = page.locator("[data-hdc-threshold]");
    const button = hero.locator("[data-hdc-motion]");
    await button.waitFor();
    await page.waitForFunction(() => document.querySelector("[data-hdc-motion]")?.getAttribute("data-motion-state") === "playing");
    assert.equal(await hero.getAttribute("data-hdc-cinematic"),"");
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForFunction(() => document.querySelector("[data-hdc-threshold]")?.hasAttribute("data-hdc-paused"));
    assert.equal(await artPlayState(), "paused");
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForFunction(() => !document.querySelector("[data-hdc-threshold]")?.hasAttribute("data-hdc-paused"));
    await button.focus(); await page.keyboard.press("Space");
    assert.equal(await button.getAttribute("data-motion-state"),"paused");
    assert.equal(await hero.getAttribute("data-hdc-cinematic"),"");
    assert.equal(await button.innerText(),"Resume scene");
    assert.equal(await artPlayState(),"paused");
    const playedLayer = () => hero.evaluate((el, phone) => phone
      ? getComputedStyle(el,"::after").animationName
      : getComputedStyle(el.querySelector(".udhc-hero-art img")).animationName, mobile);
    function artPlayState() {
      return hero.evaluate((el, phone) => phone
        ? getComputedStyle(el,"::after").animationPlayState
        : getComputedStyle(el.querySelector(".udhc-hero-art img")).animationPlayState, mobile);
    }
    const animation = mobile ? "hdc-threshold-phone-light" : "hdc-threshold-drift";
    const art=hero.locator(".udhc-hero-art img");
    assert.equal(await art.evaluate(img => img.complete && img.naturalWidth > 0),true);
    assert.equal(await playedLayer(),animation);
    assert.equal(await hero.locator(".hdc-threshold__frame").evaluate(el => getComputedStyle(el).pointerEvents),"none");
    if (process.env.HDC_PREVIEW_SHOTS) await page.screenshot({path:`${process.env.HDC_PREVIEW_SHOTS}/threshold-${width}.png`});
    const paths = hero.locator("nav a");
    assert.deepEqual(await paths.evaluateAll(nodes => nodes.map(a => a.getAttribute("href"))),["library/","panchang/","master-index/"].map(path => new URL(path,base).href));
    for (const path of await paths.all()) await path.click({trial:true});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await page.locator(".abp-feedback-float").evaluate(e => getComputedStyle(e).position),"static");
    await button.focus(); await page.keyboard.press("Space");
    assert.equal(await button.getAttribute("data-motion-state"),"playing");
    assert.equal(await playedLayer(),animation);
    assert.equal(await hero.locator(".hdc-threshold__light").evaluate(el => getComputedStyle(el).display === "none" || getComputedStyle(el).animationName === "hdc-lamplight"),true);
    if (mobile) {
      assert.equal(await art.evaluate(img => getComputedStyle(img).animationName),"none");
      assert.equal(await hero.locator(".hdc-threshold__light").evaluate(el => getComputedStyle(el).display),"none");
    }
    if (process.env.HDC_PREVIEW_SHOTS) {
      await page.waitForTimeout(1100);
      await page.screenshot({path:`${process.env.HDC_PREVIEW_SHOTS}/threshold-${width}-motion.png`});
    }
    await hero.evaluate((el, phone) => (phone ? el : el.querySelector(".udhc-hero-art img")).dispatchEvent(
      new AnimationEvent("animationend",{animationName:phone ? "hdc-threshold-phone-light" : "hdc-threshold-drift",
        pseudoElement:phone ? "::after" : "", bubbles:true})),mobile);
    assert.equal(await hero.getAttribute("data-hdc-cinematic"),null);
    assert.equal(await button.innerText(),"Replay scene");
    await page.reload();
    await button.waitFor();
    assert.equal(await button.innerText(),"Replay scene","opening only runs automatically once per tab session");
    await button.click();
    assert.equal(await hero.getAttribute("data-hdc-cinematic"),"");
    await page.emulateMedia({reducedMotion:"reduce"});
    await button.waitFor({state:"hidden"});
    assert.equal(await hero.getAttribute("data-hdc-cinematic"),null);
    await page.reload();
    await hero.waitFor();
    assert.equal(await button.isVisible(),false);
    assert.equal(await hero.getAttribute("data-hdc-cinematic"),null);
    await paths.first().click();
    const input = page.getByLabel("Find a book by title");
    const guide = page.locator("[data-hdc-library]");
    await input.waitFor();
    assert.equal(await page.locator(".abp-book:visible").count(),80);
    const shelves=guide.locator("[data-library-shelves]");
    assert.equal(await shelves.count(),1);
    assert.equal(await shelves.getAttribute("open"),null);
    assert.equal(await guide.locator("nav a:visible").count(),0);
    await shelves.locator("summary").click();
    assert.equal(await guide.locator("nav a:visible").count(),10);
    const shelf = guide.locator("nav a").nth(1);
    await shelf.click();
    await page.waitForFunction(() => location.hash === "#library-shelf-2");
    await input.fill("chandogya upanishad");
    assert.equal(await page.locator(".abp-book:visible").count(),1);
    assert.match(await page.locator(".abp-book:visible h3").innerText(), /Chandogya Upanishad/i);
    await input.fill("zzzz no such title");
    assert.equal(await page.locator(".abp-book:visible").count(),0);
    assert.match(await guide.getByRole("status").innerText(),/No matching/);
    await guide.getByRole("button",{name:"Clear"}).click();
    assert.equal(await page.locator(".abp-book:visible").count(),80);
    assert.equal(await input.evaluate(e => document.activeElement === e),true);
    await context.close();
    console.log(`${width}px: hero, autoplay, motion, feedback, routes, shelf jumps, book search and reset passed`);
  }
  const savedData = await browser.newContext({serviceWorkers:"block"});
  await savedData.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  await savedData.addInitScript(() => {
    Object.defineProperty(navigator, "connection", {value:{saveData:true, addEventListener() {}}});
  });
  const savedDataPage = await savedData.newPage();
  await savedDataPage.goto(base);
  assert.equal(await savedDataPage.locator("[data-hdc-motion]").isVisible(),false);
  assert.equal(await savedDataPage.locator("[data-hdc-threshold]").getAttribute("data-hdc-cinematic"),null);
  await savedData.close();
  console.log("Data saver suppresses the opening animation and replay control");
} finally { await browser.close(); }
