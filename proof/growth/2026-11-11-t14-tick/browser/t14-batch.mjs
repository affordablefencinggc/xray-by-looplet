// T-14: Batch operation restores all affected quantities and associations. Headless Chromium, desktop 1280x800 and tablet 834x1112, a fresh profile per scenario.
// Setup (not under test): the synthetic SC10 job (run A 5 m at y 120 and run B 4 m at y 280, locked scale 0.0125 m per unit) is seeded; scenarios S2 and S3
// add run C (3 m, lying along A, so A and C overlap) and run D (2 m) through the store, and a Quantity classification worksheet B > B.2, B.3.
// Under test, with real clicks and key presses: S1 places a gate on run A with the Gate tool, presses Delete with the gate selected, undoes, redoes, reloads;
// S2 chooses runs and previews, applies, undoes and redoes bulk assignments (overlap, reassigning, wrong kind, one measurement, nothing chosen, another edit between);
// S3 classifies, moves to a trade, renames a trade and removes an item, undoing each; S4 uses a second window; S5 saves a backup and restores it in a fresh profile.
// Every expected number below is written out by hand from the inputs. Stored bytes are read from localStorage and parsed here, not by the app.
//   node t14-batch.mjs <base url> [--expect-red] [--tag=name] [--only=S1,S2] [--vp=desktop|tablet]
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";
import { centreOn, chooseByKeyboard, clickPlan, openMeasure, planMap, sha256, typeText, valueOf } from "./t14-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8123/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);
const vpOnly = (process.argv.find((a) => a.startsWith("--vp=")) ?? "").slice(5);
const selectedViewports = vpOnly ? viewports.filter((v) => v.name.startsWith(vpOnly)) : viewports;
const resultPath = join(import.meta.dirname, `t14-batch${red ? "-red" + (tag ? "-" + tag : "") : ""}${vpOnly ? "-" + vpOnly : ""}.json`);
const evidence = makeEvidence({ schema: "xray.t14.batch-restore/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { seed: "proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs" },
  sourcePaths: ["src/studio/store.ts", "src/studio/takeoffBulk.ts", "src/studio/takeoffBulkCounted.ts", "src/studio/takeoffTrades.ts", "src/studio/TakeoffItemsView.tsx", "src/studio/TakeoffItemsPanel.tsx", "src/studio/takeoffItems.ts", "src/studio/tracing.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const projectId = "job-t14-batch", supplierId = "10000000-0000-4000-8000-000000000014";
const NODES = [{ key: "k-b", code: "B", label: "Superstructure", parentKey: "" }, { key: "k-b2", code: "B.2", label: "External walls", parentKey: "k-b" }, { key: "k-b3", code: "B.3", label: "Internal walls", parentKey: "k-b" }];

/** The job record as the app stored it, parsed here. Waits until the store's last revision has been written. */
async function stored(page) {
  for (let i = 0; i < 40; i += 1) {
    const [text, live] = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); return [localStorage.getItem("xray:fencing-job:v2"), useStudio.getState().job.revision]; });
    const j = JSON.parse(text);
    if (j.revision === live) return summary(j, text);
    await page.waitForTimeout(250);
  }
  const text = await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"));
  return summary(JSON.parse(text), text);
}
function summary(j, text) {
  const name = (id) => (j.takeoffItems ?? []).find((i) => i.id === id)?.name ?? `?${id}`;
  const label = (id) => j.runs.find((r) => r.id === id)?.label ?? j.gates.find((g) => g.id === id)?.label ?? id;
  return {
    revision: j.revision, text, sha: sha256(text),
    items: (j.takeoffItems ?? []).map((i) => [i.name, i.kind, i.classification?.nodeKey ?? null, i.trade ?? null, i.workPackage ?? null]),
    assignments: (j.takeoffAssignments ?? []).map((a) => `${label(a.entityId)}>${name(a.itemId)}`).sort(),
    runs: Object.fromEntries(j.runs.map((r) => [r.label, [r.lengthM, r.grossLengthM, r.gateDeductionM, r.netLengthM]])), gates: j.gates.length,
  };
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const live = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return { undo: s.traceUndoStack.length, redo: s.traceRedoStack.length, gates: s.job.gates.length, err: s.traceError, stale: s.projectWriteStale, tool: s.tool }; });

const section = (page) => page.locator('section[aria-label="Takeoff items"]');
const itemQuantity = (page, name) => section(page).locator("table.takeoff-items-table tbody tr").filter({ has: page.locator(`input[aria-label="Name of ${name}"]`) }).locator("td.takeoff-number strong").first().innerText();
const rowOf = (page, label) => section(page).locator("table.takeoff-measurements-table tbody tr").filter({ has: page.getByLabel(`Choose ${label}`, { exact: true }) });
const quantityOf = async (page, label) => clean(await rowOf(page, label).locator("td.takeoff-number").first().innerText()).replace(/\s+/g, " ").trim();
const itemOf = async (page, label) => clean(await section(page).getByLabel(`Item for ${label}`, { exact: true }).evaluate((el) => el.selectedOptions[0]?.text ?? ""));
const showAt = (locator, offset = 110) => locator.evaluate((el, off) => { el.scrollIntoView({ block: "start" }); let p = el.parentElement;
  while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
  if (p) p.scrollTop -= off; else window.scrollBy(0, -off); }, offset);
