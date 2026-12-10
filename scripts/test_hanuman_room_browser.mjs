import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const fixture = JSON.parse(execFileSync(process.env.PYTHON || "python3", ["scripts/test_hanuman_room.py", "--fixture"], { cwd: root, encoding: "utf8" }));
const js = readFileSync(new URL("../docs/javascripts/abp-ask-library.js", import.meta.url));
const css = readFileSync(new URL("../docs/stylesheets/abp.css", import.meta.url));
const id = "HDL2-CWID-25F980F2BD34A2107382";
const yt = "https://www.youtube.com/results?search_query=Hanuman+Chalisa";
const server = createServer((req, res) => {
  if (req.url === "/ask.js") return res.writeHead(200, {"Content-Type":"text/javascript"}).end(js);
  if (req.url === "/abp.css") return res.writeHead(200, {"Content-Type":"text/css"}).end(css);
  const html = req.url === "/devotional/ask-library/" ? fixture.ask
    : req.url === "/devotional/works/hanuman-chalisa/" ? fixture.overview
    : req.url.startsWith("/devotional/categories/") ? fixture.catalogue : null;
  if (html === null) return res.writeHead(404).end();
  res.writeHead(200, {"Content-Type":"text/html; charset=utf-8"}).end(`<!doctype html><html lang="en" data-md-color-scheme="abp-light"><title>Work overview fixture</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/abp.css"><script defer src="/ask.js"></script><main class="md-typeset">${html}</main></html>`);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const origin = `http://127.0.0.1:${server.address().port}`;
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport:{width,height:810}, isMobile:width === 390, hasTouch:width === 390, reducedMotion:"reduce", serviceWorkers:"block" });
    const requests = [], errors = [];
    await context.route("**/*", route => {
      const url = route.request().url(); requests.push(url);
      return url.startsWith(origin + "/") ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.on("pageerror", err => errors.push(err.message));
    await page.goto(origin + "/devotional/ask-library/");
    await page.getByRole("button", {name:"Hanuman Chalisa in Hindi"}).click();
    const askLinks = page.locator("[data-ask-actions] a");
    assert.deepEqual(await askLinks.allTextContents(), ["View catalogue reference", "Find recordings on YouTube", "Work overview"]);
    assert.equal(await askLinks.nth(1).getAttribute("href"), yt);
    assert.ok((await askLinks.first().getAttribute("href")).endsWith("#work-" + id));
    await askLinks.last().click();
    assert.equal(new URL(page.url()).pathname, "/devotional/works/hanuman-chalisa/");
    assert.equal(await page.getByRole("heading", { name:"Hanuman Chalisa", level:1 }).count(), 1);
    assert.match(await page.locator(".hdc-work-room").innerText(), /Awadhi.*No full text or verified Hindi translation/);
    assert.match(await page.locator("#work-source + p").innerText(), /v15 publication, page 1150/);
    assert.equal(await page.getByRole("link", {name:"Find recordings on YouTube"}).getAttribute("href"), yt);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.getByRole("link", {name:"View catalogue reference"}).click();
    assert.equal(new URL(page.url()).hash, "#work-" + id);
    assert.match(await page.locator("#work-" + id).innerText(), /Hanuman Chalisa/);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests.filter(url => !url.startsWith(origin + "/") || /works-index|universal-search/.test(url)), []);
    await context.close();
    console.log(`PASS ${width}px: Ask → Work overview → exact source row with no catalogue download`);
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
