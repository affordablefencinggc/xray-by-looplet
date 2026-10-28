// E-14 Chrome QA finding (2026-10-28): cost control took only the first AUD group of a sealed quote with an AUD 1650.00 tax-excluded group and an AUD
// 3000.00 tax-included group. Headless Chromium, real clicks and keys, both sizes, fresh profile. The quote is made through the app's own forms
// (Estimate > Price a line with your own rate, twice; Prepare a draft quote PDF > Review quote for issue > Approve and seal > Mark quote as issued),
// following the Chrome QA harness on feature/chrome-checklist-audit. Then: the cost-control baseline is 4650.00 with both parts shown; a 1000.00 cost
// gives 3650.00 to complete; a reload keeps it.
//   node e14-groups.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `e14-red${tag ? "-" + tag : ""}.json` : "e14.json");
const evidence = makeEvidence({ schema: "xray.e14.groups/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/costControl.ts", "src/studio/pricing/CostControlSection.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}
async function addTypedRate(page, { description, rate, basis }) {
  const details = page.locator("details.price-typed-details");
  if (!(await details.evaluate((el) => el.open))) { await details.locator("summary").click(); await page.waitForFunction(() => document.querySelector("details.price-typed-details")?.open === true); }
  await typeText(page.getByLabel("What is it", { exact: true }), description);
  await typeText(page.getByLabel("Quantity", { exact: true }), "1");
  await typeText(page.getByLabel("Unit", { exact: true }), "each");
  await typeText(page.getByLabel("Your rate for one unit (AUD)", { exact: true }), rate);
  await chooseByKeyboard(page.locator("label").filter({ hasText: "Is tax in that rate?" }).locator("select"), basis);
  await typeText(page.getByLabel("Tax percent (optional)", { exact: true }), "10");
  await page.getByRole("button", { name: "Add priced line", exact: true }).click();
  await page.getByRole("heading", { name: description, exact: true }).waitFor({ state: "visible" });
}
async function issueQuote(page, reference) {
  const details = page.locator('details[aria-label="Draft quote"]');
  await details.scrollIntoViewIfNeeded();
  if (!(await details.evaluate((el) => el.open))) { await details.locator("summary").click(); await page.waitForFunction(() => document.querySelector('details[aria-label="Draft quote"]')?.open === true); }
  await typeText(page.getByLabel("Quote from", { exact: true }), "QA Example Estimating");
  await typeText(page.getByLabel("Quote customer", { exact: true }), "Synthetic QA Client");
  await typeText(page.getByLabel("Quote reference", { exact: true }), reference);
  await typeText(page.getByLabel("Quote site address", { exact: true }), "Synthetic Test Site");
  await page.getByRole("button", { name: "Review quote for issue", exact: true }).click();
  await page.getByRole("heading", { name: "Approve and seal", exact: true }).waitFor({ state: "visible" });
  await typeText(page.getByLabel("Approved by", { exact: true }), "Synthetic Approver");
  await typeText(page.getByLabel("Revision label", { exact: true }), "Rev M");
  await typeText(page.getByLabel("Quote exclusions", { exact: true }), "None");
  await page.getByRole("button", { name: "Mark quote as issued", exact: true }).click();
  await page.waitForFunction((ref) => Object.values(localStorage).some((v) => { try { return (JSON.parse(v).issuedQuotes ?? []).some((q) => q.reference === ref); } catch { return false; } }), reference);
}
const facts = async (page) => {
  await page.locator('[aria-label="Variations and cost to complete"]').scrollIntoViewIfNeeded();
  return page.locator("dl.price-facts[data-reconciliation]").evaluate((dl) => Object.fromEntries([...dl.querySelectorAll("div")].map((d) => [d.querySelector("dt")?.innerText.trim(), d.querySelector("dd")?.innerText.trim()])));
};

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
      await addTypedRate(page, { description: "QA plus-tax line", rate: "1500", basis: "exclusive" });
      await addTypedRate(page, { description: "QA tax-included line", rate: "3000", basis: "inclusive" });
      const reference = `QA-E14-MIX-${vp.name}`;
      await issueQuote(page, reference);
      const groups = await page.evaluate((ref) => { for (const v of Object.values(localStorage)) { try { const q = (JSON.parse(v).issuedQuotes ?? []).find((x) => x.reference === ref); if (q) return q.seal.composed.groups.map((g) => [g.currency, g.taxBasis, g.total]); } catch { /* not a library */ } } return null; }, reference);
      note("the-sealed-quote-has-two-aud-groups", JSON.stringify(groups), JSON.stringify(groups) === JSON.stringify([["AUD", "exclusive", "1650.00"], ["AUD", "inclusive", "3000.00"]]));
      let f = await facts(page);
      note("the-original-budget-is-both-groups-with-the-parts-shown", JSON.stringify(f), f["Original budget (sealed)"] === "AUD 4650.00 (1650.00 tax excluded (10%) + 3000.00 tax included)" && f["Cost to complete"] === "4650.00");
      await page.locator("dl.price-facts[data-reconciliation]").scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "01-original-budget-both-groups.png", "cost control: original budget AUD 4650.00 made of 1650.00 tax excluded and 3000.00 tax included");
      const cost = page.locator('[aria-label="Variations and cost to complete"]');
      await typeText(cost.getByLabel("Cost label", { exact: true }), "Synthetic posts");
      await typeText(cost.getByLabel("Cost amount", { exact: true }), "1000");
      await cost.getByLabel("Cost date", { exact: true }).fill("2027-01-06");
      await typeText(cost.getByLabel("Cost source", { exact: true }), "Synthetic invoice 1");
      await cost.getByRole("button", { name: "Record cost", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[data-cost="Synthetic posts"]') !== null);
      f = await facts(page);
      note("a-cost-reduces-the-whole-budget", JSON.stringify(f), f["Cost to date"] === "1000.00" && f["Cost to complete"] === "3650.00");
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
      f = await facts(page);
      note("kept-after-a-reload", JSON.stringify(f), f["Original budget (sealed)"].startsWith("AUD 4650.00") && f["Cost to complete"] === "3650.00");
      await page.locator("dl.price-facts[data-reconciliation]").scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "02-after-cost-and-reload.png", "after a 1000.00 cost and a reload: 3650.00 to complete against the 4650.00 budget");
      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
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
if (red) { console.log(failure ? `E-14 red run failed as expected: ${evidence.failure}` : "E-14 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`E-14 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
