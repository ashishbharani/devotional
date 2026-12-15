import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from "node:module";
const {chromium} = createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || "playwright");

const port = process.env.HDC_PREVIEW_PORT || '4396';
const base = `http://127.0.0.1:${port}/devotional/`;
const server = spawn(process.execPath, ['scripts/serve_header_preview.mjs'], {
  env: {...process.env, HDC_PREVIEW_PORT: port}, stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('error', reject);
    server.once('exit', code => reject(new Error(`Preview server exited: ${code}`)));
  });
  browser = await chromium.launch(process.env.HDC_CHROME ? {executablePath: process.env.HDC_CHROME} : {});
  for (const [width, javaScriptEnabled] of [[320, true], [768, true], [1440, true], [390, false]]) {
    const context = await browser.newContext({ viewport: {width, height: 850}, javaScriptEnabled,
      reducedMotion: "reduce", serviceWorkers: "block" });
    await context.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const page = await context.newPage();
    assert.equal((await page.goto(base + "panchang/?date=2026-12-15")).status(), 200);
    const panel = page.locator("[data-panchang-compare]");
    if (!javaScriptEnabled) {
      assert.equal(await panel.isVisible(), false);
      await context.close();
      continue;
    }
    const date = page.locator("[data-panchang-field=date]");
    await page.waitForFunction(() => document.querySelector("[data-panchang-field=date]")?.textContent.includes("15 December"));
    const location = page.locator("[data-panchang-field=location]");
    const before = await page.evaluate(() => localStorage.getItem("abp-panchang-settings-v1"));
    const cityBefore = await location.innerText();
    await panel.locator("summary").press("Enter");
    const first = panel.getByLabel("First city");
    const second = panel.getByLabel("Second city");
    const button = panel.getByRole("button", {name: "Compare for this date"});
    const rows = panel.locator("[data-compare-results] article");
    const status = panel.getByRole("status");
    await first.selectOption("delhi");
    await second.selectOption("guwahati");
    await button.press("Enter");
    await rows.nth(1).waitFor();
    assert.match(await status.innerText(), /15 December 2026.*IST/);
    assert.deepEqual(await rows.locator("h3").allTextContents(), ["Delhi, India", "Guwahati, Assam"]);
    const expected = await page.evaluate(async (site) => {
      const { INDIAN_CITIES } = await import(site + "assets/panchang/settings.mjs");
      const { calculatePanchangDay } = await import(site + "assets/panchang/panchang-client.mjs");
      const { formatTime } = await import(site + "assets/panchang/panchang-display.mjs");
      return Promise.all(["delhi", "guwahati"].map(async (id) => {
        const location = INDIAN_CITIES.find(city => city.id === id);
        const date = "2026-12-15";
        const day = await calculatePanchangDay(date, {location, convention: "purnimanta"});
        return [formatTime(day.sunrise, location, date), day.paksha + " " + day.sunriseTithi.name,
          [day.abhijitMuhurta.start, day.abhijitMuhurta.end].map(time => formatTime(time, location, date)).join(" – ")];
      }));
    }, base);
    assert.notEqual(expected[0][0], expected[1][0]);
    for (const [index, row] of (await rows.all()).entries()) {
      assert.deepEqual(await row.locator("dt").allTextContents(), ["Sunrise", "Tithi at sunrise", "Abhijit Muhurta"]);
      assert.deepEqual(await row.locator("dd").allTextContents(), expected[index]);
    }
    assert.equal(await location.innerText(), cityBefore);
    assert.equal(await page.evaluate(() => localStorage.getItem("abp-panchang-settings-v1")), before);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert((await first.boundingBox()).height >= 44);
    assert((await button.boundingBox()).height >= 44);
    await second.selectOption("delhi");
    await button.press("Enter");
    assert.match(await status.innerText(), /two different cities/);
    assert.equal(await rows.count(), 0);
    await second.selectOption("varanasi");
    await button.press("Enter");
    await rows.nth(1).waitFor();
    await page.locator("[data-date-shift='1']").click();
    assert.equal(await rows.count(), 0);
    await button.press("Enter");
    await rows.nth(1).waitFor();
    assert.match(await status.innerText(), /16 December 2026/);
    assert.match(await date.innerText(), /16 December/);
    await context.close();
  }
  console.log("PASS Compare Two Cities: source parity, compact layout, keyboard, no-script, same-city validation, no setting changes and no stale results after date changes.");
} finally {
  await browser?.close();
  server.kill();
}
