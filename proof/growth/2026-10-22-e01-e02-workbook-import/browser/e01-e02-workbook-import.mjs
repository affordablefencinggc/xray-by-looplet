import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import * as XLSX from "xlsx";
import { unzipSync, zipSync, strToU8 } from "fflate";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "e01-e02-workbook-import.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-e01-e02-workbook-import/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.e01-e02.workbook-import/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/priceWorkbook.ts",
  "src/studio/pricing/priceWorkbook.test.ts",
  "src/studio/pricing/priceWorkbookTable.ts",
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

// Synthetic workbooks are generated at run time into a temporary folder; their hashes are recorded in the evidence.
const tmp = mkdtempSync(join(tmpdir(), "xray-e01-e02-"));
const sheetOf = (rows, formulas = {}) => { const ws = XLSX.utils.aoa_to_sheet(rows); for (const [address, cell] of Object.entries(formulas)) ws[address] = cell; return ws; };
const xlsxBytes = (sheets) => { const wb = XLSX.utils.book_new(); for (const [name, ws] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, ws, name); return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx", compression: true })); };
const write = (name, bytes) => { const path = join(tmp, name); writeFileSync(path, bytes); evidence.fixtures[name] = { sha256: sha(Buffer.from(bytes)), bytes: bytes.length, synthetic: true }; return path; };
const good = [["Supplier pricing - QA only"], [], ["SKU", "Description", "Unit", "Rate", "Note"], ["QA-1", "Synthetic steel fixture", "kg", 12.345, "ok"], ["QA-2", "Synthetic civil fixture", "m3", 15.5, "ok"]];
const files = {
  valid: write("valid.xlsx", xlsxBytes({ Instructions: sheetOf([["Not rates"], ["Read the next sheet"]]), "Supplier A": sheetOf(good, { E4: { t: "n", f: "1+1", v: 2 } }) })),
  formula: write("formula.xlsx", xlsxBytes({ "Supplier A": sheetOf(good, { D4: { t: "n", f: "6*2", v: 12 } }) })),
  rowErrors: write("row-errors.xlsx", xlsxBytes({ "Supplier A": sheetOf([["SKU", "Description", "Unit", "Rate"], ["QA-1", "Synthetic ok", "ea", 5], ["QA-2", "Synthetic no unit", "", 7], ["QA-3", "Synthetic bad rate", "ea", "abc"], ["QA-4", "Synthetic negative", "ea", -3]]) })),
  xlsm: write("rates.xlsm", new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3])),
  xls: write("rates.xls", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0])),
  oversize: write("oversize.csv", Buffer.alloc(2 * 1024 * 1024 + 1, "a")),
  macro: (() => { const contents = unzipSync(xlsxBytes({ Rates: sheetOf(good) })); contents["xl/vbaProject.bin"] = new Uint8Array([1]); return write("macro.xlsx", zipSync(contents)); })(),
  truncated: (() => { const bytes = xlsxBytes({ Rates: sheetOf(good) }); return write("truncated.xlsx", bytes.subarray(0, bytes.length - 15)); })(),
};
const storedBook = (page, id) => page.evaluate(async (jobId) => {
  const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
  const lib = readBrowserPriceBooks(jobId).value, revision = lib.books[0]?.revisions[0];
  return revision ? { books: lib.books.length, source: { fileName: revision.source.fileName, sha256: revision.source.sha256, kind: revision.source.kind, worksheet: revision.source.worksheet, headerRow: revision.source.headerRow, mapping: revision.source.mapping },
    sourceLines: revision.rows.map(r => r.sourceLine), rates: revision.rows.map(r => r.rate) } : { books: lib.books.length };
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
    await section.getByRole("button", { name: "Import price sheet" }).click();
    const input = section.locator('input[aria-label="Supplier price file"]');
    const upload = async (path) => { await input.setInputFiles(path); await page.waitForTimeout(900); return clean(await section.innerText()); };

    // E-01: files that cannot be read safely are refused before any price is read, with the reason shown.
    const refusals = [
      ["xlsm", /Legacy XLS, XLSM and password-protected workbooks are not supported/],
      ["xls", /Legacy XLS, XLSM and password-protected workbooks are not supported/],
      ["oversize", /non-empty CSV or XLSX file up to 2 MB/],
      ["macro", /Macro-enabled/],
      ["truncated", /directory/],
    ];
    for (const [key, pattern] of refusals) {
      const text = await upload(files[key]);
      assert.match(text, pattern, key + " is refused with its reason");
      assert.equal(await section.getByText("Review import").count(), 0, key + " leaves nothing to import");
      if (key === "xlsm") await shot(page, vp.name, "01-xlsm-refused.png", "a macro-enabled .xlsm file is refused with the supported-format message; nothing to review", '[aria-label="Project price books"]');
    }
    assert.equal((await storedBook(page, jobId)).books, 0, "no refused file created a price book");

    // E-01: a mapped formula never becomes a rate, even with a cached value.
    let text = await upload(files.formula);
    await section.getByLabel("Workbook worksheet", { exact: true }).selectOption("Supplier A");
    await section.getByLabel("Price header row", { exact: true }).fill("1");
    await page.waitForTimeout(400);
    await section.getByLabel("Price header row", { exact: true }).fill("3");
    await page.waitForTimeout(700);
    text = clean(await section.innerText());
    assert.match(text, /Import blocked until these lines are corrected/);
    assert.match(text, /Cell D4 contains a formula/);
    assert.match(text, /Formula values are not read or calculated/);
    assert.equal(await section.getByRole("button", { name: "Review import" }).isDisabled(), true, "a mapped formula blocks the review");
    await page.evaluate(() => document.querySelector('[role="alert"]:has(li), .price-notice[role="alert"]')?.scrollIntoView({ block: "center" }));
    await shot(page, vp.name, "02-mapped-formula-blocked.png", "a mapped formula cell is blocked with its cell address even though it has a cached value; Review import is disabled", null);

    // E-02: row-level errors name the physical line and the problem.
    text = await upload(files.rowErrors);
    await section.getByLabel("Workbook worksheet", { exact: true }).selectOption("Supplier A");
    await page.waitForTimeout(700);
    text = clean(await section.innerText());
    assert.match(text, /Import blocked until these lines are corrected/);
    const items = (await section.locator('[role="alert"] li').allInnerTexts()).map(clean);
    assert.ok(items.length >= 3, "each bad row is listed: " + JSON.stringify(items));
    for (const line of ["3", "4", "5"]) assert.ok(items.some(i => new RegExp("(^|[^0-9])" + line + "([^0-9]|$)").test(i)), "the physical row " + line + " is named: " + JSON.stringify(items));
    evidence.rowErrors = evidence.rowErrors ?? items;
    await page.evaluate(() => document.querySelector('[role="alert"]:has(li), .price-notice[role="alert"]')?.scrollIntoView({ block: "center" }));
    await shot(page, vp.name, "03-row-errors-named.png", "row-level errors name the physical rows with a missing unit, a non-numeric rate and a negative rate; nothing is saved", null);

    // E-01 and E-02: a valid workbook previews with its worksheet and heading row, an unmapped note formula is never used, review precedes saving and provenance survives.
    text = await upload(files.valid);
    assert.match(text, /Workbook worksheet/);
    await section.getByLabel("Workbook worksheet", { exact: true }).selectOption("Supplier A");
    await section.getByLabel("Price header row", { exact: true }).fill("3");
    await page.waitForTimeout(700);
    text = clean(await section.innerText());
    assert.match(text, /1 formula cells detected in this sheet/);
    assert.match(text, /2 valid rates/);
    assert.doesNotMatch(text, /Import blocked/);
    const sourceRows = (await section.locator(".price-table-wrap").last().locator("tbody tr td:first-child").allInnerTexts()).map(clean);
    assert.deepEqual(sourceRows, ["4", "5"], "source lines are the physical worksheet rows");
    await section.getByLabel("Price book name", { exact: true }).fill("QA workbook");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.getByLabel("Currency code", { exact: true }).fill("AUD");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic E-01/E-02 workbook");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(600);
    text = clean(await section.innerText());
    assert.match(text, /Review before saving/);
    assert.match(text, /Worksheet: Supplier A \| Header row: 3/);
    assert.equal((await storedBook(page, jobId)).books, 0, "nothing is saved before the explicit review is confirmed");
    await shot(page, vp.name, "04-review-before-saving.png", "the review names the worksheet and heading row, 2 rates; nothing is saved until Save reviewed price book", '[aria-label="Project price books"]');
    await section.getByRole("button", { name: "Save reviewed price book" }).click();
    await page.waitForTimeout(1200);
    const saved = await storedBook(page, jobId);
    assert.equal(saved.books, 1);
    assert.equal(saved.source.sha256, evidence.fixtures["valid.xlsx"].sha256, "the stored source hash is the hash of the uploaded workbook");
    assert.equal(saved.source.worksheet, "Supplier A");
    assert.equal(saved.source.headerRow, 3);
    assert.deepEqual(saved.sourceLines, [4, 5]);
    assert.deepEqual(saved.rates, [12.345, 15.5], "the raw unrounded rate is kept");

    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openEstimate(page);
    await section.getByRole("button", { name: /^Library/ }).click();
    await page.waitForTimeout(600);
    assert.match(clean(await section.innerText()), /QA workbook/);
    assert.deepEqual(await storedBook(page, jobId), saved, "the book, its source hash, worksheet and physical rows survive a reload");
    await shot(page, vp.name, "05-saved-after-reload.png", "the saved workbook price book is in the library after a reload with its source hash, worksheet and rows intact", '[aria-label="Project price books"]');

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, refusals: refusals.map(([k]) => k), browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] 5 refusals shown; formula blocked; row errors " + items.length + "; valid workbook saved with rows " + saved.sourceLines.join(",") + "; reload ok; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("E-01/E-02 PASS: unsafe files refused with reasons, formulas never read, row errors named, review before saving, provenance kept across reload at both viewports; 10 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /e01-e02-workbook-import\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
