import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "e04-reviewed-conversion.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-e04-reviewed-conversion/fixtures/";
const fixtures = { aud: rel + "e04-aud.csv", usd: rel + "e04-usd.csv" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.e04.reviewed-conversion/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/currencyConversion.ts",
  "src/studio/pricing/currencyConversion.test.ts",
  "src/studio/pricing/ConversionSection.tsx",
  "src/studio/pricing/priceBooks.ts",
  "src/studio/pricing/PriceBookPanel.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind) {
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

async function importBook(page, section, file, { name, currency, reference }) {
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, file));
  await page.waitForTimeout(600);
  await section.getByLabel("Price book name", { exact: true }).fill(name);
  await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
  await section.getByLabel("Currency code", { exact: true }).fill(currency);
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
  await section.getByLabel("Source reference", { exact: true }).fill(reference);
  await section.getByRole("button", { name: "Review import" }).click();
  await page.waitForTimeout(500);
  await section.getByRole("button", { name: "Save reviewed price book" }).click();
  await page.waitForTimeout(900);
}

async function priceFirstRate(page, section, bookName, quantity) {
  await section.getByRole("button", { name: /^Library/ }).click();
  await page.waitForTimeout(300);
  const card = section.locator("article", { hasText: bookName });
  await card.getByText(/^Browse 1 rates/).click();
  await page.waitForTimeout(250);
  await card.getByRole("button", { name: "Use rate" }).first().click();
  await page.waitForTimeout(400);
  await section.getByLabel("Quantity (ea)", { exact: true }).fill(quantity);
  await page.waitForTimeout(300);
  await section.getByRole("button", { name: "Add reviewed priced line" }).click();
  await page.waitForTimeout(800);
}

async function stored(page, jobId) {
  return page.evaluate(async (id) => {
    const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
    const s = readBrowserPriceBooks(id), l = s.value;
    return {
      blocked: s.blocked, error: s.error, revision: l.revision, lines: l.worksheet.length,
      conversions: (l.conversions ?? []).map((c) => ({ from: c.from, to: c.to, rate: c.rate, source: c.source, effectiveDate: c.effectiveDate, reviewedBy: c.reviewedBy })),
    };
  }, jobId);
}

async function openEstimate(page) {
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
  return page.locator('section[aria-label="Project price books"]');
}

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    let section = await openEstimate(page);

    await importBook(page, section, fixtures.aud, { name: "QA AUD rates", currency: "AUD", reference: "Synthetic E-04 AUD" });
    await importBook(page, section, fixtures.usd, { name: "QA USD rates", currency: "USD", reference: "Synthetic E-04 USD" });
    await priceFirstRate(page, section, "QA AUD rates", "2");
    await priceFirstRate(page, section, "QA USD rates", "3");
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(500);

    const box = section.locator('[aria-label="Currency conversion"]');
    await box.scrollIntoViewIfNeeded();
    await box.locator("label:has-text('Show totals in') select").selectOption("AUD");
    let text = clean(await box.innerText());
    assert.match(text, /AUD 37\.00/);
    assert.match(text, /USD 21\.00/);
    assert.match(text, /No reviewed conversion from USD to AUD; shown separately\./);
    await page.evaluate(() => document.querySelector('[aria-label="Currency conversion"]')?.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(250);
    await shot(page, vp.name, "01-separated-no-conversion.png", "AUD and USD totals separate with no reviewed conversion");

    await box.locator("label:has-text('From currency') select").selectOption("USD");
    await box.getByLabel(/^Rate \(1/).fill("1.5");
    await box.getByLabel("Rate source", { exact: true }).fill("Synthetic treasury sheet 2026-10-22");
    await box.getByLabel("Rate effective date", { exact: true }).fill("2026-10-22");
    await box.getByLabel("Reviewed by", { exact: true }).fill("QA reviewer");
    await box.getByRole("button", { name: "Save reviewed conversion" }).click();
    await page.waitForTimeout(1000);
    text = clean(await box.innerText());
    assert.match(text, /AUD 68\.50/);
    assert.match(text, /USD 21\.00 x 1\.5 = AUD 31\.50/);
    assert.doesNotMatch(text, /No reviewed conversion/);
    const saved = await stored(page, jobId);
    assert.equal(saved.conversions.length, 1);
    assert.equal(saved.conversions[0].rate, "1.5");
    assert.equal(saved.error, null);

    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(600);
    const box2 = section.locator('[aria-label="Currency conversion"]');
    await box2.locator("label:has-text('Show totals in') select").selectOption("AUD");
    assert.match(clean(await box2.innerText()), /AUD 68\.50/);
    assert.equal((await stored(page, jobId)).conversions.length, 1);
    await page.evaluate(() => document.querySelector('[aria-label="Currency conversion"]')?.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(250);
    await shot(page, vp.name, "02-converted-after-reload.png", "reviewed USD to AUD conversion applied and kept after reload");

    await box2.getByRole("button", { name: "Remove USD to AUD" }).click();
    await page.waitForTimeout(1000);
    text = clean(await box2.innerText());
    assert.match(text, /No reviewed conversion from USD to AUD; shown separately\./);
    const removed = await stored(page, jobId);
    assert.equal(removed.conversions.length, 0);
    assert.equal(removed.lines, 2, "priced lines are untouched by conversions");
    await page.evaluate(() => document.querySelector('[aria-label="Currency conversion"]')?.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(250);
    await shot(page, vp.name, "03-after-removal.png", "after removing the conversion the currencies are separate again");

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, saved, removed, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] converted AUD 68.50 then separated again; errors=" + errors.length);
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log("E-04 PASS: separate currencies, reviewed conversion, reload persistence and removal at both viewports; 6 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : String(error));
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
