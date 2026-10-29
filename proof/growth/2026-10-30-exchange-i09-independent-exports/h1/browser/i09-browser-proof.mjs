import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const browserDir = import.meta.dirname;
const h1Dir = resolve(browserDir, "..");
const packageDir = resolve(h1Dir, "..");
const repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8136/";
const materialUrl = "/proof/growth/2026-10-30-exchange-i09-independent-exports/h1/browser/material-register-harness.html";
let materialBaseUrl;
const VIEWPORTS = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const FORMULA_ITEM = '=HYPERLINK("x","QA takeoff")';
const result = {
  schema: "xray.i09.browser-proof/v1", baseUrl, startedAt: new Date().toISOString(),
  codeCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(),
  method: "Headless Chromium; Playwright locator clicks and page.keyboard input; isolated synthetic project contexts.",
  green: [], expectedRed: [], browserErrors: [],
};

const sha256 = value => createHash("sha256").update(value).digest("hex");
const decodeXml = value => value.replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
  .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(Number.parseInt(n, 16)));

/** Independent CSV reader: RFC 4180 state machine, separate from the X-Ray exporter and importer. */
function readCsv(text) {
  text = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], cell = "", quoted = false;
  const endCell = () => { row.push(cell); cell = ""; };
  const endRow = () => { endCell(); if (row.some(value => value !== "")) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') {
      assert.equal(cell, "", "CSV quotes must begin a cell"); quoted = true;
    } else if (ch === ",") endCell();
    else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else cell += ch;
  }
  assert.equal(quoted, false, "CSV has no unclosed quoted cell");
  if (cell !== "" || row.length) endRow();
  return rows;
}

/** Independent XLSX cell reader: unzip the OOXML parts and read cell XML without the SheetJS reader. */
function readXlsx(bytes) {
  const parts = unzipSync(new Uint8Array(bytes));
  const sharedXml = parts["xl/sharedStrings.xml"] ? new TextDecoder().decode(parts["xl/sharedStrings.xml"]) : "";
  const shared = [...sharedXml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(([, item]) =>
    [...item.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(([, text]) => decodeXml(text)).join("")
  );
  const sheetPath = Object.keys(parts).filter(path => /^xl\/worksheets\/sheet\d+\.xml$/.test(path)).sort()[0];
  assert.ok(sheetPath, "workbook contains a worksheet XML part");
  const sheetXml = new TextDecoder().decode(parts[sheetPath]);
  const rows = [];
  for (const [, attrs, body = ""] of sheetXml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
    if (!ref) continue;
    const [, letters, rowText] = ref.match(/^([A-Z]+)(\d+)$/);
    let column = 0;
    for (const letter of letters) column = column * 26 + letter.charCodeAt(0) - 64;
    const rowIndex = Number(rowText) - 1, columnIndex = column - 1;
    rows[rowIndex] ??= [];
    const type = attrs.match(/\bt="([^"]+)"/)?.[1] ?? "n";
    const raw = body.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1];
    const inline = body.match(/<is(?:\s[^>]*)?>([\s\S]*?)<\/is>/)?.[1];
    let value = null;
    if (type === "s" && raw !== undefined) value = shared[Number(raw)];
    else if (type === "inlineStr" && inline !== undefined) value = [...inline.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(([, text]) => decodeXml(text)).join("");
    else if (raw !== undefined) value = type === "n" ? Number(raw) : decodeXml(raw);
    rows[rowIndex][columnIndex] = { ref, type, value, formula: /<f(?:\s[^>]*)?>/.test(body) };
  }
  return { path: sheetPath, rows, partNames: Object.keys(parts).sort() };
}

const asValues = row => row.map(cell => cell?.value ?? null);
const screenshot = async (page, runDir, run, file, id) => {
  const path = join(runDir, file);
  const bytes = await page.screenshot({ path, fullPage: false });
  run.captures.push({ id, path: `runs/${run.name}/${file}`, width: page.viewportSize().width, height: page.viewportSize().height, bytes: bytes.length, sha256: sha256(bytes) });
};
const recordDownload = async (page, button, dir) => {
  await button.scrollIntoViewIfNeeded();
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const path = join(dir, download.suggestedFilename());
  await download.saveAs(path);
  const bytes = readFileSync(path);
  return { name: download.suggestedFilename(), path, bytes, sha256: sha256(bytes) };
};
const fillByKeyboard = async (locator, value) => {
  await locator.scrollIntoViewIfNeeded();
  await locator.click();
  await locator.press("Control+A");
  await locator.page().keyboard.type(value, { delay: 3 });
};
const csvIndex = (header, exact) => {
  const index = header.findIndex(value => value === exact);
  assert.notEqual(index, -1, `CSV has column ${exact}`);
  return index;
};
const xlsxHeaderIndex = (header, startsWith) => {
  const index = header.findIndex(value => value.startsWith(startsWith));
  assert.notEqual(index, -1, `XLSX has column starting ${startsWith}`);
  return index;
};
const assertTextCell = (cell, expected, label) => {
  assert.ok(["s", "str", "inlineStr"].includes(cell?.type), `${label} is encoded as text`);
  assert.equal(cell.value, expected, `${label} retains its exact text`);
  assert.equal(cell.formula, false, `${label} is not an executable formula`);
};
const assertNoFormulaCells = workbook => {
  for (const row of workbook.rows) for (const cell of row ?? []) if (cell) assert.equal(cell.formula, false, `${cell.ref} is data, not a formula`);
};

async function openStudio(browser, viewport, errors) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("console", message => { if (message.type() === "error") errors.push(`${viewport.name} console: ${message.text()}`); });
  page.on("pageerror", error => errors.push(`${viewport.name} page: ${error.message}`));
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30000 });
  return { context, page };
}

