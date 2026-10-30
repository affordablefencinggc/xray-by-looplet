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
const resultPath = join(browserDir, "e12-escalation.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixturePath = "proof/growth/2026-10-22-e12-escalation/fixtures/e12-rates.csv";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.e12.escalation/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: fixturePath, sha256: sha(readFileSync(join(repoRoot, fixturePath))) },
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/estimateEscalation.ts",
  "src/studio/pricing/estimateEscalation.test.ts",
  "src/studio/pricing/EscalationSection.tsx",
  "src/studio/pricing/priceBooks.ts",
  "src/studio/pricing/PriceBookPanel.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind) {
  await page.evaluate(() => document.querySelector('[aria-label="Escalation"]')?.scrollIntoView({ block: "start" }));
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
  return { blocked: s.blocked, error: s.error, revision: l.revision, escalations: (l.escalations ?? []).map((e) => ({ percent: e.percent, effectiveDate: e.effectiveDate })), lines: l.worksheet.length };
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
    await section.getByLabel("Price book name", { exact: true }).fill("QA supplier rates");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic E-12 fixture");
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

    const box = section.locator('[aria-label="Escalation"]');
    await box.scrollIntoViewIfNeeded();
    const fill = async (b, name, percent, effective, cutoff = "2026-12-31") => {
      await b.getByLabel("Escalation name", { exact: true }).fill(name);
      await b.getByLabel("Escalation percent", { exact: true }).fill(percent);
      await b.getByLabel("Escalation rates dated on or before", { exact: true }).fill(cutoff);
      await b.getByLabel("Escalation effective date", { exact: true }).fill(effective);
      await b.getByLabel("Escalation source", { exact: true }).fill("Synthetic supplier price notice");
      await b.getByLabel("Escalation reviewed by", { exact: true }).fill("QA reviewer");
    };
    // A negative percentage is refused and nothing is saved.
    await fill(box, "Supplier increase", "-1", "2027-01-01");
    await box.getByRole("button", { name: "Save reviewed escalation" }).click();
    await page.waitForTimeout(500);
    assert.match(clean(await box.innerText()), /percentage with up to six decimal places/);
    assert.equal((await stored(page, jobId)).escalations.length, 0);

    // 1000.00 + 4% = 1040.00
    await fill(box, "Supplier increase Jan", "4", "2027-01-01");
    await box.getByRole("button", { name: "Save reviewed escalation" }).click();
    await page.waitForTimeout(1000);
    let text = clean(await box.innerText());
    assert.match(text, /AUD 1040\.00/);
    assert.match(text, /1000\.00 -> 1040\.00 after 4% \(Supplier increase Jan; Synthetic supplier price notice; effective 2027-01-01; reviewed by QA reviewer\)/);
    await shot(page, vp.name, "01-first-escalation.png", "4 percent reviewed escalation takes 1000.00 to 1040.00 with its source, effective date and reviewer");

    // 1040.00 + 3% = 1071.20 (compounding in effective-date order)
    await fill(box, "Mid-year", "3", "2027-07-01");
    await box.getByRole("button", { name: "Save reviewed escalation" }).click();
    await page.waitForTimeout(1000);
    text = clean(await box.innerText());
    assert.match(text, /AUD 1071\.20/);
    assert.match(text, /reviewed by QA reviewer\) -> 1071\.20 after 3% \(Mid-year/);
    assert.doesNotMatch(text, /DOES NOT RECONCILE/);
    const saved = await stored(page, jobId);
    assert.deepEqual(saved.escalations.map((e) => [e.percent, e.effectiveDate]), [["4", "2027-01-01"], ["3", "2027-07-01"]]);
    assert.equal(saved.lines, 1, "the priced line itself is unchanged");
    await shot(page, vp.name, "02-compounded.png", "two escalations compound to 1071.20 in effective-date order");

    // Remove the second one, then reload.
    await box.getByRole("button", { name: "Remove Mid-year" }).click();
    await page.waitForTimeout(1000);
    assert.match(clean(await box.innerText()), /AUD 1040\.00/);
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(600);
    const box2 = section.locator('[aria-label="Escalation"]');
    assert.match(clean(await box2.innerText()), /AUD 1040\.00/);
    assert.equal((await stored(page, jobId)).escalations.length, 1);
    await shot(page, vp.name, "03-after-removal-and-reload.png", "after removing one factor and reloading only the 4 percent factor remains");

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, saved, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] 1000.00 -> 1040.00 -> 1071.20; refused -1%; removal and reload ok; errors=" + errors.length);
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log("E-12 PASS: refused negative percentage, compounding, removal and reload persistence at both viewports; 6 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /e12-escalation\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
