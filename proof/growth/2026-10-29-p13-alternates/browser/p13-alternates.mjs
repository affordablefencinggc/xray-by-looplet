// P-13: an approved alternative keeps the original specification and the decision; lead times are recorded. Headless Chromium, both sizes.
// Same setup as the P-04 journey (synthetic steel schedule from the P-04 fixture; "Fence post", 24 ea, C450 / 65x65x2.5 / Galvanised).
// The C350 post does not match; it is approved as an alternative with a reason, an approver and the supplier's lead time. The card shows
// the supplied values, the original requirement, the approval and the lead time; the item's own requirement is unchanged. The post priced
// per metre (a different unit) offers no approval. A reload keeps the alternative. Every step after choosing the file uses real clicks and keys.
//   node p13-alternates.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `p13-red${tag ? "-" + tag : ""}.json` : "p13.json");
const fixture = "proof/growth/2026-10-29-p04-product-matching/fixture/p04-synthetic-steel.csv";
const evidence = makeEvidence({ schema: "xray.p13.alternates/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { csv: fixture },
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
      await typeText(section.getByLabel("Supplier lead time", { exact: true }), "In stock, 2 working days");
      await typeText(section.getByLabel("Checked by", { exact: true }), "QA estimator");
      await section.getByRole("button", { name: "Check match" }).click(); await page.waitForTimeout(300);
      const approval = section.locator('[aria-label="Approve an alternative"]');
      note("a-grade-mismatch-offers-a-named-approval", `accept enabled: ${await section.getByRole("button", { name: "Accept match" }).isEnabled()} | approval form: ${await approval.count()}`,
        !(await section.getByRole("button", { name: "Accept match" }).isEnabled()) && (await approval.count()) === 1);
      const approve = approval.getByRole("button", { name: "Approve alternative" });
      note("approval-needs-a-reason-and-an-approver", `enabled before typing: ${await approve.isEnabled()}`, !(await approve.isEnabled()));
      await typeText(approval.getByLabel("Alternative reason", { exact: true }), "C450 not available for six weeks. Engineer accepts C350 for a 1.8 m fence.");
      await typeText(approval.getByLabel("Alternative approved by", { exact: true }), "Site engineer");
      await approval.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await shot(page, vp.name, "01-alternative-approval-form.png", "C350 against a C450 requirement: Accept disabled, the approval form with a reason and an approver");
      await approve.click(); await page.waitForTimeout(900);
      const card = section.locator("[data-requested-item='Fence post']");
      const recorded = clean(await card.locator("[data-alternative='approved']").innerText());
      note("the-alternative-keeps-the-original-requirement-and-the-decision", recorded,
        recorded.startsWith("Approved alternative: SHS post 65x65x2.5 C350 galvanised | checked by QA estimator | supplied Grade: C350 | Size: 65x65x2.5 | Finish: Galvanised | original requirement Grade: C450 | Size: 65x65x2.5 | Finish: Galvanised | approved by Site engineer on 2026-")
        && recorded.includes("reason: C450 not available for six weeks. Engineer accepts C350 for a 1.8 m fence. | lead time: In stock, 2 working days"));
      const stillRequired = await card.locator("[data-required]").getAttribute("data-required");
      note("the-item-s-own-requirement-is-unchanged", stillRequired, stillRequired === "Grade: C450 \u00b7 Size: 65x65x2.5 \u00b7 Finish: Galvanised");
      await card.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await shot(page, vp.name, "02-approved-alternative-recorded.png", "Fence post: still requires C450; the approved C350 alternative with its approval, reason and lead time");

      await chooseByKeyboard(item, await optionValue(item, "Fence post"));
      await chooseByKeyboard(rate, await optionValue(rate, "SHS-M"));
      await typeText(section.getByLabel("Supplier states grade", { exact: true }), "C350");
      await typeText(section.getByLabel("Checked by", { exact: true }), "QA estimator");
      await section.getByRole("button", { name: "Check match" }).click(); await page.waitForTimeout(300);
      const unitProblem = clean(await section.locator("[data-match-problems]").innerText());
      note("a-different-unit-offers-no-approval", `${unitProblem} | approval form: ${await approval.count()}`,
        unitProblem.includes("Unit differs: requested ea, the rate is per m.") && unitProblem.endsWith("Choose a product that meets every requirement.") && (await approval.count()) === 0);
      await section.locator('[aria-label="Match check"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await shot(page, vp.name, "03-different-unit-no-approval.png", "the post priced per metre: unit differs and no approval is offered");

      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.locator('section[aria-label="Project price books"]').getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(400);
      const after = page.locator('[aria-label="Requested items and product matching"]'); await after.waitFor({ timeout: 60000 });
      const kept = clean(await after.locator("[data-requested-item='Fence post'] [data-alternative='approved']").innerText());
      note("after-a-reload-the-alternative-and-its-decision-are-kept", kept, kept === recorded);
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
if (red) { console.log(failure ? `P-13 red run failed as expected: ${evidence.failure}` : "P-13 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`P-13 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
