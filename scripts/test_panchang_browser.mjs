import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, stat, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { testLocationWorkflow } from "./test_location_workflow_browser.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = path.resolve(process.env.PANCHANG_TEST_SITE || path.join(root, "site"));
const brandName = "Divine Hindu Cosmos";
const brandWidths = [320, 360, 375, 390, 412, 768, 1024, 1440];
const shots = process.env.PANCHANG_SCREENSHOTS;
if (shots) await mkdir(shots, { recursive: true });
const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
let legacyWorker = false;
mime[".wasm"] = "application/wasm";
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    if (legacyWorker && url.pathname === "/devotional/sw.js") {
      response.writeHead(200, { "Content-Type": "text/javascript", "Cache-Control": "no-cache" });
      response.end(`self.addEventListener('install', e => e.waitUntil(caches.open('udhc-shell-test-legacy').then(c => c.put('assets/panchang/panchang-engine.mjs', new Response('obsolete engine'))).then(() => self.skipWaiting()))); self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));`);
      return;
    }
    const relative = decodeURIComponent(url.pathname).replace(/^\/devotional\/?/, "");
    // Optional local development mode: validate current location modules without
    // regenerating thousands of catalogue pages after each JavaScript edit.
    // CI/default mode always tests the actual strict-build output.
    const directory = process.env.LOCATION_TEST_SOURCE && (/^assets\/(panchang|ephemeris)\//.test(relative) || relative === "stylesheets/ephemeris.css") ? path.join(root, "docs") : site;
    let file = path.resolve(directory, relative.replace(/^\//, ""));
    if (file !== directory && !file.startsWith(directory + path.sep)) { response.writeHead(403).end(); return; }
    if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
    response.writeHead(200, { "Content-Type": relative === "sitemap.xml" ? "application/xml" : mime[path.extname(file)] || "application/octet-stream" });
    if (relative === "sitemap.xml") {
      // Material matches sitemap URLs exactly (including port). The production
      // build names GitHub Pages; adapt only the test response to this server.
      const xml = (await readFile(file, "utf8")).replace(/https:\/\/ashishbharani\.github\.io\/devotional\//g, `http://127.0.0.1:${server.address().port}/devotional/`);
      response.end(xml);
    } else response.end(await readFile(file));
  } catch (_) { response.writeHead(404).end("Not found"); }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}/devotional/`;
const browser = await chromium.launch({ headless: true, ...(process.env.PANCHANG_BROWSER ? { executablePath: process.env.PANCHANG_BROWSER } : {}) });
let passed = 0;
const checkLayout = async (page, label) => {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: no horizontal page overflow`);
  const failures = await page.locator(".abp-panchang, .abp-panchang-calendar__card").evaluateAll((elements) => elements.filter((element) => element.scrollWidth > element.clientWidth + 2).map((element) => element.className));
  assert.deepEqual(failures, [], `${label}: no card overflow`);
};
const ready = (page) => page.waitForFunction(() => document.querySelector("[data-panchang-status]")?.dataset.state === "ready", null, { timeout: 60000 });
const moonText = async (scope) => Promise.all(["moonrise", "moonset"].map((field) => scope.locator(`[data-panchang-field='${field}']`).innerText()));
if (process.env.PANCHANG_BASELINE) {
  for (const width of [360, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 950 }, reducedMotion: "reduce", serviceWorkers: "block" });
    const page = await context.newPage();
    for (const [label, route] of [["home", ""], ["daily", "panchang/?date=2026-10-03"], ["monthly", "hindu-calendar/"]]) {
      await page.goto(base + route);
      await ready(page);
      if (label === "home") await page.locator("details.abp-home-index > summary").filter({ hasText: "TODAY PANCHANG" }).click();
      await page.screenshot({ path: path.join(shots, `${label}-before-${width}.png`), fullPage: true });
    }
    await context.close();
  }
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  process.exit(0);
}
async function testEngineDependencyRecovery() {
  // Engine/module failure must yield an honest message rather than stale data.
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  const abortEngine = route => route.abort();
  await context.route("**/panchang-engine.mjs", abortEngine);
  await page.goto(`${base}panchang/?date=2026-10-03`);
  await page.waitForFunction(() => document.querySelector("[data-panchang-status]")?.dataset.state === "error", null, { timeout: 60000 });
  assert.equal(await page.locator("[data-panchang-tithis] li").count(), 0);
  const origin = await page.evaluate(() => performance.timeOrigin);
  await context.unroute("**/panchang-engine.mjs", abortEngine);
  await page.getByRole("button", { name: "Retry calculation", exact: true }).press("Enter");
  await ready(page);
  assert.equal(await page.evaluate(() => performance.timeOrigin), origin);
  assert.ok(await page.locator("[data-panchang-tithis] li").count() > 0);
  await context.close();
  console.log("PASS failed engine dependency leaves no stale tithis and restarts the worker in place");
}

async function testUIImportGraphRecovery(dependency = "settings") {
  const context = await browser.newContext({ serviceWorkers: "block" });
  try {
    const page = await context.newPage();
    let failedDependency = 0;
    const alternateRequests = new Map();
    page.on("request", request => {
      const name = new URL(request.url()).pathname.split("/").pop();
      if (/\.retry(?:-fallback)?\.mjs$/.test(name)) alternateRequests.set(name, (alternateRequests.get(name) || 0) + 1);
    });
    await page.route(`**/assets/panchang/${dependency}.mjs`, (route) => {
      failedDependency++;
      return failedDependency === 1 ? route.fulfill({ status: 503 }) : route.continue();
    });
    await page.goto(base + "panchang/?date=2026-10-03");
    const view = page.locator('[data-panchang-view="full"]');
    const origin = await page.evaluate(() => performance.timeOrigin);
    const retry = view.getByRole("button", { name: "Retry Panchang", exact: true });
    await retry.waitFor();
    await view.locator("[data-panchang-change-city]").click();
    assert.equal(await view.locator("[data-hdc-panchang-settings]").evaluate(node => node.open), true);
    await retry.press("Enter");
    await page.waitForFunction(() => {
      const status = document.querySelector("[data-panchang-status]");
      return status?.dataset.state === "ready" || status?.dataset.state === "error";
    }, null, {timeout: 60000});
    assert.equal(await view.locator("[data-panchang-status]").getAttribute("data-state"), "ready", "the failed static dependency needs a new module identity");
    assert.equal(await page.evaluate(() => performance.timeOrigin), origin);
    assert.equal(await view.locator("[data-hdc-panchang-settings]").evaluate(node => node.open), true);
    assert.equal(await view.locator("[data-panchang-date]").inputValue(), "2026-10-03");
    assert.match(await view.locator('[data-panchang-field="sunrise"]').first().innerText(), /\d+:\d{2}/);
    assert.equal(failedDependency, 1);
    const expectedRetry = [
      "calendar-export", "date-time", "festival-links", "festival-list", "festival-rules",
      "location-controls", "panchang-app", "panchang-client", "panchang-display", "regional-festival-references", "settings",
    ].map(name => name + ".retry.mjs");
    // The settings fallback is needed only when the original settings module
    // fails; a regional-reference failure must reuse canonical session state.
    if (dependency === "settings") expectedRetry.push("settings.retry-fallback.mjs");
    assert.deepEqual([...alternateRequests.keys()].sort(), expectedRetry.sort());
    assert.ok([...alternateRequests.values()].every(count => count === 1), "each retry module must be requested exactly once");
    console.log(`PASS ${dependency} static UI dependency failure recovers using the exact bounded alternate UI graph in place`);
  } finally {
    await context.close();
  }
}

