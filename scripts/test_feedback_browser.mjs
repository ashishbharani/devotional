/* Browser regression suite: requests are mocked; no real feedback is sent. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, stat, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const site = path.join(root, "site");
const shots = process.env.FEEDBACK_SCREENSHOTS;
if (shots) await mkdir(shots, { recursive: true });
const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".webmanifest": "application/manifest+json" };
const server = createServer(async (req, res) => {
  try {
    const relative = decodeURIComponent(new URL(req.url, "http://localhost").pathname).replace(/^\/devotional\/?/, "");
    let file = path.resolve(site, relative);
    if (file !== site && !file.startsWith(site + path.sep)) { res.writeHead(403).end(); return; }
    if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch (_) { res.writeHead(404).end(); }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}/devotional/`;
const browser = await chromium.launch({ headless: true });
let count = 0;
const passed = (name) => { count++; console.log(`PASS ${count}: ${name}`); };
const errors = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: "block", reducedMotion: "reduce" });
const page = await context.newPage();
page.on("pageerror", (error) => errors.push(error.message));
let mode = "success", requests = [], release, receiptBody;
await context.route("**/javascripts/feedback.js", async (route) => {
  const source = await readFile(path.join(root, "docs/javascripts/feedback.js"), "utf8");
  await route.fulfill({ contentType: "text/javascript", body: source.replace(/const FEEDBACK_ENDPOINT = "[^"]*";/, 'const FEEDBACK_ENDPOINT = "https://feedback.test/submit";') });
});
await context.route("https://feedback.test/submit", async (route) => {
  requests.push({ headers: route.request().headers(), body: route.request().postData() });
  if (mode === "hold") await new Promise((resolve) => { release = resolve; });
  if (mode === "network") return route.abort("failed");
  await route.fulfill({ status: mode === "failure" ? 422 : 200, contentType: "application/json", body: mode === "failure" ? '{"errors":[{"message":"<script>bad</script>"}]}' : mode === "receipt" ? receiptBody : '{"ok":true}' });
});
const dialog = page.getByRole("dialog", { name: "Help Improve the Divine Hindu Cosmos", exact: true });
const floating = page.getByRole("button", { name: "💡 Suggestion / Report Issue", exact: true });
const message = page.getByLabel("Message / Description (required)");
const send = page.getByRole("button", { name: "Send Feedback", exact: true });
const open = async () => { await floating.click(); await dialog.waitFor({ state: "visible" }); };
const close = async () => { await page.getByRole("button", { name: "Close feedback form", exact: true }).click(); await dialog.waitFor({ state: "hidden" }); };
const screenshot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, name), fullPage: false }); };
try {
  // Baseline screenshots hide only the new script; no production source is altered.
  if (shots) {
    const before = await context.newPage();
    await before.route("**/javascripts/feedback.js", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
    for (const width of [390, 1440]) { await before.setViewportSize({ width, height: 950 }); await before.goto(base); await before.screenshot({ path: path.join(shots, `home-before-${width}.png`) }); }
    await before.close();
  }
  await page.goto(base);
  await floating.waitFor();
  assert.equal(await floating.count(), 1);
  await screenshot("home-after-1440.png");
  await open();
  assert.equal(await page.getByLabel("Report Type").inputValue(), "Suggestion");
  assert.equal(await page.getByLabel("Reported Link", { exact: true }).isVisible(), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), "abp-feedback-type");
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");
  assert.equal(await page.getByLabel("Name (optional)").getAttribute("required"), null);
  assert.equal(await page.getByLabel("Email (optional)").getAttribute("required"), null);
  await screenshot("feedback-desktop.png");
  passed("homepage action, labelled modal, Suggestion default, optional identity and scroll lock");
  await send.click(); assert.equal(requests.length, 0);
  await message.fill("  "); await send.click(); assert.equal(requests.length, 0);
  await message.fill("A correction"); await page.getByLabel("Email (optional)").fill("invalid"); await send.click(); assert.equal(requests.length, 0);
  await page.getByLabel("Email (optional)").fill("");
  passed("empty/whitespace message and invalid optional email rejected");
  await message.fill("अ".repeat(3000));
  assert.equal(await message.getAttribute("maxlength"), "3000");
  await message.press("End"); await message.pressSequentially("X"); assert.equal((await message.inputValue()).length, 3000);
  await page.getByRole("button", { name: "Close", exact: true }).focus();
  await page.keyboard.press("Tab"); assert.equal(await page.evaluate(() => document.activeElement.type), "submit");
  await page.keyboard.press("Tab"); assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Close feedback form");
  await page.keyboard.press("Escape"); await dialog.waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains("abp-feedback-float")), true);
  await open(); await page.mouse.click(1, 1); await dialog.waitFor({ state: "hidden" });
  passed("3,000-character limit, focus trap/return, Escape and outside-click close");

  const index = JSON.parse(await readFile(path.join(site, "assets/works-index.json"), "utf8"));
  const workRoute = index.places[0][0].split("#")[0];
  await page.goto(base + workRoute + "?synthetic=omit-query#omit-fragment");
  const reports = page.locator(".abp-feedback-report");
  await reports.first().waitFor();
  const firstLink = page.locator("tr[data-work-id] th.w a").first();
  const exact = await firstLink.getAttribute("href");
  const expectedId = await page.locator("tr[data-work-id]").first().getAttribute("data-work-id");
  await page.locator("tr[data-work-id] .abp-feedback-report").first().click();
  assert.equal(await page.getByLabel("Report Type").inputValue(), "Broken / Dead Link");
  assert.equal(await page.getByLabel("Reported Link", { exact: true }).inputValue(), exact);
  assert.equal(await page.getByLabel("Reported Link", { exact: true }).getAttribute("readonly"), "");
  await message.fill("Automated fixture: the selected link is incorrect.");
  await send.click(); await page.getByText("🙏 Thank you. Your feedback has been received.", { exact: true }).waitFor();
  assert.equal(await page.locator("#abp-feedback-count").innerText(), "0 / 3,000 characters");
  assert.ok(requests.at(-1).body.includes(expectedId));
  assert.ok(requests.at(-1).body.includes(exact));
  assert.ok(!/omit-query|omit-fragment/.test(requests.at(-1).body));
  for (const key of ["page_url", "page_title", "submitted_at", "anchor_text", "work_title", "category", "section", "cwid"]) assert.ok(requests.at(-1).body.includes(`name="${key}"`), key);
  assert.equal(requests.at(-1).headers.accept, "application/json");
  assert.ok(requests.at(-1).headers["content-type"].startsWith("multipart/form-data"));
  assert.ok(!requests.at(-1).body.includes('name="email"'));
  await close();
  assert.equal(await firstLink.getAttribute("href"), exact);
  assert.equal(await page.locator("nav .abp-feedback-report, .md-header .abp-feedback-report").count(), 0);
  passed("work/CWID/category context, exact read-only URL, successful FormData JSON submission, original link preserved");
  await open(); await message.fill("Another report"); const prior = requests.length; await send.click(); assert.equal(requests.length, prior);
  assert.ok((await page.locator("[data-feedback-status]").innerText()).includes("wait a minute"));
  await close(); await page.evaluate(() => sessionStorage.removeItem("abp-feedback-last-success")); await page.reload();
  passed("successful-submission rate protection");

  await open(); await page.getByLabel("Report Type").selectOption("Broken / Dead Link");
  await page.getByLabel("Reported Link", { exact: true }).fill("javascript:alert(1)"); await message.fill("Link problem"); await send.click(); assert.equal(requests.length, prior);
  await page.getByLabel("Reported Link", { exact: true }).fill("https://example.org/" + "long".repeat(1200));
  assert.equal(await page.evaluate(() => document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth + 1), true);
  await close();
  passed("unsafe URLs rejected; long URL contained");

  mode = "failure"; await open(); await message.fill("<img src=x onerror=alert(1)> is my literal report"); await send.click();
  await page.locator("[data-feedback-status].is-error").waitFor();
  assert.ok((await message.inputValue()).startsWith("<img")); assert.equal(await dialog.locator("img").count(), 0); assert.equal(await send.isEnabled(), true);
  mode = "network"; await send.click(); await page.waitForFunction(() => !document.querySelector("dialog form").hasAttribute("aria-busy"));
  assert.equal(await send.isEnabled(), true); await close();
  passed("provider failure/network failure retain text and permit retry; response/input never injected as HTML");

  // Intercept all responses at the synthetic endpoint; no real report is sent.
  mode = "receipt"; await open();
  const retainedMessage = "Synthetic ambiguous receipt draft", retainedName = "Synthetic Name", retainedEmail = "fixture@example.test";
  const nameField = page.getByLabel("Name (optional)"), emailField = page.getByLabel("Email (optional)");
  await message.fill(retainedMessage); await nameField.fill(retainedName); await emailField.fill(retainedEmail);
  for (const body of ['{}', '[]', '{"status":"queued"}', '{"ok":null}', '{"ok":"true"}',
    '{"next":""}', '{"next":"   "}', '{"next":42}', '{"ok":false,"next":"/thanks"}',
    '{"ok":true,"error":"blocked"}', '{"ok":true,"errors":[{"message":"blocked"}]}', 'null', '<html>challenge</html>']) {
    receiptBody = body; const before = requests.length;
    await send.click();
    await page.waitForFunction(() => !document.querySelector("dialog form").hasAttribute("aria-busy") &&
      document.querySelector("[data-feedback-status]").classList.contains("is-error"));
    assert.equal(requests.length, before + 1, body);
    assert.match(await page.locator("[data-feedback-status]").innerText(), /could not confirm receipt/);
    assert.equal(await message.inputValue(), retainedMessage, body);
    assert.equal(await nameField.inputValue(), retainedName, body);
    assert.equal(await emailField.inputValue(), retainedEmail, body);
    assert.equal(await send.isEnabled(), true, body);
    assert.equal(await page.evaluate(() => sessionStorage.getItem("abp-feedback-last-success")), null, body);
  }
  const beforeReceiptURL = page.url();
  receiptBody = '{"next":"/thanks"}'; await send.click();
  await page.getByText("🙏 Thank you. Your feedback has been received.", { exact: true }).waitFor();
  assert.equal(await message.inputValue(), "");
  assert.equal(await nameField.inputValue(), ""); assert.equal(await emailField.inputValue(), "");
  assert.equal(page.url(), beforeReceiptURL, "provider next is never followed");
  assert.ok(await page.evaluate(() => Number(sessionStorage.getItem("abp-feedback-last-success")) > 0));
  await close(); await page.evaluate(() => sessionStorage.removeItem("abp-feedback-last-success")); await page.reload();
  passed("only positive provider acknowledgement clears the draft and activates cooldown; ambiguous JSON retains all fields");

  mode = "hold"; await open(); await message.fill("Duplicate-click test");
  const beforeRequests = requests.length; await send.click();
  await page.waitForFunction(() => document.querySelector("dialog form").getAttribute("aria-busy") === "true");
  await page.evaluate(() => document.querySelector("dialog form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  assert.equal(await send.isEnabled(), false); assert.equal(requests.length, beforeRequests + 1);
  release(); await page.getByText("🙏 Thank you. Your feedback has been received.", { exact: true }).waitFor(); await close();
  passed("duplicate-click/in-flight protection");

  await page.reload(); await page.evaluate(() => sessionStorage.removeItem("abp-feedback-last-success"));
  await open(); await message.fill("Honeypot test"); await page.locator('[name="_gotcha"]').evaluate((node) => { node.value = "bot"; });
  const honey = requests.length; await send.click(); assert.equal(requests.length, honey); await close();
  passed("hidden honeypot blocks submission");

  await page.evaluate(() => {
    const root = document.querySelector(".md-content__inner");
    const fixture = document.createElement("section"); fixture.id = "feedback-fixture";
    fixture.innerHTML = '<h2>Context without CWID</h2><p><a href="https://example.net/test">No identifier</a> <a href="/devotional/">Internal</a> <a href="#x">Anchor</a> <a href="mailto:test@example.net">Mail</a> <a href="tel:123">Phone</a> <a href="javascript:void(0)">Script</a><button>Button</button><a role="button" href="https://example.net/button">Action</a></p><nav><a href="https://example.net/menu">Menu</a></nav>';
    root.appendChild(fixture);
  });
  await page.locator("#feedback-fixture .abp-feedback-report").waitFor();
  assert.equal(await page.locator("#feedback-fixture .abp-feedback-report").count(), 1);
  await page.locator("#feedback-fixture .abp-feedback-report").click(); await message.fill("No CWID fixture"); mode = "success"; await send.click();
  await page.getByText("🙏 Thank you. Your feedback has been received.", { exact: true }).waitFor();
  assert.ok(!requests.at(-1).body.includes('name="cwid"')); assert.ok(requests.at(-1).body.includes("Context without CWID")); await close();
  passed("dynamic links, exclusions and missing-CWID graceful reporting");
  await page.evaluate(() => {
    const root = document.querySelector("#feedback-fixture");
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < 2000; i++) { const link = document.createElement("a"); link.href = `https://example.net/large/${i}`; link.textContent = `Work ${i}`; fragment.appendChild(link); }
    root.appendChild(fragment);
  });
  await page.waitForFunction(() => document.querySelectorAll("#feedback-fixture .abp-feedback-report").length === 2001);
  await page.evaluate(() => { const node = document.createElement("p"); node.textContent = "rescan"; document.querySelector("#feedback-fixture").appendChild(node); });
  await page.waitForTimeout(600); assert.equal(await page.locator("#feedback-fixture .abp-feedback-report").count(), 2001);
  passed("2,000-link batch remains shared and duplicate-free on rescan");

  await page.goto(base + "library/");
  await page.locator(".abp-book .abp-feedback-report").first().waitFor();
  assert.equal(await page.locator(".abp-book__btns > .abp-feedback-report").count(), 0);
  assert.ok(await page.locator(".abp-feedback-link-pair > a").count());
  await page.setViewportSize({ width: 390, height: 900 });
  assert.equal(await page.locator(".abp-feedback-link-pair").evaluateAll((nodes) => nodes.every((node) => node.scrollWidth <= node.clientWidth + 1)), true);
  await screenshot("books-phone.png");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator(".abp-book .abp-feedback-report").first().click();
  assert.ok(await page.locator("[data-feedback-context]").innerText()); await close();
  for (const route of ["tools/feedback/", "panchang/", "library/", "tools/feedback/"]) {
    await page.evaluate((href) => { const link = document.createElement("a"); link.id = "feedback-test-nav"; link.href = href; link.textContent = "Test transition"; document.querySelector(".md-content__inner").appendChild(link); }, base + route);
    await page.locator("#feedback-test-nav").click();
    await page.waitForURL(base + route);
    if (route === "tools/feedback/") {
      const correction = page.getByRole("button", {name: "Suggest a correction", exact: true});
      await correction.waitFor();
      assert.equal(await dialog.isVisible(), false);
    }
    await floating.waitFor();
    assert.equal(await floating.count(), 1);
  }
  assert.equal(await page.locator("#abp-navigation a[href$='/tools/feedback/']").count() > 0, true);
  passed("book context, explicit feedback opening, repeated Material instant navigation and single floating action");
  await page.setViewportSize({width: 320, height: 900});
  const openedRequests = requests.length;
  for (const [name, type, hint] of [
    ["Suggest a correction", "Incorrect Information", /what should change/],
    ["Request a text, language or recording", "Missing Work", /text, language or recording/],
  ]) {
    const entry = page.getByRole("button", {name, exact: true});
    await entry.click(); await dialog.waitFor();
    assert.equal(await page.getByLabel("Report Type").inputValue(), type);
    assert.match(await dialog.locator("#abp-feedback-guide").innerText(), hint);
    assert.equal(await message.inputValue(), "");
    assert.equal(await page.evaluate(() => document.activeElement.id), "abp-feedback-message");
    assert.equal(await page.getByLabel("Name (optional)").inputValue(), "");
    assert.equal(await page.getByLabel("Email (optional)").inputValue(), "");
    await page.getByLabel("Report Type").selectOption("Other");
    assert.equal(await dialog.locator("#abp-feedback-guide").isVisible(), false);
    await close();
    assert.equal(await entry.evaluate(button => button === document.activeElement), true);
  }
  assert.equal(requests.length, openedRequests);
  passed("320px dedicated correction and resource requests, editable types, no automatic submission");
  await page.goto(base + "reader/bhagavad-gita/chapter-2/?private=fixture-secret#gita-2-47");
  await page.evaluate(() => sessionStorage.removeItem("abp-feedback-last-success"));
  await page.getByText("Search, text size and more options", {exact: true}).click();
  const passageReport = page.getByRole("button", {name: "Suggest a correction for this passage", exact: true});
  await passageReport.click();
  assert.match(await dialog.locator("[data-feedback-context]").innerText(), /gita-2-47/);
  assert.equal(requests.length, openedRequests);
  await message.fill("Automated fixture: review this exact verse.");
  await send.click();
  await page.getByText("🙏 Thank you. Your feedback has been received.", {exact: true}).waitFor();
  assert.ok(requests.at(-1).body.includes(base + "reader/bhagavad-gita/chapter-2/#gita-2-47"));
  assert.ok(requests.at(-1).body.includes('name="passage_id"'));
  assert.ok(!requests.at(-1).body.includes("fixture-secret"));
  await close();

  const dateInput = page.locator("[data-panchang-date]");
  const panchangReady = page.locator("[data-panchang-view='full'][data-panchang-ready='ready']");
  await page.goto(base + "panchang/?date=2026-12-14");
  await panchangReady.waitFor();
  assert.equal(await dateInput.inputValue(), "2026-12-14", "untouched date honours deep link");
  await page.goto(base + "panchang/");
  await panchangReady.waitFor();
  const cityToday = await page.evaluate(() => {
    const timezone = document.querySelector("[data-panchang-view='full']")._panchangSettings.location.timezone;
    const parts = new Intl.DateTimeFormat("en-CA", {timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit"}).formatToParts(new Date());
    const get = type => parts.find(part => part.type === type).value;
    return [get("year"), get("month"), get("day")].join("-");
  });
  assert.equal(await dateInput.inputValue(), cityToday, "untouched date defaults to the selected city's today");

  // Deliberately select a different date while the real Panchang module is
  // still loading. Its initialization must not overwrite the user's choice.
  let releasePanchang;
  const panchangGate = new Promise(resolve => { releasePanchang = resolve; });
  const panchangModule = "**/assets/panchang/panchang-app.mjs";
  await page.route(panchangModule, async route => {
    await panchangGate;
    await route.continue();
  });
  try {
    await page.goto(base + "panchang/?date=2026-12-14&private=fixture-secret#synthetic-fragment", {waitUntil: "domcontentloaded"});
    await page.locator("[data-panchang-view='full'][data-panchang-ready='loading']").waitFor();
    await dateInput.fill("2026-12-15");
    assert.equal(await dateInput.inputValue(), "2026-12-15");
  } finally {
    releasePanchang();
  }
  await panchangReady.waitFor();
  await page.unroute(panchangModule);
  assert.equal(await dateInput.inputValue(), "2026-12-15", "initialization preserves the user's early date choice");
  await page.evaluate(() => sessionStorage.removeItem("abp-feedback-last-success"));
  const dateReport = page.getByRole("button", {name: "Suggest a correction for this date", exact: true});
  await dateReport.click();
  assert.match(await dialog.locator("[data-feedback-context]").innerText(), /Selected date: 2026-12-15/);
  assert.equal(requests.length, openedRequests + 1);
  await message.fill("Automated fixture: review the date.");
  await send.click();
  await page.getByText("🙏 Thank you. Your feedback has been received.", {exact: true}).waitFor();
  assert.ok(requests.at(-1).body.includes('name="panchang_date"'));
  assert.ok(requests.at(-1).body.includes("2026-12-15"));
  assert.ok(!/fixture-secret|synthetic-fragment|name="(?:location|latitude|longitude|coordinates)"/i.test(requests.at(-1).body));
  await close();
  await dateInput.fill("2026-12-16");
  await dateReport.click();
  assert.match(await dialog.locator("[data-feedback-context]").innerText(), /Selected date: 2026-12-16/);
  assert.equal(requests.length, openedRequests + 2);
  await close();
  passed("Exact Reader verse and Panchang date, pre/post-initialization selection, URL/default precedence, visible before consent; no private URL parameters or coordinates");
  await page.goto(base); await open();
  for (const width of [320, 360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => { const box = document.querySelector("dialog").getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth && box.height <= innerHeight && document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth + 1; }), true, `modal ${width}`);
    if (width === 390) await screenshot("feedback-phone.png");
  }
  await close();
  await page.setViewportSize({ width: 390, height: 900 }); await screenshot("home-after-390.png");
  for (const scheme of ["abp-light", "abp-dark"]) {
    await page.evaluate((value) => document.body.setAttribute("data-md-color-scheme", value), scheme); await open();
    const colours = await page.evaluate(() => { const dialog = document.querySelector("dialog"); return { background: getComputedStyle(dialog).backgroundColor, text: getComputedStyle(dialog).color }; });
    assert.notEqual(colours.background, colours.text);
    if (scheme === "abp-dark") await screenshot("feedback-dark-phone.png");
    await close();
  }
  await page.evaluate(() => document.documentElement.classList.add("abp-hc")); await open(); await screenshot("feedback-high-contrast-phone.png"); await close();
  await page.evaluate(() => document.documentElement.classList.add("abp-text-3", "abp-spacing")); await open();
  assert.equal(await page.evaluate(() => document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth + 1), true);
  await close();
  passed("320–1440px modal containment, mobile fields, light/dark/high-contrast themes");
  // Separate browser context: no actual account or network request. The real
  // account-renderer script receives only synthetic provider states.
  const authContext = await browser.newContext({ serviceWorkers: "block" });
  const authPage = await authContext.newPage();
  const avatarRequests = [], unexpectedRequests = [], authErrors = [];
  authPage.on("pageerror", error => authErrors.push(error.message));
  await authContext.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (["lh3.googleusercontent.com", "lh4.googleusercontent.com"].includes(url.hostname)) {
      avatarRequests.push({ url: url.href, referer: route.request().headers().referer });
      if (url.pathname.endsWith("broken.png")) return route.abort();
      return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#000"/></svg>' });
    }
    unexpectedRequests.push(url.href);
    return route.abort();
  });
  try {
    await authPage.setContent('<div class="md-header__inner"></div>');
    await authPage.addStyleTag({content: await readFile(path.join(root, "docs/stylesheets/abp.css"), "utf8")});
    await authPage.evaluate((siteRoot) => {
      window.abpSiteRoot = siteRoot;
      window.abpI18n = { t: key => ({account:"Account",signInGoogle:"Sign in with Google",signedOut:"Signed out"}[key] || key) };
      window.signIns = 0; window.signOuts = 0;
      window.abpFirebase = {
        observe: callback => { window.emit = user => callback({user,configured:true,ready:true}); window.emit(null); },
        signIn: async () => { window.signIns++; },
        signOut: async () => { window.signOuts++; window.emit(null); },
        friendlyError: () => "error",
      };
    }, base);
    await authPage.addScriptTag({ content: await readFile(path.join(root, "docs/javascripts/abp-auth.js"), "utf8") });
    const button = authPage.locator(".abp-account-btn");
    await button.focus(); await authPage.keyboard.press("Enter");
    assert.equal(await authPage.evaluate(() => window.signIns), 1);
    const literalName = "<em>Mock & user</em>";
    for (const photoURL of ["https://evil.invalid/pixel", "http://lh3.googleusercontent.com/avatar.png",
      "https://lh3.googleusercontent.com.evil.invalid/pixel", "https://user:pass@lh3.googleusercontent.com/pixel",
      "https://lh3.googleusercontent.com:8443/pixel", "data:image/svg+xml,fixture", "javascript:alert(1)", ""]) {
      await authPage.evaluate(({displayName,photoURL}) => window.emit({displayName,photoURL}), {displayName:literalName,photoURL});
      assert.equal(await button.locator("img,em").count(), 0);
      assert.equal(await button.locator("span").last().textContent(), literalName);
    }
    assert.deepEqual(unexpectedRequests, []);
    assert.deepEqual(avatarRequests, []);
    for (const host of ["lh3.googleusercontent.com","lh4.googleusercontent.com"]) {
      const photoURL = "https://"+host+"/avatar.png";
      await authPage.evaluate(({displayName,photoURL}) => window.emit({displayName,photoURL}), {displayName:literalName,photoURL});
      const avatar = button.locator("img");
      assert.equal(await avatar.getAttribute("src"), photoURL);
      assert.equal(await avatar.getAttribute("referrerpolicy"), "no-referrer");
      await avatar.evaluate(img => img.decode());
      assert.equal(avatarRequests.at(-1)?.referer, undefined);
    }
    await authPage.evaluate(name => window.emit({displayName:name,photoURL:"https://lh3.googleusercontent.com/broken.png"}),literalName);
    await button.locator(".abp-google").waitFor();
    assert.equal(await button.locator("img").count(), 0);
    assert.equal(await button.locator(".abp-google").evaluate(node => { const rect = node.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; }), true);
    assert.equal(await button.locator("span").last().textContent(), literalName);
    await button.click();
    const menu=authPage.locator(".abp-account-menu");
    assert.equal(await menu.isVisible(),true);
    await authPage.keyboard.press("End");
    assert.equal(await authPage.evaluate(() => document.activeElement.hasAttribute("data-sign-out")),true);
    await authPage.keyboard.press("Escape");
    assert.equal(await menu.isVisible(),false);
    assert.equal(await button.evaluate(node => document.activeElement===node),true);
    await button.click(); await menu.locator("[data-sign-out]").click();
    assert.equal(await authPage.evaluate(() => window.signOuts),1);
    assert.equal(await button.getAttribute("aria-label"),"Sign in with Google");
    assert.equal(await menu.isVisible(),false);
    assert.deepEqual(unexpectedRequests, []);
    assert.deepEqual(authErrors, []);
    passed("synthetic avatar host checks, literal account text, image failure fallback and keyboard account controls");
  } finally { await authContext.close(); }
  assert.deepEqual(errors, []); passed("no uncaught browser exceptions");
  console.log(`Feedback browser checks passed: ${count} groups (mocked endpoint, no real submissions)`);
} finally { await browser.close(); await new Promise((resolve) => server.close(resolve)); }
