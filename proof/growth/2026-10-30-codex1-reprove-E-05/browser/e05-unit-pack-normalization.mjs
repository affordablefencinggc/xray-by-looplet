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
const resultPath = join(browserDir, "e05-unit-pack-normalization.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const supplierPath = "proof/growth/2026-10-22-e05-unit-pack-normalization/fixtures/e05-supplier.csv";
const bomDir = join(repoRoot, "engine", "fixtures", "bom-contract");
const bomRequest = JSON.parse(readFileSync(join(bomDir, "colorbond.request.json"), "utf8"));
const bomResponse = JSON.parse(readFileSync(join(bomDir, "colorbond.response.json"), "utf8"));
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.e05.unit-pack-normalization/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: {
    supplier: { path: supplierPath, sha256: sha(readFileSync(join(repoRoot, supplierPath))) },
    bomRequest: { path: "engine/fixtures/bom-contract/colorbond.request.json", sha256: sha(readFileSync(join(bomDir, "colorbond.request.json"))) },
    bomResponse: { path: "engine/fixtures/bom-contract/colorbond.response.json", sha256: sha(readFileSync(join(bomDir, "colorbond.response.json"))) },
  },
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/²/g, "2").replace(/÷/g, "/").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/unitNormalization.ts",
  "src/studio/pricing/unitNormalization.test.ts",
  "src/studio/pricing/PriceBookPanel.tsx",
  "src/studio/pricing/priceBooks.css"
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

async function seedMaterialRegister(page) {
  return page.evaluate(async ({ request, response }) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { createBomState } = await import("/src/studio/bomState.ts");
    const { createDefaultJob } = await import("/src/studio/domain.ts");
    const t0 = "2026-10-22T00:00:00.000Z", t1 = "2026-10-22T00:00:01.000Z";
    const job = { ...createDefaultJob(t0), id: request.job.id, revision: request.job.revision, activeDocumentId: request.document.id,
      documents: [{ id: request.document.id, name: request.document.name, kind: request.document.kind, importedAt: t0, pageCount: 1, sha256: request.document.sha256, source: "web" }] };
    useStudio.setState({ job, bomState: createBomState(job.id) });
    useStudio.getState().beginBomGeneration(request, t0);
    const committed = useStudio.getState().completeBomGeneration(response, t1);
    return { ok: committed.ok, jobId: job.id };
  }, { request: bomRequest, response: bomResponse });
}

