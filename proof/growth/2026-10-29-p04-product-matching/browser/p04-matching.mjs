// P-04: a different grade, size or finish cannot silently substitute the requested item. Headless Chromium, both sizes, fresh profile.
// Estimate > Import price sheet with a synthetic steel schedule (C450 post, C350 post, post per metre). Requested items and product
// matching: "Fence post", 24 ea, grade C450, size 65x65x2.5, finish Galvanised. The C350 post is refused (grade differs); the C450 post
// with no finish stated is refused (not stated); the C450 post with the finish stated is accepted. A reload keeps the match.
// Every step after choosing the file uses real clicks and key presses.
//   node p04-matching.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `p04-red${tag ? "-" + tag : ""}.json` : "p04.json");
const fixture = "proof/growth/2026-10-29-p04-product-matching/fixture/p04-synthetic-steel.csv";
const evidence = makeEvidence({ schema: "xray.p04.product-matching/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { csv: fixture },
  sourcePaths: ["src/studio/pricing/procurement.ts", "src/studio/pricing/procurementActions.ts", "src/studio/pricing/ProcurementSection.tsx", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); if (value === "") await locator.press("Delete"); else await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}
const optionValue = (select, text) => select.evaluate((el, t) => [...el.options].find((o) => o.text.includes(t))?.value ?? "", text);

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
      const books = page.locator('section[aria-label="Project price books"]'); await books.waitFor({ timeout: 60000 });
      await books.getByRole("button", { name: "Import price sheet" }).click();
      await books.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixture));
      await page.waitForTimeout(600);
      await typeText(books.getByLabel("Price book name", { exact: true }), "P-04 synthetic steel");
      await typeText(books.getByLabel("Supplier", { exact: true }), "Synthetic steel supplier");
      await chooseByKeyboard(books.locator("label:has-text('Tax basis') select"), "exclusive");
      await typeText(books.getByLabel("Tax percent (optional)", { exact: true }), "10");
      const date = books.getByLabel("Effective date", { exact: true }); await date.scrollIntoViewIfNeeded(); await date.focus(); await date.pressSequentially("29102026", { delay: 5 });
      await typeText(books.getByLabel("Source reference", { exact: true }), "Synthetic P-04 schedule");
      await books.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
      await books.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
      note("steel-schedule-saved", "3 synthetic rates");

      await books.getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(400);
      const section = page.locator('[aria-label="Requested items and product matching"]'); await section.scrollIntoViewIfNeeded();
      await typeText(section.getByLabel("Requested item", { exact: true }), "Fence post");
      await typeText(section.getByLabel("Requested quantity", { exact: true }), "24");
      await typeText(section.getByLabel("Requested unit", { exact: true }), "ea");
      await typeText(section.getByLabel("Required grade", { exact: true }), "C450");
      await typeText(section.getByLabel("Required size", { exact: true }), "65x65x2.5");
      await typeText(section.getByLabel("Required finish", { exact: true }), "Galvanised");
      await section.getByRole("button", { name: "Add requested item" }).click(); await page.waitForTimeout(800);
      const required = await section.locator("[data-requested-item='Fence post'] [data-required]").getAttribute("data-required");
      note("requested-item-states-its-requirements", required, required === "Grade: C450 \u00b7 Size: 65x65x2.5 \u00b7 Finish: Galvanised");

      const item = section.getByLabel("Item to match", { exact: true }), rate = section.getByLabel("Supplier rate", { exact: true });
      await chooseByKeyboard(item, await optionValue(item, "Fence post"));
      await chooseByKeyboard(rate, await optionValue(rate, "SHS-350"));
      await typeText(section.getByLabel("Supplier states grade", { exact: true }), "C350");
      await typeText(section.getByLabel("Supplier states size", { exact: true }), "65x65x2.5");
      await typeText(section.getByLabel("Supplier states finish", { exact: true }), "Galvanised");
      await typeText(section.getByLabel("Checked by", { exact: true }), "QA estimator");
      await section.getByRole("button", { name: "Check match" }).click(); await page.waitForTimeout(300);
      let problems = clean(await section.locator("[data-match-problems]").innerText().catch(() => ""));
      let accept = section.getByRole("button", { name: "Accept match" });
      note("a-different-grade-is-refused", `${problems} | accept enabled: ${await accept.isEnabled()} | grade row: ${await section.locator('[data-attribute="grade"]').getAttribute("data-status")}`,
        problems.includes("Grade differs: requested C450, offered C350.") && !(await accept.isEnabled()) && (await section.locator('[data-attribute="grade"]').getAttribute("data-status")) === "differs");
      await section.locator('[aria-label="Match check"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await shot(page, vp.name, "01-grade-differs-refused.png", "the C350 post checked against a C450 requirement: Grade differs, Accept match disabled");

      await chooseByKeyboard(rate, await optionValue(rate, "SHS-450"));
      await typeText(section.getByLabel("Supplier states grade", { exact: true }), "C450");
      await typeText(section.getByLabel("Supplier states finish", { exact: true }), "");
      await section.getByRole("button", { name: "Check match" }).click(); await page.waitForTimeout(300);
      problems = clean(await section.locator("[data-match-problems]").innerText().catch(() => ""));
      note("a-requirement-the-supplier-does-not-state-is-refused", `${problems} | accept enabled: ${await accept.isEnabled()}`,
        problems.includes("Finish Galvanised is required but the supplier does not state it.") && !(await accept.isEnabled()));

      await typeText(section.getByLabel("Supplier states finish", { exact: true }), "galvanised");
      await section.getByRole("button", { name: "Check match" }).click(); await page.waitForTimeout(300);
      accept = section.getByRole("button", { name: "Accept match" });
      note("the-exact-product-checks-as-a-match", `ok: ${await section.locator("[data-match-ok]").getAttribute("data-match-ok")} | accept enabled: ${await accept.isEnabled()}`,
        (await section.locator("[data-match-ok]").getAttribute("data-match-ok")) === "yes" && (await accept.isEnabled()));
      await section.locator('[aria-label="Match check"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await shot(page, vp.name, "02-exact-product-matches.png", "the C450 galvanised post: every requirement matches, Accept match enabled");
      await accept.click(); await page.waitForTimeout(900);
      const matched = clean(await section.locator("[data-requested-item='Fence post'] [data-matched-product]").innerText());
      note("the-match-is-recorded-on-the-item", matched, matched.startsWith("Matched: SHS post 65x65x2.5 C450 galvanised | checked by QA estimator | Grade: C450 | Size: 65x65x2.5 | Finish: galvanised"));
      await section.locator("[data-requested-item='Fence post']").scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "03-match-recorded.png", "Fence post with its matched C450 product and who checked it");

      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.locator('section[aria-label="Project price books"]').getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(400);
      const after = page.locator('[aria-label="Requested items and product matching"]'); await after.waitFor({ timeout: 60000 });
      const kept = clean(await after.locator("[data-requested-item='Fence post'] [data-matched-product]").innerText());
      note("after-a-reload-the-match-is-kept", kept, kept.startsWith("Matched: SHS post 65x65x2.5 C450 galvanised"));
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
if (red) { console.log(failure ? `P-04 red run failed as expected: ${evidence.failure}` : "P-04 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`P-04 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
