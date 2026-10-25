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
const resultPath = join(browserDir, "b02-save-feedback.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixturePath = "proof/growth/2026-10-22-b02-price-book-save-feedback/fixtures/b02-rates.csv";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.b02.price-book-save-feedback/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: fixturePath, sha256: sha(readFileSync(join(repoRoot, fixturePath))) }, runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/priceBookSaveState.ts",
  "src/studio/pricing/priceBookSaveFeedback.test.ts",
  "src/studio/pricing/priceBooks.ts",
  "src/studio/pricing/PriceBookPanel.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind) {
  await page.evaluate(() => document.querySelector('section[aria-label="Project price books"] [data-save-state]')?.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}
const stored = (page, id) => page.evaluate(async (jobId) => {
  const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
  const s = readBrowserPriceBooks(jobId), l = s.value;
  return { blocked: s.blocked, revision: l.revision, books: l.books.length, lines: l.worksheet.length };
}, id);
// The project header now has its own data-save-state line, so the price book status is addressed inside the price book section.
const status = async (page) => clean(await page.locator('section[aria-label="Project price books"] [data-save-state]').first().innerText());
const breakStorage = (page, mode) => page.evaluate((m) => {
  window.__origSetItem = window.__origSetItem ?? Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (String(k).startsWith("xray:price-books:")) { if (m === "quota") throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); return undefined; }
    return window.__origSetItem.call(this, k, v);
  };
}, mode);
const healStorage = (page) => page.evaluate(() => { if (window.__origSetItem) Storage.prototype.setItem = window.__origSetItem; });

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

    // A normal save reports Saved only after the readback.
    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixturePath));
    await page.waitForTimeout(600);
    await section.getByLabel("Price book name", { exact: true }).fill("QA supplier rates");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic B-02 fixture");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click();
    await page.waitForTimeout(900);
    assert.match(await status(page), /Saved to this device \| library revision 1/);
    assert.equal((await stored(page, jobId)).revision, 1);

    // Storage refuses the next write (quota): the panel must not say Saved, and nothing is stored.
    await section.getByRole("button", { name: /^Library/ }).click();
    const card = section.locator("article", { hasText: "QA supplier rates" });
    await card.getByText(/^Browse \d+ rates/).click();
    await page.waitForTimeout(250);
    await card.getByRole("button", { name: "Use rate" }).first().click();
    await page.waitForTimeout(400);
    await section.getByLabel("Quantity (ea)", { exact: true }).fill("4");
    await page.waitForTimeout(300);
    await breakStorage(page, "quota");
    await section.getByRole("button", { name: "Add reviewed priced line" }).click();
    await page.waitForTimeout(900);
    let text = await status(page);
    assert.match(text, /Not confirmed saved/);
    assert.doesNotMatch(text, /Saved to this device/);
    assert.match(text, /storage is full, so nothing was saved/i);
    const panelText = clean(await section.innerText());
    assert.equal((panelText.match(/storage is full, so nothing was saved/g) || []).length, 1, "the failure is shown once, in the save status line, in plain words");
    assert.doesNotMatch(panelText, /No tax, freight, waste, markup or currency conversion is added/, "the stale sentence is gone");
    assert.match(panelText, /Currency conversion, escalation, discount, contingency, margin and tax are added in the sections below/);
    assert.deepEqual(await stored(page, jobId), { blocked: false, revision: 1, books: 1, lines: 0 }, "nothing was stored");
    await shot(page, vp.name, "01-not-confirmed-quota.png", "a quota failure shows Not confirmed saved with Retry; the stored library is unchanged");

    // Storage silently drops the write: still not confirmed.
    await breakStorage(page, "drop");
    await section.getByRole("button", { name: "Retry save" }).click();
    await page.waitForTimeout(900);
    text = await status(page);
    assert.match(text, /Not confirmed saved/);
    assert.match(text, /not confirmed saved/i);
    assert.deepEqual(await stored(page, jobId), { blocked: false, revision: 1, books: 1, lines: 0 }, "a dropped write is detected by the readback");

    // Storage recovers: Retry saves the same change and only then says Saved.
    await healStorage(page);
    await section.getByRole("button", { name: "Retry save" }).click();
    await page.waitForTimeout(1000);
    text = await status(page);
    assert.match(text, /Saved to this device \| library revision 2/);
    assert.deepEqual(await stored(page, jobId), { blocked: false, revision: 2, books: 1, lines: 1 });
    assert.equal(await section.locator('[aria-label="Review priced line"], .price-review:has-text("Review priced line")').count(), 0, "the review form closes once the retry is saved");
    await shot(page, vp.name, "02-saved-after-retry.png", "after storage recovers Retry saves the line and the panel says Saved");

    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(600);
    assert.match(clean(await section.innerText()), /Priced worksheet \(1\)/);
    assert.equal(await page.locator('section[aria-label="Project price books"] [data-save-state]').count(), 0, "the status resets on reload");

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] quota and dropped writes not confirmed; retry saved revision 2; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research|QuotaExceeded|quota/i.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("B-02 PASS: Saved only after a confirmed write; quota and silent-drop failures visible; Retry recovers; both viewports; 4 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /b02-save-feedback\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
