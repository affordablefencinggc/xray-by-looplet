// Quote review total (chief, 2026-10-29): with preliminaries the review showed "AUD 1143.99 including AUD 104.00 tax", the measured lines
// only, above an estimate breakdown totalling 1732.09. Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile, real clicks and keys.
// Estimate > Price a line with your own rate: "Synthetic fence" 7 each at 148.57 AUD, tax excluded 10%. Draft quote > Review quote for issue:
//   1. measured lines only: the line total "AUD 1143.99 including AUD 104.00 tax" is shown and equals the breakdown total 1143.99; no note.
//   2. after adding Site establishment 500.00 and Scaffolding allowance 3.33% and reviewing again: no line total; the review says
//      "These are the measured lines only. The total to approve is the estimate breakdown below." and the breakdown total is 1732.09.
//   node quote-review-total.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `review-total-red${tag ? "-" + tag : ""}.json` : "review-total.json");
const evidence = makeEvidence({ schema: "xray.quote-review-total/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/estimateComposition.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const NOTE = "These are the measured lines only. The total to approve is the estimate breakdown below.";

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
/** What the review shows: the line totals under the line table, the lines-only note, and the breakdown total. */
async function review(page) {
  const draft = page.locator('details[aria-label="Draft quote"]');
  await draft.getByRole("button", { name: "Review quote for issue", exact: true }).click(); await page.waitForTimeout(800);
  const summary = draft.locator('[aria-label="Quote to issue"]'); await summary.waitFor({ timeout: 15000 });
  await summary.scrollIntoViewIfNeeded();
  const lineTotals = await summary.locator(":scope > p").evaluateAll((els) => els.map((e) => e.textContent.replace(/\s+/g, " ").trim()).filter((t) => /including .* tax|^AUD /.test(t)));
  const note = (await summary.locator("[data-lines-only]").count()) ? (await summary.locator("[data-lines-only]").innerText()).trim() : null;
  const total = (await draft.locator('[aria-label="Estimate breakdown AUD"] tr[data-row-kind="total"] td').last().innerText()).trim();
  return { lineTotals, note, total };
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
      const draft = page.locator('details[aria-label="Draft quote"]');
      await draft.locator("summary").first().scrollIntoViewIfNeeded(); await draft.locator("summary").first().click(); await page.waitForTimeout(300);
      await typeText(draft.getByLabel("Quote from", { exact: true }), "QA Fencing Co");
      await typeText(draft.getByLabel("Quote customer", { exact: true }), "QA customer");
      await typeText(draft.getByLabel("Quote reference", { exact: true }), "Q-REVIEW");

      // 1. Measured lines only: the line total is the estimate total.
      const plain = await review(page);
      note("measured-lines-only-the-line-total-is-shown-and-is-the-estimate", JSON.stringify(plain),
        JSON.stringify(plain.lineTotals) === JSON.stringify(["AUD 1143.99 \u00b7 including AUD 104.00 tax (subtotal 1039.99)"]) && plain.note === null && plain.total === "1143.99");
      await draft.locator('[aria-label="Quote to issue"]').scrollIntoViewIfNeeded(); await shot(page, vp.name, "01-lines-only-total-shown.png", "measured lines only: AUD 1143.99 under the line table, the same as the breakdown total");

      // 2. With preliminaries: the line total is not the estimate, so it is not shown, and the review says so.
      const section = page.locator('[aria-label="Preliminaries and site allowances"]');
      await addPreliminary(section, { label: "Site establishment", kind: "fixed", figure: "500" });
      await addPreliminary(section, { label: "Scaffolding allowance", kind: "percent-of-measured", figure: "3.33" });
      const withPrelims = await review(page);
      note("with-preliminaries-the-line-total-is-hidden-and-the-review-says-why", JSON.stringify(withPrelims),
        withPrelims.lineTotals.length === 0 && withPrelims.note === NOTE && withPrelims.total === "1732.09");
      await draft.locator('[aria-label="Quote to issue"]').scrollIntoViewIfNeeded(); await shot(page, vp.name, "02-preliminaries-lines-only-note.png", "with preliminaries: no line total; the note says these are the measured lines only and the breakdown below totals 1732.09");
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource|get-session/.test(e));
      if (real.length) throw Error(`${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 600)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Review total red run failed as expected: ${evidence.failure}` : "Review total red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Review total PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
