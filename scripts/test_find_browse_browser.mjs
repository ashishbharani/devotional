import assert from "node:assert/strict";
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, resolve, sep } from "node:path";

const { chromium } = createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || "playwright");
const site = resolve(process.env.HDC_SITE_DIR || "site");
const mount = "/devotional/";
const mime = { ".html": "text/html;charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json" };
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://local").pathname;
  if (!path.startsWith(mount)) return res.writeHead(404).end();
  const name = decodeURIComponent(path.slice(mount.length));
  const file = resolve(site, name.endsWith("/") || !name ? name + "index.html" : name);
  if (!file.startsWith(site + sep)) return res.writeHead(404).end();
  try { if (!statSync(file).isFile()) return res.writeHead(404).end(); }
  catch { return res.writeHead(404).end(); }
  res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream" });
  createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}${mount}`;
const browser = await chromium.launch({ executablePath: process.env.HDC_CHROME || undefined });
const forms = ["Aartis", "Bhajans", "Chalisas", "Mantras", "Stotras", "Ashtakams"];

try {
  for (const width of [320, 390, 768, 1440]) {
    for (const javaScriptEnabled of [false, true]) {
      const page = await browser.newPage({
        viewport: { width, height: 800 }, hasTouch: width < 500, isMobile: width < 500,
        colorScheme: width === 390 || width === 1440 ? "dark" : "light",
        javaScriptEnabled, serviceWorkers: "block",
      });
      await page.route("**/*", request => request.request().url().startsWith(base) ? request.continue() : request.abort());
      assert((await page.goto(base + "find/")).ok());
      const browse = page.locator(".hdc-find-browse");
      const summary = browse.locator(":scope > summary");
      assert.equal(await summary.textContent(), "Browse without typing");
      assert.equal(await browse.getAttribute("open"), null);
      assert((await summary.boundingBox()).height >= 44);
      assert.deepEqual(await browse.locator("details > summary").allTextContents(), forms);
      const badges = await browse.locator("summary").evaluateAll(rows => rows.map(row => ({
        label: row.textContent,
        pencil: getComputedStyle(row, "::before").content,
        arrow: getComputedStyle(row, "::after").maskImage,
      })));
      assert.equal(badges.length, 7);
      for (const { label, pencil, arrow } of badges) {
        assert.equal(pencil, "none", `No decorative pencil on ${label}`);
        assert.notEqual(arrow, "none", `Keep the expand arrow on ${label}`);
      }

      const all = await browse.locator("li a").evaluateAll(items => items.map(a => a.href));
      assert(all.length >= 48 && new Set(all).size === all.length, "Catalogue paths must be real and distinct");
      assert(all.every(a => a.startsWith(base + "categories/") && new URL(a).hash));
      if (width === 320) {
        await summary.focus();
        await page.keyboard.press("Space");
        assert.equal(await summary.evaluate(el => getComputedStyle(el).outlineStyle), "solid");
      } else if (width === 390) {
        await summary.tap();
      } else {
        await summary.click();
      }
      assert.notEqual(await browse.getAttribute("open"), null);
      const form = browse.locator("details").filter({ has: page.getByText("Chalisas", { exact: true }) });
      const formToggle = form.locator("summary");
      assert((await formToggle.boundingBox()).height >= 44);
      await formToggle.focus();
      await page.keyboard.press("Enter");
      assert.notEqual(await form.getAttribute("open"), null);
      const target = form.getByRole("link", { name: "Hanuman — Chalisas", exact: true });
      assert((await target.boundingBox()).height >= 44);
      if (width < 500) {
        const measure = await browse.evaluate(el => ({
          panel: el.scrollWidth, content: el.clientWidth,
          actual: document.documentElement.scrollWidth, viewport: window.innerWidth,
        }));
        assert.ok(measure.panel <= measure.content + 1 && measure.actual <= measure.viewport + 1, JSON.stringify(measure));
      }
      const expected = new URL(await target.getAttribute("href"), page.url()).href;
      await target.focus();
      await page.keyboard.press("Enter");
      await page.waitForURL(expected);
      const anchor = decodeURIComponent(new URL(expected).hash.slice(1));
      const section = page.locator(`[id=${JSON.stringify(anchor)}]`);
      assert.equal((await section.textContent()).trim().toUpperCase(), "CHALISA");
      const sectionTable = section.locator("xpath=following-sibling::*[1]//table");
      assert(await sectionTable.locator("a[href^='https://www.youtube.com/results?']").count() > 0);
      await page.goto(base + "find/#browse-without-typing");
      const intro = browse.locator("#browse-without-typing");
      await intro.waitFor({ state: "visible" });
      assert(await browse.evaluate(el => el.open), "The existing fragment reveals the Browse menu");
      await page.close();
    }
  }
  console.log("Browse without typing: eight phone/tablet/desktop, keyboard/touch, JS/no-JS journeys and deep links passed.");
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