async function addFormulaTakeoffItem(page) {
  await page.getByRole("button", { name: "Takeoff", exact: true }).click();
  await page.getByRole("button", { name: "Measure", exact: true }).click();
  const input = page.getByLabel("Item name");
  await fillByKeyboard(input, FORMULA_ITEM);
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByText(FORMULA_ITEM, { exact: true }).first().waitFor();
}

async function greenRun(browser, viewport) {
  const run = { name: viewport.name, viewport: { width: viewport.width, height: viewport.height }, checks: [], downloads: [], captures: [], overflow: null };
  result.green.push(run);
  const runDir = resolve(h1Dir, "runs", run.name);
  const downloadsDir = join(runDir, "downloads");
  mkdirSync(downloadsDir, { recursive: true });
  const { context, page } = await openStudio(browser, viewport, result.browserErrors);
  const check = (id, details = {}) => run.checks.push({ id, pass: true, ...details });
  try {
    await addFormulaTakeoffItem(page);
    run.overflow = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
    assert.ok(run.overflow.document <= run.overflow.viewport + 1, `no page-width overflow: ${JSON.stringify(run.overflow)}`);
    await screenshot(page, runDir, run, "01-takeoff-item.png", "takeoff-item");
    check("takeoff-item-added-by-keyboard", { item: FORMULA_ITEM });

    const summaryCsv = await recordDownload(page, page.getByRole("button", { name: "Download summary CSV", exact: true }), downloadsDir);
    const summaryRows = readCsv(summaryCsv.bytes.toString("utf8"));
    const summaryHeader = summaryRows[0], summaryData = summaryRows.find(row => row.some(value => value === `'${FORMULA_ITEM}`));
    assert.ok(summaryData, "summary CSV contains the formula-like item text");
    const summaryName = summaryData[csvIndex(summaryHeader, "Item")];
    assert.ok(summaryName.startsWith("'=HYPERLINK("), "CSV neutralises formula-like text with an apostrophe");
    assert.equal(summaryData[csvIndex(summaryHeader, "Sheet")], "all");
    check("summary-csv-independent-readback", { rows: summaryRows.length - 1, itemText: summaryName, sheet: "all" });
    run.downloads.push({ kind: "takeoff-summary-csv", name: summaryCsv.name, sha256: summaryCsv.sha256, header: summaryHeader });

    const summaryXlsx = await recordDownload(page, page.getByRole("button", { name: "Download summary XLSX", exact: true }), downloadsDir);
    const summaryBook = readXlsx(summaryXlsx.bytes), summaryXlsxHeader = asValues(summaryBook.rows[0]).map(String);
    const itemColumn = xlsxHeaderIndex(summaryXlsxHeader, "Item");
    const summaryItemRow = summaryBook.rows.find(row => row?.[itemColumn]?.value === FORMULA_ITEM);
    assert.ok(summaryItemRow, "summary XLSX keeps the exact formula-like text");
    const summaryQuantityColumn = xlsxHeaderIndex(summaryXlsxHeader, "Quantity");
    assert.equal(summaryItemRow[summaryQuantityColumn]?.type, "n", "summary quantity is a numeric cell");
    assertTextCell(summaryItemRow[itemColumn], FORMULA_ITEM, "summary item");
    assertNoFormulaCells(summaryBook);
    check("summary-xlsx-independent-ooxml-readback", { itemCell: summaryItemRow[itemColumn], quantityCell: summaryItemRow[summaryQuantityColumn], worksheet: summaryBook.path });
    run.downloads.push({ kind: "takeoff-summary-xlsx", name: summaryXlsx.name, sha256: summaryXlsx.sha256, header: summaryXlsxHeader });

    const evidenceCsv = await recordDownload(page, page.getByRole("button", { name: "Download evidence CSV", exact: true }), downloadsDir);
    const evidenceRows = readCsv(evidenceCsv.bytes.toString("utf8"));
    const evidenceHeader = evidenceRows[0], evidenceData = evidenceRows.find(row => row.some(value => value === "'=HYPERLINK(\"x\",\"QA takeoff\")"));
    assert.ok(evidenceData, "evidence CSV includes the takeoff item in its item-total record");
    assert.ok(evidenceHeader.some(value => value.toLowerCase().includes("quantity")), "evidence CSV has a typed quantity column");
    check("evidence-csv-independent-readback", { rows: evidenceRows.length - 1, formulaNeutralised: true });
    run.downloads.push({ kind: "takeoff-evidence-csv", name: evidenceCsv.name, sha256: evidenceCsv.sha256, header: evidenceHeader });

    const evidenceXlsx = await recordDownload(page, page.getByRole("button", { name: "Download evidence XLSX", exact: true }), downloadsDir);
    const evidenceBook = readXlsx(evidenceXlsx.bytes), evidenceXlsxHeader = asValues(evidenceBook.rows[0]).map(String);
    const evidenceItemColumn = evidenceXlsxHeader.findIndex(value => value === "Item");
    const evidenceItemRow = evidenceBook.rows.find(row => row?.some(cell => cell?.value === FORMULA_ITEM));
    assert.ok(evidenceItemRow, "evidence XLSX contains the exact item text");
    const evidenceQuantityColumn = xlsxHeaderIndex(evidenceXlsxHeader, "Quantity");
    assert.equal(evidenceItemRow[evidenceQuantityColumn]?.type, "n", "evidence quantity is a numeric cell");
    assert.ok(evidenceItemColumn >= 0);
    assertNoFormulaCells(evidenceBook);
    check("evidence-xlsx-independent-ooxml-readback", { itemCell: evidenceItemRow[evidenceItemColumn], quantityCell: evidenceItemRow[evidenceQuantityColumn], worksheet: evidenceBook.path });
    run.downloads.push({ kind: "takeoff-evidence-xlsx", name: evidenceXlsx.name, sha256: evidenceXlsx.sha256, header: evidenceXlsxHeader });
    await screenshot(page, runDir, run, "02-takeoff-exports.png", "takeoff-exports");

    await page.getByRole("button", { name: "Estimate", exact: true }).click();
    await page.getByRole("button", { name: "Costs & pricing", exact: true }).click();
    const typedForm = page.locator("form.price-typed");
    await typedForm.waitFor();
    await fillByKeyboard(typedForm.getByLabel("What is it"), "QA copper pipe");
    await fillByKeyboard(typedForm.getByLabel("Quantity"), "2.5");
    await fillByKeyboard(typedForm.getByRole("combobox", { name: "Unit", exact: true }), "m");
    await fillByKeyboard(typedForm.getByLabel("Your rate for one unit (AUD)"), "12.75");
    await typedForm.getByLabel("Is tax in that rate?").selectOption("exclusive");
    await typedForm.getByRole("button", { name: "Add priced line", exact: true }).click();
    await page.locator(".price-lines-summary").filter({ hasText: "1 priced line" }).waitFor();
    const pricedCsv = await recordDownload(page, page.getByRole("button", { name: "Export priced worksheet CSV", exact: true }), downloadsDir);
    const pricedRows = readCsv(pricedCsv.bytes.toString("utf8")), pricedHeader = pricedRows[0];
    const pricedData = pricedRows.find(row => row.includes("QA copper pipe"));
    assert.ok(pricedData, "priced worksheet CSV has the entered line");
    assert.equal(pricedData[csvIndex(pricedHeader, "Quantity (in Unit column)")], "2.5");
    assert.equal(pricedData[csvIndex(pricedHeader, "Unit rate (Currency per Unit)")], "12.75");
    assert.equal(pricedData[csvIndex(pricedHeader, "Line amount (Currency)")], "31.88");
    check("priced-worksheet-csv-independent-readback", { quantity: "2.5 m", rate: "12.75 AUD/m", lineAmount: "31.88 AUD" });
    run.downloads.push({ kind: "priced-worksheet-csv", name: pricedCsv.name, sha256: pricedCsv.sha256, header: pricedHeader });

    const pricedXlsx = await recordDownload(page, page.getByRole("button", { name: "Export priced worksheet XLSX", exact: true }), downloadsDir);
    const pricedBook = readXlsx(pricedXlsx.bytes), pricedXlsxHeader = asValues(pricedBook.rows[0]).map(String);
    const pricedDescriptionColumn = xlsxHeaderIndex(pricedXlsxHeader, "Description");
    const pricedDataRow = pricedBook.rows.find(row => row?.[pricedDescriptionColumn]?.value === "QA copper pipe");
    assert.ok(pricedDataRow);
    const priceQuantityColumn = xlsxHeaderIndex(pricedXlsxHeader, "Quantity");
    const rateColumn = xlsxHeaderIndex(pricedXlsxHeader, "Unit rate");
    const amountColumn = xlsxHeaderIndex(pricedXlsxHeader, "Line amount");
    assert.deepEqual([pricedDataRow[priceQuantityColumn]?.type, pricedDataRow[priceQuantityColumn]?.value], ["n", 2.5]);
    assert.deepEqual([pricedDataRow[rateColumn]?.type, pricedDataRow[rateColumn]?.value], ["n", 12.75]);
    assert.deepEqual([pricedDataRow[amountColumn]?.type, pricedDataRow[amountColumn]?.value], ["n", 31.88]);
    assertNoFormulaCells(pricedBook);
    check("priced-worksheet-xlsx-independent-ooxml-readback", { quantity: pricedDataRow[priceQuantityColumn], rate: pricedDataRow[rateColumn], amount: pricedDataRow[amountColumn] });
    run.downloads.push({ kind: "priced-worksheet-xlsx", name: pricedXlsx.name, sha256: pricedXlsx.sha256, header: pricedXlsxHeader });
    await screenshot(page, runDir, run, "03-priced-worksheet.png", "priced-worksheet");

    const quote = page.locator('details[aria-label="Draft quote"]');
    await quote.locator("summary").click();
    await fillByKeyboard(quote.getByLabel("Quote from"), "Synthetic QA Builder");
    await fillByKeyboard(quote.getByLabel("Quote customer"), "QA recipient");
    await fillByKeyboard(quote.getByLabel("Quote reference"), "QA-I09-01");
    await fillByKeyboard(quote.getByLabel("Quote validity days"), "30");
    await fillByKeyboard(quote.getByLabel("Quote site address"), "Synthetic test site");
    const packageZip = await recordDownload(page, quote.getByRole("button", { name: "Download handover package (ZIP)", exact: true }), downloadsDir);
    const zipEntries = unzipSync(new Uint8Array(packageZip.bytes));
    const fileNames = Object.keys(zipEntries).sort();
    const quoteCsvName = fileNames.find(name => /-lines\.csv$/.test(name));
    const quoteXlsxName = fileNames.find(name => /-lines\.xlsx$/.test(name));
    assert.ok(quoteCsvName, "quote package includes its line CSV");
    assert.ok(quoteXlsxName, "quote package includes its line XLSX");
    const quoteRows = readCsv(new TextDecoder().decode(zipEntries[quoteCsvName]));
    const quoteHeader = quoteRows[0], quoteData = quoteRows.find(row => row.includes("QA copper pipe"));
    assert.ok(quoteData, "quote package CSV carries the priced line");
    assert.equal(quoteData[csvIndex(quoteHeader, "Quantity (in Unit column)")], "2.5");
    assert.equal(quoteData[csvIndex(quoteHeader, "UnitAmount (Currency per Unit)")], "12.75");
    assert.equal(quoteData[csvIndex(quoteHeader, "LineAmount (Currency)")], "31.88");
    const quoteBook = readXlsx(zipEntries[quoteXlsxName]), quoteXlsxHeader = asValues(quoteBook.rows[0]).map(String);
    const quoteDescriptionColumn = xlsxHeaderIndex(quoteXlsxHeader, "Description");
    const quoteDataRow = quoteBook.rows.find(row => row?.[quoteDescriptionColumn]?.value === "QA copper pipe");
    assert.ok(quoteDataRow);
    const quoteQuantityColumn = xlsxHeaderIndex(quoteXlsxHeader, "Quantity");
    const quoteRateColumn = xlsxHeaderIndex(quoteXlsxHeader, "UnitAmount");
    const quoteAmountColumn = xlsxHeaderIndex(quoteXlsxHeader, "LineAmount");
    assert.deepEqual([quoteDataRow[quoteQuantityColumn]?.type, quoteDataRow[quoteQuantityColumn]?.value], ["n", 2.5]);
    assert.deepEqual([quoteDataRow[quoteRateColumn]?.type, quoteDataRow[quoteRateColumn]?.value], ["n", 12.75]);
    assert.deepEqual([quoteDataRow[quoteAmountColumn]?.type, quoteDataRow[quoteAmountColumn]?.value], ["n", 31.88]);
    assertNoFormulaCells(quoteBook);
    check("quote-handover-zip-independent-readback", { files: fileNames, quantity: quoteDataRow[quoteQuantityColumn], rate: quoteDataRow[quoteRateColumn], amount: quoteDataRow[quoteAmountColumn] });
    run.downloads.push({ kind: "quote-handover-zip", name: packageZip.name, sha256: packageZip.sha256, files: fileNames });
    await screenshot(page, runDir, run, "04-quote-handover.png", "quote-handover");

    const exportButtons = await page.getByRole("button", { name: "Checks", exact: true });
    await exportButtons.click();
    await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
    for (const label of ["Takeoff summary (XLSX)", "Takeoff evidence (XLSX)", "Priced worksheet (XLSX)"]) {
      await page.getByText(label, { exact: true }).waitFor();
    }
    check("export-history-lists-new-xlsx-downloads", { kinds: ["takeoff-summary-xlsx", "takeoff-evidence-xlsx", "priced-worksheet-xlsx"] });
    await screenshot(page, runDir, run, "05-export-history.png", "export-history");

    const materialPage = await context.newPage();
    materialPage.setDefaultTimeout(20000);
    materialPage.on("console", message => { if (message.type() === "error") result.browserErrors.push(`${viewport.name} material harness console: ${message.text()}`); });
    materialPage.on("pageerror", error => result.browserErrors.push(`${viewport.name} material harness page: ${error.message}`));
    await materialPage.goto(`${materialBaseUrl}${materialUrl}`, { waitUntil: "domcontentloaded" });
    const materialPanel = materialPage.getByRole("region", { name: "Material register" });
    await materialPanel.waitFor();
    await screenshot(materialPage, runDir, run, "06-material-register.png", "material-register-panel");
    const materialCsv = await recordDownload(materialPage, materialPanel.getByRole("button", { name: "Export materials CSV", exact: true }), downloadsDir);
    const materialRows = readCsv(materialCsv.bytes.toString("utf8")), materialHeader = materialRows[0];
    const stockColumn = csvIndex(materialHeader, "Stock quantity (in Unit column)");
    const unitColumn = csvIndex(materialHeader, "Unit");
    const descriptionColumn = csvIndex(materialHeader, "Description");
    const materialData = materialRows.find(row => row[0] === "QA-PIPE-01");
    assert.ok(materialData);
    assert.equal(materialData[stockColumn], "2.5");
    assert.equal(materialData[unitColumn], "m");
    assert.ok(materialData[descriptionColumn].startsWith("'=HYPERLINK("), "formula-like material description is text in CSV");
    check("material-register-csv-independent-readback", { stockQuantity: materialData[stockColumn], unit: materialData[unitColumn], description: materialData[descriptionColumn] });
    run.downloads.push({ kind: "material-register-csv", name: materialCsv.name, sha256: materialCsv.sha256, header: materialHeader });

    const materialXlsx = await recordDownload(materialPage, materialPanel.getByRole("button", { name: "Export materials XLSX", exact: true }), downloadsDir);
    const materialBook = readXlsx(materialXlsx.bytes), materialXlsxHeader = asValues(materialBook.rows[0]).map(String);
    const materialDataRow = materialBook.rows[1];
    const materialStockColumn = xlsxHeaderIndex(materialXlsxHeader, "Stock quantity");
    const materialUnitColumn = xlsxHeaderIndex(materialXlsxHeader, "Unit");
    const materialDescriptionColumn = xlsxHeaderIndex(materialXlsxHeader, "Description");
    assert.deepEqual([materialDataRow[materialStockColumn]?.type, materialDataRow[materialStockColumn]?.value], ["n", 2.5]);
    assertTextCell(materialDataRow[materialUnitColumn], "m", "material unit");
    assertTextCell(materialDataRow[materialDescriptionColumn], '=HYPERLINK("x","QA copper pipe")', "material description");
    assertNoFormulaCells(materialBook);
    check("material-register-xlsx-independent-ooxml-readback", { quantity: materialDataRow[materialStockColumn], unit: materialDataRow[materialUnitColumn], description: materialDataRow[materialDescriptionColumn] });
    run.downloads.push({ kind: "material-register-xlsx", name: materialXlsx.name, sha256: materialXlsx.sha256, header: materialXlsxHeader });
    await screenshot(materialPage, runDir, run, "07-material-register-exported.png", "material-register-exported");
    await materialPage.close();

    await context.close();
  } catch (error) {
    run.error = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    await context.close().catch(() => {});
    throw error;
  }
}

