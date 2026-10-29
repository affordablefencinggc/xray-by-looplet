// T-06: trade and work package on a takeoff item; reclassification moves totals and never adds or drops a measurement.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh context each.
// Setup (not the behaviour under test): the synthetic SC10 job is seeded (a calibrated 5 m run "Measured wall A" and a
// 4 m run "Measured wall B"), as the T-14 proof does.
// Under test, with real clicks, typing and key presses:
//   - two items are added and each run assigned to one;
//   - each item gets a trade and a work package typed in its row (the second typed "carpentry " joins "Carpentry");
//   - one item is moved to another trade by typing;
//   - both items are moved to one work package after a preview (each item, each package total before and after, the
//     whole unchanged, the counted measurements unchanged); Undo puts both back, Ctrl+Y applies it again;
//   - a trade renamed into another merges the two rows; Ctrl+Z splits them again;
//   - a measurement moved to an item of another trade moves its quantity once;
//   - both CSV downloads carry Trade and WorkPackage, and their item totals add up by trade;
//   - after a reload, everything is kept.
// After every step the job's runs and the number of measurements on the drawing are compared with the start: nothing
// may be added, removed or changed by a reclassification.
//   node t06-trade-packages.mjs <base url> [--expect-red] [--tag=name]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8137/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `t06-red${tag ? "-" + tag : ""}.json` : "t06.json");
const evidence = makeEvidence({ schema: "xray.t06.trade-packages/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { seed: "proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs" },
  sourcePaths: ["src/studio/takeoffTrades.ts", "src/studio/store.ts", "src/studio/domain.ts", "src/studio/TakeoffItemsView.tsx", "src/studio/TakeoffItemsPanel.tsx", "src/studio/takeoffItems.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const projectId = "job-t06-trade-packages", supplierId = "10000000-0000-4000-8000-000000000006";

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function typeAndCommit(locator, value) { await typeText(locator, value); await locator.press("Enter"); await locator.page().waitForTimeout(600); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered: ${values.join(",")}`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
  await locator.evaluate((el) => el.blur());
}
const valueOf = (select, text) => select.evaluate((el, t) => [...el.options].find((o) => o.text.replace(/\s+/g, " ").trim() === t)?.value ?? "", text);
/** The job as stored: items with their trade and package, the assignments by item name, a fingerprint of the runs, and the measurements on the drawing. */
const job = (page) => page.evaluate(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const { listTakeoffMeasurements } = await import("/src/studio/takeoffItems.ts");
  const j = useStudio.getState().job;
  const name = (id) => (j.takeoffItems ?? []).find((i) => i.id === id)?.name ?? null;
  return {
    items: (j.takeoffItems ?? []).map((i) => [i.name, i.trade ?? null, i.workPackage ?? null]),
    assignments: (j.takeoffAssignments ?? []).map((a) => `${a.entityType}:${a.entityId}=${name(a.itemId)}`).sort(),
    runs: JSON.stringify(j.runs),
    measurements: listTakeoffMeasurements(j, { sourceReady: true }).map((m) => `${m.entityType}:${m.entityId}`).sort(),
  };
});
/** A group table as the person reads it: name, items, measurements counted, quantity; and its check line. */
const table = (section, field) => section.locator(`[data-group-field="${field}"]`).evaluate((el) => ({
  rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => (td.querySelector("input")?.value ?? td.textContent ?? "").replace(/\s+/g, " ").trim())),
  check: el.querySelector("[data-group-check]")?.getAttribute("data-group-check") ?? "",
  checkText: (el.querySelector("[data-group-check]")?.textContent ?? "").replace(/\s+/g, " ").trim(),
}));
const showAt = (locator, offset = 110) => locator.evaluate((el, off) => { el.scrollIntoView({ block: "start" }); let p = el.parentElement;
  while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
  if (p) p.scrollTop -= off; else window.scrollBy(0, -off); }, offset);
function csvRows(text) {
  text = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], cell = "", quoted = false;
  const endCell = () => { row.push(cell); cell = ""; };
  const endRow = () => { endCell(); rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') {
      assert.equal(cell, "", "CSV quote begins a cell"); quoted = true;
    } else if (ch === ",") endCell();
    else if (ch === "\r" || ch === "\n") { if (ch === "\r" && text[i + 1] === "\n") i++; endRow(); }
    else cell += ch;
  }
  assert.equal(quoted, false, "CSV quotes are closed");
  if (cell !== "" || row.length) endRow();
  return rows;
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
      await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"t06-proof\")");
      note("setup-seeded", "5 m run Measured wall A and 4 m run Measured wall B on a calibrated synthetic drawing");

      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(800);
      await page.getByRole("button", { name: "Measure", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800);
      const section = page.locator('section[aria-label="Takeoff items"]'); await section.waitFor({ timeout: 60000 });
      // The inner scroller keeps its place; the window goes back to the top so the app's own bars are in the capture.
      const snap = async (file, label) => { await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, vp.name, file, label); };
      for (const name of ["External wall", "Partition"]) {
        await typeText(section.getByPlaceholder("e.g. Boundary fence"), name);
        await section.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(500);
      }
      for (const [label, item] of [["Measured wall A", "External wall"], ["Measured wall B", "Partition"]]) {
        const select = section.getByLabel(`Item for ${label}`, { exact: true });
        await chooseByKeyboard(select, await valueOf(select, item)); await page.waitForTimeout(500);
      }
      const start = await job(page);
      note("setup-assigned", JSON.stringify(start.assignments), start.assignments.length === 2 && start.measurements.length === 2);
      const unchanged = async (id) => {
        const now = await job(page);
        note(id, `runs ${sha(now.runs).slice(0, 12)} vs ${sha(start.runs).slice(0, 12)}; measurements ${now.measurements.join(",")}`,
          now.runs === start.runs && JSON.stringify(now.measurements) === JSON.stringify(start.measurements));
        return now;
      };

      // 1. A trade and a work package typed for each item; the second trade typed in another case joins the first.
      await typeAndCommit(section.getByLabel("Trade for External wall", { exact: true }), "Carpentry");
      await typeAndCommit(section.getByLabel("Work package for External wall", { exact: true }), "WP-1 Envelope");
      await typeAndCommit(section.getByLabel("Trade for Partition", { exact: true }), "carpentry ");
      await typeAndCommit(section.getByLabel("Work package for Partition", { exact: true }), "WP-2 Fit-out");
      let state = await job(page);
      note("typed-trade-and-package", JSON.stringify(state.items), JSON.stringify(state.items) === JSON.stringify([["External wall", "Carpentry", "WP-1 Envelope"], ["Partition", "Carpentry", "WP-2 Fit-out"]]));
      let trades = await table(section, "trade");
      note("one-carpentry-row-holds-both", JSON.stringify(trades), JSON.stringify(trades.rows) === JSON.stringify([
        ["Carpentry", "External wall, Partition", "2", "9.00 m"], ["All trades", "1 trade", "2", "9.00 m"]]) && trades.check === "balanced"
        && trades.checkText === "Check: the trade rows add up to the item totals (9.00 m), and each of the 2 counted measurements is in one row only.");
      await unchanged("typing-a-trade-changes-no-measurement");
      await showAt(section.getByLabel("Name of External wall", { exact: true }), 200);
      await snap("01a-item-rows.png", "the item rows: each with its Trade and Work package field, External wall Carpentry / WP-1 Envelope, Partition Carpentry / WP-2 Fit-out");
      await showAt(section.locator('[aria-label="Totals by trade and work package"]'));
      await snap("01-trade-and-package-typed.png", "each item has a trade and a work package; carpentry typed in lower case joined Carpentry, one row of 9.00 m");

      // 2. One item moved to another trade by typing.
      await typeAndCommit(section.getByLabel("Trade for Partition", { exact: true }), "Plasterboard");
      trades = await table(section, "trade");
      note("moving-an-item-moves-its-whole-quantity", JSON.stringify(trades.rows), JSON.stringify(trades.rows) === JSON.stringify([
        ["Carpentry", "External wall", "1", "5.00 m"], ["Plasterboard", "Partition", "1", "4.00 m"], ["All trades", "2 trades", "2", "9.00 m"]]) && trades.check === "balanced");
      state = await unchanged("moving-a-trade-changes-no-measurement");
      note("assignments-untouched", JSON.stringify(state.assignments), JSON.stringify(state.assignments) === JSON.stringify(start.assignments));
      await section.locator('[data-group-field="trade"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await snap("02-one-item-moved.png", "Partition moved to Plasterboard: Carpentry 5.00 m, Plasterboard 4.00 m, all trades still 9.00 m and 2 measurements");

      // 3. Both items moved to one work package, after a preview.
      for (const name of ["External wall", "Partition"]) await section.getByLabel(`Choose item ${name}`, { exact: true }).check();
      const bulk = section.locator('[aria-label="Move the chosen items to a trade or work package"]');
      await chooseByKeyboard(bulk.getByLabel("Change the chosen items' trade or work package", { exact: true }), "workPackage");
      await typeText(bulk.getByLabel("New trade or work package for the chosen items", { exact: true }), "WP-3 Walls");
      await bulk.getByRole("button", { name: "Preview", exact: true }).click(); await page.waitForTimeout(300);
      const preview = { rows: (await bulk.locator("[data-affected-row]").allInnerTexts()).map(clean), totals: (await bulk.locator("[data-affected-total]").allInnerTexts()).map(clean), overall: (await bulk.locator("[data-affected-overall]").allInnerTexts()).map(clean) };
      note("the-preview-lists-items-package-totals-and-the-whole", JSON.stringify(preview),
        JSON.stringify(preview.rows) === JSON.stringify(["External wall (5.00 m): WP-1 Envelope -> WP-3 Walls", "Partition (4.00 m): WP-2 Fit-out -> WP-3 Walls"])
        && JSON.stringify(preview.totals) === JSON.stringify(["WP-1 Envelope: 5.00 m -> nothing", "WP-2 Fit-out: 4.00 m -> nothing", "WP-3 Walls: nothing -> 9.00 m"])
        && JSON.stringify(preview.overall) === JSON.stringify(["All work packages together: 9.00 m -> 9.00 m", "Measurements counted: 2 -> 2. Moving items adds no measurement and removes none."]));
      state = await job(page);
      note("previewing-changes-nothing", JSON.stringify(state.items), state.items[0][2] === "WP-1 Envelope" && state.items[1][2] === "WP-2 Fit-out");
      await bulk.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await snap("03-move-preview.png", "two items chosen for WP-3 Walls: each item before and after, each package total before and after, and the whole unchanged at 9.00 m and 2 measurements");
      await bulk.getByRole("button", { name: "Apply 2 changes", exact: true }).click(); await page.waitForTimeout(800);
      let packages = await table(section, "workPackage");
      note("applied-as-one-step", `${JSON.stringify(packages.rows)} | ${clean(await section.locator("[data-takeoff-undo]").innerText())}`,
        JSON.stringify(packages.rows) === JSON.stringify([["WP-3 Walls", "External wall, Partition", "2", "9.00 m"], ["All work packages", "1 work package", "2", "9.00 m"]])
        && clean(await section.locator("[data-takeoff-undo]").innerText()).startsWith('Last change: Moved 2 takeoff items to work package "WP-3 Walls".'));
      await unchanged("moving-a-package-changes-no-measurement");
      await section.locator('[data-group-field="workPackage"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await snap("04-moved-to-one-package.png", "applied in one step: WP-3 Walls holds both items, 9.00 m and 2 measurements");

      // 4. One undo puts both back; Ctrl+Y applies it again.
      await section.getByRole("button", { name: "Undo last takeoff change", exact: true }).click(); await page.waitForTimeout(800);
      packages = await table(section, "workPackage");
      note("one-undo-puts-both-back", JSON.stringify(packages.rows), JSON.stringify(packages.rows) === JSON.stringify([
        ["WP-1 Envelope", "External wall", "1", "5.00 m"], ["WP-2 Fit-out", "Partition", "1", "4.00 m"], ["All work packages", "2 work packages", "2", "9.00 m"]]));
      await section.locator('[data-group-field="workPackage"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await snap("05-after-undo.png", "after one undo: WP-1 Envelope 5.00 m and WP-2 Fit-out 4.00 m again");
      await page.keyboard.press("Control+y"); await page.waitForTimeout(800);
      packages = await table(section, "workPackage");
      note("ctrl-y-applies-it-again", JSON.stringify(packages.rows), packages.rows[0].join("|") === "WP-3 Walls|External wall, Partition|2|9.00 m");
      await unchanged("undo-and-redo-change-no-measurement");

      // 5. Renaming a trade into another merges the rows; Ctrl+Z splits them again.
      await typeAndCommit(section.getByLabel("Rename trade Plasterboard", { exact: true }), "carpentry");
      trades = await table(section, "trade");
      note("a-rename-into-another-trade-merges-the-rows", JSON.stringify(trades.rows), JSON.stringify(trades.rows) === JSON.stringify([
        ["Carpentry", "External wall, Partition", "2", "9.00 m"], ["All trades", "1 trade", "2", "9.00 m"]]) && trades.check === "balanced");
      await section.locator('[data-group-field="trade"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await snap("06-rename-merges.png", "Plasterboard renamed carpentry: it joins Carpentry, one row of 9.00 m and 2 measurements, nothing counted twice");
      await page.keyboard.press("Control+z"); await page.waitForTimeout(800);
      trades = await table(section, "trade");
      note("ctrl-z-splits-them-again", JSON.stringify(trades.rows), JSON.stringify(trades.rows.slice(0, 2)) === JSON.stringify([["Carpentry", "External wall", "1", "5.00 m"], ["Plasterboard", "Partition", "1", "4.00 m"]]));
      await unchanged("rename-and-undo-change-no-measurement");

      // 6. A measurement moved to an item of another trade moves its quantity once.
      const wallB = section.getByLabel("Item for Measured wall B", { exact: true });
      await chooseByKeyboard(wallB, await valueOf(wallB, "External wall")); await page.waitForTimeout(800);
      trades = await table(section, "trade");
      note("a-measurement-moved-between-trades-counts-once", JSON.stringify(trades.rows), JSON.stringify(trades.rows) === JSON.stringify([
        ["Carpentry", "External wall", "2", "9.00 m"], ["Plasterboard", "Partition", "0", "0.00 m"], ["All trades", "2 trades", "2", "9.00 m"]]) && trades.check === "balanced");
      await section.locator('[data-group-field="trade"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await snap("07-measurement-moved.png", "Measured wall B moved to External wall: Carpentry 9.00 m with 2 measurements, Plasterboard 0.00 m, all trades still 9.00 m and 2");
      state = await unchanged("moving-a-measurement-adds-none");

      // 7. Both downloads carry the trade and package of each row, and the item totals add up by trade.
      const download = async (name) => {
        const [file] = await Promise.all([page.waitForEvent("download"), section.getByRole("button", { name, exact: true }).click()]);
        const text = readFileSync(await file.path(), "utf8");
        evidence.exports.push({ viewport: vp.name, name: file.suggestedFilename(), bytes: Buffer.byteLength(text), sha256: sha(text) });
        return csvRows(text);
      };
      const summary = await download("Download summary CSV");
      const head = summary[0], at = (column) => head.indexOf(column);
      const totalsByTrade = {};
      for (const row of summary.slice(1).filter((r) => r[at("Sheet")] === "all" && r[at("Item")] !== "(unassigned)")) totalsByTrade[row[at("Trade")] || "(none)"] = Math.round(((totalsByTrade[row[at("Trade")] || "(none)"] ?? 0) + Number(row[at("Quantity (m or m2 or ea per Unit)")])) * 1000) / 1000;
      note("summary-csv-has-trade-and-package-and-adds-up", `${JSON.stringify(head.slice(-2))} ${JSON.stringify(totalsByTrade)}`,
        JSON.stringify(head.slice(-2)) === JSON.stringify(["Trade", "WorkPackage"]) && JSON.stringify(totalsByTrade) === JSON.stringify({ Carpentry: 9, Plasterboard: 0 }));
      const evidenceCsv = await download("Download evidence CSV");
      const eh = evidenceCsv[0], measurementRows = evidenceCsv.slice(1).filter((r) => r[eh.indexOf("Record type")] === "measurement");
      note("evidence-csv-has-trade-and-package-on-each-measurement", JSON.stringify(measurementRows.map((r) => [r[eh.indexOf("Measurement")], r.at(-2), r.at(-1)])),
        JSON.stringify(eh.slice(-2)) === JSON.stringify(["Trade", "WorkPackage"]) && measurementRows.length === 2 && measurementRows.every((r) => r.at(-2) === "Carpentry" && r.at(-1) === "WP-3 Walls"));

      // 8. After a reload everything is kept.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800);
      await section.waitFor({ timeout: 60000 });
      const kept = await job(page);
      trades = await table(section, "trade");
      note("after-a-reload-it-is-kept", `${JSON.stringify(kept.items)} ${JSON.stringify(trades.rows)}`,
        JSON.stringify(kept.items) === JSON.stringify([["External wall", "Carpentry", "WP-3 Walls"], ["Partition", "Plasterboard", "WP-3 Walls"]])
        && JSON.stringify(trades.rows[0]) === JSON.stringify(["Carpentry", "External wall", "2", "9.00 m"]) && kept.runs === start.runs);
      await showAt(section.locator('[aria-label="Totals by trade and work package"]'));
      await snap("08-after-reload.png", "after a reload: Carpentry 9.00 m with both measurements, Plasterboard 0.00 m, both items in WP-3 Walls");
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource/.test(e));
      evidence.browserErrors.push(...real.map((e) => `${vp.name}: ${e}`));
      if (real.length) throw Error(`${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) {
        // Show the totals by trade and work package, which is what every check reads, when they are on the page.
        await page.locator('section[aria-label="Totals by trade and work package"]').first().evaluate((el) => el.scrollIntoView({ block: "start" }), null, { timeout: 2000 }).catch(() => {});
        await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
        await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      }
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 600)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `T-06 red run failed as expected: ${evidence.failure}` : "T-06 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`T-06 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
