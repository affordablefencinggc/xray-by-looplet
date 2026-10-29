// T-15: takeoff items bound to the project's own Quantity classification hierarchy, with no unclassified residue. Headless Chromium,
// desktop 1280x800 and tablet 834x1112, fresh profile.
// Setup (not the behaviour under test): the synthetic SC10 job from the E-08/E-09 package is seeded in the page (a calibrated 5 m run and
// a 4 m run on a synthetic SVG source); its seeded worksheet is removed so the hierarchy starts empty.
// Under test, with real clicks and key presses: in Estimate > Industry worksheets > Quantity classification, build a hierarchy
// (B Superstructure > B.2 External walls, B.3 Internal walls). In Takeoff > Measure, add two takeoff items, assign the 5 m run to one,
// and read the residue; classify it (B.2) and read the roll-up; assign the 4 m run to the other item and classify it (B.3): the residue
// reaches zero. The summary CSV carries the code and path. Renaming B.3 in the worksheet shows the new name on the takeoff side,
// because the takeoff reads the same hierarchy. A reload keeps the classifications.
//   node t15-classification.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `t15-red${tag ? "-" + tag : ""}.json` : "t15.json");
const evidence = makeEvidence({ schema: "xray.t15.classification/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { seed: "proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs" },
  sourcePaths: ["src/studio/takeoffClassification.ts", "src/studio/takeoffItems.ts", "src/studio/TakeoffItemsView.tsx", "src/studio/TakeoffItemsPanel.tsx", "src/studio/domain.ts", "src/studio/store.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const projectId = "job-t15-classification", supplierId = "10000000-0000-4000-8000-000000000015";

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered: ${values.join(",")}`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
  // Close the native list so a capture shows the page, not an open drop-down.
  await locator.evaluate((el) => el.blur());
}
const optionByText = (select, text) => select.evaluate((el, t) => [...el.options].find((o) => o.text.replace(/\s+/g, " ").trim() === t)?.value ?? "", text);
const waitSaved = (page) => page.waitForFunction(() => document.querySelector('[data-draft-industry="quantity-surveying"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 60000 });

async function openWorksheet(page) {
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(800);
  const workbench = page.locator("details.industry-workbench").first();
  if (!(await workbench.evaluate((el) => el.open))) { await workbench.locator("summary").first().click(); await page.waitForTimeout(400); }
  const picker = page.locator(".industry-picker select").first();
  await chooseByKeyboard(picker, "quantity-surveying");
  await page.waitForSelector('[data-draft-industry="quantity-surveying"]', { timeout: 60000 }); await page.waitForTimeout(800);
}
async function openTakeoff(page) {
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Measure", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800);
  const section = page.locator('section[aria-label="Takeoff items"]'); await section.waitFor({ timeout: 60000 });
  return section;
}
const residue = (section) => section.locator("[data-classification-residue]").innerText().then(clean);
const rollups = (section) => section.locator("tr[data-classification-node]").evaluateAll((rows) => rows.map((r) => [r.getAttribute("data-classification-node"), r.querySelector("[data-direct]").textContent.trim(), r.querySelector("[data-rollup]").textContent.trim()]));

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
      const seeded = await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"t15-proof\")");
      await page.evaluate(async (id) => { const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts"); localStorage.removeItem(industryDraftKey(id)); }, projectId);
      note("setup-seeded", JSON.stringify(seeded.measuredQuantities));

      // 1. Build the hierarchy in the Quantity classification worksheet.
      await openWorksheet(page);
      const qs = page.locator('[data-draft-industry="quantity-surveying"]');
      await typeText(qs.getByLabel("Hierarchy name", { exact: true }), "Synthetic elements");
      await typeText(qs.getByLabel("Hierarchy revision", { exact: true }), "R1");
      for (const [n, code, label] of [[1, "B", "Superstructure"], [2, "B.2", "External walls"], [3, "B.3", "Internal walls"]]) {
        await qs.getByRole("button", { name: "Add classification", exact: true }).click(); await page.waitForTimeout(250);
        await typeText(qs.getByLabel(`Classification code ${n}`, { exact: true }), code);
        await typeText(qs.getByLabel(`Classification label ${n}`, { exact: true }), label);
      }
      for (const n of [2, 3]) { const parent = qs.locator("label").filter({ hasText: new RegExp("^Parent classification " + n) }).locator("select").first(); await chooseByKeyboard(parent, await optionByText(parent, "B Superstructure").catch(() => "") || await parent.evaluate((el) => [...el.options].find((o) => o.text.includes("Superstructure"))?.value ?? "")); }
      await page.waitForTimeout(600); await waitSaved(page);
      note("hierarchy-built-in-the-worksheet", "B Superstructure; B.2 External walls and B.3 Internal walls under it");
      await qs.locator("label").filter({ hasText: /^Parent classification 3/ }).locator("select").first().evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await shot(page, vp.name, "01-worksheet-hierarchy.png", "Quantity classification worksheet: the hierarchy B, B.2 and B.3 typed in by the estimator");

      // 2. Takeoff items and the residue.
      let section = await openTakeoff(page);
      for (const name of ["External wall", "Partition"]) {
        await typeText(section.getByPlaceholder("e.g. Boundary fence"), name);
        await section.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(500);
      }
      const runA = section.getByLabel("Item for Measured wall A", { exact: true });
      await chooseByKeyboard(runA, await optionByText(runA, "External wall")); await page.waitForTimeout(500);
      let text = await residue(section);
      note("the-residue-names-what-is-not-classified", text, text.includes("Unclassified residue: 1 measured item is not classified (External wall, 5.00 m), and 1 measurement belongs to no item (4.00 m)"));
      await section.locator('[aria-label="Classification of takeoff items"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await shot(page, vp.name, "02-residue-before.png", "Classification: hierarchy read from the worksheet, residue names the unclassified item and the loose 4 m run");

      const classA = section.getByLabel("Classification for External wall", { exact: true });
      await chooseByKeyboard(classA, await classA.evaluate((el) => [...el.options].find((o) => o.text.includes("B.2 External walls"))?.value ?? "")); await page.waitForTimeout(600);
      let roll = await rollups(section);
      note("quantities-roll-up-to-every-level", JSON.stringify(roll), JSON.stringify(roll) === JSON.stringify([["B", "nothing yet", "5.00 m"], ["B.2", "5.00 m", "5.00 m"], ["B.3", "nothing yet", "nothing yet"]]));

      const runB = section.getByLabel("Item for Measured wall B", { exact: true });
      await chooseByKeyboard(runB, await optionByText(runB, "Partition")); await page.waitForTimeout(500);
      const classB = section.getByLabel("Classification for Partition", { exact: true });
      await chooseByKeyboard(classB, await classB.evaluate((el) => [...el.options].find((o) => o.text.includes("B.3 Internal walls"))?.value ?? "")); await page.waitForTimeout(600);
      text = await residue(section);
      roll = await rollups(section);
      note("no-unclassified-residue", `${text} | ${JSON.stringify(roll)} | complete=${await section.locator("[data-classification-complete]").getAttribute("data-classification-complete")}`,
        text === "Every measured quantity is classified: 2 of 2 measured items, no unclassified residue." && JSON.stringify(roll) === JSON.stringify([["B", "nothing yet", "9.00 m"], ["B.2", "5.00 m", "5.00 m"], ["B.3", "4.00 m", "4.00 m"]])
        && (await section.locator("[data-classification-complete]").getAttribute("data-classification-complete")) === "yes");
      await section.locator('[aria-label="Classification of takeoff items"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await shot(page, vp.name, "03-no-residue.png", "every measured quantity classified: B rolls up 9.00 m, B.2 5.00 m, B.3 4.00 m, no residue");

      // 3. The summary CSV carries code and path.
      const [download] = await Promise.all([page.waitForEvent("download"), section.getByRole("button", { name: "Download summary CSV", exact: true }).click()]);
      const csv = readFileSync(await download.path(), "utf8").replace(/^\uFEFF/, "");
      const lines = csv.trim().split(/\r\n/).map((line) => line.slice(1, -1).split('","'));
      const header = lines[0], at = (row, name) => row[header.indexOf(name)];
      const totalRow = (name) => lines.find((row) => row[1] === name && row[4] === "all");
      const csvCells = [["External wall", at(totalRow("External wall"), "ClassificationCode"), at(totalRow("External wall"), "ClassificationPath")], ["Partition", at(totalRow("Partition"), "ClassificationCode"), at(totalRow("Partition"), "ClassificationPath")]];
      note("the-summary-csv-carries-code-and-path", JSON.stringify(csvCells), JSON.stringify(csvCells) === JSON.stringify([["External wall", "B.2", "B Superstructure > B.2 External walls"], ["Partition", "B.3", "B Superstructure > B.3 Internal walls"]]));

      // 4. One hierarchy: renaming B.3 in the worksheet shows on the takeoff side.
      await openWorksheet(page);
      await typeText(page.locator('[data-draft-industry="quantity-surveying"]').getByLabel("Classification label 3", { exact: true }), "Partitions");
      await page.waitForTimeout(600); await waitSaved(page);
      section = await openTakeoff(page);
      roll = await rollups(section);
      const shown = await section.getByLabel("Classification for Partition", { exact: true }).evaluate((el) => el.options[el.selectedIndex].text.replace(/\s+/g, " ").trim());
      note("a-worksheet-rename-shows-on-the-takeoff-side", `${shown} | ${JSON.stringify(roll)}`, shown === "B.3 Partitions" && roll.some((row) => row[0] === "B.3"));

      // 5. A reload keeps the classifications on the takeoff items.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      const stored = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id, items: (j.takeoffItems ?? []).map((i) => [i.name, i.classification?.pathAtBinding ?? null]) }; });
      note("after-a-reload-the-items-keep-their-classification", JSON.stringify(stored), stored.id === projectId && JSON.stringify(stored.items) === JSON.stringify([["External wall", "B Superstructure > B.2 External walls"], ["Partition", "B Superstructure > B.3 Internal walls"]]));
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
if (red) { console.log(failure ? `T-15 red run failed as expected: ${evidence.failure}` : "T-15 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`T-15 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
