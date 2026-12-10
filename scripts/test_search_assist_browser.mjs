import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const server = spawn(process.execPath, ["scripts/serve_header_preview.mjs"], {
  env: { ...process.env, HDC_PREVIEW_PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"]
});
let browser;
try {
  const [ready] = await once(server.stdout, "data");
  const base = ready.toString().match(/http:\/\/127\.0\.0\.1:\d+\/devotional\//)?.[0];
  assert.ok(base, "preview server must report an HTTP address");
  browser = await chromium.launch();
  for (const [width, colorScheme] of [[320, "light"], [1440, "dark"]]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme, serviceWorkers: "block" });
    await context.addInitScript(() => { globalThis.LanguageModel = undefined; });
    const page = await context.newPage();
    await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
    await page.goto(base);
    await page.getByRole("link", { name: "Ask the Library", exact:true }).first().click();
    await page.getByRole("link", { name: "Guided search and optional on-device AI", exact:true }).click();
    const panel = page.locator("#catalogue-assist");
    await panel.locator("form").waitFor();
    assert.equal(await panel.getAttribute("open"), "");
    assert.equal(await panel.getByRole("button", { name: "Use on-device AI" }).count(), 0);

    const request = panel.getByRole("textbox");
    await request.fill("Find Marathi aartis for Ganesha");
    await request.press("Enter");
    const suggestion = panel.getByRole("link", { name: "Search for “Ganesha aarti” in Marathi" });
    await suggestion.click();
    await page.locator("#abp-results tr").first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get("language"), "Marathi");
    assert.match(await page.locator("#abp-results .lang").first().textContent(), /Marathi/);

    await page.goto(base + "find/?w=Hanuman+Chalisa&language=UnpublishedLanguage");
    const clear = page.getByRole("button", { name: "Clear search filters" });
    await clear.waitFor();
    await clear.click();
    await page.locator("#abp-results tr").first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get("language"), null);
    assert.equal(await page.locator("#abp-q").inputValue(), "Hanuman Chalisa");
    assert.equal(await page.locator("#abp-q").evaluate(input => input === document.activeElement), true);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await context.close();
  }

  const context = await browser.newContext({ serviceWorkers: "block" });
  await context.addInitScript(() => {
    globalThis.modelResponse = "Shiva mantra";
    globalThis.destroyedSessions = 0;
    globalThis.LanguageModel = {
      availability: async () => "downloadable",
      create: async () => ({
        prompt: async () => globalThis.modelResponse,
        destroy: () => { globalThis.destroyedSessions += 1; }
      })
    };
  });
  const page = await context.newPage();
  await page.goto(base + "find/#catalogue-assist");
  const panel = page.locator("#catalogue-assist");
  const ai = panel.getByRole("button", { name: "Use on-device AI" });
  const request = panel.getByRole("textbox");
  await request.fill("Find a mantra for Shiva");
  await ai.click();
  await panel.getByText("On-device AI suggestion ready.").waitFor();
  assert.match(await panel.locator("[data-assist-apply]").getAttribute("href"), /w=Shiva\+mantra/);

  await page.evaluate(() => { globalThis.modelResponse = "https://example.com fabricated name"; });
  await ai.click();
  await panel.getByText("The AI suggestion could not be verified.").waitFor();
  assert.match(await panel.locator("[data-assist-apply]").getAttribute("href"), /w=Shiva\+mantra/);

  await page.evaluate(() => { globalThis.LanguageModel.create = async () => { throw new Error("download failed"); }; });
  await ai.click();
  await panel.getByText("On-device AI is unavailable.").waitFor();
  assert.equal(await page.evaluate(() => globalThis.destroyedSessions), 2);
  await request.fill("Hanuman Chalisa");
  assert.equal(await panel.locator("[data-assist-apply]").isVisible(), false);
  await context.close();
  console.log("PASS guided search and recovery at phone/desktop sizes, with mocked AI success, rejection and failure");
} finally {
  await browser?.close();
  server.kill();
}
