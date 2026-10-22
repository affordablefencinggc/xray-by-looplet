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
const resultPath = join(browserDir, "e14-cost-control.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-e14-cost-control/fixtures/";
const fixtures = { aud: rel + "e14-aud.csv" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.e14.cost-control/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/costControl.ts",
  "src/studio/pricing/costControl.test.ts",
  "src/studio/pricing/CostControlSection.tsx",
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

    await importBook(page, section, fixtures.aud, { name: "QA AUD rates", currency: "AUD", reference: "Synthetic E-14 AUD" });
    await priceFirstRate(page, section, "QA AUD rates", "10");
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(500);

    // A sealed quote: AUD 1000.00 + 10 percent tax = 1100.00.
    await section.getByText("Prepare a draft quote PDF").click();
    await page.waitForTimeout(250);
    await section.getByLabel("Quote from", { exact: true }).fill("QA Fencing Co");
    await section.getByLabel("Quote customer", { exact: true }).fill("QA synthetic customer");
    await section.getByLabel("Quote reference", { exact: true }).fill("Q-E14-1");
    await section.getByLabel("Quote site address", { exact: true }).fill("Synthetic site, QA");
    await page.waitForTimeout(250);
    await section.getByRole("button", { name: "Review quote for issue" }).click();
    await page.waitForTimeout(700);
    const reviewBox = section.locator('[aria-label="Quote issue review"]');
    await reviewBox.getByLabel("Approved by", { exact: true }).fill("QA approver");
    await reviewBox.getByLabel("Quote exclusions").fill("Site clearing");
    await reviewBox.getByRole("button", { name: "Mark quote as issued" }).click();
    await page.waitForTimeout(1200);
    const quotesBefore = await quotesJson(page, jobId);
    assert.ok(quotesBefore.includes("Q-E14-1"));

    const box = section.locator('[aria-label="Variations and cost to complete"]');
    await box.scrollIntoViewIfNeeded();
    let text = clean(await box.innerText());
    assert.match(text, /Original budget \(sealed\)\s+AUD 1100\.00/);
    assert.match(text, /Cost to complete\s+1100\.00/);

    // Propose, then approve, a variation: only the approval moves the approved total.
    await box.getByLabel("Variation label", { exact: true }).fill("Extra gate");
    await box.getByLabel("Variation amount", { exact: true }).fill("200.00");
    await box.getByLabel("Variation reason", { exact: true }).fill("Client added a second gate");
    await box.getByLabel("Variation source", { exact: true }).fill("Synthetic request R-1");
    await box.getByRole("button", { name: "Propose variation" }).click();
    await page.waitForTimeout(900);
    text = clean(await box.innerText());
    assert.match(text, /Proposed \(not counted\)\s+200\.00/);
    assert.match(text, /Approved total\s+1100\.00/);
    await box.getByLabel("Decided by for Extra gate", { exact: true }).fill("QA approver");
    await box.getByLabel("Decision source for Extra gate", { exact: true }).fill("Synthetic variation order VO-1");
    await box.getByRole("button", { name: "Approve Extra gate" }).click();
    await page.waitForTimeout(900);
    await box.getByLabel("Cost label", { exact: true }).fill("Posts delivered");
    await box.getByLabel("Cost amount", { exact: true }).fill("450.00");
    await box.getByLabel("Cost date", { exact: true }).fill("2027-01-10");
    await box.getByLabel("Cost source", { exact: true }).fill("Synthetic invoice INV-100");
    await box.getByRole("button", { name: "Record cost" }).click();
    await page.waitForTimeout(900);
    text = clean(await box.innerText());
    assert.match(text, /Approved variations\s+200\.00/);
    assert.match(text, /Approved total\s+1300\.00/);
    assert.match(text, /Cost to date\s+450\.00/);
    assert.match(text, /Cost to complete\s+850\.00/);
    await shot(page, vp.name, "01-approved-variation-and-cost.png", "original 1100.00 + approved 200.00 = 1300.00; cost to date 450.00; cost to complete 850.00", '[aria-label="Variations and cost to complete"]');

    // A credit, and a rejected variation that is shown but never counted.
    await box.getByLabel("Variation label", { exact: true }).fill("Omit post caps");
    await box.getByLabel("Variation amount", { exact: true }).fill("-50.00");
    await box.getByLabel("Variation reason", { exact: true }).fill("Credit for caps not supplied");
    await box.getByLabel("Variation source", { exact: true }).fill("Synthetic request R-2");
    await box.getByRole("button", { name: "Propose variation" }).click();
    await page.waitForTimeout(900);
    await box.getByLabel("Decided by for Omit post caps", { exact: true }).fill("QA approver");
    await box.getByLabel("Decision source for Omit post caps", { exact: true }).fill("Synthetic variation order VO-2");
    await box.getByRole("button", { name: "Approve Omit post caps" }).click();
    await page.waitForTimeout(900);
    await box.getByLabel("Variation label", { exact: true }).fill("Rock excavation");
    await box.getByLabel("Variation amount", { exact: true }).fill("900.00");
    await box.getByLabel("Variation reason", { exact: true }).fill("Unexpected rock");
    await box.getByLabel("Variation source", { exact: true }).fill("Synthetic request R-3");
    await box.getByRole("button", { name: "Propose variation" }).click();
    await page.waitForTimeout(900);
    await box.getByLabel("Decided by for Rock excavation", { exact: true }).fill("QA approver");
    await box.getByLabel("Decision source for Rock excavation", { exact: true }).fill("Synthetic decision D-3");
    await box.getByRole("button", { name: "Reject Rock excavation" }).click();
    await page.waitForTimeout(900);
    text = clean(await box.innerText());
    assert.match(text, /Approved variations\s+150\.00/);
    assert.match(text, /Approved total\s+1250\.00/);
    assert.match(text, /Cost to complete\s+800\.00/);
    assert.match(text, /Rejected \(not counted\)\s+900\.00/);
    assert.equal(await box.locator('[data-variation-status="approved"]').count(), 2);
    assert.equal(await box.locator('[data-variation-status="rejected"]').count(), 1);
    assert.equal(await quotesJson(page, jobId), quotesBefore, "the issued quote is byte-identical after the variations and costs");

    // Reload: the history and the numbers persist and the quote is still byte-identical.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(800);
    const box2 = section.locator('[aria-label="Variations and cost to complete"]');
    await box2.waitFor();
    text = clean(await box2.innerText());
    assert.match(text, /Approved total\s+1250\.00/);
    assert.match(text, /Cost to complete\s+800\.00/);
    assert.equal(await quotesJson(page, jobId), quotesBefore);
    await shot(page, vp.name, "02-after-reload.png", "approved credit, rejected variation and costs persist after a reload; the quote is unchanged", '[aria-label="Variations and cost to complete"]');

    // Overspend: cost to date above the approved total gives a negative cost to complete and a warning.
    await box2.getByLabel("Cost label", { exact: true }).fill("Labour and plant");
    await box2.getByLabel("Cost amount", { exact: true }).fill("1000.00");
    await box2.getByLabel("Cost date", { exact: true }).fill("2027-02-01");
    await box2.getByLabel("Cost source", { exact: true }).fill("Synthetic timesheet TS-9");
    await box2.getByRole("button", { name: "Record cost" }).click();
    await page.waitForTimeout(900);
    text = clean(await box2.innerText());
    assert.match(text, /Cost to date\s+1450\.00/);
    assert.match(text, /Cost to complete\s+-200\.00/);
    assert.match(text, /Cost to date is above the approved total/);
    await shot(page, vp.name, "03-overrun-flagged.png", "cost to date 1450.00 above the approved 1250.00 gives cost to complete -200.00 with a warning", '[aria-label="Variations and cost to complete"]');

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] 1100.00 + 150.00 approved = 1250.00; cost 450.00 -> to complete 800.00; overrun -200.00; quote byte-identical; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("E-14 PASS: variations and cost to complete against a sealed quote, byte-identical quote, reload and overrun at both viewports; 6 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /e14-cost-control\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
