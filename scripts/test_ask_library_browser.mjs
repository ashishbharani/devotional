import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.HDC_PREVIEW_URL || "http://127.0.0.1:8917/devotional/";
const browser = await chromium.launch({ executablePath:process.env.HDC_CHROME || undefined });
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport:{ width, height:844 }, serviceWorkers:"block" });
    const heavyRequests = [];
    page.on("request", req => {
      if (/\/(?:works-index\.json|universal-search[^/]*\.json)(?:\?|$)/.test(req.url())) heavyRequests.push(req.url());
    });
    await page.route("**/*", r => r.request().url().startsWith(base) ? r.continue() : r.abort());
    await page.goto(base);
    await page.locator("a.hdc-home-assist").click();
    await page.waitForSelector("[data-ask-library][data-ready]");
    const input = page.getByRole("searchbox", { name:"What would you like to read or find?" });
    await input.fill("Open Hanuman Chalisa in Hindi");
    await input.press("Enter");
    const status = page.locator("[data-ask-status]");
    assert.match(await status.innerText(), /Awadhi.*No Hindi translation is verified/);
    const ref = page.getByRole("link", {name:"View catalogue reference"});
    const href = await ref.getAttribute("href");
    assert.match(href, /hanuman\/(?:part-\d+\/)?#work-HDL2-CWID-[A-F0-9]{20}$/);
    assert.match(await page.getByRole("link", {name:"Find recordings on YouTube"}).getAttribute("href"), /^https:\/\/www\.youtube\.com\/results/);
    const overview = page.getByRole("link", { name: "Work overview", exact: true });
    const overviewURL = await overview.getAttribute("href");
    assert.match(overviewURL, /works\/hanuman-chalisa\/$/);
    await input.fill("Take me to Gita 2.47");
    await input.press("Enter");
    const reader = page.getByRole("link", {name:"Read Bhagavad Gita 2.47"});
    const target = await reader.getAttribute("href");
    assert.match(target, /chapter-2\/#gita-2-47$/);
    await input.fill("गीता २.४७");
    await input.press("Enter");
    assert.equal(await page.getByRole("link", {name:"Read Bhagavad Gita 2.47"}).getAttribute("href"), target);
    await input.fill("Gita 2.999");
    await input.press("Enter");
    assert.match(await status.innerText(), /No verified shortcut/);
    assert.match(await page.getByRole("link", {name:"Search the full catalogue"}).getAttribute("href"), /find\/\?w=Gita\+2\.999/);
    assert.deepEqual(heavyRequests, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.goto(new URL(overviewURL, base + "ask-library/").href);
    assert.equal(await page.getByRole("heading", { name:"Hanuman Chalisa", level:1, exact:true }).count(), 1);
    assert.match(await page.locator(".hdc-work-room").innerText(), /Awadhi.*No full text or verified Hindi translation/);
    const workSource = new URL(await page.getByRole("link", { name:"View catalogue reference", exact:true }).getAttribute("href"), page.url());
    assert.equal(workSource.href, new URL(href, base + "ask-library/").href);
    assert.equal(await page.getByRole("link", { name:"Find recordings on YouTube", exact:true }).getAttribute("href"), "https://www.youtube.com/results?search_query=Hanuman+Chalisa");
    assert.match(await page.locator('meta[name="robots"]').getAttribute("content"), /noindex/);
    assert.equal(await page.locator('.abp-sacred-intro, [data-festival-experience], [data-living-festival]').count(), 0);
    assert.deepEqual(heavyRequests, []);
    await page.goto(new URL(target, base + "ask-library/").href);
    assert.equal(await page.locator("#gita-2-47[data-reader-passage]").count(), 1);
    await page.goto(new URL(href, base + "ask-library/").href);
    assert.match(await page.locator(new URL(href, base + "ask-library/").hash).innerText(), /Hanuman Chalisa/i);
    await page.close();
    console.log("PASS Ask the Library, exact source routes and no catalogue fetch at " + width + "px");
  }
} finally {
  await browser.close();
}
