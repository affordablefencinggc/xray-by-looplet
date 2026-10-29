// E-15 (third slice): a preliminary as a percentage of the measured cost, and each preliminary item on the sealed quote and its PDF.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile, real clicks and key presses throughout.
// Estimate > Price a line with your own rate: "Synthetic fence" 7 each at 148.57 AUD, tax excluded 10% (1039.99).
// Preliminaries: "Site establishment" fixed 500.00 and "Scaffolding allowance" 3.33% of measured cost (1039.99 x 3.33% = 34.631667,
// rounded up to 34.64); a percentage item in AUD tax included is refused, as no measured line is in that group.
// Draft quote: Review quote for issue shows the preliminaries subtotal 534.64 with each item under it; Approve and Mark quote as issued.
// The sealed breakdown lists the items and totals 1732.09 (1574.63 + tax 157.46); after a reload it is the same; the issued quote
// PDF prints each item indented under its subtotal (read back with pdfjs).
//   node e15-percent-items.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `e15-items-red${tag ? "-" + tag : ""}.json` : "e15-items.json");
const evidence = makeEvidence({ schema: "xray.e15.percent-items/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/preliminaries.ts", "src/studio/pricing/PreliminariesSection.tsx", "src/studio/pricing/estimateComposition.ts", "src/studio/pricing/quotePdf.ts", "src/studio/pricing/priceBooks.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}
async function addTypedRate(page, description, quantity, rate) {
  const details = page.locator("details.price-typed-details");
  if (!(await details.evaluate((el) => el.open))) { await details.locator("summary").click(); await page.waitForFunction(() => document.querySelector("details.price-typed-details")?.open === true); }
  await typeText(page.getByLabel("What is it", { exact: true }), description);
  await typeText(page.getByLabel("Quantity", { exact: true }), quantity);
  await typeText(page.getByLabel("Unit", { exact: true }), "each");
  await typeText(page.getByLabel("Your rate for one unit (AUD)", { exact: true }), rate);
  await chooseByKeyboard(page.locator("label").filter({ hasText: "Is tax in that rate?" }).locator("select"), "exclusive");
  await typeText(page.getByLabel("Tax percent (optional)", { exact: true }), "10");
  await page.getByRole("button", { name: "Add priced line", exact: true }).click();
  await page.waitForTimeout(900);
}
/** Types one preliminary into the Add a preliminary form; figure is the amount or the percentage. */
async function addPreliminary(section, { label, kind, taxBasis, figure }) {
  await typeText(section.getByLabel("Preliminary label", { exact: true }), label);
  await chooseByKeyboard(section.getByLabel("Preliminary kind", { exact: true }), kind);
  await typeText(section.getByLabel("Preliminary currency", { exact: true }), "AUD");
  await chooseByKeyboard(section.getByLabel("Preliminary tax basis", { exact: true }), taxBasis);
  if (taxBasis === "exclusive") await typeText(section.getByLabel("Preliminary tax percent", { exact: true }), "10");
  await typeText(section.getByLabel(kind === "fixed" ? "Preliminary amount" : "Preliminary percent of measured cost", { exact: true }), figure);
  await typeText(section.getByLabel("Preliminary source", { exact: true }), "Synthetic allowance sheet");
  await section.getByLabel("Not already in measured rates", { exact: true }).check();
  await section.getByRole("button", { name: "Add preliminary", exact: true }).click(); await section.page().waitForTimeout(800);
}
const tableRows = (table) => table.locator("tbody tr").evaluateAll((els) => els.map((e) => [e.getAttribute("data-row-kind"), ...[...e.querySelectorAll("td")].map((td) => td.textContent.replace(/\s+/g, " ").trim())]));
const ITEMS = [["item", "of which: Site establishment (fixed)", "500.00"], ["item", "of which: Scaffolding allowance (3.33% of measured AUD 1039.99)", "34.64"]];
/** The PDF's text runs with their x position, read back with pdfjs. */
async function pdfRuns(bytes) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs"), task = getDocument({ data: new Uint8Array(bytes) }), doc = await task.promise, runs = [];
  for (let p = 1; p <= doc.numPages; p++) for (const item of (await (await doc.getPage(p)).getTextContent()).items) if ("str" in item && item.str.trim()) runs.push({ text: item.str, x: Math.round(item.transform[4]), y: Math.round(item.transform[5]), page: p });
  await task.destroy();
  return runs;
}

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.locator('form[aria-label="Price a line with your own rate"]').waitFor({ state: "visible" });
      await addTypedRate(page, "Synthetic fence", "7", "148.57");
      const section = page.locator('[aria-label="Preliminaries and site allowances"]');
      await section.getByRole("heading", { name: "Add a preliminary", exact: true }).scrollIntoViewIfNeeded();

      // 1. A fixed item and a percentage item.
      await addPreliminary(section, { label: "Site establishment", kind: "fixed", taxBasis: "exclusive", figure: "500" });
      await addPreliminary(section, { label: "Scaffolding allowance", kind: "percent-of-measured", taxBasis: "exclusive", figure: "3.33" });
      const card = clean(await section.locator('[data-preliminary="Scaffolding allowance"]').innerText()).replace(/\s+/g, " ");
      note("the-percentage-item-shows-its-amount-and-basis", card, card.includes("Scaffolding allowance: AUD 34.64") && card.includes("Percentage of measured cost: 3.33% of measured AUD 1039.99") && card.includes("tax excluded (10%)"));
      await section.locator('[data-preliminary="Scaffolding allowance"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "01-percentage-item.png", "Scaffolding allowance: AUD 34.64, 3.33% of measured AUD 1039.99, under Site establishment 500.00");

      const box = await section.getByLabel("Not already in measured rates", { exact: true }).boundingBox();
      note("the-declaration-checkbox-is-checkbox-sized", JSON.stringify(box), !!box && box.width <= 24 && box.height <= 24);
      // 2. A percentage with no measured lines in its group is refused.
      await addPreliminary(section, { label: "Hoarding allowance", kind: "percent-of-measured", taxBasis: "inclusive", figure: "2" });
      const refusal = clean(await section.locator("#preliminary-problems").innerText().catch(() => ""));
      note("a-percentage-of-an-empty-group-is-refused", refusal, refusal.includes("No measured lines are priced in AUD, tax included, so a percentage has nothing to apply to.") && (await section.locator('[data-preliminary="Hoarding allowance"]').count()) === 0);
      await section.locator("#preliminary-problems").scrollIntoViewIfNeeded(); await shot(page, vp.name, "02-empty-group-refused.png", "a 2% item in AUD tax included is refused: no measured line is in that group");

      // 3. Review the quote: the preliminaries subtotal with each item under it.
      const draft = page.locator('details[aria-label="Draft quote"]');
      await draft.locator("summary").first().scrollIntoViewIfNeeded(); await draft.locator("summary").first().click(); await page.waitForTimeout(300);
      await typeText(draft.getByLabel("Quote from", { exact: true }), "QA Fencing Co");
      await typeText(draft.getByLabel("Quote customer", { exact: true }), "QA customer");
      await typeText(draft.getByLabel("Quote reference", { exact: true }), "Q-E15-ITEMS");
      await draft.getByRole("button", { name: "Review quote for issue", exact: true }).click(); await page.waitForTimeout(800);
      const preview = draft.locator('[aria-label="Estimate breakdown AUD"]');
      await preview.scrollIntoViewIfNeeded();
      const reviewRows = await tableRows(preview);
      const prelim = reviewRows.findIndex((r) => r[1] === "Preliminaries and site allowances");
      note("the-review-lists-each-item-under-the-preliminaries-subtotal", JSON.stringify(reviewRows),
        prelim > 0 && reviewRows[prelim][2] === "534.64" && JSON.stringify(reviewRows.slice(prelim + 1, prelim + 3)) === JSON.stringify(ITEMS) && reviewRows.at(-1)[2] === "1732.09");
      const indent = await preview.locator('tr[data-row-kind="item"] td').first().evaluate((td) => getComputedStyle(td).paddingLeft);
      const plain = await preview.locator('tr[data-row-kind="subtotal"] td').first().evaluate((td) => getComputedStyle(td).paddingLeft);
      note("item-rows-are-indented-under-the-subtotal", `item ${indent}, subtotal ${plain}`, indent === "28px" && parseFloat(plain) < 28);
      await preview.scrollIntoViewIfNeeded(); await shot(page, vp.name, "03-review-breakdown-items.png", "Review quote for issue: Preliminaries 534.64 with Site establishment 500.00 and Scaffolding allowance 34.64 under it; total 1732.09");

      // 4. Seal it.
      await typeText(draft.getByLabel("Approved by", { exact: true }), "QA approver");
      await typeText(draft.getByLabel("Quote exclusions", { exact: true }), "None");
      await draft.getByRole("button", { name: "Mark quote as issued", exact: true }).click(); await page.waitForTimeout(1200);
      const sealed = page.locator('[aria-label="Sealed approval"]'); await sealed.waitFor({ timeout: 30000 });
      await sealed.locator('[aria-label="Estimate breakdown AUD"]').scrollIntoViewIfNeeded();
      const sealedRows = await tableRows(sealed.locator('[aria-label="Estimate breakdown AUD"]'));
      const sp = sealedRows.findIndex((r) => r[1] === "Preliminaries and site allowances");
      note("the-sealed-breakdown-lists-each-item-and-reconciles", JSON.stringify(sealedRows),
        sp > 0 && JSON.stringify(sealedRows.slice(sp + 1, sp + 3)) === JSON.stringify(ITEMS) && JSON.stringify(sealedRows.at(-1)) === JSON.stringify(["total", "Total AUD", "1732.09"]));
      await sealed.locator('[aria-label="Estimate breakdown AUD"]').scrollIntoViewIfNeeded(); await shot(page, vp.name, "04-sealed-breakdown-items.png", "the issued quote's sealed breakdown with both items under Preliminaries and site allowances");

      // 5. The issued quote PDF.
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download issued quote PDF", exact: true }).click()]);
      const bytes = readFileSync(await download.path());
      const runs = await pdfRuns(bytes), find = (text) => runs.find((r) => r.text.replace(/\s+/g, " ").trim() === text);
      const subtotal = find("Preliminaries and site allowances"), fixedRow = find("of which: Site establishment (fixed)"), pctRow = find("of which: Scaffolding allowance (3.33% of measured AUD 1039.99)");
      const amountAt = (row) => runs.find((r) => row && r.page === row.page && Math.abs(r.y - row.y) <= 1 && r.x > row.x + 100)?.text;
      const pdf = { subtotal, fixedRow, pctRow, amounts: [amountAt(subtotal), amountAt(fixedRow), amountAt(pctRow)] };
      note("the-issued-pdf-prints-each-item-indented-under-its-subtotal", JSON.stringify(pdf), !!subtotal && !!fixedRow && !!pctRow && fixedRow.x === subtotal.x + 12 && pctRow.x === subtotal.x + 12
        && fixedRow.y < subtotal.y && pctRow.y < fixedRow.y && JSON.stringify(pdf.amounts) === JSON.stringify(["AUD 534.64", "AUD 500.00", "AUD 34.64"]) && runs.some((r) => r.text.includes("AUD 1732.09")));
      evidence.exports.push({ viewport: vp.name, name: download.suggestedFilename(), bytes: bytes.length, check: "items read back from the PDF with pdfjs" });

      // 6. Reload.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
      const again = page.locator('[aria-label="Sealed approval"]');
      if (!(await again.count())) { await page.locator('details[aria-label="Issued quotes"] summary').first().click().catch(() => {}); await page.waitForTimeout(500); }
      const keptRows = await tableRows(page.locator('[aria-label="Sealed approval"] [aria-label="Estimate breakdown AUD"]'));
      note("after-a-reload-the-sealed-items-are-the-same", JSON.stringify(keptRows), JSON.stringify(keptRows) === JSON.stringify(sealedRows));
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource|get-session/.test(e));
      if (real.length) throw Error(`${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 700)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `E-15 items red run failed as expected: ${evidence.failure}` : "E-15 items red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`E-15 items PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
