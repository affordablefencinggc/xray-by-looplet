// E-14 (third slice): a typed forecast of the final cost and its variance against the approved total.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile, real clicks and key presses throughout.
// Estimate: "Synthetic fence" 7 each at 148.57 AUD, tax excluded 10%; draft quote Q-E14 approved and issued (sealed total AUD 1143.99).
// Variations and cost to complete: "Extra gate" +200.00 approved (approved total 1343.99); cost "Posts delivered" 450.00.
//   Forecast 1: 1100.00 to complete: forecast final 1550.00, variance -206.01, over the approved total (alert).
//   Forecast 2: 800.00 to complete: forecast final 1250.00, variance 93.99, within; forecast 1 kept under Earlier forecasts.
//   Cost "Labour week 2" 300.00: cost to date 750.00; the forecast stays 1250.00 and says 1 cost has been recorded since it.
//   After a reload the same.
//   node e14-forecast.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `e14-forecast-red${tag ? "-" + tag : ""}.json` : "e14-forecast.json");
const evidence = makeEvidence({ schema: "xray.e14.forecast/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/costControl.ts", "src/studio/pricing/CostControlSection.tsx", "src/studio/pricing/priceBooks.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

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
async function recordCost(section, label, amount, ddmmyyyy, source) {
  await typeText(section.getByLabel("Cost label", { exact: true }), label);
  await typeText(section.getByLabel("Cost amount", { exact: true }), amount);
  await typeDate(section.getByLabel("Cost date", { exact: true }), ddmmyyyy);
  await typeText(section.getByLabel("Cost source", { exact: true }), source);
  await section.getByRole("button", { name: "Record cost", exact: true }).click(); await section.page().waitForTimeout(800);
}
async function recordForecast(section, etc, ddmmyyyy, basis) {
  await typeText(section.getByLabel("Estimate to complete", { exact: true }), etc);
  await typeDate(section.getByLabel("Forecast as of", { exact: true }), ddmmyyyy);
  await typeText(section.getByLabel("Forecast basis", { exact: true }), basis);
  await typeText(section.getByLabel("Forecast by", { exact: true }), "QA estimator");
  await section.getByRole("button", { name: "Record forecast", exact: true }).click(); await section.page().waitForTimeout(800);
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
      await typeText(draft.getByLabel("Quote reference", { exact: true }), "Q-E14");
      await draft.getByRole("button", { name: "Review quote for issue", exact: true }).click(); await page.waitForTimeout(800);
      await typeText(draft.getByLabel("Approved by", { exact: true }), "QA approver");
      await typeText(draft.getByLabel("Quote exclusions", { exact: true }), "None");
      await draft.getByRole("button", { name: "Mark quote as issued", exact: true }).click(); await page.waitForTimeout(1200);
      const section = page.locator('[aria-label="Variations and cost to complete"]'); await section.waitFor({ timeout: 30000 });
      note("setup-sealed-quote-is-the-original-budget", JSON.stringify(await facts(section)), (await facts(section))["Original budget (sealed)"] === "AUD 1143.99");

      // Setup: an approved variation and a cost.
      await typeText(section.getByLabel("Variation label", { exact: true }), "Extra gate");
      await typeText(section.getByLabel("Variation amount", { exact: true }), "200.00");
      await typeText(section.getByLabel("Variation reason", { exact: true }), "Client added a second gate");
      await typeText(section.getByLabel("Variation source", { exact: true }), "Synthetic request R-1");
      await section.getByRole("button", { name: "Propose variation", exact: true }).click(); await page.waitForTimeout(800);
      await typeText(section.getByLabel("Decided by for Extra gate", { exact: true }), "QA approver");
      await typeText(section.getByLabel("Decision source for Extra gate", { exact: true }), "Synthetic variation order VO-1");
      await section.getByRole("button", { name: "Approve Extra gate", exact: true }).click(); await page.waitForTimeout(800);
      await recordCost(section, "Posts delivered", "450.00", "10012027", "Synthetic invoice INV-100");
      await section.locator("[data-reconciliation]").scrollIntoViewIfNeeded(); let f = await facts(section);
      note("setup-approved-total-and-cost-to-date", JSON.stringify(f), f["Approved total"] === "1343.99" && f["Cost to date"] === "450.00" && f["Forecast final cost"] === "No forecast yet");

      // 1. A forecast over the approved total.
      await recordForecast(section, "1100.00", "20012027", "Remaining panels and labour, site meeting 20 Jan");
      await section.locator("[data-reconciliation]").scrollIntoViewIfNeeded(); f = await facts(section);
      const basisLine = clean(await section.locator("[data-forecast-basis]").innerText());
      const alert = clean(await section.locator('[role="alert"]').filter({ hasText: "forecast final cost" }).innerText().catch(() => ""));
      note("a-forecast-over-the-approved-total-is-shown-and-flagged", `${JSON.stringify(f)} | ${basisLine} | ${alert}`,
        f["Forecast final cost"] === "1550.00" && f["Forecast variance"] === "-206.01 (over the approved total)" && f["Cost to complete"] === "893.99"
        && basisLine === "Forecast as of 2027-01-20 by QA estimator: cost to date then 450.00 + estimate to complete 1100.00 = 1550.00. Basis: Remaining panels and labour, site meeting 20 Jan"
        && alert === "The forecast final cost is above the approved total by 206.01.");
      await section.locator("[data-reconciliation]").scrollIntoViewIfNeeded(); await shot(page, vp.name, "01-forecast-over.png", "forecast 1100.00 to complete: forecast final 1550.00, variance -206.01 over the approved total 1343.99, with the alert");

      // 2. A second forecast within it; the first is kept.
      await recordForecast(section, "800.00", "27012027", "Second gate priced by the supplier");
      await section.locator("[data-reconciliation]").scrollIntoViewIfNeeded(); f = await facts(section);
      const earlier = clean(await section.locator("details").filter({ hasText: "Earlier forecasts" }).locator("summary").innerText().catch(() => ""));
      note("the-latest-forecast-counts-and-the-earlier-one-is-kept", `${JSON.stringify(f)} | ${earlier}`,
        f["Forecast final cost"] === "1250.00" && f["Forecast variance"] === "93.99 (within the approved total)" && earlier === "Earlier forecasts (1)"
        && (await section.locator('[role="alert"]').filter({ hasText: "forecast final cost" }).count()) === 0);
      await section.locator("[data-reconciliation]").scrollIntoViewIfNeeded(); await shot(page, vp.name, "02-forecast-within.png", "forecast 800.00 to complete: final 1250.00, variance 93.99 within; Earlier forecasts (1)");

      // 3. A cost after the forecast is flagged, not counted twice.
      await recordCost(section, "Labour week 2", "300.00", "31012027", "Synthetic timesheet TS-2");
      await section.locator("[data-reconciliation]").scrollIntoViewIfNeeded(); f = await facts(section);
      const stale = clean(await section.locator("[data-forecast-stale]").innerText().catch(() => ""));
      note("a-later-cost-is-flagged-and-the-forecast-stays-as-recorded", `${JSON.stringify(f)} | ${stale}`,
        f["Cost to date"] === "750.00" && f["Forecast final cost"] === "1250.00" && stale === "1 cost has been recorded since this forecast and is not in it. Record a new forecast to include it.");
      await section.locator("[data-forecast-stale]").scrollIntoViewIfNeeded(); await shot(page, vp.name, "03-cost-since-forecast.png", "a 300.00 cost after the forecast: cost to date 750.00, forecast still 1250.00, with the note to record a new forecast");

      // 4. Reload.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
      const again = page.locator('[aria-label="Variations and cost to complete"]'); await again.waitFor({ timeout: 30000 });
      const kept = await facts(again);
      note("after-a-reload-the-same", JSON.stringify(kept), JSON.stringify(kept) === JSON.stringify(f) && (await again.locator("[data-forecast-stale]").count()) === 1);
      await again.locator("[data-reconciliation]").scrollIntoViewIfNeeded(); await shot(page, vp.name, "04-after-reload.png", "after a reload: the same figures and note");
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
if (red) { console.log(failure ? `E-14 forecast red run failed as expected: ${evidence.failure}` : "E-14 forecast red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`E-14 forecast PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