async function testSharedSessionSettingsRecovery() {
  const context = await browser.newContext({ serviceWorkers: "block" });
  try {
    const page = await context.newPage();
    await page.route("**/assets/panchang/location-controls.mjs", route => route.fulfill({status: 503}));
    await page.goto(base + "panchang/?date=2026-10-03");
    const view = page.locator('[data-panchang-view="full"]');
    const retry = view.getByRole("button", {name: "Retry Panchang", exact: true});
    await retry.waitFor();
    const saved = await page.evaluate(async () => {
      // An earlier ephemeris view can have a session-only setting in the
      // canonical module even if a separate Panchang dependency failed.
      const settings = await import("../assets/panchang/settings.mjs");
      const before = localStorage.getItem(settings.STORAGE_KEY);
      settings.saveSettings({location: {...settings.DEFAULT_LOCATION, name:"Synthetic session location", id:"synthetic-session"}, convention:"purnimanta"}, {persist:false});
      return before;
    });
    await retry.press("Enter");
    await ready(page);
    assert.match(await view.locator('[data-panchang-field="location"]').innerText(), /Synthetic session location/);
    assert.equal(await view.locator("[data-panchang-setting=convention]").innerText(), "Purnimanta");
    assert.equal(await page.evaluate(() => localStorage.getItem("abp-panchang-settings-v1")), saved);
    console.log("PASS alternate settings graph reuses canonical session-only state without persisting it");
  } finally {
    await context.close();
  }
}

async function testCachedUIImportGraphRecovery() {
  const context = await browser.newContext({ serviceWorkers: "allow" });
  try {
    const page = await context.newPage();
    const url = base + "panchang/?date=2026-10-03";
    await page.goto(url);
    await ready(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.reload();
    await ready(page);
    // Set a synthetic city and calendar convention through the ordinary UI.
    const view = page.locator('[data-panchang-view="full"]');
    await view.locator("[data-panchang-change-city]").click();
    await view.locator("[data-panchang-location]").fill("Mumbai, Maharashtra");
    await page.waitForFunction(() => /Mumbai/.test(document.querySelector('[data-panchang-field="location"]')?.textContent));
    await view.locator("[data-panchang-convention]").selectOption("purnimanta");
    await ready(page);
    const before = await view.locator('[data-panchang-field="sunrise"]').first().innerText();
    const saved = await page.evaluate(() => localStorage.getItem("abp-panchang-settings-v1"));
    // Simulate corruption of one *original* shell module. The alternate
    // graph must be available in the same versioned shell without network.
    const removed = await page.evaluate(async () => {
      const shell = (await caches.keys()).find(name => name.startsWith("udhc-shell-"));
      const cache = await caches.open(shell);
      const original = new URL("../assets/panchang/settings.mjs", location.href).href;
      const alternate = new URL("../assets/panchang/settings.retry.mjs", location.href).href;
      return { deleted: await cache.delete(original), alternate: !!(await cache.match(alternate)) };
    });
    assert.deepEqual(removed, { deleted: true, alternate: true });
    await context.setOffline(true);
    await page.reload();
    const origin = await page.evaluate(() => performance.timeOrigin);
    const retry = view.getByRole("button", { name: "Retry Panchang", exact: true });
    await retry.waitFor();
    await retry.press("Enter");
    await ready(page);
    assert.equal(await page.evaluate(() => performance.timeOrigin), origin);
    assert.equal(await page.evaluate(() => localStorage.getItem("abp-panchang-settings-v1")), saved);
    assert.equal(await view.locator("[data-panchang-date]").inputValue(), "2026-10-03");
    assert.match(await view.locator('[data-panchang-field="location"]').innerText(), /Mumbai/);
    assert.equal(await view.locator("[data-panchang-setting=convention]").innerText(), "Purnimanta");
    assert.equal(await view.locator('[data-panchang-field="sunrise"]').first().innerText(), before);
    console.log("PASS cached UI graph recovery offline preserves city, convention and identical sunrise");
  } finally {
    await context.close();
  }
}

async function testBoundedBootRetry() {
  const context = await browser.newContext({ serviceWorkers: "block" });
  try {
    const page = await context.newPage();
    let imports = 0;
    await page.route(/\/assets\/panchang\/panchang-app(?:\.retry)?\.mjs(?:\?.*)?$/, (route) => {
      imports++;
      return route.fulfill({ status: 503 });
    });
    await page.goto(base + "hindu-calendar/?date=2026-10-03");
    const origin = await page.evaluate(() => performance.timeOrigin);
    await page.getByRole("button", { name: "Retry Panchang", exact: true }).press("Enter");
    await page.waitForFunction(() => document.querySelector("[data-panchang-status]")?.dataset.state === "error"
      && !document.querySelector("[data-panchang-boot-retry]"));
    assert.equal(imports, 2, "a permanent import failure attempts no unbounded retry");
    assert.equal(await page.evaluate(() => performance.timeOrigin), origin);
    console.log("PASS permanent entry failure stops after one explicit local attempt without page navigation");
  } finally {
    await context.close();
  }
}

async function testSectionRecovery() {
  const context = await browser.newContext({ serviceWorkers: "block" });
  try {
    const page = await context.newPage();
    let entryRequests = 0;
    let workerRequests = 0;
    await page.route(/\/assets\/panchang\/panchang-app(?:\.retry)?\.mjs(?:\?.*)?$/, (route) => {
      entryRequests += 1;
      return entryRequests === 1 ? route.fulfill({ status: 503 }) : route.continue();
    });
    await context.route("**/assets/panchang/panchang-worker.mjs", (route) => {
      workerRequests += 1;
      return workerRequests === 1 ? route.fulfill({ status: 503 }) : route.continue();
    });
    await page.goto(base + "panchang/?date=2026-10-03");
    const view = page.locator('[data-panchang-view="full"]');
    const settings = view.locator("[data-hdc-panchang-settings]");
    const url = page.url(), timeOrigin = await page.evaluate(() => performance.timeOrigin);
    const bootRetry = view.getByRole("button", { name: "Retry Panchang", exact: true });
    await bootRetry.waitFor();
    await view.locator("[data-panchang-change-city]").click();
    assert.equal(await settings.evaluate((node) => node.open), true);
    await bootRetry.press("Enter");
    const calculationRetry = view.getByRole("button", { name: "Retry calculation", exact: true });
    await calculationRetry.waitFor();
    assert.equal(await view.locator("[data-panchang-date]").inputValue(), "2026-10-03");
    assert.equal(await settings.evaluate((node) => node.open), true);
    await calculationRetry.press("Enter");
    await ready(page);
    assert.equal(page.url(), url);
    assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin, "Retry must not reload the document");
    assert.equal(await settings.evaluate((node) => node.open), true, "Retry preserves the open settings panel");
    assert.equal(await view.locator("[data-panchang-date]").inputValue(), "2026-10-03");
    assert.match(await view.locator('[data-panchang-field="sunrise"]').first().innerText(), /\d+:\d{2}/);
    assert.equal(await view.locator("[data-panchang-status] button").count(), 0);
    assert.equal(entryRequests, 2, "one initial entry import and one local retry");
    assert.equal(workerRequests, 2, "one initial worker and one local replacement");
    await view.locator('[data-date-shift="1"]').click();
    await page.waitForURL(/date=2026-10-04$/);
    await ready(page);
    assert.equal(await view.locator("[data-panchang-date]").inputValue(), "2026-10-04",
      "after both retries, the date shift is still installed once");
    console.log("Panchang section recovery: entry HTTP 503 then worker HTTP 503 recovered in the same document; controls and date navigation retained.");
  } finally {
    await context.close();
  }
}

