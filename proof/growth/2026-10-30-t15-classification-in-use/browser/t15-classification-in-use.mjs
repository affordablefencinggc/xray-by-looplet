// T-15 (2026-10-30): the Quantity classification worksheet does not remove a classification that takeoff items use, and the row says
// which items use it and where to reclassify them. Built from proof/growth/2026-10-29-t15-classification/browser/t15-classification.mjs.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile.
// Setup (not the behaviour under test): the synthetic SC10 job from the E-08/E-09 package is seeded in the page (a calibrated 5 m run and
// a 4 m run on a synthetic SVG source); its seeded worksheet is removed so the hierarchy starts empty.
// Under test, with real clicks and key presses: build B Superstructure with B.2 External walls and B.3 Internal walls under it. In
// Takeoff, the two runs go to two items, both classified B.2. In the worksheet, Remove for B.2 is refused and the row names both items;
// Remove for B.3 is offered. Both items are reclassified to B.3 in Takeoff; B.2 is then removed with its own button, and B.3's Remove is
// refused, naming them. A reload keeps it.
//   node t15-classification-in-use.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8137/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `t15-in-use-red${tag ? "-" + tag : ""}.json` : "t15-in-use.json");
const evidence = makeEvidence({ schema: "xray.t15.classification-in-use/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { seed: "proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs" },
  sourcePaths: ["src/studio/takeoffClassification.ts", "src/studio/industries/quantity-surveying/QuantityDraftPanel.tsx", "src/studio/industries/IndustryDraftHost.tsx", "src/studio/industries/IndustryDraftWorkbench.tsx", "src/studio/industries/draftPanel.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const projectId = "job-t15-classification-in-use", supplierId = "10000000-0000-4000-8000-000000000015";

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
      const seeded = await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"t15-in-use-proof\")");
      await page.evaluate(async (id) => { const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts"); localStorage.removeItem(industryDraftKey(id)); }, projectId);
      note("setup-seeded", JSON.stringify(seeded.measuredQuantities));

      // 1. The hierarchy, typed into the worksheet.
      await openWorksheet(page);
      let qs = page.locator('[data-draft-industry="quantity-surveying"]');
      await typeText(qs.getByLabel("Hierarchy name", { exact: true }), "Synthetic elements");
      await typeText(qs.getByLabel("Hierarchy revision", { exact: true }), "R1");
      for (const [n, code, label] of [[1, "B", "Superstructure"], [2, "B.2", "External walls"], [3, "B.3", "Internal walls"]]) {
        await qs.getByRole("button", { name: "Add classification", exact: true }).click(); await page.waitForTimeout(250);
        await typeText(qs.getByLabel(`Classification code ${n}`, { exact: true }), code);
        await typeText(qs.getByLabel(`Classification label ${n}`, { exact: true }), label);
      }
      for (const n of [2, 3]) { const parent = qs.locator("label").filter({ hasText: new RegExp("^Parent classification " + n) }).locator("select").first(); await chooseByKeyboard(parent, await optionByText(parent, "B Superstructure").catch(() => "") || await parent.evaluate((el) => [...el.options].find((o) => o.text.includes("Superstructure"))?.value ?? "")); }
      await page.waitForTimeout(600); await waitSaved(page);
      const removeFor = (n) => qs.getByRole("button", { name: `Remove classification ${n}`, exact: true });
      const codesNow = () => qs.locator("label").evaluateAll((labels) => labels.filter((l) => /^Classification code \d+/.test(l.textContent.trim())).map((l) => l.querySelector("input").value));
      const inUseNotes = async () => (await qs.locator("[data-classification-in-use]").allInnerTexts()).map(clean);
      note("before-any-takeoff-item-is-classified-B.2-and-B.3-can-be-removed", "", (await removeFor(2).isEnabled()) && (await removeFor(3).isEnabled()) && (await inUseNotes()).length === 0);

      // 2. Two takeoff items, each given a run, both classified B.2.
      let section = await openTakeoff(page);
      for (const name of ["External wall", "Partition"]) {
        await typeText(section.getByPlaceholder("e.g. Boundary fence"), name);
        await section.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(500);
      }
      for (const [measured, item] of [["Measured wall A", "External wall"], ["Measured wall B", "Partition"]]) {
        const select = section.getByLabel(`Item for ${measured}`, { exact: true });
        await chooseByKeyboard(select, await optionByText(select, item)); await page.waitForTimeout(500);
      }
      const classify = async (item, label) => {
        const select = section.getByLabel(`Classification for ${item}`, { exact: true });
        await chooseByKeyboard(select, await select.evaluate((el, t) => [...el.options].find((o) => o.text.includes(t))?.value ?? "", label)); await page.waitForTimeout(600);
      };
      await classify("External wall", "B.2 External walls"); await classify("Partition", "B.2 External walls");
      const boundNow = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems.map((i) => [i.name, i.classification?.pathAtBinding ?? null]));
      let bound = await boundNow();
      note("both-items-are-classified-B.2", JSON.stringify(bound), JSON.stringify(bound) === JSON.stringify([["External wall", "B Superstructure > B.2 External walls"], ["Partition", "B Superstructure > B.2 External walls"]]));

      // 3. The worksheet refuses to remove B.2 and names both items; B.3 is still removable.
      await openWorksheet(page); qs = page.locator('[data-draft-industry="quantity-surveying"]');
      const both = "Takeoff items External wall and Partition use this classification. Reclassify them in Takeoff > Takeoff items before removing it.";
      let notes = await inUseNotes();
      note("Remove-for-B.2-is-refused-and-the-row-names-both-items", JSON.stringify({ b2Disabled: await removeFor(2).isDisabled(), b3Enabled: await removeFor(3).isEnabled(), notes }),
        (await removeFor(2).isDisabled()) && (await removeFor(3).isEnabled()) && JSON.stringify(notes) === JSON.stringify([both]));
      await removeFor(2).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
      await shot(page, vp.name, "01-b2-in-use.png", "the worksheet: B.2's Remove is refused and the row names External wall and Partition; B.3's Remove is offered");
      // A press on the refused button removes nothing.
      await removeFor(2).click({ force: true, timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
      note("a-press-on-the-refused-button-removes-nothing", JSON.stringify(await codesNow()), JSON.stringify(await codesNow()) === JSON.stringify(["B", "B.2", "B.3"]));

      // 4. Both items reclassified to B.3 in Takeoff; B.2 is then removed with its own button, and B.3's Remove is refused.
      section = await openTakeoff(page);
      await classify("External wall", "B.3 Internal walls"); await classify("Partition", "B.3 Internal walls");
      await openWorksheet(page); qs = page.locator('[data-draft-industry="quantity-surveying"]');
      note("with-no-item-on-it-B.2-can-be-removed-and-B.3-cannot", JSON.stringify({ b2Enabled: await removeFor(2).isEnabled(), b3Disabled: await removeFor(3).isDisabled() }),
        (await removeFor(2).isEnabled()) && (await removeFor(3).isDisabled()));
      await removeFor(2).click(); await page.waitForTimeout(600); await waitSaved(page);
      notes = await inUseNotes();
      note("B.2-removed-and-B.3-now-refused-naming-the-items", JSON.stringify({ codes: await codesNow(), notes, b3Disabled: await removeFor(2).isDisabled() }),
        JSON.stringify(await codesNow()) === JSON.stringify(["B", "B.3"]) && (await removeFor(2).isDisabled()) && JSON.stringify(notes) === JSON.stringify([both]));
      await removeFor(2).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
      await shot(page, vp.name, "02-b2-removed-b3-in-use.png", "B.2 removed with its own button once no item used it; B.3's Remove is now refused, naming both items");

      // 5. A reload keeps it.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await openWorksheet(page); qs = page.locator('[data-draft-industry="quantity-surveying"]');
      bound = await boundNow();
      note("after-a-reload-B.3-is-still-refused-and-the-items-keep-B.3", JSON.stringify({ notes: await inUseNotes(), disabled: await removeFor(2).isDisabled(), bound }),
        (await removeFor(2).isDisabled()) && JSON.stringify(await inUseNotes()) === JSON.stringify([both])
        && JSON.stringify(bound) === JSON.stringify([["External wall", "B Superstructure > B.3 Internal walls"], ["Partition", "B Superstructure > B.3 Internal walls"]]));
      await removeFor(2).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
      await shot(page, vp.name, "03-after-reload.png", "after a reload: B.3's Remove is still refused and names both items");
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
if (red) { console.log(failure ? `T-15 in-use red run failed as expected: ${evidence.failure}` : "T-15 in-use red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`T-15 in-use PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
