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
const resultPath = join(browserDir, "e10-adjustments.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixturePath = "proof/growth/2026-10-22-e10-adjustments/fixtures/e10-rates.csv";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.e10.adjustments/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: fixturePath, sha256: sha(readFileSync(join(repoRoot, fixturePath))) },
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/estimateAdjustments.ts",
  "src/studio/pricing/estimateAdjustments.test.ts",
  "src/studio/pricing/AdjustmentsSection.tsx",
  "src/studio/pricing/priceBooks.ts",
  "src/studio/pricing/PriceBookPanel.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind) {
  await page.evaluate(() => document.querySelector('[aria-label="Discount, contingency and margin"]')?.scrollIntoView({ block: "start" }));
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
  return { blocked: s.blocked, error: s.error, revision: l.revision, adjustments: l.adjustments ?? null, lines: l.worksheet.length };
}, id);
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

    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixturePath));
    await page.waitForTimeout(600);
    await section.getByLabel(/^Price book name(?: \*)?$/).fill("QA supplier rates");
    await section.getByLabel(/^Supplier(?: \*)?$/).fill("QA synthetic supplier");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel(/^Effective date(?: \*)?$/).fill("2026-10-22");
    await section.getByLabel(/^Source reference(?: \*)?$/).fill("Synthetic E-10 fixture");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click();
    await page.waitForTimeout(900);
    await section.getByRole("button", { name: /^Library/ }).click();
    const card = section.locator("article", { hasText: "QA supplier rates" });
    await card.getByText(/^Browse \d+ rates/).click();
    await page.waitForTimeout(250);
    await card.getByRole("button", { name: "Use rate" }).first().click();
    await page.waitForTimeout(400);
    await section.getByLabel("Quantity (ea)", { exact: true }).fill("10");
    await page.waitForTimeout(300);
    await section.getByRole("button", { name: "Add reviewed priced line" }).click();
    await page.waitForTimeout(900);

    const box = section.locator('[aria-label="Discount, contingency and margin"]');
    await box.scrollIntoViewIfNeeded();
    assert.match(clean(await box.innerText()), /No adjustments saved/);
    assert.equal(await box.getByRole("button", { name: "Save adjustments" }).isDisabled(), true, "nothing can be saved until all three percentages are typed");

    // An out-of-range percentage is refused and nothing is saved.
    await box.getByLabel("Discount percent", { exact: true }).fill("101");
    await box.getByLabel("Contingency percent", { exact: true }).fill("5");
    await box.getByLabel("Margin percent", { exact: true }).fill("12");
    const saveAdjBtn = box.getByRole("button", { name: "Save adjustments" });
    if (await saveAdjBtn.isEnabled()) await saveAdjBtn.click();
    await page.waitForTimeout(500);
    assert.match(clean(await box.innerText()), /above the allowed maximum|must be at most 100/);
    assert.equal((await stored(page, jobId)).adjustments, null);
    await shot(page, vp.name, "01-refused-percentage.png", "a discount above 100 percent is refused and nothing is saved");

    // The worked example: 1000.00 - 7.5% + 5% + 12% = 1087.80.
    await box.getByLabel("Discount percent", { exact: true }).fill("7.5");
    await box.getByLabel("Adjustment basis", { exact: true }).fill("Synthetic: agreed trade discount, site risk, target margin");
    await box.getByRole("button", { name: "Save adjustments" }).click();
    await page.waitForTimeout(1000);
    let text = clean(await box.innerText());
    assert.match(text, /AUD 1087\.80/);
    assert.match(text, /1000\.00 - discount 7\.5% \(75\.00\) \+ contingency 5% of 925\.00 \(46\.25\) \+ margin 12% of 971\.25 \(116\.55\) = 1087\.80/);
    assert.doesNotMatch(text, /DOES NOT RECONCILE/);
    const saved = await stored(page, jobId);
    assert.deepEqual(saved.adjustments, { discountPercent: "7.5", contingencyPercent: "5", marginPercent: "12", note: "Synthetic: agreed trade discount, site risk, target margin" });
    assert.equal(saved.error, null);
    await shot(page, vp.name, "02-adjusted-total.png", "adjusted total 1087.80 with its full formula in the fixed order");

    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(600);
    const box2 = section.locator('[aria-label="Discount, contingency and margin"]');
    assert.match(clean(await box2.innerText()), /AUD 1087\.80/);
    assert.equal(await box2.getByLabel("Margin percent", { exact: true }).inputValue(), "12");
    assert.deepEqual((await stored(page, jobId)).adjustments.discountPercent, "7.5");
    await shot(page, vp.name, "03-after-reload.png", "saved adjustments and total still present after reload");

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, saved, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] 1000.00 -> 1087.80 via 7.5% / 5% / 12%; refused 101%; errors=" + errors.length);
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log("E-10 PASS: refused out-of-range percentage, worked adjusted total, reload persistence at both viewports; 6 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /e10-adjustments\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
