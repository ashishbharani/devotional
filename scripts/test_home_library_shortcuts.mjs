import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.HDC_PREVIEW_URL || "http://127.0.0.1:8912/devotional/";
const browser = await chromium.launch({ executablePath: process.env.HDC_CHROME || undefined });
const top = async (locator) => (await locator.boundingBox()).y;
try {
  for (const [width,height] of [[320,760],[390,844],[1440,900]]) {
    const context = await browser.newContext({
      viewport: { width,height }, serviceWorkers: "block", reducedMotion: "reduce"
    });
    const heavy = [];
    await context.route("**/*", route => {
      const url = route.request().url();
      if (!url.startsWith(base)) return route.abort();
      if (/\/(?:works-index|universal-search)\.json(?:\?|$)/.test(url)) heavy.push(url);
      return route.continue();
    });
    const page = await context.newPage();
    const assertFit = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    const dock = page.locator(".hdc-bottom-navigation");
    const available = async () => (await dock.isVisible()) ? top(dock) : height;
    const capture = async (name) => {
      if (process.env.HDC_PREVIEW_SHOTS) {
        await page.screenshot({path: `${process.env.HDC_PREVIEW_SHOTS}/${name}-${width}.png`});
      }
    };

    await page.goto(base);
    const overview = page.locator("#hdc-daily-title");
    const stats = page.locator(".abp-stats");
    assert.ok(await top(overview) < await top(stats), "Daily Darshan comes before statistics");
    assert.equal(await page.locator(".hdc-daily [data-panchang-view=summary]").count(), 1);
    if (width === 390) {
      const summary = await page.locator(".hdc-daily > details > summary").boundingBox();
      assert.ok(summary.height >= 44 && summary.y + summary.height <= await available(),
        "the complete Daily Darshan Panchang control is visible above the phone dock");
    }
    assert.ok(await assertFit());
    await capture("home");

    await page.goto(base + "explore/");
    const popular = page.getByRole("region", { name: "Browse popular deities" });
    const hanuman = popular.getByRole("link", { name: "Hanuman", exact: true });
    assert.equal(await popular.getByRole("link").count(), 4);
    const coords = await hanuman.boundingBox();
    assert.ok(coords.height >= 44);
    assert.ok(coords.y + coords.height <= await available(), "a full browse link sits above the mobile dock");
    assert.match(await hanuman.getAttribute("href"), /\/hanuman\/$/);
    await capture("explore");
    await hanuman.click();
    await page.waitForURL(/\/hanuman\/$/);
    assert.ok(await page.locator("h1").isVisible());

    await page.goto(base + "ask-library/");
    const input = page.getByRole("searchbox", { name: "What would you like to read or find?" });
    const examples = page.getByRole("group", { name: "Try an example" });
    const verse = examples.getByRole("button", { name: "Gita 2.47", exact: true });
    await verse.waitFor();
    assert.ok((await verse.boundingBox()).height >= 44);
    await verse.focus();
    await page.keyboard.press("Enter");
    assert.equal(await input.inputValue(), "Gita 2.47");
    assert.match(await page.getByRole("link", { name: "Read Bhagavad Gita 2.47" }).getAttribute("href"), /#gita-2-47$/);
    await examples.getByRole("button", { name: "Hanuman Chalisa in Hindi", exact: true }).click();
    assert.match(await page.locator("[data-ask-status]").innerText(), /Awadhi.*No Hindi translation is verified/);
    assert.match(await page.getByRole("link", { name: "Find recordings on YouTube" }).getAttribute("href"), /^https:\/\/www\.youtube\.com\/results/);
    assert.ok(await assertFit());
    await capture("ask");

    await page.goto(base + "library/");
    const read = page.getByRole("region", { name: "Read original texts here" });
    assert.deepEqual(await read.getByRole("link").allTextContents(), ["Bhagavad Gita", "Valmiki Ramayana", "Ramcharitmanas", "Mahabharata"]);
    const gita = read.getByRole("link", { name: "Bhagavad Gita", exact: true });
    const readBox = await gita.boundingBox();
    assert.ok(readBox.height >= 44 && readBox.y + readBox.height <= await available());
    const filter = page.getByRole("checkbox", { name: "Hosted originals only" });
    assert.equal(await page.locator(".abp-book:visible").count(), 80);
    await capture("library");
    await filter.check();
    assert.equal(await page.locator(".abp-book:visible").count(), 4);
    const query = page.getByRole("searchbox", { name: "Find a book by title" });
    await query.fill("gita");
    assert.equal(await page.locator(".abp-book:visible").count(), 1);
    await page.locator("[data-hdc-library]").getByRole("button", { name: "Clear", exact: true }).click();
    assert.equal(await filter.isChecked(), false);
    assert.equal(await page.locator(".abp-book:visible").count(), 80);
    assert.ok(await assertFit());
    assert.deepEqual(heavy, [], "entry pages and exact examples never download the full catalogue");
    await context.close();
    console.log(`PASS home / Explore / Ask / Library at ${width}px`);
  }
  const resumeContext = await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:"block", reducedMotion:"reduce" });
  await resumeContext.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  const resumePage = await resumeContext.newPage();
  const key = "dhc:last-primary-room:v1";
  const resume = resumePage.locator("[data-room-resume]");
  await resumePage.goto(base);
  assert.ok(await resume.isHidden(), "first visit has no shortcut");
  assert.equal(await resume.locator("a").count(), 0, "first visit has no placeholder anchor");
  await resumePage.getByRole("link", {name:"Read sacred texts", exact:true}).first().click();
  await resumePage.waitForURL(base + "library/");
  await resumePage.waitForFunction(key => localStorage.getItem(key) === "library", key);
  const openFind = await resumeContext.newPage();
  await resumePage.evaluate(() => window.addEventListener("storage", event => {
    if (event.newValue === "find") document.documentElement.dataset.roomStorageSeen = "find";
  }));
  await openFind.goto(base+"find/");
  await resumePage.waitForFunction(() => document.documentElement.dataset.roomStorageSeen === "find");
  assert.equal(await openFind.evaluate(key => localStorage.getItem(key), key), "find", "open Library tab does not overwrite Find");
  await openFind.close();
  await resumePage.reload();
  await resumePage.waitForFunction(key => localStorage.getItem(key) === "library", key);
  await resumePage.goto(base);
  await resumePage.getByRole("link", { name:"Resume: Library", exact:true }).waitFor();
  assert.equal(resumePage.url(), base, "a returning visit does not redirect");
  await resumePage.goto(base + "welcome/");
  assert.equal(resumePage.url(), base + "welcome/");
  const continueLibrary = resumePage.getByRole("link", { name:"Resume: Library", exact:true });
  await continueLibrary.waitFor();
  assert.equal(await continueLibrary.getAttribute("href"), base+"library/");
  await continueLibrary.press("Enter");
  await resumePage.waitForURL(base + "library/");
  // Activate the actual mobile Reader link in either rendered navigation shell.
  const readerRoom = resumePage.locator('a:is([data-dock-route], [data-living-room="reader"])[href$="/reader/"]:visible');
  await readerRoom.click();
  await resumePage.waitForURL(base + "reader/");
  await resumePage.waitForFunction(key => localStorage.getItem(key) === "reader", key);
  await resumePage.goto(base);
  const continueReader = resumePage.getByRole("link", {name:"Resume: Sacred Reader", exact:true});
  await continueReader.waitFor();
  assert.equal(resumePage.url(), base, "returning after Reader does not redirect");
  assert.equal(await continueReader.getAttribute("href"), base + "reader/");
  await continueReader.press("Enter");
  await resumePage.waitForURL(base + "reader/");

  // A utility is not the primary Tools room; its path/parameters never persist.
  await resumePage.goto(base + "tools/indian-ephemeris/?from=fixture");
  assert.equal(await resumePage.evaluate(key => localStorage.getItem(key), key), "reader");
  await resumePage.goto(base + "tools/?from=fixture");
  await resumePage.waitForFunction(key => localStorage.getItem(key) === "tools", key);
  await resumePage.goto(base);
  const continueTools = resumePage.getByRole("link", {name:"Resume: Tools", exact:true});
  await continueTools.waitFor();
  assert.equal(resumePage.url(), base, "returning after Tools does not redirect");
  assert.equal(await continueTools.getAttribute("href"), base + "tools/", "only the canonical room URL is offered");
  await continueTools.press("Enter");
  await resumePage.waitForURL(base + "tools/");
  await resumePage.goto(base + "#darshan");
  await resumePage.waitForFunction(key => localStorage.getItem(key) === "darshan", key);
  await resumePage.goto(base + "welcome/");
  const continueDarshan = resumePage.getByRole("link", { name:"Resume: Darshan", exact:true });
  await continueDarshan.waitFor();
  assert.equal(await continueDarshan.getAttribute("href"), base+"#darshan");
  await resumePage.evaluate(key => localStorage.setItem(key, "https://example.test/"),key);
  await resumePage.reload();
  assert.ok(await resume.isHidden());
  assert.equal(await resume.locator("a").count(), 0, "invalid storage has no placeholder anchor");
  assert.equal(resumePage.url(), base+"welcome/");
  await resumeContext.close();

  const blocked = await browser.newContext();
  await blocked.addInitScript(() => Object.defineProperty(window, "localStorage", {get() {throw new Error("blocked");}}));
  const blockedPage = await blocked.newPage();
  await blockedPage.goto(base+"welcome/");
  assert.ok(await blockedPage.locator("[data-room-resume]").isHidden());
  assert.equal(await blockedPage.locator("[data-room-resume] a").count(), 0);
  await blocked.close();
  console.log("PASS optional last-room shortcut from Home and Welcome, keyboard, invalid storage and storage denial");
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const page = await plain.newPage();
  await page.goto(base + "welcome/");
  assert.ok(await page.locator("[data-room-resume]").isHidden());
  assert.equal(await page.locator("[data-room-resume] a").count(), 0);
  await page.goto(base + "library/");
  assert.equal(await page.locator("[data-book-reader]").count(), 4);
  assert.equal(await page.getByRole("region", {name:"Read original texts here"}).getByRole("link").count(), 4);
  assert.equal(await page.locator(".abp-book").count(), 80);
  await plain.close();
  console.log("PASS the four hosted routes and all 80 Library links survive with JavaScript disabled");
} finally { await browser.close(); }
