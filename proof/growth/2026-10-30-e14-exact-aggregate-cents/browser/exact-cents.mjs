// Codex A finding 14 (E-14): aggregate cents must never become unsafe JavaScript numbers.
// Headless Chromium at desktop 1280x800 and tablet 834x1112, a fresh profile per viewport, real clicks and key presses throughout.
// Setup: "Synthetic fence" 7 each at AUD 148.57, tax excluded 10%; draft quote Q-E14X approved and issued (sealed original budget AUD 1143.99).
// The finding's own input, typed into Variations and cost to complete the way a person does: 91 costs of AUD 999999999999.99 (each within the 12-digit
// amount schema; 91 of the 5,000 events allowed), then a forecast of 0.00 to complete. Together they are 9099999999999909 cents, past
// Number.MAX_SAFE_INTEGER (9007199254740991).
// Checks: cost to date and forecast final cost 90999999999999.09; cost to complete and forecast variance -90999999998855.10 (over the approved total);
// the quote hash line never says DOES NOT RECONCILE; the same after a reload. Before the fix the independent check refused the reconciliation.
//   node exact-cents.mjs [http://127.0.0.1:8125/] [--expect-red]   (red: run with costControl.ts from before 30fab33e2 in the working tree)
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const COSTS = 91, AMOUNT = "999999999999.99";
const resultPath = join(import.meta.dirname, red ? "exact-cents.red.json" : "exact-cents.json");
const evidence = makeEvidence({ schema: "xray.e14-exact-aggregate-cents/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/costControl.ts", "src/studio/pricing/CostControlSection.tsx", "src/studio/pricing/priceBooks.ts"] });
const shot = shotWriter({ packageDir, evidence, red });

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function typeDate(locator, ddmmyyyy) { await locator.scrollIntoViewIfNeeded(); await locator.focus(); await locator.pressSequentially(ddmmyyyy, { delay: 5 }); }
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
const facts = (section) => section.locator("[data-reconciliation] > div").evaluateAll((els) => Object.fromEntries(els.map((d) => [d.querySelector("dt").textContent.trim(), d.querySelector("dd").textContent.replace(/\s+/g, " ").trim()])));
const hashLine = async (section) => clean(await section.locator("p", { hasText: "Quote hash" }).innerText()).replace(/\s+/g, " ");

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
      await typeText(draft.getByLabel("Quote reference", { exact: true }), "Q-E14X");
      await draft.getByRole("button", { name: "Review quote for issue", exact: true }).click(); await page.waitForTimeout(800);
      await typeText(draft.getByLabel("Approved by", { exact: true }), "QA approver");
      await typeText(draft.getByLabel("Quote exclusions", { exact: true }), "None");
      await draft.getByRole("button", { name: "Mark quote as issued", exact: true }).click(); await page.waitForTimeout(1200);
      const section = page.locator('[aria-label="Variations and cost to complete"]'); await section.waitFor({ timeout: 30000 });
      note("setup-sealed-quote-is-the-original-budget", JSON.stringify(await facts(section)), (await facts(section))["Original budget (sealed)"] === "AUD 1143.99");

      // 91 costs of AUD 999999999999.99, each typed and recorded.
      const started = Date.now();
      for (let i = 1; i <= COSTS; i++) {
        await typeText(section.getByLabel("Cost label", { exact: true }), `Synthetic cost ${i}`);
        await typeText(section.getByLabel("Cost amount", { exact: true }), AMOUNT);
        await typeDate(section.getByLabel("Cost date", { exact: true }), "10012027");
        await typeText(section.getByLabel("Cost source", { exact: true }), `Synthetic invoice INV-${i}`);
        await section.getByRole("button", { name: "Record cost", exact: true }).click();
        await page.waitForFunction((n) => document.querySelectorAll('[aria-label="Variations and cost to complete"] [data-cost]').length === n, i, { timeout: 30000 });
      }
      note("ninety-one-costs-recorded-through-the-form", `${await section.locator("[data-cost]").count()} cost lines in ${Math.round((Date.now() - started) / 1000)} s`, (await section.locator("[data-cost]").count()) === COSTS);
      await typeText(section.getByLabel("Estimate to complete", { exact: true }), "0");
      await typeDate(section.getByLabel("Forecast as of", { exact: true }), "20012027");
      await typeText(section.getByLabel("Forecast basis", { exact: true }), "Work complete, final invoices in");
      await typeText(section.getByLabel("Forecast by", { exact: true }), "QA estimator");
      await section.getByRole("button", { name: "Record forecast", exact: true }).click(); await page.waitForTimeout(1000);

      await section.locator("[data-reconciliation]").scrollIntoViewIfNeeded();
      const f = await facts(section), hash = await hashLine(section);
      await shot(page, vp.name, "01-reconciliation-exact.png", "after 91 costs of AUD 999999999999.99 and a forecast of 0.00 to complete: the reconciliation figures");
      await section.locator("p", { hasText: "Quote hash" }).scrollIntoViewIfNeeded();
      await shot(page, vp.name, "02-quote-hash-line.png", "the quote hash line under the figures: it says DOES NOT RECONCILE when the independent check refuses the reconciliation");
      note("the-figures-are-exact-to-the-cent", JSON.stringify(f), f["Approved total"] === "1143.99" && f["Cost to date"] === "90999999999999.09" && f["Cost to complete"] === "-90999999998855.10"
        && f["Forecast final cost"] === "90999999999999.09" && f["Forecast variance"] === "-90999999998855.10 (over the approved total)");
      note("the-independent-check-reconciles", hash, hash.startsWith("Quote hash") && !hash.includes("DOES NOT RECONCILE"));

      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
      const again = page.locator('[aria-label="Variations and cost to complete"]'); await again.waitFor({ timeout: 30000 });
      const kept = await facts(again), keptHash = await hashLine(again);
      await again.locator("[data-reconciliation]").scrollIntoViewIfNeeded(); await shot(page, vp.name, "03-after-reload.png", "after a reload: the same figures");
      note("after-a-reload-the-same-and-it-reconciles", `${JSON.stringify(kept)} | ${keptHash}`, JSON.stringify(kept) === JSON.stringify(f) && !keptHash.includes("DOES NOT RECONCILE") && (await again.locator("[data-cost]").count()) === COSTS);
      await context.close(); context = null;
      const real = errors.filter((e) => !/pricing-research|Failed to load resource|get-session/.test(e));
      note("no-browser-errors", real.slice(0, 3).join(" | ") || "none", real.length === 0);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page && context) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 900)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) {
  const everyViewportRed = evidence.runs.length === viewports.length && evidence.walks.every((w) => w.failure);
  console.log(everyViewportRed ? `Exact cents red run failed as expected at both sizes: ${evidence.failure.slice(0, 700)}` : "Exact cents red run did NOT fail at every viewport");
  process.exitCode = everyViewportRed ? 0 : 1;
} else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Exact cents PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