async function stored(page, jobId) {
  return page.evaluate(async (id) => {
    const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
    const s = readBrowserPriceBooks(id), l = s.value;
    return {
      blocked: s.blocked, error: s.error,
      mappings: (l.bomMappings ?? []).map((m) => ({ key: m.key, rounding: m.rounding, normalization: m.normalization ?? null, factor: m.factor ?? null })),
      worksheet: l.worksheet.map((w) => ({ key: w.bom?.key ?? null, quantity: w.quantity, bomQuantity: w.bom?.bomQuantity ?? null, unit: w.bom?.unit ?? null })),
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
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const seeded = await seedMaterialRegister(page);
    assert.equal(seeded.ok, true, "the synthetic material register must commit");
    const jobId = seeded.jobId;
    let section = await openEstimate(page);

    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, supplierPath));
    await page.waitForTimeout(600);
    await section.getByLabel("Price book name", { exact: true }).fill("QA supplier rates");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic E-05 fixture");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click();
    await page.waitForTimeout(900);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(600);

    const bom = section.locator('[aria-label="Price from material register"]');
    await bom.scrollIntoViewIfNeeded();
    assert.equal(await bom.getAttribute("data-bom-current"), "true");
    const railOption = "SUP-RAIL";
    const sheetOption = "SUP-SHEET";
    const pickRate = async (key, code) => {
      const select = bom.locator(`select[aria-label="Rate for ${key}"]`);
      const value = await select.locator("option", { hasText: code }).first().getAttribute("value");
      await select.selectOption(value);
      await page.waitForTimeout(250);
    };

    // 1. A cross-dimension pairing fails closed (each posts against a per-metre rate).
    await pickRate("CB-POST-END", railOption);
    const mismatch = clean(await bom.locator('tr[data-bom-key="CB-POST-END"]').innerText());
    assert.match(mismatch, /Cannot convert each materials to length supplier rates/);
    assert.equal(await bom.locator('tr[data-bom-key="CB-POST-END"]').getByRole("button", { name: "Save" }).isDisabled(), true);
    await bom.locator(`select[aria-label="Rate for CB-POST-END"]`).selectOption("");

    // 2. Linear metres against a per-metre rate shows its dimensional basis.
    await pickRate("CB-RAIL-LM", railOption);
    const railRow = bom.locator('tr[data-bom-key="CB-RAIL-LM"]');
    const railBasis = clean(await railRow.innerText());
    assert.match(railBasis, /1 lm = 1 m; 1 m = 1 m; 16 lm x 1 m\/lm \/ 1 m\/m = 16 m\./);
    await railRow.getByRole("button", { name: "Save" }).click();
    await page.waitForTimeout(900);

    // 3. A pack rate needs explicit contents and whole-pack rounding.
    await pickRate("CB-SHEET", sheetOption);
    const sheetRow = bom.locator('tr[data-bom-key="CB-SHEET"]');
    const needContents = clean(await sheetRow.innerText());
    assert.match(needContents, /Enter the explicit contents of the supplier pack/);
    await sheetRow.locator('input[aria-label="rate pack contents quantity for CB-SHEET"]').fill("5");
    await sheetRow.locator('select[aria-label="rate pack contents unit for CB-SHEET"]').selectOption("each");
    await page.waitForTimeout(250);
    const needRound = clean(await sheetRow.innerText());
    assert.match(needRound, /Supplier pack quantities must be rounded up to whole packs/);
    await sheetRow.locator('input[aria-label="Round up CB-SHEET"]').check();
    await page.waitForTimeout(250);
    const sheetBasis = clean(await sheetRow.innerText());
    assert.match(sheetBasis, /1 ea = 1 each; 1 pack = 5 each; 13 ea x 1 each\/ea \/ 5 each\/pack = 2\.6 pack -> 3 pack \(rounded up\)\./);
    // Every Save button must be fully visible without sideways scrolling inside the table or the page.
    const fit = await page.evaluate(() => {
      const wrap = document.querySelector('.bom-pricing-table')?.closest('.price-table-wrap'), box = wrap.getBoundingClientRect();
      const buttons = [...wrap.querySelectorAll("tbody tr .pill")].map((b) => { const r = b.getBoundingClientRect(); return { right: r.right, left: r.left }; });
      return { scrollWidth: wrap.scrollWidth, clientWidth: wrap.clientWidth, wrapRight: box.right, maxButtonRight: Math.max(...buttons.map((b) => b.right)), buttons: buttons.length,
        pageOverflow: document.documentElement.scrollWidth > window.innerWidth };
    });
    evidence.saveButtonFit = evidence.saveButtonFit ?? {};
    evidence.saveButtonFit[vp.name] = fit;
    assert.ok(fit.buttons > 0);
    assert.ok(fit.scrollWidth <= fit.clientWidth + 1, "the material pricing table must not need sideways scrolling: " + JSON.stringify(fit));
    assert.ok(fit.maxButtonRight <= fit.wrapRight + 0.5, "Save buttons must be fully inside the table: " + JSON.stringify(fit));
    await sheetRow.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('tr[data-bom-key="CB-SHEET"]')?.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(250);
    await shot(page, vp.name, "01-pack-basis-before-save.png", "pack rate with explicit 5-per-pack contents and round-up showing 13 sheets as 3 packs");
    await sheetRow.getByRole("button", { name: "Save" }).click();
    await page.waitForTimeout(1000);

    const afterSave = await stored(page, jobId);
    assert.equal(afterSave.error, null);
    assert.deepEqual(afterSave.mappings.map((m) => m.key).sort(), ["CB-RAIL-LM", "CB-SHEET"]);
    const railLine = afterSave.worksheet.find((w) => w.key === "CB-RAIL-LM"), sheetLine = afterSave.worksheet.find((w) => w.key === "CB-SHEET");
    assert.equal(railLine.quantity, "16");
    assert.equal(sheetLine.quantity, "3");
    assert.equal(sheetLine.bomQuantity, "13");
    const sheetMapping = afterSave.mappings.find((m) => m.key === "CB-SHEET");
    assert.equal(sheetMapping.rounding, "up");
    assert.deepEqual(sheetMapping.normalization.ratePackContents, { quantity: "5", unit: "each" });

    const wsText = clean(await section.innerText());
    assert.match(wsText, /16 m x 8\.40 = AUD 134\.40/);
    assert.match(wsText, /3 pack x 120\.00 = AUD 360\.00/);

    // 4. Reload: mapping, basis and quantities persist.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const reseeded = await seedMaterialRegister(page);
    assert.equal(reseeded.ok, true);
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(800);
    const reloaded = await stored(page, jobId);
    assert.deepEqual(reloaded, afterSave);
    const bomAgain = section.locator('[aria-label="Price from material register"]');
    const persistedBasis = clean(await bomAgain.locator('tr[data-bom-key="CB-SHEET"]').innerText());
    assert.match(persistedBasis, /13 ea x 1 each\/ea \/ 5 each\/pack = 2\.6 pack -> 3 pack \(rounded up\)\./);

    // 5. The exported CSV records the same dimensional basis.
    const [download] = await Promise.all([page.waitForEvent("download"), section.getByRole("button", { name: "Export priced worksheet CSV" }).click()]);
    const csvPath = join(packageDir, "runs", vp.name, "priced-worksheet.csv");
    mkdirSync(dirname(csvPath), { recursive: true });
    await download.saveAs(csvPath);
    const csv = clean(readFileSync(csvPath, "utf8"));
    assert.match(csv, /material register \d+: CB-SHEET; 1 ea = 1 each; 1 pack = 5 each; 13 ea x 1 each\/ea \/ 5 each\/pack = 2\.6 pack -> 3 pack \(rounded up\)/);
    assert.match(csv, /material register \d+: CB-RAIL-LM; 1 lm = 1 m; 1 m = 1 m/);
    await bomAgain.locator('tr[data-bom-key="CB-SHEET"]').scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('tr[data-bom-key="CB-SHEET"]')?.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(250);
    await shot(page, vp.name, "02-mapping-after-reload.png", "saved pack mapping and its conversion basis after reload");
    await page.evaluate(() => { const a = [...document.querySelectorAll("article")].find((x) => x.textContent.includes("3 pack")); a?.scrollIntoView({ block: "center" }); });
    await page.waitForTimeout(250);
    await shot(page, vp.name, "03-priced-line-pack.png", "priced worksheet line for 3 packs derived from 13 sheets");

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, afterSave, reloaded, csv: { path: "runs/" + vp.name + "/priced-worksheet.csv", sha256: sha(Buffer.from(csv)) }, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] rail 16 m, sheets 13 ea -> 3 packs; errors=" + errors.length);
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log("E-05 PASS: dimensional basis, pack contents, round-up, reload and CSV at both viewports; 6 captures written for inspection");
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