async function expectedRedRun(browser, viewport) {
  const run = { name: viewport.name, expected: "numeric takeoff quantity incorrectly expected to be a string", observed: null, captures: [], browserErrors: [] };
  result.expectedRed.push(run);
  const runDir = resolve(h1Dir, "runs", `expected-red-${run.name}`);
  const downloadsDir = join(runDir, "downloads");
  mkdirSync(downloadsDir, { recursive: true });
  const { context, page } = await openStudio(browser, viewport, run.browserErrors);
  try {
    await page.getByRole("button", { name: "Takeoff", exact: true }).click();
    await page.getByRole("button", { name: "Measure", exact: true }).click();
    await fillByKeyboard(page.getByLabel("Item name"), "Expected red quantity type probe");
    await page.getByRole("button", { name: "Add item", exact: true }).click();
    await page.getByText("Expected red quantity type probe", { exact: true }).first().waitFor();
    await screenshot(page, runDir, run, "01-before-mutated-expectation.png", "expected-red-before-assertion");
    const file = await recordDownload(page, page.getByRole("button", { name: "Download summary XLSX", exact: true }), downloadsDir);
    const workbook = readXlsx(file.bytes), headers = asValues(workbook.rows[0]).map(String);
    const quantityColumn = xlsxHeaderIndex(headers, "Quantity");
    const row = workbook.rows.find(candidate => candidate?.some(cell => cell?.value === "Expected red quantity type probe"));
    assert.ok(row);
    try {
      assert.equal(row[quantityColumn]?.type, "str", "expected-red mutation: quantity must be a string cell");
      throw new Error("Expected the mutated type assertion to fail, but it passed.");
    } catch (error) {
      assert.ok(error instanceof assert.AssertionError, `failure was the deliberate type expectation: ${error}`);
      assert.match(error.message, /expected-red mutation/);
      assert.equal(row[quantityColumn]?.type, "n", "the independent reader sees the correct numeric cell");
      run.observed = { assertionFailedAsExpected: true, actualType: row[quantityColumn]?.type, actualValue: row[quantityColumn]?.value, message: error.message.split("\n")[0] };
    }
    await context.close();
  } catch (error) {
    await context.close().catch(() => {});
    throw error;
  }
}

const materialServer = await createServer({
  configFile: false,
  root: repoRoot,
  plugins: [tailwindcss(), react()],
  resolve: { alias: { "@": join(repoRoot, "src") } },
  server: { host: "127.0.0.1", port: 0, fs: { allow: [repoRoot] } },
});
await materialServer.listen();
const materialAddress = materialServer.httpServer.address();
assert.ok(materialAddress && typeof materialAddress !== "string", "material harness server has a TCP address");
materialBaseUrl = `http://127.0.0.1:${materialAddress.port}`;
const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of VIEWPORTS) await greenRun(browser, viewport);
  for (const viewport of VIEWPORTS) await expectedRedRun(browser, viewport);
} finally {
  result.finishedAt = new Date().toISOString();
  await browser.close();
  await materialServer.close();
  writeFileSync(resolve(h1Dir, "browser-proof.json"), JSON.stringify(result, null, 2) + "\n");
}
assert.equal(result.green.length, 2);
assert.ok(result.green.every(run => run.checks.length >= 11));
assert.ok(result.expectedRed.every(run => run.observed?.assertionFailedAsExpected));
assert.deepEqual(result.browserErrors, []);
console.log(JSON.stringify(result, null, 2));
