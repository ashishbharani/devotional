import assert from "node:assert/strict";
import {checkFamilyCompare} from "./family_compare_browser_checks.mjs";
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
    // Diagnostic evidence only: observe the real event order without refocusing,
    // polling for success, intercepting clicks or changing browser defaults.
    if (javaScriptEnabled) await page.addInitScript(() => {
      const events = [];
      const describe = el => el?.nodeType === 1 ?
        el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") +
        (el.getAttribute("href") ? " " + el.getAttribute("href") : "") : null;
      const record = (kind, event) => {
        events.push({kind, t: performance.now(), target: describe(event?.target),
          related: describe(event?.relatedTarget), active: describe(document.activeElement),
          hash: location.hash, y: scrollY, trusted: event?.isTrusted,
          ...(kind === "focusin" ? {stack: new Error().stack?.split("\n").slice(1, 8)} : {})});
        if (events.length > 96) events.shift();
      };
      window.__seasonFocusTrace = events;
      for (const kind of ["focusin", "focusout", "click", "keydown"])
        document.addEventListener(kind, event => record(kind, event), true);
      for (const kind of ["hashchange", "popstate", "pageshow"])
        window.addEventListener(kind, event => record(kind, event));
      window.__seasonTraceMark = kind => record(kind);
    });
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
      if (javaScriptEnabled) await page.evaluate(() => {
        window.__seasonTraceMark?.("season route visible");
        window.document$?.subscribe?.(() => window.__seasonTraceMark?.("document$"));
      });
      const nav = article.getByRole("navigation", {name:"Jump to a season"});
      assert.equal(await nav.getByRole("link").count(), 6);
      const checkSeasonJump = async (jump, id) => {
        const expected = "#" + id;
        const href = await jump.getAttribute("href");
        assert.equal(new URL(href, page.url()).hash, expected, "The jump must link to the requested heading");
        await jump.focus();
        assert.equal(await jump.evaluate(el => document.activeElement === el), true,
          `Keyboard focus did not reach ${id} at ${width}px (JS ${javaScriptEnabled}); ${JSON.stringify(await jump.evaluate(el => ({ active: document.activeElement?.outerHTML.slice(0, 180), connected: el.isConnected, hash: location.hash, ready: document.readyState, timeOrigin: performance.timeOrigin, trace: window.__seasonFocusTrace || [] })))}`);
        const priorTimeOrigin = await page.evaluate(() => performance.timeOrigin);
        // When scripts are enabled, wait for the browser's fragment event, not
        // just the URL mutation, before focusing the next control.
        if (javaScriptEnabled) await page.evaluate(hash => {
          window.__seasonJumpCompleted = false;
          window.addEventListener("hashchange", function onJump(event) {
            if (new URL(event.newURL).hash !== hash) return;
            window.removeEventListener("hashchange", onJump);
            window.__seasonJumpCompleted = true;
          });
        }, expected);
        await page.keyboard.press("Enter");
        try {
          // A same-document fragment jump has no new page load to wait for.
          await page.waitForURL(url => url.hash === expected, {waitUntil:"commit", timeout:4000});
        } catch (error) {
          const trace = await page.evaluate(() => window.__seasonFocusTrace || []);
          throw Error(`Enter did not reach ${expected} at ${width}px (JS ${javaScriptEnabled}); current URL: ${page.url()}; trace: ${JSON.stringify(trace)}`, {cause:error});
        }
        if (javaScriptEnabled) await page.waitForFunction(() => window.__seasonJumpCompleted === true, null, {timeout:4000});
        assert.equal(await page.evaluate(() => performance.timeOrigin), priorTimeOrigin);
        const heading = article.locator("h2" + expected);
        assert.equal(await heading.getAttribute("tabindex"), "-1");
        // Resolve the current target and focus together inside the page. An
        // element handle resolved before a DOM swap can be a stale heading.
        try {
          await page.waitForFunction(id => {
            const active = document.activeElement;
            const targets = document.querySelectorAll("main article h2#" + CSS.escape(id));
            return targets.length === 1 && active === targets[0] && active.isConnected
              && active.getAttribute("tabindex") === "-1" && location.hash === "#" + id;
          }, id, {timeout:4000});
        } catch (error) {
          const actual = await page.evaluate(id => {
            const active = document.activeElement;
            return {active: active?.outerHTML.slice(0, 180), connected: active?.isConnected,
              targets: document.querySelectorAll("main article h2#" + CSS.escape(id)).length,
              hash: location.hash, ready: document.readyState, timeOrigin: performance.timeOrigin, trace: window.__seasonFocusTrace || []};
          }, id);
          throw Error(`Enter reached ${expected} but focus did not settle on its heading at ${width}px (JS ${javaScriptEnabled}): ${JSON.stringify(actual)}`, {cause:error});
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
      await checkFamilyCompare(page);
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
