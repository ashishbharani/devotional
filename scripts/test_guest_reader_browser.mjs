import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const server = spawn(process.execPath, ["scripts/serve_header_preview.mjs"], {
  env: { ...process.env, HDC_PREVIEW_PORT: "4357" },
  stdio: ["ignore", "pipe", "inherit"],
});
await new Promise((resolve, reject) => {
  server.stdout.once("data", resolve);
  server.once("error", reject);
  server.once("exit", code => reject(new Error("Preview exited before startup: " + code)));
});
const base = "http://127.0.0.1:4357/devotional/";
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.HDC_CHROME || undefined });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const sdk = [];
  await context.route("**/*", route => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (/\/firebasejs\//.test(url)) sdk.push(url);
    return route.abort();
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async value => {
        if (window.__failClipboard) throw Error("Permission denied");
        window.__citation = value;
      } },
    });
  });
  const p = await context.newPage();
  await p.goto(base);
  assert.equal(await p.locator(".abp-account-btn").isEnabled(), true);
  await p.goto(base + "reader/");
  await p.locator("#translation-coverage > summary").click();
  assert.match(await p.locator("#translation-coverage").innerText(), /does not translate the scripture/);
  assert.match(await p.locator("#translation-coverage").innerText(), /Bhagavad Gita/);
  await p.goto(base + "reader/bhagavad-gita/chapter-2/?readerQuery=#gita-2-47");
  await p.locator("[data-reader-options] > summary").click();
  const button = p.getByRole("button", { name: "Copy passage citation" });
  await button.click();
  await p.waitForFunction(() => window.__citation);
  const first = await p.evaluate(() => window.__citation);
  assert.match(first, /^Bhagavad Gita 2\.47\./);
  assert.ok(first.endsWith(base + "reader/bhagavad-gita/chapter-2/#gita-2-47"), "no private query/state included");
  await p.evaluate(() => { window.__failClipboard = true; });
  await button.click();
  const manual = p.locator("[data-reader-citation] textarea");
  assert.equal(await manual.inputValue(), first);
  assert.equal(await manual.evaluate(node => node === document.activeElement), true);
  await p.goto(base + "favourites/");
  assert.match(await p.locator("#account").innerText(), /Sacred Reader progress do not sync/);
  assert.deepEqual(sdk, [], "fresh guests on Home, Reader and Favourites must not request Firebase");
  console.log("PASS guest Firebase boundary, reviewed translation availability, exact citation and manual fallback");
} finally {
  await browser?.close();
  server.kill();
}
