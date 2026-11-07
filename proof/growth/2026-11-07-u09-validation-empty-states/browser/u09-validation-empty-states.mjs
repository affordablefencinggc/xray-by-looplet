import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "u09-validation-empty-states.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-u09-validation-empty-states/fixtures/";
const fixtures = { aud: "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.u09.validation-empty-states/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/TakeoffItemsView.tsx",
  "src/studio/TakeoffItemsPanel.tsx",
  "src/studio/TakeoffItemsView.test.ts"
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

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic validation source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const EMPTY = {
  Drawings: "Choose a plan to view its sheets, set the scale and start measuring.",
  Takeoff: "Import a PDF, DXF or SVG plan to view its source here.",
  Design: "Import a PDF, DXF or SVG plan to view its source here.",
  Visualise: "Select a saved plan or import your drawing into this project.",
  Estimate: "Import a supplier sheet, check its columns and source, then save a named revision.",
  Checks: "Import or select a source document.",
};
const alerts = (page) => page.locator('[role="alert"],[role="status"]').allInnerTexts();

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};

    // 1. Empty states: every main screen, with nothing loaded, says what to do next.
    for (const [tab, phrase] of Object.entries(EMPTY)) {
      await page.getByRole("button", { name: tab, exact: true }).first().click();
      await page.waitForTimeout(900);
      const text = await page.evaluate(() => document.body.innerText);
      assert.ok(text.includes(phrase), tab + " empty state says: " + phrase);
      found["empty " + tab] = phrase;
      if (tab === "Takeoff" || tab === "Estimate") await shot(page, vp.name, "empty-" + tab.toLowerCase() + ".png", tab + " empty state");
    }

    // 2. Price book import: an invalid tax percent is named, nothing typed is lost, and correcting it lets the import continue.
    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    await page.waitForTimeout(800);
    const section = page.locator('section[aria-label="Project price books"]');
    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixtures.aud));
    await page.waitForTimeout(700);
    await section.getByLabel("Price book name", { exact: true }).fill("Keep this price book");
    await section.getByLabel("Supplier", { exact: true }).fill("Keep this supplier");
    await section.getByLabel("Currency code", { exact: true }).fill("AUD");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("-5");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic validation walk");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(600);
    assert.ok((await alerts(page)).some((t) => /Tax percent must be a decimal from 0 to 100\./.test(t)), "the tax error is named");
    assert.equal(await section.getByLabel("Price book name", { exact: true }).inputValue(), "Keep this price book");
    assert.equal(await section.getByLabel("Supplier", { exact: true }).inputValue(), "Keep this supplier");
    assert.equal(await section.getByLabel("Tax percent (optional)", { exact: true }).inputValue(), "-5");
    await shot(page, vp.name, "price-book-invalid-tax.png", "invalid tax percent: message shown, every typed value kept", '[aria-label="Project price books"]');
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(600);
    await section.getByRole("button", { name: "Save reviewed price book" }).waitFor({ timeout: 10_000 });
    found["price book import"] = "tax -5 named; name, supplier and tax kept; corrected to 10 and the import reached its review step";
    await section.getByRole("button", { name: "Save reviewed price book" }).click();
    await page.waitForTimeout(900);

    // 3. Priced line: a bad quantity is named, the typed value stays, and a valid one adds the line.
    await section.getByRole("button", { name: /^Library/ }).click();
    await page.waitForTimeout(300);
    const card = section.locator("article", { hasText: "Keep this price book" });
    await card.getByText(/^Browse 1 rates/).click();
    await card.getByRole("button", { name: "Use rate" }).first().click();
    await page.waitForTimeout(400);
    const qty = section.getByLabel(/^Quantity \(/);
    for (const bad of ["abc", "-3"]) {
      await qty.fill(bad);
      assert.equal(await section.getByRole("button", { name: "Add reviewed priced line" }).isDisabled(), true, bad + ": add is disabled");
      assert.ok((await alerts(page)).some((t) => /Enter a quantity from 0 to 1,000,000,000 with up to 6 decimal places\./.test(t)), bad + ": quantity error is named");
      assert.equal(await qty.inputValue(), bad, bad + ": what was typed is kept");
    }
    await shot(page, vp.name, "priced-line-invalid-quantity.png", "invalid quantity: message shown, value kept, add disabled", '[aria-label="Project price books"]');
    await qty.fill("2");
    await section.getByRole("button", { name: "Add reviewed priced line" }).click();
    await page.waitForTimeout(900);
    await section.getByRole("button", { name: "Priced worksheet (1)" }).waitFor({ timeout: 10_000 });
    found["priced line"] = "abc and -3 named, value kept, add disabled; 2 added the line";

    // 4. Takeoff item: a refused add keeps the typed name and pack size (the defect this row's H0 fixes).
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(800);
    await openSyntheticDrawing(page, "u09-validation.svg", SVG);
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(1200);
    const name = page.getByPlaceholder("e.g. Boundary fence"), pack = page.getByPlaceholder("e.g. 6 m length, 10 m2 pack");
    await name.fill("Keep this item name");
    await pack.fill("0");
    await page.getByRole("button", { name: "Add item" }).click();
    await page.waitForTimeout(500);
    assert.ok((await alerts(page)).some((t) => /A stock length or pack size must be greater than 0\./.test(t)), "the pack size error is named");
    assert.equal(await name.inputValue(), "Keep this item name", "the typed item name is kept after a refused add");
    assert.equal(await pack.inputValue(), "0", "the typed pack size is kept after a refused add");
    await shot(page, vp.name, "takeoff-item-refused-add.png", "refused add: message shown, name and pack size kept", ".takeoff-item-form");
    await pack.fill("6");
    await page.getByRole("button", { name: "Add item" }).click();
    await page.waitForTimeout(600);
    assert.equal(await page.getByText("No items yet. Add one, then assign measurements to see totals by sheet.").count(), 0, "the item was added once corrected");
    assert.equal(await name.inputValue(), "", "the form clears after an accepted add");
    found["takeoff item"] = "pack size 0 named; name and pack kept; corrected to 6 and the item was added";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((m) => vp.name + ": " + clean(m)));
    console.log("[" + vp.name + "] " + Object.keys(found).length + " checks");
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("U-09 PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
