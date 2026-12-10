/* Run on a bounded fixture from the real page renderer; no external traffic. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const markup = execFileSync(process.env.PYTHON || "python3", ["scripts/test_work_evidence.py", "--fixture"], { cwd: root, encoding: "utf8" });
const feedback = readFileSync(new URL("../docs/javascripts/feedback.js", import.meta.url));
const styles = readFileSync(new URL("../docs/stylesheets/abp.css", import.meta.url));
const server = createServer((req, res) => {
  if (req.url === "/abp.css") return res.writeHead(200, {"Content-Type": "text/css"}).end(styles);
  if (req.url === "/feedback.js") return res.writeHead(200, {"Content-Type": "text/javascript"}).end(feedback);
  res.writeHead(200, {"Content-Type": "text/html; charset=utf-8"}).end(`<!doctype html><html lang="en"><title>Fixture</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/abp.css"><script>window.abpSiteRoot = location.origin + "/";</script><script defer src="/feedback.js"></script><main class="md-content"><article class="md-typeset md-content__inner">${markup}</article></main></html>`);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const origin = `http://127.0.0.1:${server.address().port}`;
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: width === 390, isMobile: width === 390, serviceWorkers: "block" });
    const outside = [], errors = [];
    await context.route("**/*", (route) => {
      if (route.request().url().startsWith(origin + "/")) return route.continue();
      outside.push(route.request().url()); return route.abort();
    });
    const page = await context.newPage();
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(origin + "/?private=not-for-feedback");
    const row = page.locator('tr[data-work-id="fixture-1"]');
    const second = page.locator('tr[data-work-id="fixture-2"]');
    assert.equal(await row.locator("th.w > a").getAttribute("href"), "https://www.youtube.com/results?search_query=Test%2B+work&sp=X");
    assert.equal(await row.locator("td.singer").isVisible(), width === 1440);
    assert.equal(await row.locator("td.purp").isVisible(), true);
    assert.equal(await page.locator(".abp-catalogue-card-note").isVisible(), width === 390);
    const trigger = row.getByRole("button", { name: "Suggest a correction" });
    const summary = row.locator("summary");
    const dialog = page.getByRole("dialog");
    assert.equal(await trigger.isVisible(), false);
    await summary.focus();
    await page.keyboard.press("Enter");
    assert.equal(await trigger.isVisible(), true);
    assert.equal(await dialog.isVisible(), false);
    assert.match(await row.locator("details p").textContent(), /page 180.+YouTube search results, not a verified recording/);
    if (width === 390) assert.ok((await summary.boundingBox()).height >= 44);
    await trigger.click();
    assert.equal(await page.getByLabel("Report Type").inputValue(), "Incorrect Information");
    assert.equal(await page.getByLabel("Reported Link").isVisible(), false);
    assert.match(await dialog.locator("[data-feedback-context]").textContent(), /Fixture work.+fixture-1.+v15 page 180/);
    assert.match(await dialog.getByRole("status").textContent(), /Nothing has been sent/);
    const message = page.getByLabel("Message / Description (required)");
    assert.equal(await message.evaluate((el) => el === document.activeElement), true);
    assert.match(await message.inputValue(), /What should change/);
    await page.getByRole("button", { name: "Send Feedback" }).click(); // untouched placeholder must be rejected locally
    assert.equal(await message.evaluate((el) => el.validity.customError), true);
    await page.keyboard.press("Escape");
    assert.equal(await trigger.evaluate((el) => el === document.activeElement), true);
    await second.locator("summary").click();
    assert.match(await second.locator("details p").textContent(), /No v15 page recorded/);
    await second.getByRole("button", { name: "Suggest a correction" }).click();
    assert.match(await dialog.locator("[data-feedback-context]").textContent(), /Second work.+fixture-2/);
    assert.doesNotMatch(await dialog.locator("[data-feedback-context]").textContent(), /v15 page 180/);
    assert.deepEqual(errors, []);
    assert.deepEqual(outside, []);
    console.log(`PASS ${width}px: original link, compact fields, keyboard disclosure, scoped no-send draft`);
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
