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
const occasions = ["Ambubachi Mela", "Attukal Pongala", "Diwali / Deepavali", "Ekadashi",
  "Ganesh Chaturthi", "Holi / Dol Yatra", "Krishna Janmashtami", "Maha Shivaratri", "Navaratri / Durga Puja"];
const festivals = base + "categories/07-festivals-vratas-jayantis-and-observances/";

try {
  for (const width of [320, 390, 768, 1440]) {
    for (const javaScriptEnabled of [false, true]) {
      const page = await browser.newPage({
        viewport: { width, height: 800 }, hasTouch: width < 500, isMobile: width < 500,
        colorScheme: width === 390 || width === 1440 ? "dark" : "light",
        javaScriptEnabled, serviceWorkers: "block",
      });
      await page.route("**/*", request => request.request().url().startsWith(base) ? request.continue() : request.abort());
      if (javaScriptEnabled) {
        assert((await page.goto(base)).ok());
        await page.locator('nav[aria-label="Main navigation"] a[data-room-link="find"]').click();
        await page.waitForURL(base + "#find");
        const homeDirect = page.locator("#find [data-find-direct-catalogue]");
        assert.equal(await homeDirect.count(), 1, "Home Find chamber has a direct primary catalogue route");
        const homeBox = await homeDirect.boundingBox();
        const oldDeck = await page.locator('#find .feature-links a[href="./master-index/"]').boundingBox();
        assert(homeBox && homeBox.height >= 44 && homeBox.y < oldDeck.y,
          "Find chamber catalogue target is the primary action before the lower deck");
        await homeDirect.click();
        await page.waitForURL(base + "master-index/");
        assert.match(await page.locator("h1").textContent(), /Devotional Works/i);
      }
      assert((await page.goto(base + "find/")).ok());
      for (const selector of [".hdc-find-browse",".hdc-find-occasion",".hdc-find-forms","#catalogue-assist"]) {
        const optional=page.locator(selector);
        assert.equal(await optional.count(),1);
        assert(await optional.evaluate(e=>Boolean(document.querySelector("#abp-results").compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING)),
          "Results lead optional discovery panels; all original options remain available");
      }
      const direct = page.locator("[data-find-direct-catalogue]");
      assert.equal(await direct.count(), 1, "Find has one direct complete-catalogue destination");
      const href = await direct.getAttribute("href");
      assert(href, "Direct catalogue action has a real link");
      assert.equal(new URL(href, page.url()).href, base + "master-index/",
        "Runtime-normalized or relative href must resolve to the exact catalogue destination");
      assert.match(await direct.textContent(), /Devotional Works.*All categories/is);
      const directBox = await direct.boundingBox();
      const searchBox = await page.locator("#abp-q").boundingBox();
      assert(directBox && directBox.height >= 44 && directBox.y + directBox.height <= searchBox.y,
        "Direct catalogue action is visible before search and meets touch target");
      assert(directBox.x >= 0 && directBox.x + directBox.width <= width + 1,
        "Direct catalogue action fits the viewport");
      const previousFindURL = page.url();
      assert.equal(new URL(previousFindURL).pathname, new URL(base + "find/").pathname);
      await direct.focus();
      await page.keyboard.press("Enter");
      await page.waitForURL(base + "master-index/");
      assert.match(await page.locator("h1").textContent(), /Devotional Works/i);
      // Material restores same-site history asynchronously. Follow the real Back
      // action until its exact route and Find controls have been restored.
      await page.goBack();
      await page.waitForURL(previousFindURL, { timeout: 15000 });
      await direct.waitFor({ state: "visible", timeout: 15000 });
      await page.locator("#abp-q").waitFor({ state: "visible", timeout: 15000 });
      assert.equal(page.url(), previousFindURL, "Back returns to the exact previous Find URL");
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

      const formsPanel = page.locator(".hdc-find-forms");
      assert.deepEqual(await formsPanel.locator("details > summary").allTextContents(),
        ["Stotra / hymn", "Aarti", "Chalisa", "Katha / vrat story", "Scripture", "Bhajan", "Mantra"]);
      const formGateway = formsPanel.locator(":scope > summary");
      assert((await formGateway.boundingBox()).height >= 44);
      await formGateway.focus();
      await page.keyboard.press("Space");
      const katha = formsPanel.locator("details").filter({ has: page.getByText("Katha / vrat story", { exact: true }) });
      await katha.locator("summary").click();
      const kathaLink = katha.locator("li a").first();
      assert((await kathaLink.boundingBox()).height >= 44);
      const kathaTarget = new URL(await kathaLink.getAttribute("href"), page.url());
      assert(kathaTarget.hash && kathaTarget.pathname.startsWith(mount + "categories/"));
      if (width === 320 && !javaScriptEnabled) {
        await kathaLink.click();
        await page.waitForURL(kathaTarget.href);
        await page.locator(`[id=${JSON.stringify(decodeURIComponent(kathaTarget.hash.slice(1)))}]`).waitFor({state:"visible"});
        await page.goto(base + "find/");
      } else await formGateway.click();

      // Demand-only complete directories supplement (not replace) the curated
      // shortlist. Verify actual navigation and native keyboard disclosure.
      if (!(await formsPanel.evaluate(el => el.open))) await formGateway.click();
      const aarti = formsPanel.locator('details').filter({has: page.getByText("Aarti",{exact:true})});
      if (!(await aarti.evaluate(el => el.open))) await aarti.locator('summary').click();
      const directoryLink = aarti.locator('[data-form-directory-link="aarti"]');
      assert((await directoryLink.boundingBox()).height >= 44);
      const directoryRequests=[];
      const recordDirectoryRequest=req=>{
        if(/\/assets\/(?:works-index|universal-search(?:-lite)?)\.json$/.test(new URL(req.url()).pathname)) directoryRequests.push(req.url());
      };
      page.on("request",recordDirectoryRequest);
      await directoryLink.focus(); await page.keyboard.press("Enter");
      await page.waitForURL(base+"find/forms/aarti/");
      const directory=page.locator('[data-form-directory="aarti"]');
      await directory.waitFor({state:"visible"});
      assert.equal(await page.locator("main h1").count(),1);
      const allLinks=directory.locator('a[data-form-section]');
      const count=Number(await directory.locator('[data-form-directory-count]').getAttribute('data-form-directory-count'));
      assert.equal(await allLinks.count(),count);
      assert(count>100,"The complete directory substantially expands the shortlist");
      const category=directory.locator('[data-form-directory-category]').first();
      const categorySummary=category.locator(':scope > summary');
      await categorySummary.focus();await page.keyboard.press("Space");
      assert(await category.evaluate(el=>el.open));
      assert((await categorySummary.boundingBox()).height>=44);
      const batch=category.locator('[data-form-directory-batch]').first();
      assert.equal(await batch.count(),1);
      const batchSummary=batch.locator('summary');
      await batchSummary.focus();await page.keyboard.press("Enter");
      assert(await batch.evaluate(el=>el.open));
      assert((await batchSummary.boundingBox()).height>=44);
      assert((await batch.locator('a[data-form-section]').count())<=25);
      const exactSection=batch.locator('a[data-form-section]').first();
      assert((await exactSection.boundingBox()).height>=44);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      const directoryTarget=new URL(await exactSection.getAttribute("href"),page.url());
      assert(directoryTarget.pathname.startsWith(mount+"categories/")&&directoryTarget.hash);
      await exactSection.focus();await page.keyboard.press("Enter");
      await page.waitForURL(directoryTarget.href);
      await page.locator(`[id=${JSON.stringify(decodeURIComponent(directoryTarget.hash.slice(1)))}]`).first().waitFor({state:"attached"});
      await page.goto(base+"find/forms/aarti/");
      const backLink=page.getByRole("link",{name:"Back to Find by devotional form",exact:true});
      await backLink.click();await page.waitForURL(base+"find/#find-by-devotional-form");
      await formsPanel.locator("#find-by-devotional-form").waitFor({state:"visible"});
      assert.deepEqual(directoryRequests,[],"Static directories never request full catalogue indexes");
      page.off("request",recordDirectoryRequest);
      if(await formsPanel.evaluate(el=>el.open))await formGateway.click();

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

      const occasionPanel = page.locator(".hdc-find-occasion");
      const occasionToggle = occasionPanel.locator("summary");
      assert.equal(await occasionPanel.getAttribute("open"), null);
      assert((await occasionToggle.boundingBox()).height >= 44);
      await occasionToggle.focus();
      await page.keyboard.press("Space");
      assert(await occasionPanel.evaluate(el => el.open));
      assert.equal(await occasionToggle.evaluate(el => getComputedStyle(el).outlineStyle), "solid");
      const occasionLinks = occasionPanel.locator("li a");
      assert.deepEqual(await occasionLinks.allTextContents(), occasions);
      const destinations = await occasionLinks.evaluateAll(links => links.map(link => link.href));
      assert.equal(new Set(destinations).size, occasions.length);
      assert(destinations.every(url => url.startsWith(festivals) && url !== festivals));
      assert(await occasionLinks.evaluateAll(links => links.every(link => link.getBoundingClientRect().height >= 44)));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      const fallback = await occasionPanel.getByRole("link", { name: "All festivals and observances" }).getAttribute("href");
      assert.equal(new URL(fallback, page.url()).href, festivals);
      if (width === 320 && !javaScriptEnabled) {
        for (const url of destinations) {
          const response = await page.request.get(url);
          assert(response.ok(), url);
          assert.match(await response.text(), /data-work-id=/, url);
        }
        const guide = occasionPanel.getByRole("link", { name: "Guide to festivals, vratas and observances" });
        assert((await page.request.get(new URL(await guide.getAttribute("href"), page.url()).href)).ok());
      }
      const catalogueRequests = [];
      page.on("request", req => {
        if (/\/assets\/(works-index|universal-search)\.json$/.test(req.url())) catalogueRequests.push(req.url());
      });
      const festival = occasionPanel.getByRole("link", { name: "Ganesh Chaturthi", exact: true });
      await festival.focus();
      await page.keyboard.press("Enter");
      await page.waitForURL(festivals + "ganesh-chaturthi-vinayaka-chavithi/");
      await page.getByRole("heading", { name: "GANESH CHATURTHI / VINAYAKA CHAVITHI", level: 2 }).waitFor({ state: "visible" });
      await page.goto(base + "find/#find-by-occasion");
      await occasionPanel.locator("#find-by-occasion").waitFor({ state: "visible" });
      assert(await occasionPanel.evaluate(el => el.open), "The fragment reveals the occasion choices");
      assert.deepEqual(catalogueRequests, [], "Occasion links do not download the search indices");
      await page.close();
    }
  }
  console.log("Browse without typing: eight phone/tablet/desktop, keyboard/touch, JS/no-JS journeys and deep links passed.");
  console.log("Complete form directories: eight JS/no-JS keyboard journeys, exact section navigation, compact groups and no index downloads passed.");
  console.log("Find by occasion: nine catalogue destinations, phone/tablet/desktop keyboard journeys, JS/no-JS and deep links passed.");
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
