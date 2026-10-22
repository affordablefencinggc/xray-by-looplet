// Verifies the one-line "when this appears" hints for features that are hidden or switched off, at both viewports, with real clicks.
// Synthetic data only. Writes captures under runs/ and a result JSON.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const here = import.meta.dirname, root = resolve(here, "..", "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const AUD = join(root, "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv");
const USD = join(root, "proof/growth/2026-10-22-e13-sealed-quote/fixtures/e13-usd.csv");
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const result = { schema: "xray.where-to-see-it.conditional-hints/v1", startedAt: new Date().toISOString(), baseUrl, checks: [], captures: [], result: "RUNNING" };
const hint = (page, id) => page.locator(`[data-conditional-hint="${id}"]`);
const shot = async (page, vp, name, note) => { const path = join(here, "..", "runs", vp.name, name); mkdirSync(dirname(path), { recursive: true }); await page.screenshot({ path }); result.captures.push({ file: `runs/${vp.name}/${name}`, viewport: `${vp.width}x${vp.height}`, note }); };
const bring = (loc) => loc.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));

async function importBook(page, section, file, name, currency) {
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(file);
  await page.waitForTimeout(600);
  await section.getByLabel("Price book name", { exact: true }).fill(name);
  await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
  await section.getByLabel("Currency code", { exact: true }).fill(currency);
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
  await section.getByLabel("Source reference", { exact: true }).fill("Synthetic hints walk");
  await section.getByRole("button", { name: "Review import" }).click();
  await page.waitForTimeout(500);
  await section.getByRole("button", { name: "Save reviewed price book" }).click();
  await page.waitForTimeout(1000);
}
async function addLine(page, section, bookName) {
  await section.getByRole("button", { name: /^Library/ }).click();
  await page.waitForTimeout(300);
  const card = section.locator("article", { hasText: bookName });
  await card.getByText(/^Browse 1 rates/).click();
  await card.getByRole("button", { name: "Use rate" }).first().click();
  await page.waitForTimeout(400);
  await section.getByLabel(/^Quantity \(/).fill("1");
  await section.getByRole("button", { name: "Add reviewed priced line" }).click();
  await page.waitForTimeout(900);
}

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};

    // B-14: the upgrades panel says it is empty until an older record is upgraded.
    await page.getByRole("button", { name: /^Project/ }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Project library", exact: true }).click().catch(() => {});
    const upgrades = hint(page, "upgrades");
    await upgrades.waitFor({ timeout: 10_000 });
    assert.match((await upgrades.innerText()).trim(), /^Project record upgrades: none yet\./);
    await bring(upgrades); await page.waitForTimeout(300);
    await shot(page, vp, "01-b14-project-record-upgrades-line.png", "B-14: the Project dialog says upgrades appear after an older record is upgraded");
    found["B-14"] = (await upgrades.innerText()).trim();
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    if (await hint(page, "upgrades").count()) await page.getByRole("button", { name: /^Close/ }).first().click().catch(() => {});
    await page.waitForTimeout(500);

    // X-06: the AI review requirement is stated on the material takeoff screen before AI review is opened.
    await page.getByRole("button", { name: "Takeoff", exact: true }).click();
    await page.waitForTimeout(1000);
    await page.getByRole("button", { name: /Quantities . components/ }).first().click();
    await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Project material takeoff" }).first().click();
    await page.waitForTimeout(1200);
    const ai = hint(page, "ai-review");
    await ai.waitFor({ timeout: 10_000 });
    assert.match((await ai.innerText()).trim(), /^AI review needs a PDF registered under Source documents/);
    await bring(page.getByRole("button", { name: "AI review", exact: true })); await page.waitForTimeout(300);
    await shot(page, vp, "02-x06-ai-review-needs-a-pdf.png", "X-06: the line above the tab row says AI review needs a registered PDF");
    found["X-06"] = (await ai.innerText()).trim();

    // E-08 / E-09: the switched-off cost pricing says what is missing.
    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.locator("summary", { hasText: "Industry worksheets" }).click();
    await page.waitForTimeout(600);
    await page.getByLabel("Industry worksheet", { exact: true }).selectOption("quantity-surveying");
    const measured = hint(page, "measured-cost");
    await measured.waitFor({ timeout: 15_000 });
    assert.match((await measured.innerText()).trim(), /^Cost changes are off until a drawing is open, calibrated and measured/);
    await bring(measured); await page.waitForTimeout(300);
    await shot(page, vp, "03-e08-cost-pricing-says-what-is-missing.png", "E-08/E-09: the disabled Quantity cost pricing says a drawing must be open, calibrated and measured");
    found["E-08/E-09"] = (await measured.innerText()).trim();
    await page.locator("summary", { hasText: "Industry worksheets" }).click();

    // E-05, E-04, E-06: on the priced worksheet.
    const section = page.locator('section[aria-label="Project price books"]');
    await importBook(page, section, AUD, "QA AUD rates", "AUD");
    await addLine(page, section, "QA AUD rates");
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(900);
    for (const [row, id, pattern] of [["E-05", "material-register", /^Material register pricing appears when this project has a material register/], ["E-04", "conversion", /^Currency conversion appears when your price books use two currencies\.$/], ["E-06", "apply-revision", /^Applying a newer revision appears when a price book you have priced from has a newer revision/]]) {
      const line = hint(page, id);
      await line.waitFor({ timeout: 10_000 });
      assert.match((await line.innerText()).trim(), pattern, row);
      found[row] = (await line.innerText()).trim();
    }
    await bring(hint(page, "conversion")); await page.waitForTimeout(300);
    await shot(page, vp, "04-e04-e06-lines-on-the-priced-worksheet.png", "E-04 and E-06: one line each on the priced worksheet says when the section appears");
    await bring(hint(page, "material-register")); await page.waitForTimeout(300);
    await shot(page, vp, "05-e05-material-register-line.png", "E-05: the line at the top of the priced worksheet says where a material register comes from");

    // The E-04 line tells the truth: a second currency replaces it with the section itself.
    await importBook(page, section, USD, "QA USD rates", "USD");
    await addLine(page, section, "QA USD rates");
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(900);
    assert.equal(await hint(page, "conversion").count(), 0, "the conversion line is gone once there are two currencies");
    await section.locator('[aria-label="Currency conversion"]').waitFor({ timeout: 10_000 });
    found["E-04 after a second currency"] = "the Currency conversion section is shown instead of the line";
    await bring(section.locator('[aria-label="Currency conversion"]')); await page.waitForTimeout(300);
    await shot(page, vp, "06-e04-section-after-a-second-currency.png", "E-04: with two currencies the Currency conversion section replaces the line");

    result.checks.push({ viewport: vp.name, found });
    assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), [], "no console errors");
    console.log(`[${vp.name}] ${Object.keys(found).length} hints found and true`);
    await context.close();
  }
  result.result = "PASS";
} catch (error) {
  result.result = "FAIL"; result.failure = String(error?.message ?? error).split("\n").slice(0, 3).join(" | "); process.exitCode = 1;
  console.error(result.failure);
} finally {
  result.finishedAt = new Date().toISOString();
  writeFileSync(join(here, "conditional-hints.json"), JSON.stringify(result, null, 2) + "\n");
  await browser.close();
}
