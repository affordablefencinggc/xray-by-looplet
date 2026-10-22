import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const resultPath = join(browserDir, "e07-supplier-comparison.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = { schema: "xray.e07.supplier-comparison/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version, runs: [], screenshots: [], browserErrors: [], result: "RUNNING" };
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/supplierComparison.ts",
  "src/studio/pricing/supplierComparison.test.ts",
  "src/studio/pricing/SupplierComparisonSection.tsx",
  "src/studio/pricing/priceBooks.ts",
  "src/studio/pricing/PriceBookPanel.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();
const NL = String.fromCharCode(10);

async function shot(page, run, file, kind, selector) {
  await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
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
  return { blocked: s.blocked, comparisons: (l.comparisons ?? []).map((c) => ({ name: c.name, quotes: c.quotes.map((q) => q.supplier) })) };
}, id);
async function openWorksheet(page) {
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
  const section = page.locator('section[aria-label="Project price books"]');
  await section.getByRole("button", { name: /Priced worksheet/ }).click();
  await page.waitForTimeout(500);
  return section;
}
async function addQuote(box, f) {
  await box.getByLabel("Quote supplier", { exact: true }).fill(f.supplier);
  await box.getByLabel("Quote currency", { exact: true }).fill(f.currency ?? "AUD");
  await box.getByLabel("Quote rate", { exact: true }).fill(f.rate);
  await box.getByLabel("Quoted quantity", { exact: false }).fill(f.qty ?? "");
  await box.getByLabel("Quote charges", { exact: true }).fill(f.charges ?? "");
  await box.getByLabel("Quote exclusions list", { exact: true }).fill(f.exclusions ?? "");
  await box.getByLabel("Quote valid until", { exact: true }).fill("2027-12-31");
  await box.getByLabel("Quote source reference", { exact: true }).fill(f.ref);
  await box.getByRole("button", { name: "Add supplier quote" }).click();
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
    let section = await openWorksheet(page);

    const outer = section.locator('[aria-label="Supplier quote comparison"]');
    await outer.scrollIntoViewIfNeeded();
    await outer.getByLabel("Comparison name", { exact: true }).fill("Posts for the front fence");
    await outer.getByLabel("Specification description", { exact: true }).fill("Treated pine post 100x100x2400mm");
    await outer.getByLabel("Specification quantity", { exact: true }).fill("20");
    await outer.getByRole("button", { name: "Create comparison" }).click();
    await page.waitForTimeout(900);
    const box = outer.locator('[aria-label="Comparison Posts for the front fence"]');
    await box.waitFor();

    await addQuote(box, { supplier: "Supplier A", rate: "18.50", charges: "Freight = 60.00", ref: "Synthetic quote A-1" });
    await page.waitForTimeout(900);
    await addQuote(box, { supplier: "Supplier B", rate: "16.00", exclusions: "Unloading = 40.00" + NL + "Delivery to site = 85.00", ref: "Synthetic quote B-1" });
    await page.waitForTimeout(900);
    const rowA = box.locator('article[data-supplier="Supplier A"]'), rowB = box.locator('article[data-supplier="Supplier B"]');
    assert.match(clean(await rowA.innerText()), /Payable\s+473\.00\s+Adjusted payable\s+473\.00/);
    const b = clean(await rowB.innerText());
    assert.match(b, /Payable\s+352\.00\s+Adjusted payable\s+489\.50/);
    assert.match(b, /Exclusions: Unloading \(allowance 40\.00\); Delivery to site \(allowance 85\.00\)/);
    assert.match(clean(await rowB.innerText()), /\(lowest payable\)/);
    assert.match(clean(await rowA.innerText()), /\(lowest adjusted\)/);
    assert.match(clean(await box.innerText()), /Exclusions differ: these quotes are NOT like for like\./);
    await shot(page, vp.name, "01-landed-cost-and-exclusions.png", "B is cheapest as quoted (352.00) but A is cheapest once B's exclusions are allowed for (473.00 vs 489.50)", 'article[data-supplier="Supplier A"]');

    await addQuote(box, { supplier: "Supplier C", rate: "15.00", qty: "18", ref: "Synthetic quote C-1" });
    await page.waitForTimeout(900);
    await addQuote(box, { supplier: "Supplier D", currency: "USD", rate: "10.00", ref: "Synthetic quote D-1" });
    await page.waitForTimeout(900);
    const c = clean(await box.locator('[data-not-comparable="Supplier C"]').innerText());
    assert.match(c, /Quoted quantity 18 differs from the specification 20; it is not scaled\./);
    const d = clean(await box.locator('[data-not-comparable="Supplier D"]').innerText());
    assert.match(d, /No reviewed conversion from USD to AUD; it is not compared\./);
    assert.equal(await box.locator('article[data-supplier="Supplier C"]').count(), 0, "a different quantity is not ranked");
    assert.equal(await box.locator('article[data-supplier="Supplier D"]').count(), 0, "an unconverted currency is not ranked");
    await page.evaluate(() => document.querySelector("[data-not-comparable]")?.scrollIntoView({ block: "center" }));
    await shot(page, vp.name, "02-not-comparable.png", "a different quantity and an unconverted currency are listed as not comparable, never scaled or guessed", "[data-not-comparable]");

    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openWorksheet(page);
    const box2 = section.locator('[aria-label="Comparison Posts for the front fence"]');
    await box2.waitFor();
    assert.match(clean(await box2.locator('article[data-supplier="Supplier B"]').innerText()), /489\.50/);
    assert.deepEqual((await stored(page, jobId)).comparisons, [{ name: "Posts for the front fence", quotes: ["Supplier A", "Supplier B", "Supplier C", "Supplier D"] }]);
    await box2.getByRole("button", { name: "Remove Supplier B" }).click();
    await page.waitForTimeout(900);
    assert.equal(await box2.locator('article[data-supplier="Supplier B"]').count(), 0);
    assert.deepEqual((await stored(page, jobId)).comparisons[0].quotes, ["Supplier A", "Supplier C", "Supplier D"]);
    await shot(page, vp.name, "03-after-reload-and-removal.png", "comparison survives reload; removing Supplier B leaves A alone", '[aria-label="Supplier quote comparison"]');

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] B 352.00 as quoted, 489.50 adjusted; A 473.00; C and D not comparable; reload and removal ok; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + NL);
  console.log("E-07 PASS: landed cost, exclusions, not-comparable quotes, reload and removal at both viewports; 6 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(NL).filter((l) => /e07-supplier-comparison\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + NL);
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