async function testMonthlyFestivalLabels() {
  for (const width of [320, 1440]) {
    const context = await browser.newContext({ viewport:{width,height:900}, timezoneId:"America/New_York", reducedMotion:"reduce", serviceWorkers:"block" });
    try {
      const page = await context.newPage();
      const errors=[];
      page.on("pageerror", error=>errors.push(error.message));
      await page.goto(base+"hindu-calendar/?date=2026-12-24");
      await ready(page);
      const index=page.locator("[data-calendar-observance-index]");
      const summary=index.locator("summary");
      await summary.press("Enter");
      assert.equal(await index.evaluate(el=>el.open),true);
      const day=page.locator(".abp-panchang-calendar__day[href*='date=2026-12-23']");
      assert.deepEqual(await day.locator("[data-calendar-festival]").allTextContents(),["Dattatreya Jayanti","Annapurna Jayanti","Purnima"]);
      assert.match(await index.innerText(), /Dattatreya Jayanti · Annapurna Jayanti · Purnima/);
      assert.match(await index.innerText(), /not festival rulings/);
      async function checkMonth() {
        const actual = await page.locator("[data-calendar-grid] .abp-panchang-calendar__day[href]").evaluateAll(days=>days.flatMap(day=>{
          const names=[...day.querySelectorAll("[data-calendar-festival],[data-calendar-tithi-marker],[data-calendar-review-marker]")];
          const card=day.getBoundingClientRect();
          if(!names.length)return [];
          return [{date:new URL(day.href).searchParams.get("date"), names:names.map(el=>el.textContent),
            clear:names.every(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=card.left-1&&r.right<=card.right+1&&r.top>=card.top-1&&r.bottom<=card.bottom+1;})}];
        }));
        const agenda=await index.locator("li").evaluateAll(items=>items.map(item=>({
          date:new URL(item.querySelector("a").href).searchParams.get("date"),
          names:[...item.querySelectorAll("p")].flatMap(p=>p.lastChild.textContent.split(" · "))
        })));
        assert.ok(actual.every(row=>row.clear),"all calendar labels fit within their day cards");
        assert.deepEqual(agenda, actual.map(({date,names})=>({date,names})));
        await checkLayout(page,`monthly festivals ${width}`);
      }
      await checkMonth();
      const corrected=page.locator(".abp-panchang-calendar__day[href*='date=2026-12-26']");
      assert.ok((await corrected.locator("[data-calendar-festival]").allTextContents()).includes("Sankashti Chaturthi"));
      const old=page.locator(".abp-panchang-calendar__day[href*='date=2026-12-27']");
      assert.ok(!(await old.locator("[data-calendar-festival]").allTextContents()).includes("Sankashti Chaturthi"));
      await page.getByRole("button",{name:/next month/i}).click();
      await page.waitForFunction(()=>document.querySelector("[data-calendar-month]")?.value==="1"&&document.querySelector("[data-panchang-status]")?.dataset.state==="ready"&&document.querySelector("[data-calendar-observance-index] li a")?.href.includes("2027-01"));
      assert.equal(await index.evaluate(el=>el.open),true);
      const january=page.locator(".abp-panchang-calendar__day[href*='date=2027-01-22']");
      assert.deepEqual(await january.locator("[data-calendar-festival]").allTextContents(),["Pausha Purnima","Shakambhari Purnima","Purnima"]);
      assert.deepEqual(await january.locator("[data-calendar-tithi-marker]").allTextContents(),["Purnima Tithi"]);
      assert.equal(await index.locator("a[href*='2026-12']").count(),0);
      await checkMonth();
      await page.goto(base+"hindu-calendar/?date=2027-05-23");
      await ready(page);
      if (!(await index.evaluate(el=>el.open))) await index.locator("summary").press("Enter");
      for(const date of ["2027-05-23","2027-05-24"]) {
        const card=page.locator(`.abp-panchang-calendar__day[href*='date=${date}']`);
        assert.deepEqual(await card.locator("[data-calendar-review-marker]").allTextContents(),["Sankashti date requires regional review"]);
        assert.ok(!(await card.locator("[data-calendar-festival]").allTextContents()).includes("Sankashti Chaturthi"));
      }
      assert.match(await index.innerText(),/Unresolved observance dates: Sankashti date requires regional review/);
      await checkMonth();
      await page.goto(base+"panchang/?date=2027-05-23");
      await ready(page);
      const review=page.locator("[data-panchang-festivals] li").filter({hasText:"Sankashti date requires regional review"});
      assert.equal(await review.count(),1);
      assert.equal(await review.locator("a[download],button").count(),0);
      await page.goto(base+"panchang/?date=2026-12-26");
      await ready(page);
      const confirmed=page.locator("[data-panchang-festivals] li").filter({has:page.locator("strong", {hasText:"Sankashti Chaturthi"})});
      assert.equal(await confirmed.count(),1);
      assert.equal(await confirmed.locator("a[download]").count(),1);
      assert.match(await confirmed.getByRole("link",{name:"Traditional rule reference"}).getAttribute("href"),/kamakoti/);
      await checkLayout(page,`confirmed Sankashti ${width}`);
      assert.deepEqual(errors,[]);
    } finally { await context.close(); }
  }
  console.log("PASS monthly festival display: all labels, accessible agenda, two month boundaries, mobile and desktop");
}

