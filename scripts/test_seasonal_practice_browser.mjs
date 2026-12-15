import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {createRequire} from "node:module";
const {chromium} = createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || "playwright");

const port = process.env.HDC_PREVIEW_PORT || "4394";
const base = `http://127.0.0.1:${port}/devotional/`;
const server = spawn(process.execPath, ["scripts/serve_header_preview.mjs"], {
  env: {...process.env, HDC_PREVIEW_PORT: port}, stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("error", reject);
    server.once("exit", code => reject(new Error(`Preview server exited: ${code}`)));
  });
  browser = await chromium.launch(process.env.HDC_CHROME ? {executablePath: process.env.HDC_CHROME} : {});
  for (const [width, javaScriptEnabled] of [[320, false], [390, true], [768, false], [1440, true]]) {
    const ctx = await browser.newContext({viewport: {width, height: 850}, javaScriptEnabled, serviceWorkers: "block"});
    await ctx.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const page = await ctx.newPage();
    await page.goto(base + "hindu-calendar/");
    const link = page.getByRole("link", {name: "Browse practices by season", exact: true});
    if (process.env.HDC_SEASON_DISABLED === "1") {
      assert.equal(await link.count(), 0);
      assert.equal((await page.goto(base + "tools/seasonal-practice/")).status(), 404);
    } else {
      await link.press("Enter");
      await page.waitForURL(base + "tools/seasonal-practice/");
      const article = page.locator("main article");
      assert.equal(await article.getByRole("heading", {name:"Seasonal Practice Calendar", level:1}).count(), 1);
      const nav = article.getByRole("navigation", {name:"Jump to a season"});
      assert.equal(await nav.getByRole("link").count(), 6);
      for (const id of ["shishira","vasanta","grishma","varsha","sharada","hemanta"]) {
        await nav.getByRole("link", {name: new RegExp(`^${id} ·`, "i")}).press("Enter");
        await page.waitForURL(url => url.hash === `#${id}`);
        assert.equal(await article.locator(`h2#${id}`).count(), 1);
      }
      await article.getByRole("link", {name: /Read festival journeys and regional traditions/}).press("Enter");
      await page.waitForURL(url => url.hash === "#festival-journeys");
      for (const name of [/^Diwali: from/, /^Ganesh Chaturthi: from/, /^Maha Shivaratri: stories/]) {
        assert.equal(await article.getByRole("heading", {name, level:3}).count(), 1);
      }
      assert.equal(await article.locator("h3 + p + ol > li").count(), 9);
      assert.match(await article.innerText(), /a local muhurta/);
      assert.equal(await article.getByRole("link", {name:/published puja time references/}).count(), 1);
      assert.match(await article.innerText(), /not a festival timetable/);
      assert.equal(await article.locator('a[href*="/categories/07-"]').count(), 12);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await article.getByRole("link", {name:/published puja time references/}).press("Enter");
      await page.waitForURL(base + "panchang/");
      await page.getByRole("link", {name:"Read festival stories and regional traditions"}).press("Enter");
      await page.waitForURL(base + "tools/seasonal-practice/#festival-journeys");

      await page.goto(base + "tools/");
      assert.equal(await page.getByRole("link", {name:"Seasonal Practice Calendar", exact:true}).count(), 1);
    }
    await ctx.close();
  }
  console.log("Seasonal Practice Calendar: validated all six jumps and both entrances, including no-script phone and tablet.");
} finally {
  await browser?.close();
  server.kill();
}
