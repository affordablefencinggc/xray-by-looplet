import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { HELPERS, SEED } from "./seed-source.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const resultPath = join(browserDir, "e08-e09-build-up.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const projectId = "job-e08-e09-build-up";
const supplierId = "10000000-0000-4000-8000-000000000010";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = { schema: "xray.e08-e09.build-up/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version, runs: [], screenshots: [], browserErrors: [], result: "RUNNING" };
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/industries/quantity-surveying/qsRateBook.ts",
  "src/studio/industries/quantity-surveying/qsDeltaComparison.ts",
  "src/studio/industries/quantity-surveying/qsPackageExport.ts",
  "src/studio/industries/quantity-surveying/QSWorksheet.tsx",
  "src/studio/industries/quantity-surveying/qsBuildUp.test.ts",
  "src/studio/industries/quantity-surveying/qsBuildUpExport.test.ts",
  "src/studio/industries/quantity-surveying/qsFrozenSnapshot.test.ts"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

// Independently worked example for a 5 m wall (not produced by the calculator under test):
//  material 5 m x 1.05 units/m x 1.10 wastage = 5.775 units x 10.00 = 57.75        -> 5775
//  labour   5 m x 0.5 h/m = 2.5 h x 40.00 = 100.00                                -> 10000
//  plant    5 m x 0.25 h/m = 1.25 h x 100.00 = 125.00                              -> 12500
//  markup 20% of each net: 11.55 + 20.00 + 25.00 = 56.55                          -> 5655
//  net 339.30. GST 10% per component, half up: 57.75->5.78, 11.55->1.16, 12.00, 15.00 = 33.94 -> 3394
//  total 373.24                                                                    -> 37324
const EXPECTED = { material: 5775, labour: 10000, plant: 12500, markup: 5655, net: 33930, tax: 3394, total: 37324 };

const expr = (fn, ...args) => "(" + fn.toString() + ")((" + HELPERS + ")()" + args.map((a) => "," + JSON.stringify(a)).join("") + ")";
const ui = (page, fn, ...args) => page.evaluate(expr(fn, ...args));
const set = async (page, name, value) => { await ui(page, (u, label, v) => u.set(label, v), name, value); };
const click = async (page, name) => { await ui(page, (u, label) => u.click(label), name); };
const waitSaved = (page) => page.waitForFunction(() => document.querySelector('[data-draft-industry="quantity-surveying"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 60_000 });
const pin = async (page, component, line) => {
  await set(page, component + " supplier book", supplierId);
  await set(page, component + " supplier revision", "1");
  await set(page, component + " supplier source line", String(line));
};

async function shot(page, run, file, kind, selector, block = "start") {
  if (selector) await page.evaluate(([s, b]) => document.querySelector(s)?.scrollIntoView({ block: b }), [selector, block]);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

async function openWorksheet(page) {
  await page.waitForFunction(() => !!document.querySelector(".industry-workbench"), null, { timeout: 60_000 });
  await ui(page, (u) => {
    const workbench = document.querySelector(".industry-workbench");
    workbench.open = true;
    const picker = document.querySelector(".industry-picker select");
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(picker, "quantity-surveying");
    picker.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(() => !!document.querySelector('[data-testid="qs-cost-worksheet"]') && document.querySelector('[aria-label="Quantity cost pricing"]')?.getAttribute("aria-disabled") === "false", null, { timeout: 60_000 });
  await waitSaved(page);
}

const minor = (page, selector) => page.evaluate((s) => Number(document.querySelector(s + " [data-total-minor]")?.getAttribute("data-total-minor")), selector);

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForFunction(() => document.querySelector("[data-hydration-status]")?.getAttribute("data-hydration-status") === "ready", null, { timeout: 120_000 });
    await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"e08-e09-proof\")");
    await openWorksheet(page);
    await page.waitForFunction(() => !!document.querySelector('[data-testid="qs-entity-select-1"] option[value="run-sc10-a"]:not([disabled])'), null, { timeout: 60_000 });
    await set(page, "Measured entity 1", "run-sc10-a");
    await click(page, "Calculate classification");
    try {
      await page.waitForFunction(() => document.querySelector('[data-testid="qs-binding-row-QS-WALL-A"]')?.getAttribute("data-binding-status") === "verified", null, { timeout: 60_000 });
    } catch (error) {
      const info = await page.evaluate(() => ({ row: document.querySelector('[data-testid="qs-binding-row-QS-WALL-A"]')?.outerHTML.slice(0, 600) ?? null, alerts: [...document.querySelectorAll('[role="alert"]')].map((e) => e.textContent.slice(0, 200)) }));
      throw Error("binding not verified: " + JSON.stringify(info));
    }
    await set(page, "Cost preparer", "QA estimator");

    // The rate form: material with yield, hourly labour with hours, hourly plant.
    await set(page, "Cost item to price", "item-wall-a");
    await pin(page, "Material", 2);
    await set(page, "Labour treatment", "pinned");
    await pin(page, "Labour", 3);
    await set(page, "Labour basis or exclusion reason", "Two crew-hours per four measured metres at the supplier hourly rate.");
    await set(page, "Supplier units used per measured unit", "1.05");
    await set(page, "Labour hours per measured unit", "0.5");
    await set(page, "Plant treatment", "pinned");
    await pin(page, "Plant", 4);
    await set(page, "Plant hours per measured unit", "0.25");
    await set(page, "Plant basis", "One excavator hour per four measured metres.");
    await set(page, "Material wastage %", "10");
    await set(page, "Net cost markup %", "20");
    const formText = await page.locator('[data-testid="qs-cost-worksheet"]').innerText();
    assert.match(formText, /Supplier units used per measured unit/);
    assert.match(formText, /consumption, not coverage/);
    await shot(page, vp.name, "01-rate-form.png", "rate form with yield, labour hours and plant filled in", '[aria-label="Supplier units used per measured unit"]', "center");
    await click(page, "Save rate revision for QS-WALL-A");
    await page.waitForFunction(() => !document.querySelector(".qs-cost-warning[role='alert']"), null, { timeout: 30_000 });
    await waitSaved(page);

    await page.waitForFunction(() => !!document.querySelector('[data-testid="qs-cost-base-total"]'), null, { timeout: 30_000 });
    const totalMinor = await minor(page, '[data-testid="qs-cost-base-total"]');
    assert.equal(totalMinor, EXPECTED.total, "base total in cents");
    assert.equal(await minor(page, '[data-testid="qs-priced-item-QS-WALL-A"]'), EXPECTED.total);
    assert.equal(await page.locator('[data-testid="qs-cost-blockers"]').count(), 0);
    const worksheetText = (await page.locator('[data-testid="qs-cost-worksheet"]').innerText()).replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
    assert.match(worksheetText, /Plant\s*\n?\s*AUD 125\.00/);
    assert.match(worksheetText, /Plant: Controlled SC10 Supplier/);
    assert.match(worksheetText, /Material incl\. wastage: 5\.775 m/);
    await shot(page, vp.name, "02-priced-with-plant.png", "priced wall showing plant, material quantity with yield and wastage, and the 373.24 total", '[data-testid="qs-cost-base-total"]');

    await click(page, "Save immutable cost revision 1");
    await page.waitForFunction(() => document.querySelector('[data-testid="qs-cost-history"]')?.textContent.startsWith("1 recorded cost revision"), null, { timeout: 30_000 });
    await waitSaved(page);
    const saved = await page.evaluate(async (id) => {
      const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts");
      const env = JSON.parse(localStorage.getItem(industryDraftKey(id)));
      const snap = env.drafts["quantity-surveying"].form.pricing.snapshots[0];
      return { total: snap.baseTotal, rate: { yieldFactor: snap.items[0].rate.yieldFactor, labourHoursPerUnit: snap.items[0].rate.labourHoursPerUnit, plantHours: snap.items[0].rate.plant?.hoursPerUnit },
        hasPlantSource: !!snap.items[0].plantSource };
    }, projectId);
    assert.deepEqual(saved.total, { materialMinor: EXPECTED.material, labourMinor: EXPECTED.labour, plantMinor: EXPECTED.plant, markupMinor: EXPECTED.markup, netMinor: EXPECTED.net, taxMinor: EXPECTED.tax, totalMinor: EXPECTED.total });
    assert.deepEqual(saved.rate, { yieldFactor: "1.05", labourHoursPerUnit: "0.5", plantHours: "0.25" });
    assert.equal(saved.hasPlantSource, true);

    await shot(page, vp.name, "03-recorded-revision.png", "recorded immutable cost revision including plant", '[data-testid="qs-cost-history"]');

    // Reload: the seeded job lives only in memory, so persistence is read back from the durable draft record.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForFunction(() => document.querySelector("[data-hydration-status]")?.getAttribute("data-hydration-status") === "ready", null, { timeout: 120_000 });
    const afterReload = await page.evaluate(async (id) => {
      const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts");
      const env = JSON.parse(localStorage.getItem(industryDraftKey(id)));
      const total = env.drafts["quantity-surveying"].form.pricing.snapshots[0].baseTotal;
      return { plantMinor: total.plantMinor, totalMinor: total.totalMinor };
    }, projectId);
    assert.deepEqual(afterReload, { plantMinor: EXPECTED.plant, totalMinor: EXPECTED.total });

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, expected: EXPECTED, saved, afterReload, browserErrors: errors.slice() });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + e.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?")));
    console.log("[" + vp.name + "] total " + totalMinor + " cents incl. plant " + EXPECTED.plant + "; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research|Failed to load resource/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log("E-08/E-09 PASS: yield, labour hours and plant priced through the product UI, saved immutably and kept after reload at both viewports; 6 captures written");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = String(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /e08-e09-build-up\.mjs/.test(l)).slice(0, 2).join(" | ") : error).replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
