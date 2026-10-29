// Draft quote total (chief, 2026-10-29, decision a): the draft quote PDF prints the composed estimate and the same total as the review and the
// sealed quote. Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile, real clicks and key presses throughout.
// Estimate: "Synthetic fence" 7 each at 148.57 AUD, tax excluded 10%; preliminaries Site establishment 500.00 and Scaffolding allowance 3.33%.
//   1. Review quote for issue: the breakdown totals AUD 1732.09.
//   2. Download draft quote PDF: read back with pdfjs, it is headed "Estimate - draft, not yet approved", lists both items and prints
//      "Total AUD 1732.09", with no measured-line totals; page 1 is drawn with pdf.js in the page and captured.
//   3. Mark quote as issued, Download issued quote PDF: "Approved estimate - Rev A" and the same Total AUD 1732.09; captured the same way.
//   node draft-quote-total.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `draft-total-red${tag ? "-" + tag : ""}.json` : "draft-total.json");
const evidence = makeEvidence({ schema: "xray.draft-quote-total/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/quotePdf.ts", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/estimateComposition.ts"] });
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
async function addPreliminary(section, { label, kind, figure }) {
  await typeText(section.getByLabel("Preliminary label", { exact: true }), label);
  await chooseByKeyboard(section.getByLabel("Preliminary kind", { exact: true }), kind);
  await typeText(section.getByLabel("Preliminary currency", { exact: true }), "AUD");
  await chooseByKeyboard(section.getByLabel("Preliminary tax basis", { exact: true }), "exclusive");
  await typeText(section.getByLabel("Preliminary tax percent", { exact: true }), "10");
  await typeText(section.getByLabel(kind === "fixed" ? "Preliminary amount" : "Preliminary percent of measured cost", { exact: true }), figure);
  await typeText(section.getByLabel("Preliminary source", { exact: true }), "Synthetic allowance sheet");
  await section.getByLabel("Not already in measured rates", { exact: true }).check();
  await section.getByRole("button", { name: "Add preliminary", exact: true }).click(); await section.page().waitForTimeout(800);
}
/** The PDF's text, read back with pdfjs, with runs of white space made single. */
async function pdfText(bytes) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs"), task = getDocument({ data: new Uint8Array(bytes) }), doc = await task.promise, parts = [];
  for (let p = 1; p <= doc.numPages; p++) parts.push((await (await doc.getPage(p)).getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join(" "));
  await task.destroy();
  return parts.join(" ").split(" ").filter(Boolean).join(" ");
}
/** Draws page 1 of the PDF with pdf.js in a page of the same origin and captures it, as a person opening the file would see it. */
async function capturePdf(context, bytes, vpName, file, kind) {
  const view = await context.newPage();
  await view.goto(baseUrl + "node_modules/pdfjs-dist/package.json", { waitUntil: "domcontentloaded" });
  await view.evaluate(async (b64) => {
    document.body.replaceChildren(); document.body.style.margin = "0"; document.body.style.background = "#7a7a7a";
    const lib = await import("/node_modules/pdfjs-dist/legacy/build/pdf.mjs");
    lib.GlobalWorkerOptions.workerSrc = "/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs";
    const doc = await lib.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }).promise, page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: (window.innerWidth - 24) / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement("canvas"); canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height); canvas.style.margin = "12px"; canvas.style.display = "block";
    document.body.append(canvas);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
  }, Buffer.from(bytes).toString("base64"));
  await shot(view, vpName, file, kind, view.locator("canvas"));
  await view.close();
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
      await addPreliminary(section, { label: "Site establishment", kind: "fixed", figure: "500" });
      await addPreliminary(section, { label: "Scaffolding allowance", kind: "percent-of-measured", figure: "3.33" });
      const draft = page.locator('details[aria-label="Draft quote"]');
      await draft.locator("summary").first().scrollIntoViewIfNeeded(); await draft.locator("summary").first().click(); await page.waitForTimeout(300);
      await typeText(draft.getByLabel("Quote from", { exact: true }), "QA Fencing Co");
      await typeText(draft.getByLabel("Quote customer", { exact: true }), "QA customer");
      await typeText(draft.getByLabel("Quote reference", { exact: true }), "Q-DRAFT");

      // 1. The review's total.
      await draft.getByRole("button", { name: "Review quote for issue", exact: true }).click(); await page.waitForTimeout(800);
      const reviewTotal = (await draft.locator('[aria-label="Estimate breakdown AUD"] tr[data-row-kind="total"] td').last().innerText()).trim();
      note("the-review-total", reviewTotal, reviewTotal === "1732.09");

      // 2. The draft PDF.
      const [draftDownload] = await Promise.all([page.waitForEvent("download"), draft.getByRole("button", { name: "Download draft quote PDF" }).click()]);
      const draftBytes = readFileSync(await draftDownload.path()), draftText = await pdfText(draftBytes);
      evidence.exports.push({ viewport: vp.name, name: draftDownload.suggestedFilename(), bytes: draftBytes.length, check: "text read back with pdfjs; page 1 drawn with pdf.js and captured" });
      await capturePdf(context, draftBytes, vp.name, "01-draft-pdf-page-1.png", "the draft quote PDF, page 1 (captured before the check, so a failing run shows what was printed), drawn with pdf.js: Estimate - draft, not yet approved, with the items and Total AUD 1732.09");
      const wanted = ["DRAFT QUOTE", "Estimate - draft, not yet approved", "Preliminaries and site allowances AUD 534.64", "of which: Site establishment (fixed) AUD 500.00",
        "of which: Scaffolding allowance (3.33% of measured AUD 1039.99) AUD 34.64", "Tax 10% (once, on the final net) AUD +157.46", "Total AUD 1732.09"];
      const missing = wanted.filter((w) => !draftText.includes(w));
      note("the-draft-pdf-prints-the-composed-breakdown-and-the-review-total", `missing ${JSON.stringify(missing)} | ${draftText.slice(draftText.indexOf("Synthetic fence"), draftText.indexOf("Notes") > 0 ? draftText.indexOf("Notes") : undefined)}`,
        missing.length === 0 && !draftText.includes("Subtotal (") && !draftText.includes("Total AUD 1143.99") && !draftText.includes("Approved estimate"));

      // 3. The sealed quote PDF: the same total.
      await typeText(draft.getByLabel("Approved by", { exact: true }), "QA approver");
      await typeText(draft.getByLabel("Quote exclusions", { exact: true }), "None");
      await draft.getByRole("button", { name: "Mark quote as issued", exact: true }).click(); await page.waitForTimeout(1200);
      await page.locator('[aria-label="Sealed approval"]').waitFor({ timeout: 30000 });
      const [issuedDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download issued quote PDF", exact: true }).click()]);
      const issuedBytes = readFileSync(await issuedDownload.path()), issuedText = await pdfText(issuedBytes);
      evidence.exports.push({ viewport: vp.name, name: issuedDownload.suggestedFilename(), bytes: issuedBytes.length, check: "text read back with pdfjs; page 1 drawn with pdf.js and captured" });
      note("the-sealed-pdf-prints-the-same-total", issuedText.slice(issuedText.indexOf("Approved estimate"), issuedText.indexOf("Exclusions") > 0 ? issuedText.indexOf("Exclusions") : undefined),
        issuedText.includes("Approved estimate - Rev A") && issuedText.includes("Total AUD 1732.09") && !issuedText.includes("Estimate - draft"));
      await capturePdf(context, issuedBytes, vp.name, "02-issued-pdf-page-1.png", "the issued quote PDF, page 1, drawn with pdf.js: Approved estimate - Rev A and the same Total AUD 1732.09");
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
if (red) { console.log(failure ? `Draft total red run failed as expected: ${evidence.failure}` : "Draft total red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Draft total PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