try {
  if (process.env.PANCHANG_MONTHLY_FESTIVALS_ONLY) {
    await testMonthlyFestivalLabels();
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    process.exit(0);
  } else if (!process.env.PANCHANG_GRAPH_ONLY && !process.env.PANCHANG_RECOVERY_ONLY &&
    !process.env.PANCHANG_FESTIVAL_LIST_ONLY && !process.env.PANCHANG_CALENDAR_EXPORT_ONLY &&
    !process.env.LOCATION_WORKFLOW_ONLY && !process.env.BRANDING_ONLY && !process.env.PANCHANG_PWA_ONLY) {
    await testMonthlyFestivalLabels();
  }
  if (process.env.PANCHANG_GRAPH_ONLY) {
    await testUIImportGraphRecovery();
    await testUIImportGraphRecovery("regional-festival-references");
    await testSharedSessionSettingsRecovery();
    await testCachedUIImportGraphRecovery();
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    process.exit(0);
  }
  if (process.env.PANCHANG_RECOVERY_ONLY) {
    await testUIImportGraphRecovery();
    await testUIImportGraphRecovery("regional-festival-references");
    await testSharedSessionSettingsRecovery();
    await testCachedUIImportGraphRecovery();
    await testSectionRecovery();
    await testEngineDependencyRecovery();
    await testBoundedBootRetry();
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    process.exit(0);
  }
  if (process.env.PANCHANG_FESTIVAL_LIST_ONLY) {
    for (const width of [320, 768, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" });
      const page = await context.newPage();
      await page.goto(base + "panchang/?date=2026-11-08");
      await ready(page);
      const follow = page.getByRole("button", {name:"Follow observance: Diwali (Lakshmi Puja)", exact:true});
      await follow.press("Enter");
      assert.equal(await follow.getAttribute("aria-pressed"), "true");
      await page.getByText("My Festival List",{exact:true}).press("Enter");
      await page.getByLabel("Only show followed observances").check();
      assert.equal(await page.locator("[data-panchang-festivals] button:visible").count(),1);
      await page.reload();
      await ready(page);
      assert.equal(await follow.getAttribute("aria-pressed"),"true");
      await page.goto(base + "panchang/?date=2026-10-03");
      await ready(page);
      await page.getByText("My Festival List",{exact:true}).press("Enter");
      await page.getByRole("button",{name:"Remove Diwali (Lakshmi Puja) from My Festival List",exact:true}).press("Enter");
      await page.goto(base + "panchang/?date=2026-11-08");
      await ready(page);
      assert.equal(await follow.getAttribute("aria-pressed"),"false");
      await checkLayout(page,`${width}px festival list`);
      await context.close();
    }
    console.log("Panchang festival list: follow, filter, reload, remove across dates; 320/768/1440px.");
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    process.exit(0);
  }
  if (process.env.PANCHANG_CALENDAR_EXPORT_ONLY) {
    for (const width of [320, 390, 768, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 },
        acceptDownloads: true, serviceWorkers: "block" });
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date("2026-11-07T08:00:00Z"));
      await page.goto(base + "panchang/?date=2026-11-08");
      await ready(page);
      const link = page.getByRole("link", { name: "Download all-day calendar event for Diwali (Lakshmi Puja)", exact: true });
      await link.scrollIntoViewIfNeeded();
      assert.ok((await link.boundingBox()).height >= 44, `${width}px: 44px calendar link`);
      await checkLayout(page, `${width}px festival calendar event`);
      await link.focus();
      const pending = page.waitForEvent("download");
      await page.keyboard.press("Enter");
      const file = await pending;
      assert.equal(file.suggestedFilename(), "observance-2026-11-08.ics");
      const event = (await readFile(await file.path(), "utf8")).replace(/\r\n /g, "");
      assert.match(event, /DTSTART;VALUE=DATE:20261108\r\nDTEND;VALUE=DATE:20261109/);
      assert.match(event, /SUMMARY:Diwali \(Lakshmi Puja\)/);
      assert.match(event, /No ritual time is included/);
      assert.doesNotMatch(event, /VALARM/);
      const festival = link.locator("..");
      const summary = festival.getByText("Add a preparation reminder", {exact:true});
      await summary.press("Enter");
      await expectDownloadWithReminder();
      async function expectDownloadWithReminder() {
        assert.match(await festival.innerText(), /site does not send notifications/);
        const input = festival.getByLabel("Reminder time (IST)");
        await input.fill("19:45");
        await checkLayout(page, `${width}px reminder remains within layout`);
        const alarmDownload = page.waitForEvent("download");
        await festival.getByRole("button", {name:"Download event with reminder (.ics)",exact:true}).press("Enter");
        const alarmFile = await alarmDownload;
        assert.equal(alarmFile.suggestedFilename(), "observance-reminder-2026-11-08.ics");
        const alarm = (await readFile(await alarmFile.path(),"utf8")).replace(/\r\n /g, "");
        assert.match(alarm, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER;VALUE=DATE-TIME:20261107T141500Z/);
        assert.match(alarm, /DTSTART;VALUE=DATE:20261108/);
      }
      await page.goto(base + "panchang/?date=2026-10-03");
      await ready(page);
      assert.equal(await page.locator("[data-panchang-festivals] a[download]").count(), 0);
      await context.close();
    }
    console.log("Calendar exports and optional preparation alarms downloaded with Enter at 320, 390, 768 and 1440px; no bogus link on empty day.");
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    process.exit(0);
  }
  if (process.env.LOCATION_WORKFLOW_ONLY) {
    await testLocationWorkflow(browser, base);
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    process.exit(0);
  }
  await testUIImportGraphRecovery();
  await testUIImportGraphRecovery("regional-festival-references");
  await testSharedSessionSettingsRecovery();
  await testCachedUIImportGraphRecovery();
  await testSectionRecovery();
  await testEngineDependencyRecovery();
  await testBoundedBootRetry();
  for (const width of brandWidths) {
    const context = await browser.newContext({ viewport: { width, height: 950 }, reducedMotion: "reduce", serviceWorkers: "block" });
    const page = await context.newPage();
    await page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" }));
    await page.goto(base);
    assert.equal(await page.title(), brandName, `${width}px: homepage browser title`);
    const cover = page.locator(".udhc-hero-art");
    assert.equal(await cover.locator("a, area, button, [href], [onclick], [tabindex], [usemap]").count(), 0, `${width}px: cover has no links or focusable hotspots`);
    assert.equal(await cover.evaluate((element) => !!element.closest("a, [onclick], [role='link']")), false, `${width}px: cover has no clickable wrapper`);
    assert.ok(await cover.locator("img").evaluate((image) => image.complete && image.naturalWidth > 0), `${width}px: current picture loads`);
    // The redesign intentionally layers labelled search/actions over decorative
    // artwork. Only those visible controls may be interactive, never the image.
    assert.equal(await cover.locator("img").evaluate((image) => getComputedStyle(image).cursor), "auto");
    assert.equal(await page.locator(".udhc-hero a:not(.udhc-button):not(.udhc-about-link), .udhc-hero [onclick], .udhc-hero area").count(), 0);
    assert.equal(await page.locator("h1").count(), 1);
    assert.equal(await page.locator("h1").innerText(), "DIVINE HINDU COSMOS");
    await page.locator("#udhc-title").focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => !!document.activeElement.closest(".udhc-hero-art")), false, `${width}px: Tab skips the non-interactive picture`);
    assert.ok(await page.locator('a[href$="/library/"]').count() > 0, "legitimate library navigation remains");
    assert.ok(await page.locator('a[href$="master-index/"]').count() > 0, "legitimate devotional navigation remains");
    assert.equal((await page.locator(".md-header__topic").first().innerText()).trim(), brandName, `${width}px: approved responsive header brand text`);
    assert.equal(await page.locator('a[data-md-component="logo"]').getAttribute('aria-label'), brandName, 'compact logo retains full accessible branding');
    // The new wordmark is real text on desktop and mobile.
    const visibleBrand = page.locator('.md-header__title');
    assert.ok(await visibleBrand.isVisible(), `${width}px: header brand remains visible`);
    if (width >= 1200) {
    }
    const brandBox = await visibleBrand.boundingBox();
    assert.ok(brandBox && brandBox.x >= -1 && brandBox.x + brandBox.width <= width + 1, `${width}px: header brand stays inside the viewport`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}px: branding creates no horizontal overflow`);
    assert.equal(await page.locator('meta[property="og:site_name"]').getAttribute("content"), brandName, `${width}px: Open Graph site name`);
    assert.equal(await page.locator('meta[name="twitter:title"]').getAttribute("content"), brandName, `${width}px: social title`);
    const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    assert.equal(schema.isPartOf.name, brandName, `${width}px: structured-data site name`);
    await page.evaluate(() => scrollTo(0, 400));
    assert.ok(await visibleBrand.isVisible(), `${width}px: brand remains visible after scrolling`);
    await page.evaluate(() => scrollTo(0, 0));
    if (width === 320 || width === 1440) {
      await page.goto(base + "find/");
      await page.locator("#abp-q").fill("Hanuman Chalisa");
      await page.waitForFunction(() => document.querySelectorAll("#abp-results tr").length > 0);
      assert.ok(await page.locator("#abp-results").innerText().then((text) => text.includes("Hanuman Chalisa")), "work search remains usable");
      await page.locator("#abp-results .where a").first().click();
      await page.locator("[data-work-id]").first().waitFor();
      assert.ok((await page.title()).endsWith(" | " + brandName), "section navigation keeps title convention");
      for (const route of ["foreword/", "disclaimer/", "library/", "master-index/", "offline/", "tools/indian-ephemeris/"]) {
        await page.goto(base + route, { waitUntil: "domcontentloaded" });
        assert.ok((await page.title()).endsWith(" | " + brandName), route + ": browser title");
      }
      await page.goto(base);
      if (width === 320) {
        await page.locator('.abp-menu-toggle').click();
        assert.equal(await page.locator('.abp-menu-toggle').getAttribute('aria-expanded'), 'true', "mobile navigation opens");
        await page.locator('.abp-menu-close').click();
      }
    }
    if (shots) await page.screenshot({ path: path.join(shots, `branding-home-${width}.png`), fullPage: true });
    console.log(`PASS branding viewport ${width}: non-clickable cover, title, header, metadata, structured data, layout`);
    await context.close();
  }
  if (process.env.BRANDING_ONLY) {
    const context = await browser.newContext({ serviceWorkers: "allow" });
    const page = await context.newPage();
    await page.route("https://fonts.googleapis.com/**", (route) => route.fulfill({ contentType: "text/css", body: "" }));
    await page.goto(base);
    const manifest = await page.evaluate(async () => (await fetch("manifest.webmanifest")).json());
    assert.equal(manifest.name, brandName);
    assert.equal(manifest.short_name, brandName);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    assert.equal(await page.title(), brandName, "cached homepage keeps canonical branding offline");
    await page.goto(base + "offline/");
    assert.equal(await page.title(), "You are offline | " + brandName);
    await context.close();
    console.log("PASS PWA manifest, real service worker, cached homepage and offline branding");
    console.log("Branding regression suite passed at all eight requested widths");
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    process.exit(0);
  }
  for (const width of (process.env.PANCHANG_PWA_ONLY ? [] : [320, 360, 390, 768, 1440])) {
    const context = await browser.newContext({ viewport: { width, height: 950 }, timezoneId: "America/New_York", reducedMotion: "reduce", serviceWorkers: "block" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    await page.clock.setFixedTime(new Date("2026-10-02T20:00:00Z"));
    await page.goto(base);
    await ready(page);
    const summary = page.locator("details.abp-home-index > summary").filter({ hasText: "TODAY PANCHANG" });
    assert.equal(await summary.getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("details.abp-home-index").count(), 3);
    await summary.press("Enter");
    await page.waitForFunction(() => document.querySelector("details.abp-home-index > summary[aria-expanded='true']"));
    assert.match(await page.locator("[data-panchang-field='date']").innerText(), /3 October 2026/);
    assert.equal(await page.locator("[data-panchang-tithis] li").count(), 3);
    assert.equal(await page.locator("[data-panchang-muhurtas] dt").count(), 4);
    const delhiMoon = await moonText(page);
    assert.deepEqual(delhiMoon, ["11:27 PM", "01:09 PM"]);
    await page.locator("[data-panchang-location]").fill("Mumbai, Maharashtra");
    await page.waitForFunction(() => document.querySelector("[data-panchang-field='location']")?.textContent.includes("Mumbai"));
    await ready(page);
    const mumbaiMoon = await moonText(page);
    assert.match(mumbaiMoon[0], /No Moonrise on this local civil date/);
    assert.notEqual(mumbaiMoon[1], delhiMoon[1]);
    await page.locator("[data-panchang-location]").fill("Delhi, India");
    await page.waitForFunction(() => document.querySelector("[data-panchang-field='location']")?.textContent.includes("Delhi"));
    await ready(page);
    assert.deepEqual(await moonText(page), delhiMoon);
    await checkLayout(page, `home ${width}`);
    if (shots) await page.screenshot({ path: path.join(shots, `home-${width}.png`), fullPage: true });
    await summary.press("Space");
    await page.waitForFunction(() => document.querySelector("details.abp-home-index > summary[aria-expanded='false']"));
    for (const label of ["Scriptures & Books Library", "Devotional Works"]) {
      const existing = page.locator("details.abp-home-index > summary").filter({ hasText: label });
      await existing.press("Enter");
      assert.equal(await existing.evaluate((element) => element.parentElement.open), true);
      await existing.press("Enter");
    }
    if (shots) await page.screenshot({ path: path.join(shots, `home-collapsed-${width}.png`), fullPage: true });
    await summary.press("Enter");
    await page.locator(".abp-panchang__cta--full").click();
    await page.waitForURL("**/panchang/**");
    await page.locator("[data-panchang-view='full']").waitFor();
    await ready(page);
    assert.deepEqual(await moonText(page), delhiMoon, "Today and daily share Moon results");
    const guide = page.locator("[data-panchang-reading-guide]");
    assert.equal(await guide.count(),1,"full Panchang has one reading guide");
    assert.equal(await guide.evaluate(el=>el.open),false,"guide is collapsed by default");
    const beforeGuide=await page.locator("[data-panchang-details]").textContent();
    await guide.locator("summary").focus();
    await guide.locator("summary").press("Enter");
    assert.equal(await guide.evaluate(el=>el.open),true,"keyboard opens guide");
    assert.equal(await guide.locator("dt").count(),7);
    assert.match(await guide.innerText(),/half-tithi/);
    assert.match(await guide.innerText(),/Purnimanta/);
    assert.equal(await page.locator("[data-panchang-details]").textContent(),beforeGuide,"guide does not alter calculated results");
    assert.deepEqual(await moonText(page),delhiMoon);
    await checkLayout(page, "expanded reading guide");
    if (shots) await page.screenshot({path:path.join(shots,"panchang-guide-"+width+".png"),fullPage:true});
    await guide.locator("summary").press("Enter");
    assert.equal(await guide.evaluate(el=>el.open),false);
    assert.equal(await page.locator("[data-panchang-tithis] li").count(), 3);
    assert.match(await page.locator("[data-panchang-tithis]").innerText(), /02 Oct 2026/);
    assert.match(await page.locator("[data-panchang-tithis]").innerText(), /04 Oct 2026/);
    assert.match(await page.locator("[data-panchang-tithis]").innerText(), /Kshaya/);
    assert.equal(await page.locator("[data-panchang-muhurtas] dt").count(), 4);
    await checkLayout(page, `daily ${width}`);
    if (shots) await page.screenshot({ path: path.join(shots, `daily-${width}.png`), fullPage: true });
    const settings = page.locator("[data-hdc-panchang-settings]");
    assert.equal(await settings.evaluate(el=>el.open),false,"location controls do not displace today's information");
    assert.match(await page.locator(".hdc-panchang-orientation [data-panchang-field='location']").innerText(),/Delhi/);
    assert.equal(await page.locator(".hdc-panchang-glance dd").count(),3);
    assert.ok(await page.locator(".hdc-panchang-glance dd").evaluateAll(els=>els.every(el=>el.textContent!=="—")));
    await settings.locator(":scope > summary").press("Enter");
    const location = page.locator("[data-panchang-location]");
    await location.fill("Mumbai, Maharashtra");
    await page.waitForFunction(() => document.querySelector("[data-panchang-field='location']")?.textContent.includes("Mumbai"));
    await ready(page);
    assert.deepEqual(await moonText(page), mumbaiMoon);
    await page.locator("[data-panchang-date]").fill("2026-01-10");
    await page.locator("[data-panchang-date]").dispatchEvent("change");
    await page.waitForFunction(() => document.querySelector("[data-panchang-field='date']")?.textContent.includes("10 January 2026"));
    await ready(page);
    assert.match(await page.locator("[data-panchang-tithis]").innerText(), /Vriddhi/);
    assert.notDeepEqual(await moonText(page), mumbaiMoon, "date change recalculates Moon events");
    // November is current: an October deep link must survive the local settings jump.
    await page.clock.setFixedTime(new Date("2026-11-04T20:00:00Z"));
    await page.goto(`${base}hindu-calendar/?date=2026-10-03`);
    await ready(page);
    assert.equal(await page.locator(".abp-panchang-calendar__card").count(), 31);
    assert.equal(await page.locator("[data-calendar-month]").inputValue(), "10");
    const position = await page.locator("[data-panchang-view='calendar']").evaluate((root) => {
      const grid=root.querySelector("[data-calendar-grid]");
      const settings=root.querySelector("#monthly-calendar-location");
      const rail=root.closest(".sc-room-layout")?.querySelector(".sc-room-rail");
      return {grid:grid.getBoundingClientRect().top, settings:settings.getBoundingClientRect().top,
              rail:rail?.getBoundingClientRect().top, scenicGateway:!!rail?.closest(".sc-room-gateway")};
    });
    assert.ok(position.grid < position.settings && !position.scenicGateway,
      "month dates follow month controls, not the large scenic gateway or location form");
    const octoberUrl = page.url();
    assert.equal(new URL(octoberUrl).searchParams.get("date"), "2026-10-03");
    const entries = await page.evaluate(() => history.length);
    const liveGrid = await page.locator("[data-calendar-grid]").elementHandle();
    const oct3 = page.locator(".abp-panchang-calendar__card").filter({ has: page.locator("a[href*='date=2026-10-03']") });
    const goSettings=page.getByRole("button",{name:"Change location and calendar settings",exact:true});
    const goDates=page.getByRole("button",{name:"Back to month dates",exact:true});
    await goSettings.press("Enter");
    await page.waitForFunction(() => document.activeElement?.id === "monthly-calendar-location");
    await goDates.press("Space");
    await page.waitForFunction(() => document.activeElement?.id === "abp-calendar-month");
    assert.equal(page.url(), octoberUrl, "local commands retain the full dated URL");
    assert.equal(await page.evaluate(() => history.length), entries, "local commands add no history entries");
    assert.ok(await liveGrid.evaluate(el=>el===document.querySelector("[data-calendar-grid]")),
      "the original computed month grid stays mounted in both directions");
    assert.equal(await page.locator("[data-calendar-month]").inputValue(), "10");
    assert.equal(await oct3.locator(".abp-panchang-calendar__transition").count(), 3);
    if (shots) await page.screenshot({ path: path.join(shots, `monthly-compact-${width}.png`), fullPage: true });
    await oct3.locator("summary").click();
    assert.deepEqual(await moonText(oct3), mumbaiMoon, "monthly and daily agree at the selected location");
    assert.equal(await oct3.locator("[data-panchang-muhurtas] dt").count(), 4);
    await checkLayout(page, `monthly ${width}`);
    if (width===390) {
      await goSettings.press("Enter");
      await page.locator("[data-panchang-convention]").selectOption("purnimanta");
      await page.waitForFunction(() => {
        const root=document.querySelector("[data-panchang-view='calendar']");
        return root?.querySelector("[data-panchang-setting=convention]")?.textContent==="Purnimanta" &&
          root?.querySelector("[data-panchang-status]")?.dataset.state==="ready";
      });
      await goDates.press("Enter");
      assert.equal(page.url(), octoberUrl);
      assert.equal(await page.evaluate(() => history.length), entries);
      await page.locator('[data-panchang-route="panchang"]').click();
      await page.waitForURL("**/panchang/?date=2026-10-03");
      await page.locator("[data-panchang-view='full']").waitFor({state:"visible"});
      await page.goBack();
      await page.waitForURL(octoberUrl);
      await page.waitForFunction(() => {
        const root=document.querySelector("[data-panchang-view='calendar']");
        return root?.querySelector("[data-calendar-month]")?.value==="10" &&
          root?.querySelector("[data-panchang-setting=convention]")?.textContent==="Purnimanta" &&
          root?.querySelector("[data-panchang-status]")?.dataset.state==="ready" &&
          root?.querySelectorAll(".abp-panchang-calendar__card").length===31;
      }, null, {timeout:25000});
      assert.equal(page.url(), octoberUrl, "real Back returns to the selected month");
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    if (shots) await page.screenshot({ path: path.join(shots, `monthly-${width}.png`), fullPage: true });
    assert.deepEqual(errors, [], `no console errors at ${width}px`);
    passed += 1;
    console.log(`PASS browser viewport ${width}: Today, keyboard disclosures, daily, location, Vriddhi, monthly, layout, console`);
    await context.close();
  }
  if (!process.env.PANCHANG_PWA_ONLY) {
    const noScript = await browser.newContext({ javaScriptEnabled: false, viewport: {width:320,height:800} });
    const staticMonth = await noScript.newPage();
    await staticMonth.goto(`${base}hindu-calendar/?date=2026-10-03`);
    const fallback = staticMonth.getByRole("link", {name:"Change location and calendar settings",exact:true});
    assert.equal(await fallback.getAttribute("href"), "#monthly-calendar-location");
    await fallback.press("Enter");
    await staticMonth.waitForURL(`${base}hindu-calendar/?date=2026-10-03#monthly-calendar-location`);
    assert.ok(await staticMonth.locator("#monthly-calendar-location").isVisible());
    const datesFallback = staticMonth.getByRole("link", {name:"Back to month dates",exact:true});
    assert.equal(await datesFallback.getAttribute("href"), "#abp-calendar-month");
    await datesFallback.press("Enter");
    await staticMonth.waitForURL(`${base}hindu-calendar/?date=2026-10-03#abp-calendar-month`);
    assert.ok(await staticMonth.locator("#abp-calendar-month").isVisible());
    await noScript.close();
  }
  // Follow the actual cross-tool navigation; only a civil date is shared in URLs.
  const scoped = await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:"block" });
  await scoped.route("https://fonts.googleapis.com/**", r => r.fulfill({body:"",contentType:"text/css"}));
  const scopedPage = await scoped.newPage();
  await scopedPage.goto(base + "panchang/?date=2026-01-10");
  await ready(scopedPage);
  await scopedPage.locator("[data-panchang-change-city]").click();
  await scopedPage.locator("[data-panchang-location]").fill("Mumbai, Maharashtra");
  await scopedPage.locator("[data-panchang-convention]").selectOption("purnimanta");
  await scopedPage.waitForFunction(() => document.querySelector("[data-panchang-setting=convention]")?.textContent === "Purnimanta");
  const route = path => scopedPage.locator(`[data-panchang-route="${path}"]`);
  const expectSharedSettings = async (view) => {
    // Instant navigation can update the URL before the destination initializes.
    // Wait for the destination's restored settings before reading its fields.
    await scopedPage.waitForFunction((view) => {
      const root = document.querySelector(`[data-panchang-view="${view}"]`);
      // Full view renders the computed location in its orientation header.
      const place = root?.querySelector(view === "full"
        ? "[data-panchang-field=location]" : "[data-panchang-setting=place]");
      const convention = root?.querySelector("[data-panchang-setting=convention]");
      return /Mumbai.*Asia\/Kolkata/.test(place?.textContent ?? "") && convention?.textContent === "Purnimanta";
    }, view);
  };
  await route("hindu-calendar").click();
  await scopedPage.waitForURL("**/hindu-calendar/?date=2026-01-10");
  await expectSharedSettings("calendar");
  await ready(scopedPage);
  assert.equal(await scopedPage.locator("[data-calendar-month]").inputValue(),"1");
  assert.match(await scopedPage.locator("[data-panchang-setting=place]").innerText(),/Mumbai.*Asia\/Kolkata/);
  assert.equal(await scopedPage.locator("[data-panchang-setting=convention]").innerText(),"Purnimanta");
  await route("date-converter").click();
  await scopedPage.waitForURL("**/date-converter/?date=2026-01-10");
  await expectSharedSettings("converter");
  await scopedPage.waitForFunction(() => document.querySelector("[data-convert-gregorian]")?.value === "2026-01-10");
  assert.equal(await scopedPage.locator("[data-convert-gregorian]").inputValue(),"2026-01-10");
  assert.equal(await scopedPage.locator("[data-panchang-setting=convention]").innerText(),"Purnimanta");
  await route("panchang").click();
  await scopedPage.waitForURL("**/panchang/?date=2026-01-10");
  await expectSharedSettings("full");
  await ready(scopedPage);
  // Calculation readiness may precede the orientation summary repaint.
  await scopedPage.waitForFunction(() => /Mumbai[\s\S]*Purnimanta/.test(
    document.querySelector(".hdc-panchang-orientation")?.innerText ?? ""), null, { timeout: 10000 });
  assert.match(await scopedPage.locator(".hdc-panchang-orientation").innerText(),/Mumbai[\s\S]*Purnimanta/);
  assert.deepEqual([...new URL(scopedPage.url()).searchParams.keys()],["date"]);
  await scoped.close();
  console.log("PASS daily/monthly/converter links preserve civil date and shared Mumbai / Purnimanta context without adding location data to the URL");
  // Denied geolocation retains the actual chosen city, never fabricated data.
  const denied = await browser.newContext({ serviceWorkers: "block" });
  const deniedPage = await denied.newPage();
  await deniedPage.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_, failure) => failure({ code: 1 });
  });
  await deniedPage.goto(`${base}panchang/?date=2026-10-03`);
  await ready(deniedPage);
  for (const [date, field] of [["2026-01-10", "moonrise"], ["2026-01-25", "moonset"]]) {
    await deniedPage.locator("[data-panchang-date]").fill(date);
    await deniedPage.locator("[data-panchang-date]").dispatchEvent("change");
    await deniedPage.waitForFunction((value) => document.querySelector("[data-panchang-date]")?.value === value && document.querySelector("[data-panchang-status]")?.dataset.state === "ready", date);
    await deniedPage.locator(`[data-panchang-field='${field}']`).filter({ hasText: /No Moon/ }).waitFor();
    assert.match(await deniedPage.locator(`[data-panchang-field='${field}']`).innerText(), /No Moon.* on this local civil date/);
  }
  await deniedPage.locator("[data-panchang-date]").fill("2026-10-03");
  await deniedPage.locator("[data-panchang-date]").dispatchEvent("change");
  await deniedPage.waitForFunction(() => document.querySelector("[data-panchang-field='date']")?.textContent.includes("3 October 2026"));
  await ready(deniedPage);
  await deniedPage.locator("[data-hdc-panchang-settings] > summary").click();
  await deniedPage.locator("[data-panchang-geolocate]").click();
  assert.match(await deniedPage.locator("[data-location-message]").innerText(), /permission was denied.*previous location has been kept/);
  assert.equal(await deniedPage.locator("[data-panchang-location]").inputValue(), "Delhi, India");
  assert.equal(await deniedPage.locator("[data-panchang-tithis] li").count(), 3);
  await deniedPage.locator("[data-panchang-timezone]").fill("Asia/Kolkata");
  await deniedPage.locator("[data-panchang-timezone]").dispatchEvent("change");
  await ready(deniedPage);
  for (const scheme of ["abp-dark", "abp-light"]) {
    await deniedPage.evaluate((value) => document.body.dataset.mdColorScheme = value, scheme);
    await checkLayout(deniedPage, `daily theme ${scheme}`);
    if (shots) await deniedPage.screenshot({ path: path.join(shots, `daily-${scheme}.png`), fullPage: true });
  }
  await deniedPage.evaluate(() => document.documentElement.classList.add("abp-hc"));
  await checkLayout(deniedPage, "daily high contrast");
  await denied.close();
  console.log("PASS denied location and light/dark/high-contrast layouts");

  // One preset is canonical across navigation, reloads, components and tabs.
  const unified = await browser.newContext({ serviceWorkers: "block" });
  const unifiedPage = await unified.newPage();
  const syncErrors = [];
  unifiedPage.on("pageerror", (error) => syncErrors.push(error.message));
  unifiedPage.on("console", (message) => { if (message.type() === "error") syncErrors.push(message.text()); });
  await unifiedPage.clock.setFixedTime(new Date("2026-10-03T06:00:00Z"));
  await unifiedPage.goto(base);
  await ready(unifiedPage);
  assert.equal(await unifiedPage.locator("[data-panchang-location]").inputValue(), "Delhi, India");
  await unifiedPage.locator("details.abp-home-index > summary").filter({ hasText: "TODAY PANCHANG" }).click();
  await unifiedPage.locator("[data-panchang-location]").fill("Mumbai, Maharashtra");
  await unifiedPage.waitForFunction(() => document.querySelector("[data-panchang-field='location']")?.textContent.includes("Mumbai") && document.querySelector("[data-panchang-status]")?.dataset.state === "ready");
  await unifiedPage.goto(base + "hindu-calendar/");
  await ready(unifiedPage);
  assert.equal(await unifiedPage.locator("[data-panchang-location]").inputValue(), "Mumbai, Maharashtra");
  assert.deepEqual(await unifiedPage.evaluate(async () => {
    const settings = await import(new URL("assets/panchang/settings.mjs", location.origin + "/devotional/"));
    const client = await import(new URL("assets/panchang/panchang-client.mjs", location.origin + "/devotional/"));
    const day = await client.calculatePanchangDay("2026-10-03", settings.loadSettings());
    const month = await client.calculatePanchangMonth(2026, 10, settings.loadSettings());
    const sample = month.find((entry) => entry.date === day.date);
    return [sample.moonrise, sample.moonset].map((value) => +new Date(value));
  }), await unifiedPage.evaluate(async () => {
    const settings = await import(new URL("assets/panchang/settings.mjs", location.origin + "/devotional/"));
    const client = await import(new URL("assets/panchang/panchang-client.mjs", location.origin + "/devotional/"));
    const day = await client.calculatePanchangDay("2026-10-03", settings.loadSettings());
    return [day.moonrise, day.moonset].map((value) => +new Date(value));
  }));
  await unifiedPage.goto(base + "tools/indian-ephemeris/");
  const eph = (name) => unifiedPage.locator(`[name='${name}']`);
  await unifiedPage.waitForFunction(() => !document.querySelector("[name=city]")?.disabled);
  await unifiedPage.locator(".eph-advanced > summary").click();
  for (const [name, value] of Object.entries({ city: "Mumbai, Maharashtra", latitude: "19.076", longitude: "72.8777", altitude: "14", timezone: "Asia/Kolkata" })) assert.equal(await eph(name).inputValue(), value);
  await eph("city").fill("Meerut, Uttar Pradesh");
  await eph("city").dispatchEvent("change");
  await unifiedPage.waitForFunction(() => !document.querySelector("[name=city]")?.disabled);
  for (const [name, value] of Object.entries({ city: "Meerut, Uttar Pradesh", latitude: "28.9845", longitude: "77.7064", altitude: "224", timezone: "Asia/Kolkata" })) assert.equal(await eph(name).inputValue(), value);
  await unifiedPage.locator("[data-mode=month]").click();
  assert.equal(await eph("city").inputValue(), "Meerut, Uttar Pradesh");
  await unifiedPage.goto(base + "panchang/?date=2026-10-03");
  await ready(unifiedPage);
  assert.equal(await unifiedPage.locator("[data-panchang-location]").inputValue(), "Meerut, Uttar Pradesh");
  assert.equal(await unifiedPage.locator("[data-panchang-timezone]").inputValue(), "Asia/Kolkata");
  await unifiedPage.goto(base + "hindu-calendar/");
  await ready(unifiedPage);
  await unifiedPage.reload();
  await ready(unifiedPage);
  assert.equal(await unifiedPage.locator("[data-panchang-location]").inputValue(), "Meerut, Uttar Pradesh");
  const secondTab = await unified.newPage();
  secondTab.on("pageerror", (error) => syncErrors.push(error.message));
  secondTab.on("console", (message) => { if (message.type() === "error") syncErrors.push(message.text()); });
  await secondTab.goto(base + "tools/indian-ephemeris/");
  await secondTab.waitForFunction(() => !document.querySelector("[name=city]")?.disabled);
  await unifiedPage.locator("[data-panchang-location]").fill("Mumbai, Maharashtra");
  await secondTab.waitForFunction(() => document.querySelector("[name=city]")?.value === "Mumbai, Maharashtra" && !document.querySelector("[name=city]").disabled);
  assert.equal(await secondTab.locator("[name=latitude]").inputValue(), "19.076");
  await secondTab.goto(base + "tools/indian-ephemeris/?lat=10&lon=20&alt=30&timezone=UTC");
  await secondTab.waitForFunction(() => !document.querySelector("[name=city]")?.disabled);
  await secondTab.locator(".eph-advanced > summary").click();
  assert.equal(await secondTab.locator("[name=latitude]").inputValue(), "10");
  assert.equal(await secondTab.locator("[name=timezone]").inputValue(), "UTC");
  assert.equal(await secondTab.evaluate(() => JSON.parse(localStorage.getItem("abp-panchang-settings-v1")).location.id), "mumbai");
  await secondTab.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (success) => success({ coords: { latitude: 12, longitude: 34, altitude: 56, accuracy: 10 } });
  });
  await secondTab.locator("[data-location]").click();
  assert.equal(await secondTab.locator("[name=city]").inputValue(), "Current location (session only)");
  assert.equal(await secondTab.evaluate(() => JSON.parse(localStorage.getItem("abp-panchang-settings-v1")).location.id), "mumbai");
  await secondTab.evaluate(async () => {
    const settings = await import(new URL("assets/panchang/settings.mjs", location.origin + "/devotional/"));
    settings.saveSettings({ ...settings.loadSettings(), location: settings.findCity("meerut") });
  });
  await secondTab.waitForFunction(() => document.querySelector("[name=city]")?.value === "Meerut, Uttar Pradesh" && !document.querySelector("[name=city]").disabled);
  await unifiedPage.waitForFunction(() => document.querySelector("[data-panchang-location]")?.value === "Meerut, Uttar Pradesh" && document.querySelector("[data-panchang-status]")?.dataset.state === "ready", null, { timeout: 60000 }).catch(async (error) => {
    console.log("Cross-tab monthly location diagnostics", await unifiedPage.evaluate(() => ({ city: document.querySelector("[data-panchang-location]")?.value, status: document.querySelector("[data-panchang-status]")?.textContent, state: document.querySelector("[data-panchang-status]")?.dataset.state })), syncErrors);
    throw error;
  });
  await secondTab.locator("[name=latitude]").fill("11");
  await secondTab.locator("[name=latitude]").dispatchEvent("change");
  assert.equal(await secondTab.evaluate(() => JSON.parse(localStorage.getItem("abp-panchang-settings-v1")).location.id), "meerut");
  await secondTab.locator("[data-mode=month]").click();
  await secondTab.locator("[data-calculate]").click();
  await secondTab.evaluate(async () => {
    const settings = await import(new URL("assets/panchang/settings.mjs", location.origin + "/devotional/"));
    settings.saveSettings({ ...settings.loadSettings(), location: settings.findCity("mumbai") });
  });
  await secondTab.waitForFunction(() => !document.querySelector("[name=city]")?.disabled, null, { timeout: 120000 });
  assert.equal(await secondTab.locator("[name=city]").inputValue(), "Mumbai, Maharashtra");
  assert.equal(await secondTab.locator("[name=latitude]").inputValue(), "19.076");
  await secondTab.locator(".eph-details > summary").click();
  assert.match(await secondTab.locator("[data-details]").innerText(), /19\.076/, await secondTab.locator("[data-status]").innerText());
  assert.deepEqual(syncErrors, []);
  await unified.close();
  console.log("PASS unified city: homepage, daily, monthly, ephemeris, persistence, cross-tab and manual/share privacy");
  // Monthly ephemeris: enlarged phone text must keep every value tied
  // to its planet and date without sticky columns consuming the viewport.
  await Promise.all([320, 390, 1440].map(async (width) => {
    const context = await browser.newContext({ viewport: { width, height: 950 }, reducedMotion: "reduce", serviceWorkers: "block" });
    try {
      await context.addInitScript(() => localStorage.setItem("abp-a11y", JSON.stringify({ text: 3, motion: true })));
      const page = await context.newPage();
      await page.goto(base + "tools/indian-ephemeris/");
      await page.locator(".eph-table--instant").waitFor({ timeout: 60000 });
      await page.getByRole("tab", { name: "Monthly Ephemeris" }).click();
      await page.locator("[role=tab][aria-selected=true]").filter({ hasText: "Monthly Ephemeris" }).waitFor();
      await page.locator("input[name=month]").fill("2026-12");
      await page.getByRole("button", { name: "Generate Month" }).click();
      await page.locator(".eph-month").waitFor({ timeout: 60000 });
      for (const detailed of [false, true]) {
        if (detailed) await page.locator("input[name=detailed]").check();
        const result = await page.evaluate(() => {
          const table = document.querySelector(".eph-month"), region = table.closest(".eph-scroll");
          const headers = [...table.tHead.rows[0].cells].map((cell) => cell.textContent);
          const bounds = region.getBoundingClientRect();
          const cells = [...table.tBodies[0].rows].flatMap((row) => [...row.cells].slice(1).map((cell, index) => {
            const label = cell.querySelector(".eph-cell-label"), box = cell.getBoundingClientRect(), labelBox = label?.getBoundingClientRect();
            return { match: label?.textContent === headers[index + 1], visible: Boolean(labelBox?.width && labelBox?.height),
              fits: cell.scrollWidth <= cell.clientWidth + 1 && box.left >= bounds.left - 1 && box.right <= bounds.right + 1,
              semantic: cell.getAttribute("role") === "cell" && label?.getAttribute("aria-hidden") === "true" };
          }));
          return { rows: table.tBodies[0].rows.length, count: cells.length, matching: cells.every((cell) => cell.match && cell.semantic),
            visible: cells.every((cell) => cell.visible), hidden: cells.every((cell) => !cell.visible), fit: cells.every((cell) => cell.fits),
            noOverflow: region.scrollWidth <= region.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1,
            display: getComputedStyle(table).display, hint: document.querySelector(".eph-hint:has(.eph-hint-days)").innerText };
        });
        assert.equal(result.rows, 31);
        assert.ok(result.count >= 279 && result.matching, JSON.stringify(result));
        if (width < 600) {
          assert.ok(result.visible && result.fit && result.noOverflow, JSON.stringify(result));
          assert.match(result.hint, /Each date has labelled planetary positions/);
        } else {
          assert.equal(result.display, "table");
          assert.ok(result.hidden);
          assert.match(result.hint, /Scroll the table horizontally/);
        }
      }
      console.log(`PASS monthly ephemeris ${width}px: every date and planet, standard and detailed mobile labels or desktop comparison`);
    } finally { await context.close(); }
  }));
  await testLocationWorkflow(browser, base);

  // Simulate an already-installed older deployment, then update the real SW.
  // Its activation must clear obsolete modules and reload in-memory calculations.
  legacyWorker = true;
  const offline = await browser.newContext({ serviceWorkers: "allow" });
  const offlinePage = await offline.newPage();
  offline.on("serviceworker", (worker) => worker.on("console", (message) => console.log("SW", message.text())));
  await offlinePage.goto(`${base}panchang/?date=2026-10-03`);
  await ready(offlinePage);
  await offlinePage.evaluate(() => navigator.serviceWorker.ready);
  await offlinePage.waitForFunction(() => navigator.serviceWorker.controller);
  console.log("PASS legacy service worker controls the page");
  assert.ok(await offlinePage.evaluate(async () => (await caches.keys()).includes("udhc-shell-test-legacy")));
  legacyWorker = false;
  try { await Promise.all([
    offlinePage.waitForEvent("load", { timeout: 45000 }),
    offlinePage.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update()),
  ]); }
  catch (error) {
    console.log("Migration diagnostics", await offlinePage.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return { caches: await caches.keys(), installing: registration?.installing?.state, waiting: registration?.waiting?.state, active: registration?.active?.state, controller: navigator.serviceWorker.controller?.scriptURL };
    }));
    throw error;
  }
  await ready(offlinePage);
  const keys = await offlinePage.evaluate(() => caches.keys());
  assert.ok(!keys.includes("udhc-shell-test-legacy"), "old cache removed");
  assert.ok(keys.some((key) => key.startsWith("udhc-shell-")), "new shell installed");
  await offline.setOffline(true);
  await offlinePage.reload();
  await ready(offlinePage);
  assert.equal(await offlinePage.locator("[data-panchang-tithis] li").count(), 3);
  assert.equal(await offlinePage.locator("[data-panchang-muhurtas] dt").count(), 4);
  assert.deepEqual(await moonText(offlinePage), ["11:27 PM", "01:09 PM"]);
  assert.ok(await offlinePage.evaluate(async () => (await (await fetch("../assets/panchang/panchang-engine.mjs")).text()).includes("export const astronomy")), "offline engine is new, not obsolete");
  assert.ok(await offlinePage.evaluate(async () => {
    const canonical = "../assets/panchang/panchang-app.mjs";
    const [a, b] = await Promise.all([fetch(canonical), fetch(canonical + "?hdc-panchang-retry=1")]);
    return a.ok && b.ok && (await a.text()) === (await b.text());
  }), "retry URL reuses the exact precached application release, even offline");
  await offline.close();
  console.log(`Browser regression suite passed: ${brandWidths.length} branding widths, ${passed} Panchang viewport groups, initialization failure, denied location, themes and real PWA migration/offline calculation`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
