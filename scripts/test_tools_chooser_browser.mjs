import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from "node:module";
const {chromium} = createRequire(import.meta.url)(process.env.HDC_PLAYWRIGHT || "playwright");

const port = process.env.HDC_PREVIEW_PORT || '4397';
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
  const destination = new Map([
    ["Find a devotional work", "find/"], ["Sacred Reader", "reader/"],
    ["Scriptures & Books Library", "library/"], ["Today’s Panchang", "panchang/"],
    ["Date Converter", "date-converter/"], ["Puja Companion", "tools/puja-companion/"],
    ["Japa Counter", "japa-counter/"],
  ]);
  for (const [width, javaScriptEnabled] of [[320, false], [390, true], [768, false], [1440, true]]) {
    const context = await browser.newContext({viewport: {width, height: 850}, javaScriptEnabled,
      reducedMotion: "reduce", serviceWorkers: "block"});
    await context.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const page = await context.newPage();
    assert.equal((await page.goto(base + "tools/")).status(), 200);
    const panel = page.locator("#help-me-choose");
    assert.equal(await panel.count(), 1);
    await panel.locator("summary").press("Enter");
    assert(await panel.getByText("Preparing for a puja?", {exact: false}).isVisible());
    assert.equal(await panel.getByRole("link").count(), destination.size);
    for (const [label, target] of destination) {
      const link = panel.getByRole("link", {name: label, exact: true});
      assert(await link.isVisible(), label);
      assert.equal(new URL(await link.getAttribute("href"), page.url()).href, base + target);
      assert.equal((await context.request.get(base + target)).status(), 200, label);
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await panel.getByRole("link", {name: "Sacred Reader", exact: true}).press("Enter");
    await page.waitForURL(base + "reader/");
    await context.close();
  }
  console.log("PASS Help me choose: 7 working destinations; keyboard/no-script; mobile, tablet and desktop.");
} finally {
  await browser?.close();
  server.kill();
}