async function addItem(page, name, kind = "length") {
  const s = section(page);
  await typeText(s.getByPlaceholder("e.g. Boundary fence"), name);
  if (kind !== "length") await chooseByKeyboard(s.locator("form.takeoff-item-form select").first(), kind);
  await s.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(450);
}
async function assignOne(page, label, itemName) {
  const select = section(page).getByLabel(`Item for ${label}`, { exact: true });
  await chooseByKeyboard(select, await valueOf(select, itemName)); await page.waitForTimeout(450);
}
const chooseMeasurements = async (page, labels) => { for (const label of labels) { const box = section(page).getByLabel(`Choose ${label}`, { exact: true }); await box.scrollIntoViewIfNeeded(); await box.check(); } };
const bulkBar = (page) => section(page).locator('[aria-label="Assign the chosen measurements"]');
async function previewBulk(page, itemName) {
  const bar = bulkBar(page), to = bar.getByLabel("Assign the chosen measurements to", { exact: true });
  await chooseByKeyboard(to, itemName === null ? "" : await valueOf(to, itemName));
  await bar.getByRole("button", { name: "Preview", exact: true }).click(); await page.waitForTimeout(300);
  return { rows: (await bar.locator("[data-affected-row]").allInnerTexts()).map(clean), totals: (await bar.locator("[data-affected-total]").allInnerTexts()).map(clean),
    alerts: (await bar.locator('p[role="alert"]').allInnerTexts()).map(clean), apply: bar.getByRole("button", { name: /^Apply \d+ change/ }) };
}
async function seedExtraRuns(page) {
  await page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts"); const run = (a, b) => { useStudio.getState().setTool("length"); useStudio.getState().addPoint({ x: a[0], y: a[1] }); useStudio.getState().addPoint({ x: b[0], y: b[1] }); useStudio.getState().commitPending(); useStudio.getState().setTool("none"); };
    run([200, 120], [440, 120]); run([100, 360], [260, 360]);
    useStudio.setState({ traceUndoStack: [], traceRedoStack: [], selectedRunId: null });
  });
  await page.waitForTimeout(600);
}
async function seedWorksheet(page) {
  await page.evaluate(async ({ id, nodes }) => {
    const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts");
    localStorage.setItem(industryDraftKey(id), JSON.stringify({ format: "xray.industry-drafts/1", projectId: id, revision: 1,
      drafts: { "quantity-surveying": { revision: 1, form: { hierarchyId: "Synthetic elements", hierarchyRevision: "R1", calculated: false, binding: null, nodes, items: [] } } } }));
  }, { id: projectId, nodes: NODES });
}

async function start(browser, vp, errors, { extra = false, worksheet = false } = {}) {
  const booted = await boot(browser, vp, baseUrl, errors);
  await booted.page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"t14-batch\")");
  if (worksheet) await seedWorksheet(booted.page);
  await openMeasure(booted.page);
  if (extra) await seedExtraRuns(booted.page);
  return booted;
}
async function reload(page) { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200); await openMeasure(page); }

