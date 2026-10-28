// E-08: an assembly rate built from separately editable components. Headless Chromium, both sizes, fresh profile.
// Setup (not the behaviour under test): the synthetic SC10 job from proof/growth/2026-10-22-e08-e09-build-up is seeded in the page, with one
// extra supplier line (RAIL, each, 12.50), and the 5 m wall is bound to its measured entity through the worksheet's own controls.
// Under test, with real clicks and key presses: the rate form gets material, hourly labour, hourly plant and three assembly components
// (Rails, material, 0.5 each per m; Capping crew, labour, 0.1 h per m; Auger, plant, 0.05 h per m). The build-up lists every component and
// sums to the item net, the assembly rate is net / measured quantity, then Rails alone is edited to 1 each per m and saved as revision 2.
// A reload reads both rate revisions and the recorded cost revision back from the durable draft record.
//   node e08-assembly.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { HELPERS, SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `e08-red${tag ? "-" + tag : ""}.json` : "e08.json");
const evidence = makeEvidence({ schema: "xray.e08.assembly-rate/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { seed: "proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs" },
  sourcePaths: ["src/studio/industries/quantity-surveying/qsRateBook.ts", "src/studio/industries/quantity-surveying/QSWorksheet.tsx", "src/studio/industries/quantity-surveying/qsDeltaComparison.ts", "src/studio/industries/quantity-surveying/qsPackageExport.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const projectId = "job-e08-assembly", supplierId = "10000000-0000-4000-8000-000000000010";
// One extra synthetic supplier line, appended to the seed's CSV text.
const anchor = "PLANT-H,Plant per hour,h,100" + String.fromCharCode(92) + "r" + String.fromCharCode(92) + "n";
if (!SEED.includes(anchor)) throw Error("seed anchor missing");
const seed = SEED.replace(anchor, anchor + "RAIL,Rail each,ea,12.5" + String.fromCharCode(92) + "r" + String.fromCharCode(92) + "n");
const expr = (fn, ...args) => "(" + fn.toString() + ")((" + HELPERS + ")()" + args.map((a) => "," + JSON.stringify(a)).join("") + ")";
const ui = (page, fn, ...args) => page.evaluate(expr(fn, ...args));

// Worked by hand (see qsBuildUp.test.ts): revision 1 net 434.56, GST 43.47, total 478.03, assembly rate 86.91 per m.
// Revision 2 (Rails 1 each per m): Rails 5 x 1 x 1.10 = 5.5 ea x 12.50 = 68.75, markup 13.75, GST 6.88 + 1.38; net 475.80, GST 47.60, total 523.40.
const R1 = { total: 47803, net: 43456, rate: 8691 }, R2 = { total: 52340, net: 47580, rate: 9516 };

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered: ${values.join(",")}`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
  if ((await locator.inputValue()) !== wanted) throw Error(`could not choose ${wanted}`);
}
const field = (page, name) => page.locator("label").filter({ hasText: name }).locator("select, input, textarea").first();
async function pin(page, component, line) {
  await chooseByKeyboard(field(page, `${component} supplier book`), supplierId);
  await chooseByKeyboard(field(page, `${component} supplier revision`), "1");
  await chooseByKeyboard(field(page, `${component} supplier source line`), String(line));
}
const waitSaved = (page) => page.waitForFunction(() => document.querySelector('[data-draft-industry="quantity-surveying"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 60000 });
const itemRow = (page) => page.locator('[data-testid="qs-priced-item-QS-WALL-A"]');
const upRow = (page) => page.locator('[data-testid="qs-build-up-QS-WALL-A"]');
const buildUp = (page) => upRow(page).locator("[data-build-up-line]").evaluateAll((els) => els.map((e) => [...e.children].map((c) => c.textContent.trim()).join(" / ")));
const minorOf = (page, sel) => page.locator(`${sel} [data-total-minor]`).first().getAttribute("data-total-minor").then(Number);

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
      // Setup: seed and bind (helpers from the 2026-10-22 package).
      await page.evaluate("(" + seed + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"e08-assembly-proof\")");
      await page.waitForFunction(() => !!document.querySelector(".industry-workbench"), null, { timeout: 60000 });
      await ui(page, () => {
        document.querySelector(".industry-workbench").open = true;
        const picker = document.querySelector(".industry-picker select");
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(picker, "quantity-surveying");
        picker.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await page.waitForFunction(() => !!document.querySelector('[data-testid="qs-cost-worksheet"]') && document.querySelector('[aria-label="Quantity cost pricing"]')?.getAttribute("aria-disabled") === "false", null, { timeout: 60000 });
      await waitSaved(page);
      await page.waitForFunction(() => !!document.querySelector('[data-testid="qs-entity-select-1"] option[value="run-sc10-a"]:not([disabled])'), null, { timeout: 60000 });
      await ui(page, (u) => u.set("Measured entity 1", "run-sc10-a"));
      await ui(page, (u) => u.click("Calculate classification"));
      await page.waitForFunction(() => document.querySelector('[data-testid="qs-binding-row-QS-WALL-A"]')?.getAttribute("data-binding-status") === "verified", null, { timeout: 60000 });
      note("setup-wall-bound", "QS-WALL-A bound to run-sc10-a, 5 m");

      // Under test: real events from here on.
      await typeText(field(page, "Cost preparer"), "QA estimator");
      await pin(page, "Material", 2);
      await chooseByKeyboard(field(page, "Labour treatment"), "pinned");
      await pin(page, "Labour", 3);
      await typeText(field(page, "Labour basis or exclusion reason"), "Two crew-hours per four measured metres.");
      await typeText(page.getByLabel("Supplier units used per measured unit", { exact: true }), "1.05");
      await typeText(page.getByLabel("Labour hours per measured unit", { exact: true }), "0.5");
      await chooseByKeyboard(page.getByLabel("Plant treatment", { exact: true }), "pinned");
      await pin(page, "Plant", 4);
      await typeText(page.getByLabel("Plant hours per measured unit", { exact: true }), "0.25");
      await typeText(page.getByLabel("Plant basis", { exact: true }), "One excavator hour per four measured metres.");
      const components = [["Rails", "material", 5, "0.5", "One rail for every 2 m of wall."], ["Capping crew", "labour", 3, "0.1", "Six minutes per metre to fit capping."], ["Auger", "plant", 4, "0.05", "Three minutes of auger per metre."]];
      for (const [index, [name, kind, line, perUnit, basis]] of components.entries()) {
        await page.getByRole("button", { name: "Add assembly component", exact: true }).click();
        const n = index + 1;
        await typeText(page.getByLabel(`Component ${n} name`, { exact: true }), name);
        await chooseByKeyboard(page.getByLabel(`Component ${n} kind`, { exact: true }), kind);
        await pin(page, `Component ${n}`, line);
        await typeText(page.getByLabel(`Component ${n} supplier units per measured unit`, { exact: true }), perUnit);
        await typeText(page.getByLabel(`Component ${n} basis`, { exact: true }), basis);
      }
      await typeText(field(page, "Material wastage %"), "10");
      await typeText(field(page, "Net cost markup %"), "20");
      note("three-components-entered", `${await page.locator("[data-component-index]").count()} components in the form`, (await page.locator("[data-component-index]").count()) === 3);
      await page.locator("[data-component-index]").nth(0).scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "01-assembly-components-form.png", "rate form: the first assembly component (Rails, material, 0.5 each per m) with its supplier line");
      await page.getByRole("button", { name: "Save rate revision for QS-WALL-A", exact: true }).click();
      await page.waitForTimeout(800); await waitSaved(page);
      await itemRow(page).waitFor({ timeout: 30000 });
      let lines = await buildUp(page);
      note("build-up-lists-every-component", JSON.stringify(lines.map(clean)), lines.length === 6 && /^Rails \/ Material \/ 2\.75 ea \/ AUD 34\.38 \/ AUD 6\.88 \/ AUD 4\.13$/.test(clean(lines[3])));
      let total = await minorOf(page, '[data-testid="qs-cost-base-total"]');
      note("revision-1-total", `${total} cents`, total === R1.total);
      const sumText = clean(await upRow(page).locator("[data-build-up-sum]").innerText());
      note("components-sum-to-the-net", sumText, sumText.includes("AUD 434.56"));
      const rate1 = Number(await upRow(page).locator("[data-assembly-rate]").getAttribute("data-assembly-rate"));
      note("assembly-rate-is-net-over-quantity", `${rate1} cents per m: ${clean(await upRow(page).locator("[data-assembly-rate]").innerText())}`, rate1 === R1.rate);
      await upRow(page).scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "02-build-up-revision-1.png", "priced wall: assembly rate 86.91 per m and six build-up lines summing to net 434.56");
      await page.getByRole("button", { name: "Save immutable cost revision 1", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[data-testid="qs-cost-history"]')?.textContent.startsWith("1 recorded cost revision"), null, { timeout: 30000 });
      await waitSaved(page);

      // Edit one component only.
      await typeText(page.getByLabel("Component 1 supplier units per measured unit", { exact: true }), "1");
      await page.getByRole("button", { name: "Save rate revision for QS-WALL-A", exact: true }).click();
      await page.waitForTimeout(800); await waitSaved(page);
      const before = lines; lines = await buildUp(page);
      const changed = lines.filter((l, i) => l !== before[i]).map(clean);
      note("editing-rails-changes-only-rails", JSON.stringify(changed), changed.length === 1 && /^Rails \/ Material \/ 5\.5 ea \/ AUD 68\.75 \/ AUD 13\.75 \/ AUD 8\.26$/.test(changed[0]));
      total = await minorOf(page, '[data-testid="qs-cost-base-total"]');
      const rate2 = Number(await upRow(page).locator("[data-assembly-rate]").getAttribute("data-assembly-rate"));
      note("revision-2-total-and-rate", `${total} cents, ${rate2} cents per m`, total === R2.total && rate2 === R2.rate);
      await upRow(page).scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
      await shot(page, vp.name, "03-build-up-after-editing-rails.png", "after editing Rails to 1 each per m: only the Rails line changes, net 475.80, assembly rate 95.16 per m");

      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      const stored = await page.evaluate(async (id) => {
        const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts");
        const pricing = JSON.parse(localStorage.getItem(industryDraftKey(id))).drafts["quantity-surveying"].form.pricing;
        return { rates: pricing.rateBook.rates.map((r) => [r.revision, (r.components ?? []).map((c) => [c.label, c.kind, c.quantityPerUnit])]),
          snapshot: pricing.snapshots.map((s) => [s.baseTotal.totalMinor, s.items[0].buildUp?.map((l) => [l.label, l.netMinor])]) };
      }, projectId);
      note("after-a-reload-both-rate-revisions-and-the-cost-revision-are-stored", JSON.stringify(stored),
        JSON.stringify(stored.rates) === JSON.stringify([[1, [["Rails", "material", "0.5"], ["Capping crew", "labour", "0.1"], ["Auger", "plant", "0.05"]]], [2, [["Rails", "material", "1"], ["Capping crew", "labour", "0.1"], ["Auger", "plant", "0.05"]]]])
        && JSON.stringify(stored.snapshot) === JSON.stringify([[R1.total, [["Material", 5775], ["Labour", 10000], ["Plant", 12500], ["Rails", 3438], ["Capping crew", 2000], ["Auger", 2500]]]]));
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
if (red) { console.log(failure ? `E-08 red run failed as expected: ${evidence.failure}` : "E-08 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`E-08 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
