// T-14: bulk edit, undo and recovery on the takeoff. Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile.
// Setup (not the behaviour under test): the synthetic SC10 job (a calibrated 5 m run and a 4 m run) is seeded, with a Quantity
// classification worksheet holding B Superstructure > B.2 External walls, B.3 Internal walls (the T-15 proof builds this hierarchy by hand).
// Under test, with real clicks and key presses: add two takeoff items; choose both runs and preview assigning them to one item (every
// measurement with its item before and after, and the item total before and after); apply as one step; undo it with the takeoff's Undo
// button (both runs back to not assigned) and redo it with Ctrl+Y; classify both items at once after a preview, then Ctrl+Z puts both
// back; remove an item that holds both runs, then undo: the item, its classification and both assignments come back with 9.00 m.
//   node t14-bulk-undo.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `t14-red${tag ? "-" + tag : ""}.json` : "t14.json");
const evidence = makeEvidence({ schema: "xray.t14.bulk-undo/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { seed: "proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs" },
  sourcePaths: ["src/studio/takeoffBulk.ts", "src/studio/store.ts", "src/studio/TakeoffItemsView.tsx", "src/studio/TakeoffItemsPanel.tsx", "src/studio/takeoffItems.ts", "src/studio/takeoffClassification.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const projectId = "job-t14-bulk-undo", supplierId = "10000000-0000-4000-8000-000000000014";
const NODES = [{ key: "k-b", code: "B", label: "Superstructure", parentKey: "" }, { key: "k-b2", code: "B.2", label: "External walls", parentKey: "k-b" }, { key: "k-b3", code: "B.3", label: "Internal walls", parentKey: "k-b" }];

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered: ${values.join(",")}`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
  await locator.evaluate((el) => el.blur());
}
const valueOf = (select, text) => select.evaluate((el, t) => [...el.options].find((o) => o.text.replace(/\s+/g, " ").trim() === t)?.value ?? "", text);
const job = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job;
  const name = (id) => (j.takeoffItems ?? []).find((i) => i.id === id)?.name ?? null;
  return { items: (j.takeoffItems ?? []).map((i) => [i.name, i.classification?.nodeKey ?? null]), assignments: (j.takeoffAssignments ?? []).map((a) => name(a.itemId)).sort() }; });
// Scroll an element to the top of its scroller, then back by `offset` px so the sticky tool bar does not cover it.
const showAt = (locator, offset = 110) => locator.evaluate((el, off) => { el.scrollIntoView({ block: "start" }); let p = el.parentElement;
  while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
  if (p) p.scrollTop -= off; else window.scrollBy(0, -off); }, offset);
const itemQuantity =(section, name) => section.locator("table.takeoff-items-table tbody tr").filter({ has: section.page().locator(`input[aria-label="Name of ${name}"]`) }).locator("td.takeoff-number strong").first().innerText();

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
      await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"t14-proof\")");
      await page.evaluate(async ({ id, nodes }) => {
        const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts");
        localStorage.setItem(industryDraftKey(id), JSON.stringify({ format: "xray.industry-drafts/1", projectId: id, revision: 1,
          drafts: { "quantity-surveying": { revision: 1, form: { hierarchyId: "Synthetic elements", hierarchyRevision: "R1", calculated: false, binding: null, nodes, items: [] } } } }));
      }, { id: projectId, nodes: NODES });
      note("setup-seeded", "5 m and 4 m runs; worksheet hierarchy B > B.2, B.3");

      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(800);
      await page.getByRole("button", { name: "Measure", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800);
      const section = page.locator('section[aria-label="Takeoff items"]'); await section.waitFor({ timeout: 60000 });
      for (const name of ["External wall", "Partition"]) {
        await typeText(section.getByPlaceholder("e.g. Boundary fence"), name);
        await section.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(500);
      }

      // 1. Bulk assign with a preview.
      for (const label of ["Measured wall A", "Measured wall B"]) { const box = section.getByLabel(`Choose ${label}`, { exact: true }); await box.scrollIntoViewIfNeeded(); await box.check(); }
      const bulk = section.locator('[aria-label="Assign the chosen measurements"]');
      const to = bulk.getByLabel("Assign the chosen measurements to", { exact: true });
      await chooseByKeyboard(to, await valueOf(to, "External wall"));
      await bulk.getByRole("button", { name: "Preview", exact: true }).click(); await page.waitForTimeout(300);
      const rows = await bulk.locator("[data-affected-row]").allInnerTexts(), totals = await bulk.locator("[data-affected-total]").allInnerTexts();
      note("the-preview-lists-every-measurement-and-total", JSON.stringify([rows, totals]),
        JSON.stringify(rows.map(clean)) === JSON.stringify(["Measured wall A (5.00 m): not assigned -> External wall", "Measured wall B (4.00 m): not assigned -> External wall"])
        && JSON.stringify(totals.map(clean)) === JSON.stringify(["External wall: 0.00 m -> 9.00 m"]));
      note("previewing-changes-nothing", JSON.stringify(await job(page)), (await job(page)).assignments.length === 0);
      await bulk.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await shot(page, vp.name, "01-bulk-assign-preview.png", "two runs chosen: the preview lists each run with its item before and after, and External wall 0.00 m -> 9.00 m");
      await bulk.getByRole("button", { name: "Apply 2 changes", exact: true }).click(); await page.waitForTimeout(800);
      note("applied-as-one-step", `${JSON.stringify(await job(page))} | ${clean(await section.locator("[data-takeoff-undo]").innerText())} | qty ${await itemQuantity(section, "External wall")}`,
        JSON.stringify((await job(page)).assignments) === JSON.stringify(["External wall", "External wall"]) && (await itemQuantity(section, "External wall")) === "9.00"
        && clean(await section.locator("[data-takeoff-undo]").innerText()).startsWith('Last change: Assigned 2 measurements to "External wall".'));
      await showAt(section.locator("[data-takeoff-undo]")); await page.waitForTimeout(200);
      await shot(page, vp.name, "02-bulk-assign-applied.png", "applied in one step: External wall 9.00 m, and the takeoff offers Undo last takeoff change");

      // 2. One undo puts both back; Ctrl+Y redoes.
      await section.getByRole("button", { name: "Undo last takeoff change", exact: true }).click(); await page.waitForTimeout(800);
      note("one-undo-restores-every-assignment", `${JSON.stringify(await job(page))} | qty ${await itemQuantity(section, "External wall")}`,
        (await job(page)).assignments.length === 0 && (await itemQuantity(section, "External wall")) === "0.00");
      const shown = [];
      for (const label of ["Measured wall A", "Measured wall B"]) shown.push(clean(await section.getByLabel(`Item for ${label}`, { exact: true }).evaluate((el) => el.selectedOptions[0]?.text ?? "")));
      note("the-measurement-rows-read-not-assigned", JSON.stringify(shown), JSON.stringify(shown) === JSON.stringify(["Not assigned", "Not assigned"]));
      await showAt(section.locator('[aria-label="Measurements on this drawing"]'));
      await section.getByLabel("Item for Measured wall A", { exact: true }).evaluate((el) => { const wrap = el.closest(".takeoff-measurements-table-scroll"); if (wrap) wrap.scrollLeft = Math.max(0, el.closest("td").offsetLeft + el.closest("td").offsetWidth - wrap.clientWidth); }); await page.waitForTimeout(200);
      await shot(page, vp.name, "03-after-undo.png", "after one undo both runs are not assigned again and External wall is back to 0.00 m");
      await page.keyboard.press("Control+y"); await page.waitForTimeout(800);
      note("ctrl-y-redoes-the-batch", JSON.stringify(await job(page)), JSON.stringify((await job(page)).assignments) === JSON.stringify(["External wall", "External wall"]));

      // 3. Bulk classify, then Ctrl+Z.
      for (const name of ["External wall", "Partition"]) await section.getByLabel(`Choose item ${name}`, { exact: true }).check();
      const cls = section.locator('[aria-label="Classify the chosen items"]');
      const as = cls.getByLabel("Classify the chosen items as", { exact: true });
      await chooseByKeyboard(as, "k-b2");
      await cls.getByRole("button", { name: "Preview", exact: true }).click(); await page.waitForTimeout(300);
      const clsRows = (await cls.locator("[data-affected-row]").allInnerTexts()).map(clean);
      note("the-classify-preview-lists-each-item", JSON.stringify(clsRows), JSON.stringify(clsRows) === JSON.stringify(["External wall: Not classified -> B Superstructure > B.2 External walls", "Partition: Not classified -> B Superstructure > B.2 External walls"]));
      await cls.getByRole("button", { name: "Apply 2 changes", exact: true }).click(); await page.waitForTimeout(800);
      const classified = await job(page);
      await page.keyboard.press("Control+z"); await page.waitForTimeout(800);
      const unclassified = await job(page);
      note("bulk-classify-is-one-step-and-ctrl-z-reverses-it", `${JSON.stringify(classified.items)} -> ${JSON.stringify(unclassified.items)}`,
        JSON.stringify(classified.items) === JSON.stringify([["External wall", "k-b2"], ["Partition", "k-b2"]]) && JSON.stringify(unclassified.items) === JSON.stringify([["External wall", null], ["Partition", null]]));

      // 4. Recovery: remove an item that holds both runs, then undo.
      await chooseByKeyboard(section.getByLabel("Classification for External wall", { exact: true }), "k-b2"); await page.waitForTimeout(600);
      await section.getByRole("button", { name: "Remove External wall", exact: true }).click(); await page.waitForTimeout(800);
      const removed = await job(page);
      await section.getByRole("button", { name: "Undo last takeoff change", exact: true }).click(); await page.waitForTimeout(800);
      const back = await job(page);
      note("an-undone-removal-brings-back-the-item-its-classification-and-assignments", `${JSON.stringify(removed)} -> ${JSON.stringify(back)} | qty ${await itemQuantity(section, "External wall")}`,
        removed.items.length === 1 && removed.assignments.length === 0 && JSON.stringify(back.items) === JSON.stringify([["External wall", "k-b2"], ["Partition", null]])
        && JSON.stringify(back.assignments) === JSON.stringify(["External wall", "External wall"]) && (await itemQuantity(section, "External wall")) === "9.00");
      await section.locator("table.takeoff-items-table").first().evaluate((el) => { el.scrollIntoView({ block: "center" }); const wrap = el.closest(".takeoff-items-table-scroll"); if (wrap) wrap.scrollLeft = 0; }); await page.waitForTimeout(200);
      await shot(page, vp.name, "04-removal-undone.png", "after removing External wall and one undo: the item is back, classified B.2, with both runs and 9.00 m");

      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      const kept = await job(page);
      note("after-a-reload-the-recovered-state-is-kept", JSON.stringify(kept), JSON.stringify(kept.assignments) === JSON.stringify(["External wall", "External wall"]) && kept.items[0][1] === "k-b2");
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
if (red) { console.log(failure ? `T-14 red run failed as expected: ${evidence.failure}` : "T-14 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`T-14 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
