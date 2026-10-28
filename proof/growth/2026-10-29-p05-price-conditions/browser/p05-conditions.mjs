// P-05: pack size, stock and delivery stay explicit on supplier rates. Headless Chromium, both sizes, fresh profile.
// Estimate > Import price sheet with the synthetic CSV fixture (three rates; the rail states only its lead time).
// Every step after choosing the file uses real clicks and key presses; choosing the file uses the file input, as a person would through the dialog.
// The column matching suggests the three condition columns, the preview shows each rate's conditions with "not stated" for blanks,
// the saved book's rate table shows them, and two priced lines carry them. A reload keeps them.
//   node p05-conditions.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `p05-red${tag ? "-" + tag : ""}.json` : "p05.json");
const fixture = "proof/growth/2026-10-29-p05-price-conditions/fixture/p05-synthetic-supplier.csv";
const evidence = makeEvidence({ schema: "xray.p05.price-conditions/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { csv: fixture },
  sourcePaths: ["src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const POST = "Pack: Bundle of 10 | Stock: In stock | Delivery: Included within 20 km";
const RAIL = "Pack: not stated | Stock: 5 working days | Delivery: not stated";
const SCREW = "Pack: Box of 500 | Stock: not stated | Delivery: Pickup only";

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}
const conditionsIn = (scope) => scope.locator("[data-price-conditions]").evaluateAll((els) => els.map((e) => e.getAttribute("data-price-conditions")));
const mapped = (section, label) => section.locator("label").filter({ hasText: label }).locator("select").first().inputValue();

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
      const section = page.locator('section[aria-label="Project price books"]'); await section.waitFor({ timeout: 60000 });
      await section.getByRole("button", { name: "Import price sheet" }).click();
      await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixture));
      await page.waitForTimeout(600);
      await typeText(section.getByLabel("Price book name", { exact: true }), "P-05 synthetic supplier");
      await typeText(section.getByLabel("Supplier", { exact: true }), "Synthetic supplier P05");
      await chooseByKeyboard(section.locator("label:has-text('Tax basis') select"), "exclusive");
      await typeText(section.getByLabel("Tax percent (optional)", { exact: true }), "10");
      // A date input takes its segments by keyboard in the browser's locale order (this profile: day, month, year).
      const dateInput = section.getByLabel("Effective date", { exact: true });
      await dateInput.scrollIntoViewIfNeeded(); await dateInput.focus(); await dateInput.pressSequentially("29102026", { delay: 5 });
      note("effective-date-typed", await dateInput.inputValue(), (await dateInput.inputValue()) === "2026-10-29");
      await typeText(section.getByLabel("Source reference", { exact: true }), "Synthetic P-05 fixture");
      const suggested = { pack: await mapped(section, "Pack size (optional)"), stock: await mapped(section, "Stock or lead time (optional)"), delivery: await mapped(section, "Delivery (optional)") };
      note("condition-columns-are-suggested-from-their-headings", JSON.stringify(suggested), suggested.pack === "4" && suggested.stock === "5" && suggested.delivery === "6");
      const preview = (await conditionsIn(section)).map(clean);
      note("the-preview-shows-each-rate-s-conditions", JSON.stringify(preview), JSON.stringify(preview) === JSON.stringify([POST, RAIL, SCREW]));
      await section.locator("[data-price-conditions]").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "01-import-preview-conditions.png", "import preview: Pack, stock and delivery column, with not stated for the blank cells");
      await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
      await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);

      await section.getByRole("button", { name: /^Library/ }).click();
      const card = section.locator("article", { hasText: "P-05 synthetic supplier" });
      await card.getByText(/^Browse \d+ rates/).click(); await page.waitForTimeout(250);
      const library = (await conditionsIn(card)).map(clean);
      note("the-saved-book-shows-the-conditions", JSON.stringify(library), JSON.stringify(library) === JSON.stringify([POST, RAIL, SCREW]));
      await card.locator("[data-price-conditions]").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "02-library-rates-conditions.png", "the saved book's rates with their pack, stock and delivery");
      for (const [index, quantity] of [[0, "12"], [1, "30"]]) {
        await section.getByRole("button", { name: /^Library/ }).click();
        const again = section.locator("article", { hasText: "P-05 synthetic supplier" });
        if (!(await again.getByRole("button", { name: "Use rate" }).first().isVisible())) { await again.getByText(/^Browse \d+ rates/).click(); await page.waitForTimeout(250); }
        await again.getByRole("button", { name: "Use rate" }).nth(index).click(); await page.waitForTimeout(400);
        await typeText(section.getByLabel("Quantity (ea)", { exact: true }), quantity);
        await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(900);
      }
      await section.getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(400);
      const lines = (await section.locator("article.price-book-card [data-price-conditions]").evaluateAll((els) => els.map((e) => e.textContent))).map(clean);
      note("each-priced-line-carries-its-rate-s-conditions", JSON.stringify(lines), JSON.stringify(lines) === JSON.stringify([POST, RAIL]));
      await section.locator("article.price-book-card [data-price-conditions]").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "03-priced-lines-conditions.png", "two priced lines, each showing its supplier's pack, stock and delivery");

      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      const after = page.locator('section[aria-label="Project price books"]'); await after.waitFor({ timeout: 60000 });
      await after.getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(400);
      const reloaded = (await after.locator("article.price-book-card [data-price-conditions]").evaluateAll((els) => els.map((e) => e.textContent))).map(clean);
      note("after-a-reload-the-priced-lines-keep-their-conditions", JSON.stringify(reloaded), JSON.stringify(reloaded) === JSON.stringify([POST, RAIL]));
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource/.test(e));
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
if (red) { console.log(failure ? `P-05 red run failed as expected: ${evidence.failure}` : "P-05 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`P-05 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