const key = async (page, combo) => { await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press(combo); await page.waitForTimeout(700); };
const undoButton = (page) => section(page).getByRole("button", { name: "Undo last takeoff change", exact: true });
const applyBar = (bar, n) => bar.getByRole("button", { name: `Apply ${n} change${n === 1 ? "" : "s"}`, exact: true });
const ALL4 = ["Measured wall A", "Measured wall B", "Run 03", "Run 04"];
const rowsFor = (names, to) => names.map((n) => `${n} (${{ "Measured wall A": "5.00", "Measured wall B": "4.00", "Run 03": "3.00", "Run 04": "2.00" }[n]} m): not assigned -> ${to}`);
const HELD_FENCE = "Fence (2 more measurements would be held for overlap review and left out of this total until reviewed; it would count 2 measurements, now 0): 0.00 m -> 6.00 m";

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  /** The defect: Delete with a gate selected must leave the run measured. Hand sums: run A 400 units x 0.0125 m = 5.00 m; one 1.00 m gate leaves 4.00 m. */
  async S1({ page, note, vp }) {
    await addItem(page, "External wall");
    await assignOne(page, "Measured wall A", "External wall");
    note("A-start", `External wall ${await itemQuantity(page, "External wall")}`, (await itemQuantity(page, "External wall")) === "5.00");
    const map = await planMap(page), mid = map.at(300, 120);
    await page.mouse.click(mid.x, mid.y); await page.waitForTimeout(500);
    await page.getByRole("button", { name: /^Gate/ }).first().click(); await page.waitForTimeout(300);
    await page.mouse.move(mid.x, mid.y); await page.mouse.click(mid.x, mid.y); await page.waitForTimeout(700);
    let bytes = await stored(page);
    note("gate-placed-run-A-reads-4.00-m", `${await quantityOf(page, "Measured wall A")} | item ${await itemQuantity(page, "External wall")} | stored ${JSON.stringify(bytes.runs["Measured wall A"])} gates ${bytes.gates}`,
      (await quantityOf(page, "Measured wall A")).startsWith("4.00 m") && (await itemQuantity(page, "External wall")) === "4.00" && eq(bytes.runs["Measured wall A"], [4, 5, 1, 4]) && bytes.gates === 1);
    await centreOn(page, rowOf(page, "Measured wall A"));
    await shot(page, vp.name, "01-gate-placed-measurements.png", "measurement row of run A with its 1 m gate: 4.00 m, assigned to External wall");
    // The gate is selected by placing it. Press Delete.
    await page.keyboard.press("Delete"); await page.waitForTimeout(700);
    bytes = await stored(page);
    const after = { row: await quantityOf(page, "Measured wall A"), item: await itemQuantity(page, "External wall"), gates: (await live(page)).gates, stored: bytes.runs["Measured wall A"], notCounted: await section(page).getByText("Assigned but not counted").count() };
    note("delete-gate-run-A-still-counted-5.00-m", JSON.stringify(after), after.gates === 0 && after.row.startsWith("5.00 m") && after.item === "5.00" && eq(after.stored, [5, 5, 0, 5]) && bytes.gates === 0 && after.notCounted === 0);
    await centreOn(page, rowOf(page, "Measured wall A"));
    await shot(page, vp.name, "02-gate-deleted-measurements.png", "after Delete with the gate selected: run A still counts, 5.00 m, still assigned to External wall");
    await centreOn(page, section(page).locator("table.takeoff-items-table tbody tr").filter({ has: page.locator('input[aria-label="Name of External wall"]') }));
    await shot(page, vp.name, "03-gate-deleted-item-total.png", "after Delete with the gate selected: External wall reads 5.00 m (it was 4.00 m with the gate)");
    await page.keyboard.press("Control+z"); await page.waitForTimeout(700);
    bytes = await stored(page);
    await centreOn(page, rowOf(page, "Measured wall A"));
    await shot(page, vp.name, "04-undone-measurements.png", "after Ctrl+Z: the gate is back and run A reads 4.00 m again");
    note("undo-gives-the-gate-and-4.00-m-back", `${await quantityOf(page, "Measured wall A")} | ${await itemQuantity(page, "External wall")} | ${JSON.stringify(bytes.runs["Measured wall A"])} gates ${bytes.gates}`,
      (await quantityOf(page, "Measured wall A")).startsWith("4.00 m") && (await itemQuantity(page, "External wall")) === "4.00" && eq(bytes.runs["Measured wall A"], [4, 5, 1, 4]) && bytes.gates === 1);
    await page.keyboard.press("Control+y"); await page.waitForTimeout(700);
    bytes = await stored(page);
    note("redo-takes-the-gate-away-again-5.00-m", `${await quantityOf(page, "Measured wall A")} | ${await itemQuantity(page, "External wall")} | ${JSON.stringify(bytes.runs["Measured wall A"])} gates ${bytes.gates}`,
      (await quantityOf(page, "Measured wall A")).startsWith("5.00 m") && (await itemQuantity(page, "External wall")) === "5.00" && eq(bytes.runs["Measured wall A"], [5, 5, 0, 5]) && bytes.gates === 0);
    await reload(page);
    bytes = await stored(page);
    note("after-reload-5.00-m-and-the-assignment-kept", `${await quantityOf(page, "Measured wall A")} | ${await itemQuantity(page, "External wall")} | ${JSON.stringify(bytes.runs["Measured wall A"])} ${bytes.assignments}`,
      (await quantityOf(page, "Measured wall A")).startsWith("5.00 m") && (await itemQuantity(page, "External wall")) === "5.00" && eq(bytes.runs["Measured wall A"], [5, 5, 0, 5]) && eq(bytes.assignments, ["Measured wall A>External wall"]));
  },
  /** Bulk assignment: overlap, preview, apply, undo, redo, already assigned elsewhere, wrong kind, one measurement, nothing chosen, another edit in between, reload.
   *  Hand sums: A 5.00 m, B 4.00 m, C ("Run 03") 3.00 m lying along A, D ("Run 04") 2.00 m. A and C overlap (3 m of A), so the takeoff holds both of them: 4 + 2 = 6.00 m counted. */
  async S2({ page, note, vp }) {
    await addItem(page, "Fence"); await addItem(page, "Rail"); await addItem(page, "Slab", "area");
    const empty = await bulkBar(page).count();
    await chooseMeasurements(page, ["Measured wall A"]);
    const one = clean(await bulkBar(page).locator("strong").first().innerText());
    await section(page).getByLabel("Choose Measured wall A", { exact: true }).uncheck();
    note("nothing-chosen-offers-no-batch-and-one-chosen-says-so", `${empty} bars with nothing chosen; with one: "${one}"; after unchoosing: ${await bulkBar(page).count()}`, empty === 0 && one === "1 measurement chosen" && (await bulkBar(page).count()) === 0);
    const before = await stored(page);
    await chooseMeasurements(page, ALL4);
    let preview = await previewBulk(page, "Fence");
    note("the-preview-lists-every-run-and-says-what-the-takeoff-will-count", JSON.stringify([preview.rows, preview.totals]),
      eq(preview.rows, rowsFor(ALL4, "Fence")) && eq(preview.totals, [HELD_FENCE]) && preview.alerts.length === 0);
    await centreOn(page, bulkBar(page).locator('[aria-label="Affected items"]'), 0.4);
    await shot(page, vp.name, "10-bulk-preview-overlap-words.png", "four runs chosen for Fence: the preview says 0.00 m -> 6.00 m and that two measurements would be held for overlap review (the plain sum would be 14.00 m)");
    const afterPreview = await stored(page);
    note("previewing-changes-nothing", `${before.sha.slice(0, 12)} -> ${afterPreview.sha.slice(0, 12)}`, before.sha === afterPreview.sha && afterPreview.assignments.length === 0);
    await bulkBar(page).getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);
    const afterCancel = await stored(page);
    note("cancel-changes-nothing", `${afterCancel.sha.slice(0, 12)}`, afterCancel.sha === before.sha && (await bulkBar(page).locator('[aria-label="Affected items"]').count()) === 0);
    preview = await previewBulk(page, "Fence");
    await applyBar(bulkBar(page), 4).click(); await page.waitForTimeout(800);
    let bytes = await stored(page);
    const held = await section(page).getByText("2 held pending overlap review; sheet quantities below are partial").count();
    note("apply-assigns-all-four-and-the-takeoff-counts-6.00-m", `${JSON.stringify(bytes.assignments)} | Fence ${await itemQuantity(page, "Fence")} | held notes ${held}`,
      eq(bytes.assignments, ["Measured wall A>Fence", "Measured wall B>Fence", "Run 03>Fence", "Run 04>Fence"]) && (await itemQuantity(page, "Fence")) === "6.00" && held === 1);
    await centreOn(page, section(page).locator("table.takeoff-items-table tbody tr").filter({ has: page.locator('input[aria-label="Name of Fence"]') }));
    await shot(page, vp.name, "11-bulk-applied-item-total.png", "applied: Fence reads 6.00 m with 2 held pending overlap review, as the preview said");
    await centreOn(page, section(page).locator("[data-takeoff-undo]"), 0.3);
    await shot(page, vp.name, "12-bulk-applied-undo-offered.png", "the takeoff offers one Undo for the whole batch");
    await undoButton(page).click(); await page.waitForTimeout(800);
    bytes = await stored(page);
    const shown = []; for (const n of ALL4) shown.push(await itemOf(page, n));
    note("one-undo-restores-all-four-and-the-quantities", `${JSON.stringify(bytes.assignments)} | ${JSON.stringify(shown)} | Fence ${await itemQuantity(page, "Fence")}`,
      bytes.assignments.length === 0 && eq(shown, ["Not assigned", "Not assigned", "Not assigned", "Not assigned"]) && (await itemQuantity(page, "Fence")) === "0.00" && eq(bytes.items, before.items));
    await centreOn(page, rowOf(page, "Run 04"));
    await shot(page, vp.name, "13-after-undo-measurements.png", "after one Undo the measurements read Not assigned again");
    await key(page, "Control+y");
    bytes = await stored(page);
    note("ctrl-y-applies-the-batch-again", `${JSON.stringify(bytes.assignments)} | Fence ${await itemQuantity(page, "Fence")}`, bytes.assignments.length === 4 && (await itemQuantity(page, "Fence")) === "6.00");
    await key(page, "Control+z");
    // A measurement already assigned elsewhere: D goes to Rail one at a time, then all four to Fence.
    await assignOne(page, "Run 04", "Rail");
    bytes = await stored(page);
    note("run-04-assigned-to-Rail-first", `${JSON.stringify(bytes.assignments)} | Rail ${await itemQuantity(page, "Rail")}`, eq(bytes.assignments, ["Run 04>Rail"]) && (await itemQuantity(page, "Rail")) === "2.00");
    await chooseMeasurements(page, ALL4);
    preview = await previewBulk(page, "Fence");
    const expectRows = [...rowsFor(ALL4.slice(0, 3), "Fence"), "Run 04 (2.00 m): Rail -> Fence"];
    note("the-preview-shows-the-move-out-of-Rail", JSON.stringify([preview.rows, preview.totals]),
      eq(preview.rows, expectRows) && preview.totals.length === 2 && preview.totals[0] === HELD_FENCE && preview.totals[1] === "Rail: 2.00 m -> 0.00 m");
    await applyBar(bulkBar(page), 4).click(); await page.waitForTimeout(800);
    bytes = await stored(page);
    note("applied-Rail-is-emptied-Fence-holds-all-four", `${JSON.stringify(bytes.assignments)} | Rail ${await itemQuantity(page, "Rail")} | Fence ${await itemQuantity(page, "Fence")}`,
      bytes.assignments.length === 4 && bytes.assignments.every((a) => a.endsWith(">Fence")) && (await itemQuantity(page, "Rail")) === "0.00" && (await itemQuantity(page, "Fence")) === "6.00");
    await undoButton(page).click(); await page.waitForTimeout(800);
    bytes = await stored(page);
    note("undo-gives-Run-04-back-to-Rail-and-leaves-the-rest-unassigned", `${JSON.stringify(bytes.assignments)} | Rail ${await itemQuantity(page, "Rail")} | Fence ${await itemQuantity(page, "Fence")}`,
      eq(bytes.assignments, ["Run 04>Rail"]) && (await itemQuantity(page, "Rail")) === "2.00" && (await itemQuantity(page, "Fence")) === "0.00");
    // Wrong kind: refused as a whole, with the reason, nothing stored.
    const beforeWrong = await stored(page);
    await chooseMeasurements(page, ["Measured wall A"]);
    preview = await previewBulk(page, "Slab");
    const disabled = await applyBar(bulkBar(page), 1).isDisabled();
    note("a-wrong-kind-batch-is-refused-with-the-reason-no-total-and-Apply-is-off", JSON.stringify([preview.alerts, preview.totals]), preview.totals.length === 0 && preview.alerts.length === 1 && /"Slab" measures area, so it cannot take Measured wall A\./.test(preview.alerts[0]) && disabled && (await stored(page)).sha === beforeWrong.sha);
    await centreOn(page, bulkBar(page).locator('[aria-label="Affected items"]'), 0.4);
    await shot(page, vp.name, "14-wrong-kind-refused.png", "a length chosen for an area item: the reason is shown, no total is claimed and Apply is off");
    await bulkBar(page).getByRole("button", { name: "Cancel", exact: true }).click(); await section(page).getByLabel("Choose Measured wall A", { exact: true }).uncheck();
    // Another edit between: bulk assign A and B, rename Fence, then two undos reach back in order and overwrite nothing.
    await chooseMeasurements(page, ["Measured wall A", "Measured wall B"]);
    await previewBulk(page, "Fence"); await applyBar(bulkBar(page), 2).click(); await page.waitForTimeout(700);
    const nameBox = section(page).locator('input[aria-label="Name of Fence"]');
    await typeText(nameBox, "Fence long"); await nameBox.press("Enter"); await page.waitForTimeout(700);
    bytes = await stored(page);
    note("rename-after-the-batch-is-its-own-step", `${JSON.stringify(bytes.items.map((i) => i[0]))} ${JSON.stringify(bytes.assignments)}`, bytes.items[0][0] === "Fence long" && eq(bytes.assignments, ["Measured wall A>Fence long", "Measured wall B>Fence long", "Run 04>Rail"]));
    await key(page, "Control+z");
    bytes = await stored(page);
    note("first-undo-takes-back-only-the-rename", `${JSON.stringify(bytes.items.map((i) => i[0]))} ${JSON.stringify(bytes.assignments)}`, bytes.items[0][0] === "Fence" && eq(bytes.assignments, ["Measured wall A>Fence", "Measured wall B>Fence", "Run 04>Rail"]));
    await key(page, "Control+z");
    bytes = await stored(page);
    note("second-undo-takes-back-the-batch-and-keeps-the-Rail-assignment", `${JSON.stringify(bytes.assignments)} | Fence ${await itemQuantity(page, "Fence")}`, eq(bytes.assignments, ["Run 04>Rail"]) && (await itemQuantity(page, "Fence")) === "0.00");
    // Reload: the applied batch is stored; the history is not.
    await key(page, "Control+y"); await key(page, "Control+y");
    const beforeReload = await stored(page);
    await reload(page);
    const afterReload = await stored(page);
    note("after-a-reload-the-batch-is-kept-exactly-and-there-is-nothing-to-undo", `${afterReload.sha === beforeReload.sha} | undo offered ${await undoButton(page).count()} | Fence ${await itemQuantity(page, "Fence long")}`,
      afterReload.sha === beforeReload.sha && (await undoButton(page).count()) === 0 && (await itemQuantity(page, "Fence long")) === "9.00");
    await key(page, "Control+z");
    note("ctrl-z-after-a-reload-changes-nothing", `${(await stored(page)).sha === afterReload.sha}`, (await stored(page)).sha === afterReload.sha);
  },

  /** Classification, trade, group rename and item removal, each as one step. Hand sums: Fence holds A 5.00 + B 4.00 = 9.00 m, Rail holds D 2.00 m: 11.00 m in 3 measurements. */
  async S3({ page, note, vp }) {
    await addItem(page, "Fence"); await addItem(page, "Rail");
    await assignOne(page, "Measured wall A", "Fence"); await assignOne(page, "Measured wall B", "Fence"); await assignOne(page, "Run 04", "Rail");
    const base = await stored(page);
    note("setup-Fence-9.00-m-Rail-2.00-m", `${await itemQuantity(page, "Fence")} ${await itemQuantity(page, "Rail")}`, (await itemQuantity(page, "Fence")) === "9.00" && (await itemQuantity(page, "Rail")) === "2.00");
    const choose = async (names) => { for (const n of names) await section(page).getByLabel(`Choose item ${n}`, { exact: true }).check(); };
    // Bulk classify.
    await choose(["Fence", "Rail"]);
    const cls = section(page).locator('[aria-label="Classify the chosen items"]');
    await chooseByKeyboard(cls.getByLabel("Classify the chosen items as", { exact: true }), "k-b2");
    await cls.getByRole("button", { name: "Preview", exact: true }).click(); await page.waitForTimeout(300);
    const clsRows = (await cls.locator("[data-affected-row]").allInnerTexts()).map(clean);
    note("the-classify-preview-lists-each-item", JSON.stringify(clsRows), eq(clsRows, ["Fence: Not classified -> B Superstructure > B.2 External walls", "Rail: Not classified -> B Superstructure > B.2 External walls"]));
    await centreOn(page, cls.locator('[aria-label="Affected items"]'), 0.4);
    await shot(page, vp.name, "20-classify-preview.png", "two items chosen: the classification preview lists each item before and after");
    await applyBar(cls, 2).click(); await page.waitForTimeout(800);
    let bytes = await stored(page);
    note("classified-both-in-one-step", JSON.stringify(bytes.items), eq(bytes.items.map((i) => i[2]), ["k-b2", "k-b2"]) && eq(bytes.assignments, base.assignments));
    await key(page, "Control+z");
    bytes = await stored(page);
    note("one-ctrl-z-unclassifies-both-and-leaves-the-assignments", JSON.stringify(bytes.items.map((i) => i[2])), eq(bytes.items.map((i) => i[2]), [null, null]) && eq(bytes.assignments, base.assignments));
    // Bulk move to a trade.
    await choose(["Fence", "Rail"]);
    const mv = section(page).locator('[aria-label="Move the chosen items to a trade or work package"]');
    await typeText(mv.getByLabel("New trade or work package for the chosen items", { exact: true }), "Carpentry");
    await mv.getByRole("button", { name: "Preview", exact: true }).click(); await page.waitForTimeout(300);
    const mvRows = (await mv.locator("[data-affected-row]").allInnerTexts()).map(clean), mvOverall = (await mv.locator("[data-affected-overall]").allInnerTexts()).map(clean);
    note("the-trade-preview-moves-11.00-m-and-no-measurement", JSON.stringify([mvRows, mvOverall]),
      eq(mvRows, ["Fence (9.00 m): No trade -> Carpentry", "Rail (2.00 m): No trade -> Carpentry"]) && eq(mvOverall, ["All trades together: 11.00 m -> 11.00 m", "Measurements counted: 3 -> 3. Moving items adds no measurement and removes none."]));
    await applyBar(mv, 2).click(); await page.waitForTimeout(800);
    bytes = await stored(page);
    note("both-items-are-in-Carpentry", JSON.stringify(bytes.items), eq(bytes.items.map((i) => i[3]), ["Carpentry", "Carpentry"]) && eq(bytes.assignments, base.assignments));
    await centreOn(page, section(page).locator('[data-group-field="trade"]'), 0.4);
    const tradeRow = clean(await section(page).locator('[data-group-field="trade"] tr[data-group-row="Carpentry"]').innerText()).replace(/\s+/g, " ");
    note("the-trade-table-shows-11.00-m-from-3-measurements", tradeRow, /3 11\.00 m$/.test(tradeRow));
    await shot(page, vp.name, "21-trade-table.png", "By trade: Carpentry holds both items, 3 counted measurements, 11.00 m");
    // Rename the trade (every item in it moves at once), then two undos.
    const rename = section(page).locator('input[aria-label="Rename trade Carpentry"]');
    await typeText(rename, "Joinery"); await rename.press("Enter"); await page.waitForTimeout(800);
    bytes = await stored(page);
    note("renaming-the-trade-moves-both-items-in-one-step", JSON.stringify(bytes.items.map((i) => i[3])), eq(bytes.items.map((i) => i[3]), ["Joinery", "Joinery"]));
    await key(page, "Control+z");
    bytes = await stored(page);
    note("ctrl-z-puts-the-trade-name-back-on-both", JSON.stringify(bytes.items.map((i) => i[3])), eq(bytes.items.map((i) => i[3]), ["Carpentry", "Carpentry"]));
    await key(page, "Control+z");
    bytes = await stored(page);
    note("the-next-ctrl-z-removes-the-trade-from-both", JSON.stringify(bytes.items.map((i) => i[3])), eq(bytes.items.map((i) => i[3]), [null, null]) && eq(bytes.assignments, base.assignments));
    // Remove an item that holds two runs, classified and in a trade, then undo.
    await choose(["Fence", "Rail"]);
    await chooseByKeyboard(cls.getByLabel("Classify the chosen items as", { exact: true }), "k-b2");
    await cls.getByRole("button", { name: "Preview", exact: true }).click(); await applyBar(cls, 2).click(); await page.waitForTimeout(700);
    await choose(["Fence", "Rail"]);
    await typeText(mv.getByLabel("New trade or work package for the chosen items", { exact: true }), "Carpentry");
    await mv.getByRole("button", { name: "Preview", exact: true }).click(); await applyBar(mv, 2).click(); await page.waitForTimeout(700);
    const full = await stored(page);
    await section(page).getByRole("button", { name: "Remove Fence", exact: true }).click(); await page.waitForTimeout(800);
    bytes = await stored(page);
    note("removing-Fence-drops-the-item-and-its-two-assignments", `${JSON.stringify(bytes.items.map((i) => i[0]))} ${JSON.stringify(bytes.assignments)}`, eq(bytes.items.map((i) => i[0]), ["Rail"]) && eq(bytes.assignments, ["Run 04>Rail"]));
    await undoButton(page).click(); await page.waitForTimeout(900);
    bytes = await stored(page);
    note("undo-brings-back-the-item-in-its-place-with-classification-trade-and-both-assignments", `${JSON.stringify(bytes.items)} ${JSON.stringify(bytes.assignments)} | Fence ${await itemQuantity(page, "Fence")}`,
      eq(bytes.items, full.items) && eq(bytes.assignments, full.assignments) && (await itemQuantity(page, "Fence")) === "9.00");
    await section(page).locator(".takeoff-items-table-scroll").first().evaluate((el) => { el.scrollLeft = 0; });
    await centreOn(page, section(page).locator("table.takeoff-items-table tbody tr").filter({ has: page.locator('input[aria-label="Name of Fence"]') }));
    await shot(page, vp.name, "22-removal-undone.png", "after removing Fence and one Undo: Fence is back first in the list, 9.00 m, with its classification and trade");
    await reload(page);
    const reloaded = await stored(page);
    note("after-a-reload-everything-is-as-it-was", `${reloaded.sha === bytes.sha}`, reloaded.sha === bytes.sha && eq(reloaded.items, full.items) && eq(reloaded.assignments, full.assignments));
  },

  /** A second window on the same project. The app lets one window edit: the other is read-only until it takes over. Nothing a read-only window does may reach the stored project. */
  async S4({ page, context, note, vp }) {
    await addItem(page, "Fence"); await addItem(page, "Rail");
    await chooseMeasurements(page, ["Measured wall A", "Measured wall B"]);
    await previewBulk(page, "Fence"); await applyBar(bulkBar(page), 2).click(); await page.waitForTimeout(900);
    const saved = await stored(page);
    note("window-one-saved-the-batch", JSON.stringify(saved.assignments), eq(saved.assignments, ["Measured wall A>Fence", "Measured wall B>Fence"]));
    const readOnly = async (p) => (await p.getByText("Read-Only Mode").count()) > 0;
    const raw = async (p) => { const text = await p.evaluate(() => localStorage.getItem("xray:fencing-job:v2")); return summary(JSON.parse(text), text); };
    const second = await context.newPage(); second.setDefaultTimeout(60000);
    await second.goto(baseUrl, { waitUntil: "domcontentloaded" }); await second.getByText("Read-Only Mode").first().waitFor({ timeout: 60000 }); await second.waitForTimeout(800);
    note("the-second-window-opens-read-only-with-no-takeoff-tools", `read-only ${await readOnly(second)}; takeoff sections ${await second.locator('section[aria-label="Takeoff items"]').count()}; stored unchanged ${(await raw(second)).sha === saved.sha}`,
      (await readOnly(second)) && (await second.locator('section[aria-label="Takeoff items"]').count()) === 0 && (await raw(second)).sha === saved.sha);
    await shot(second, vp.name, "30-second-window-read-only.png", "the second window: read-only, editing tools closed, with Take Over Session");
    await second.getByRole("button", { name: "Take Over Session" }).click();
    await second.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await second.waitForTimeout(2200); await openMeasure(second);
    const taken = await raw(second);
    note("taking-over-shows-window-ones-batch-and-writes-nothing", `${taken.sha === saved.sha} | Fence ${await itemQuantity(second, "Fence")}`, taken.sha === saved.sha && (await itemQuantity(second, "Fence")) === "9.00");
    // Window two now edits: Run 04 to Rail, one step, then Ctrl+Z, then Ctrl+Y.
    await chooseMeasurements(second, ["Run 04"]);
    await previewBulk(second, "Rail"); await applyBar(bulkBar(second), 1).click(); await second.waitForTimeout(900);
    let w2 = await stored(second);
    note("window-two-assigned-Run-04-to-Rail", JSON.stringify(w2.assignments), eq(w2.assignments, ["Measured wall A>Fence", "Measured wall B>Fence", "Run 04>Rail"]));
    await key(second, "Control+z");
    w2 = await stored(second);
    note("window-twos-undo-gives-the-saved-state-back-exactly", `items and assignments equal the saved ones: ${eq(w2.assignments, saved.assignments) && eq(w2.items, saved.items)}`, eq(w2.assignments, saved.assignments) && eq(w2.items, saved.items));
    await key(second, "Control+y");
    w2 = await stored(second);
    // Window one has been left behind. The app shows one of two protective states (which one depends on whether the lock or the saved revision reaches it first): "Read-Only Mode"
    // (the session is held elsewhere) or "A newer revision of this project was saved by another window" (saving paused). Either way its keys must not reach the stored project.
    await page.bringToFront(); await page.waitForTimeout(2000);
    const newer = "A newer revision of this project was saved by another window";
    const stateOne = (await page.getByText("Read-Only Mode").count()) > 0 ? "read-only" : (await page.getByText(newer).count()) > 0 ? "newer-revision" : "none";
    await key(page, "Control+z"); await key(page, "Control+y");
    const afterKeys = await raw(page);
    note("window-one-is-shut-out-and-its-undo-keys-change-nothing", `state ${stateOne}; takeoff tools ${await page.locator('section[aria-label="Takeoff items"]').count()}; stored unchanged ${afterKeys.sha === w2.sha}`,
      stateOne !== "none" && (await page.locator('section[aria-label="Takeoff items"]').count()) === 0 && afterKeys.sha === w2.sha && eq(afterKeys.assignments, ["Measured wall A>Fence", "Measured wall B>Fence", "Run 04>Rail"]));
    await shot(page, vp.name, "31-first-window-after-takeover.png", "the first window after the second one saved: it is shut out (read-only or newer revision exists) and its Ctrl+Z changed nothing");
    await page.getByRole("button", { name: stateOne === "read-only" ? "Take Over Session" : "Reload latest revision" }).click();
    // Reloading the latest revision can land on the read-only notice (window two still holds the session): then this window takes the session over.
    const takeOver = page.getByRole("button", { name: "Take Over Session" }), reloadLatest = page.getByRole("button", { name: "Reload latest revision" });
    await page.waitForTimeout(3000);
    for (let i = 0; i < 80; i += 1) {
      if (await takeOver.count()) { await takeOver.click(); await page.waitForTimeout(1500); continue; }
      // After taking over, this window still holds the older revision: the app says a newer one exists and offers to reload it.
      if (await reloadLatest.count()) { await reloadLatest.click(); await page.waitForTimeout(3000); continue; }
      if ((await page.getByText(newer).count()) === 0 && (await page.getByRole("button", { name: "Takeoff", exact: true }).count()) > 0 && (await page.locator('[data-hydration-status="ready"]').count()) > 0) break;
      await page.waitForTimeout(1000);
    }
    await page.waitForTimeout(2200); await openMeasure(page);
    const back = await stored(page);
    note("coming-back-shows-window-twos-state-exactly", `${back.sha === w2.sha} | Fence ${await itemQuantity(page, "Fence")} Rail ${await itemQuantity(page, "Rail")}`,
      back.sha === w2.sha && (await itemQuantity(page, "Fence")) === "9.00" && (await itemQuantity(page, "Rail")) === "2.00");
  },

  /** Backup and restore: the batch results (assignments, classification, trade) travel in the downloaded package and come back exactly in a fresh profile. */
  async S5({ browser, page, note, vp, errors }) {
    await addItem(page, "Fence"); await addItem(page, "Rail");
    await assignOne(page, "Measured wall A", "Fence"); await assignOne(page, "Measured wall B", "Fence"); await assignOne(page, "Run 04", "Rail");
    for (const n of ["Fence", "Rail"]) await section(page).getByLabel(`Choose item ${n}`, { exact: true }).check();
    const cls = section(page).locator('[aria-label="Classify the chosen items"]');
    await chooseByKeyboard(cls.getByLabel("Classify the chosen items as", { exact: true }), "k-b2");
    await cls.getByRole("button", { name: "Preview", exact: true }).click(); await applyBar(cls, 2).click(); await page.waitForTimeout(700);
    for (const n of ["Fence", "Rail"]) await section(page).getByLabel(`Choose item ${n}`, { exact: true }).check();
    const mv = section(page).locator('[aria-label="Move the chosen items to a trade or work package"]');
    await typeText(mv.getByLabel("New trade or work package for the chosen items", { exact: true }), "Carpentry");
    await mv.getByRole("button", { name: "Preview", exact: true }).click(); await applyBar(mv, 2).click(); await page.waitForTimeout(900);
    const sent = await stored(page);
    note("sender-state-Fence-A-B-Rail-D-classified-B.2-in-Carpentry", JSON.stringify([sent.items, sent.assignments]),
      eq(sent.items, [["Fence", "length", "k-b2", "Carpentry", null], ["Rail", "length", "k-b2", "Carpentry", null]]) && eq(sent.assignments, ["Measured wall A>Fence", "Measured wall B>Fence", "Run 04>Rail"]));
    // Backups > Save project backup > Download
    const openBackups = async (p) => {
      const direct = p.locator("button.backup-trigger").first();
      if (!(await direct.isVisible().catch(() => false))) { await p.getByRole("button", { name: "Project", exact: true }).first().click(); await p.waitForTimeout(400); }
      await p.locator("button.backup-trigger").first().click();
      await p.getByText("Keep a named copy of this project").waitFor();
    };
    await openBackups(page);
    await page.getByLabel("Backup name", { exact: true }).fill("T-14 batch backup");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90000 });
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator(".backup-actions").getByRole("button", { name: "Download", exact: true }).first().click()]);
    const packagePath = join(packageDir, `.tmp-${vp.name}-t14-package.json`);
    await download.saveAs(packagePath);
    const packageBytes = readFileSync(packagePath);
    note("the-backup-package-was-downloaded", `${packageBytes.length} bytes, sha256 ${sha256(packageBytes.toString("latin1")).slice(0, 16)} (latin1 text hash, for identity only)`, packageBytes.length > 1000);
    // Recipient: a fresh browser profile.
    const recipient = await boot(browser, vp, baseUrl, errors);
    try {
      const b = recipient.page;
      await openBackups(b);
      await b.locator('input[aria-label="Import project backup file"]').setInputFiles(packagePath);
      await b.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60000 });
      await b.getByRole("button", { name: "Review restore impact" }).click();
      const restore = b.getByRole("button", { name: "Restore this snapshot and reload" });
      await restore.waitFor({ timeout: 60000 }); await restore.click();
      await b.waitForLoadState("domcontentloaded");
      const open = b.getByRole("button", { name: "Open workspace" });
      await open.waitFor({ timeout: 90000 }); await open.click();
      await b.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 }); await b.waitForTimeout(2500);
      await openMeasure(b);
      const got = await stored(b);
      note("restored-items-classification-trade-and-assignments-are-exactly-the-sender's", `${JSON.stringify([got.items, got.assignments])}`,
        eq(got.items, sent.items) && eq(got.assignments, sent.assignments) && eq(got.runs, sent.runs) && got.gates === sent.gates);
      note("restored-totals-Fence-9.00-m-Rail-2.00-m-and-the-trade-row-11.00-m", `${await itemQuantity(b, "Fence")} ${await itemQuantity(b, "Rail")}`, (await itemQuantity(b, "Fence")) === "9.00" && (await itemQuantity(b, "Rail")) === "2.00");
      await centreOn(b, section(b).locator("table.takeoff-items-table tbody tr").filter({ has: b.locator('input[aria-label="Name of Fence"]') }));
      await shot(b, vp.name, "40-restored-in-a-fresh-profile.png", "a fresh profile after Restore: Fence 9.00 m, Rail 2.00 m, with the batch's classification and trade");
      note("the-session-history-is-not-in-the-package", `undo offered ${await undoButton(b).count()}`, (await undoButton(b).count()) === 0);
    } finally { await recipient.context.close().catch(() => {}); }
  },

  /** A group Delete on the drawing: two assigned runs (one with a gate) deleted together with Ctrl+click and Delete, then undone. Hand sums: A 5.00 m with a 1.00 m gate = 4.00 m, B 4.00 m, both in External wall: 8.00 m. */
  async S6({ page, note, vp }) {
    await addItem(page, "External wall");
    await assignOne(page, "Measured wall A", "External wall"); await assignOne(page, "Measured wall B", "External wall");
    const map = await planMap(page);
    await clickPlan(page, map, 300, 120);
    await page.getByRole("button", { name: /^Gate/ }).first().click(); await page.waitForTimeout(300);
    await clickPlan(page, map, 300, 120);
    await page.keyboard.press("Escape"); await page.waitForTimeout(400);
    const start = await stored(page);
    note("start-External-wall-8.00-m-two-assigned-runs-and-a-gate", `${await itemQuantity(page, "External wall")} | ${JSON.stringify(start.assignments)} gates ${start.gates}`,
      (await itemQuantity(page, "External wall")) === "8.00" && eq(start.assignments, ["Measured wall A>External wall", "Measured wall B>External wall"]) && start.gates === 1 && eq(start.runs["Measured wall A"], [4, 5, 1, 4]));
    // Ctrl+click both runs on the plan, then Delete.
    await clickPlan(page, map, 200, 120, { control: true });
    await clickPlan(page, map, 200, 280, { control: true });
    const picked = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().multiSelectedIds.length; });
    note("ctrl-click-chose-both-runs", `${picked} chosen`, picked === 2);
    await centreOn(page, page.locator('canvas[aria-label="Plan drawing canvas"]'), 0.5);
    await shot(page, vp.name, "50-two-runs-chosen-on-the-plan.png", "both runs chosen on the plan with Ctrl+click, before Delete");
    const depth = (await live(page)).undo;
    await page.keyboard.press("Delete"); await page.waitForTimeout(800);
    let bytes = await stored(page);
    note("one-Delete-removed-both-runs-and-the-gate-as-one-step", `runs ${Object.keys(bytes.runs).length} gates ${bytes.gates} | steps ${(await live(page)).undo - depth} | External wall ${await itemQuantity(page, "External wall")}`,
      Object.keys(bytes.runs).length === 0 && bytes.gates === 0 && (await live(page)).undo - depth === 1 && (await itemQuantity(page, "External wall")) === "0.00");
    await key(page, "Control+z");
    bytes = await stored(page);
    note("undo-brings-back-both-runs-the-gate-the-quantities-and-both-assignments", `${JSON.stringify(bytes.runs)} gates ${bytes.gates} | ${JSON.stringify(bytes.assignments)} | External wall ${await itemQuantity(page, "External wall")}`,
      eq(bytes.runs["Measured wall A"], [4, 5, 1, 4]) && eq(bytes.runs["Measured wall B"], [4, 4, 0, 4]) && bytes.gates === 1 && eq(bytes.assignments, start.assignments) && (await itemQuantity(page, "External wall")) === "8.00");
    await centreOn(page, rowOf(page, "Measured wall A"));
    await shot(page, vp.name, "51-group-delete-undone-measurements.png", "after one Undo: both runs are back, run A reads 4.00 m again, both still assigned to External wall");
    await key(page, "Control+y");
    bytes = await stored(page);
    note("redo-deletes-them-again", `runs ${Object.keys(bytes.runs).length} gates ${bytes.gates} | External wall ${await itemQuantity(page, "External wall")}`, Object.keys(bytes.runs).length === 0 && bytes.gates === 0 && (await itemQuantity(page, "External wall")) === "0.00");
    await key(page, "Control+z");
    await reload(page);
    bytes = await stored(page);
    note("after-a-reload-the-restored-state-is-kept", `${JSON.stringify(bytes.runs)} gates ${bytes.gates} | External wall ${await itemQuantity(page, "External wall")}`,
      eq(bytes.runs["Measured wall A"], [4, 5, 1, 4]) && bytes.gates === 1 && eq(bytes.assignments, start.assignments) && (await itemQuantity(page, "External wall")) === "8.00");
  },
};

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
const OPTIONS = { S1: {}, S2: { extra: true }, S3: { extra: true, worksheet: true }, S4: { extra: true }, S5: { extra: true, worksheet: true }, S6: {} };
let browser = null, failure = null; const failures = [], results = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of selectedViewports) {
    for (const [id, scenario] of Object.entries(SCENARIOS)) {
      if (only.length && !only.includes(id)) continue;
      const errors = [], run = { name: id, viewport: vp, steps: [] }; evidence.runs.push(run);
      let context = null, page = null;
      const note = (check, text, pass = true) => { run.steps.push({ id: check, pass, text: clean(text) }); if (!pass) { const e = Error(`${id} ${vp.name}: ${check}: ${clean(text)}`); e.check = check; throw e; } };
      try {
        const booted = await start(browser, vp, errors, OPTIONS[id] ?? {}); context = booted.context; page = booted.page;
        await scenario({ browser, context, page, note, vp, errors });
        const real = errors.filter((e) => !/pricing-research|Failed to load resource/.test(e));
        if (real.length) throw Error(`${id} ${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
        results.push({ scenario: id, viewport: vp.name, result: "PASS", checks: run.steps.length });
      } catch (error) {
        run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
        results.push({ scenario: id, viewport: vp.name, result: "FAIL", failedCheck: error?.check ?? null, checks: run.steps.length });
        if (page) await shot(page, vp.name, `99-${id}-state-at-the-failing-check.png`, "the page at the check that failed").catch(() => {});
      }
      await context?.close().catch(() => {});
    }
  }
  evidence.scenarioResults = results;
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 500)).join(" || "));
} catch (error) { failure = error; evidence.scenarioResults = results; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(`T-14 red run ${failure ? "failed as expected" : "PASSED (the build under test is not the broken one)"}: ${JSON.stringify(results.map((r) => `${r.scenario}@${r.viewport.slice(0, 7)}:${r.result}${r.failedCheck ? "(" + r.failedCheck + ")" : ""}`))}`); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`T-14 PASS: ${results.length} scenario runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
