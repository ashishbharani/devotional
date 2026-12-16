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
      const checkSeasonJump = async (jump, id) => {
        const expected = "#" + id;
        const href = await jump.getAttribute("href");
        assert.equal(new URL(href, page.url()).hash, expected, "The jump must link to the requested heading");
        const priorTimeOrigin = await page.evaluate(() => performance.timeOrigin);
        // Material can set the fragment via history.pushState (no hashchange).
        // Wait for its visible destination to settle before the next key;
        // capture real focus/Enter events without pinning a replaced DOM node.
        if (javaScriptEnabled) await jump.evaluate((el, expected) => {
          window.__seasonJumpTrace = {entered:false, events:[]};
          const trace = window.__seasonJumpTrace;
          const record = event => {
            if (trace.events.length >= 30) return;
            trace.events.push({
              type:event.type, key:event.key, trusted:event.isTrusted,
              target:event.target?.id || event.target?.getAttribute?.("href") || event.target?.nodeName,
              active:document.activeElement?.id || document.activeElement?.getAttribute("href") || document.activeElement?.nodeName,
            });
          };
          for (const type of ["focusin", "focusout", "keydown"]) {
            document.addEventListener(type, record, true);
          }
          const onEnter = event => {
            const active = document.activeElement;
            if (event.key === "Enter" && event.target === active && event.isTrusted &&
                active?.matches("a") && new URL(active.href).hash === expected) trace.entered = true;
          };
          document.addEventListener("keydown", onEnter, true);
          window.addEventListener("hashchange", record);
          trace.cleanup = () => {
            for (const type of ["focusin", "focusout", "keydown"]) document.removeEventListener(type, record, true);
            document.removeEventListener("keydown", onEnter, true);
            window.removeEventListener("hashchange", record);
          };
        }, expected);
        await jump.press("Enter");
        try {
          await page.waitForURL(url => url.hash === expected, {waitUntil:"commit", timeout:4000});
          if (javaScriptEnabled) {
            await page.waitForFunction(id => {
              const rect = document.getElementById(id)?.getBoundingClientRect();
              return rect && rect.top >= 0 && rect.top < innerHeight && rect.bottom > 0;
            }, id, {timeout:4000});
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            assert.equal(await page.evaluate(() => window.__seasonJumpTrace.entered), true,
              "A trusted Enter must reach the focused link");
          }
        } catch (error) {
          const trace = javaScriptEnabled ? await page.evaluate(() => window.__seasonJumpTrace?.events) : [];
          throw Error(`Enter did not reach ${expected} at ${width}px (JS ${javaScriptEnabled}); current URL: ${page.url()}; events: ${JSON.stringify(trace)}`, {cause:error});
        } finally {
          if (javaScriptEnabled) await page.evaluate(() => window.__seasonJumpTrace?.cleanup());
        }
        assert.equal(await page.evaluate(() => performance.timeOrigin), priorTimeOrigin);
      };
      for (const id of ["shishira","vasanta","grishma","varsha","sharada","hemanta"]) {
        await checkSeasonJump(nav.getByRole("link", {name:new RegExp(`^${id} ·`, "i")}), id);
        assert.equal(await article.locator(`h2#${id}`).count(), 1);
      }
      await checkSeasonJump(article.getByRole("link", {name:/Read festival journeys and regional traditions/}), "festival-journeys");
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
