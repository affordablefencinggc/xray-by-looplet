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
const resultPath = join(browserDir, "e15-preliminaries.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-e15-preliminaries/fixtures/";
const fixtures = { aud: rel + "e15-aud.csv" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.e15.preliminaries/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/preliminaries.ts",
  "src/studio/pricing/preliminaries.test.ts",
  "src/studio/pricing/PreliminariesSection.tsx",
  "src/studio/pricing/estimateComposition.ts",
  "src/studio/pricing/priceBooks.ts",
  "src/studio/pricing/PriceBookPanel.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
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


const quotesJson = (page, id) => page.evaluate(async (jobId) => {
  const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
  return JSON.stringify(readBrowserPriceBooks(jobId).value.issuedQuotes ?? []);
}, id);
const reviewQuote = async (page, section) => {
  await section.getByText("Prepare a draft quote PDF").click();
  await page.waitForTimeout(250);
  await section.getByLabel("Quote from", { exact: true }).fill("QA Fencing Co");
  await section.getByLabel("Quote customer", { exact: true }).fill("QA synthetic customer");
  await section.getByLabel("Quote reference", { exact: true }).fill("Q-E15-1");
  await section.getByLabel("Quote site address", { exact: true }).fill("Synthetic site, QA");
  await page.waitForTimeout(250);
  await section.getByRole("button", { name: "Review quote for issue" }).click();
  await page.waitForTimeout(900);
};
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
    let section = await openEstimate(page);
    await importBook(page, section, fixtures.aud, { name: "QA AUD rates", currency: "AUD", reference: "Synthetic E-15 AUD" });
    await priceFirstRate(page, section, "QA AUD rates", "10");
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(500);

    const box = section.locator('[aria-label="Preliminaries and site allowances"]');
    await box.scrollIntoViewIfNeeded();
    assert.match(clean(await box.innerText()), /No preliminaries entered/);
    const fill = async (label, value) => box.getByLabel(label, { exact: true }).fill(value);
    const addFixed = async (name) => {
      await box.getByLabel("Preliminary kind", { exact: true }).selectOption("fixed");
      await fill("Preliminary label", name); await fill("Preliminary currency", "AUD"); await fill("Preliminary tax percent", "10");
      await fill("Preliminary amount", "500.00"); await fill("Preliminary source", "Synthetic allowance sheet");
      await box.getByLabel("Not already in measured rates", { exact: true }).check();
      await box.getByRole("button", { name: "Add preliminary" }).click(); await page.waitForTimeout(900);
    };
    await addFixed("Site establishment");
    await box.getByLabel("Preliminary kind", { exact: true }).selectOption("time-related");
    await fill("Preliminary label", "Site supervision"); await fill("Preliminary currency", "AUD"); await fill("Preliminary tax percent", "10");
    await fill("Preliminary weekly rate", "1200.00"); await fill("Preliminary weeks", "2.5"); await fill("Preliminary source", "Synthetic programme");
    await box.getByLabel("Not already in measured rates", { exact: true }).check();
    await box.getByRole("button", { name: "Add preliminary" }).click(); await page.waitForTimeout(900);
    let text = clean(await box.innerText());
    assert.match(text, /Site establishment: AUD 500\.00/);
    assert.match(text, /Site supervision: AUD 3000\.00/);
    assert.match(text, /1200\.00 per week x 2\.5 weeks/);
    await shot(page, vp.name, "01-preliminaries-added.png", "fixed 500.00 and supervision 1200.00 x 2.5 weeks = 3000.00, each with source and tax", '[aria-label="Preliminaries and site allowances"]');

    // Double counting: the same item again, and a name that matches a measured line.
    await addFixed("site establishment");
    assert.match(clean(await box.innerText()), /already entered/);
    await addFixed("Synthetic AUD item");
    assert.match(clean(await box.innerText()), /already in the estimate/);
    assert.equal(await box.locator("[data-preliminary]").count(), 2, "refused items were not added");
    await box.getByRole("alert").scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('[aria-label="Preliminaries and site allowances"] [role="alert"]')?.scrollIntoView({ block: "center" }));
    await shot(page, vp.name, "02-double-count-refused.png", "an item named like a measured line is refused with its reason shown; still two preliminaries", null);

    // The composed estimate: 1000.00 measured + 3500.00 preliminaries = 4500.00, GST 450.00 once, total 4950.00.
    await reviewQuote(page, section);
    const table = section.locator('[aria-label="Estimate breakdown AUD"]');
    await table.scrollIntoViewIfNeeded();
    text = clean(await table.innerText());
    assert.match(text, /Subtotal AUD\s+1000\.00/);
    assert.match(text, /Preliminaries and site allowances\s+3500\.00/);
    assert.match(text, /Tax 10% \(once, on the final net\)\s+\+450\.00/);
    assert.match(text, /Total AUD\s+4950\.00/);
    assert.doesNotMatch(text, /DOES NOT RECONCILE/);
    await shot(page, vp.name, "03-breakdown-in-estimate.png", "measured 1000.00 + preliminaries 3500.00, tax 450.00 once, total 4950.00 and it reconciles", '[aria-label="Estimate breakdown AUD"]');

    // Reload, then remove the supervision: total falls to 1500.00 + 150.00 = 1650.00.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(800);
    const box2 = section.locator('[aria-label="Preliminaries and site allowances"]');
    await box2.waitFor();
    assert.equal(await box2.locator("[data-preliminary]").count(), 2, "preliminaries persist after a reload");
    await box2.getByRole("button", { name: "Remove Site supervision" }).click();
    await page.waitForTimeout(900);
    await reviewQuote(page, section);
    text = clean(await section.locator('[aria-label="Estimate breakdown AUD"]').innerText());
    assert.match(text, /Preliminaries and site allowances\s+500\.00/);
    assert.match(text, /Total AUD\s+1650\.00/);

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] 1000.00 + 3500.00 preliminaries -> 4950.00; refusals ok; reload ok; after removal 1650.00; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("E-15 PASS: preliminaries typed, refused when double counted, composed once into the estimate, persisted, at both viewports; 6 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /e15-preliminaries\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
