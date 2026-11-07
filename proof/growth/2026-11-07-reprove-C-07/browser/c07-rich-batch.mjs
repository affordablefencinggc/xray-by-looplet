// C-07's sentence, "Window/crossing selection and batch edits affect intended objects only", on the RICHER design, in the browser with real clicks (the chief's order of 2026-11-06; the 2026-10-29 journey ran on the labelled
// demonstration only). The rich design of richDesign.fixture.ts: three layers (one hidden, one locked, each with an object), curves, a block inserted twice, notes, an attached and a loose free dimension, an issued set and a saved
// alteration draft; read back from the saved design with expected sets and arithmetic written out in this file from the stored records. Four scenarios, each in its own browser context:
//   edit    a second building outside the window: a window drag round the first building, the batch wall-height field set to 3000: the preview lists the first building's five walls and not the second's, Cancel changes nothing, Apply
//           changes those five heights and nothing else of the design, one Undo gives the design back
//   delete  Select all walls, then Delete: the preview lists the five walls and what they host and carry that nobody selected (3 openings, 4 hosted dimensions, the free dimension attached to the walls), Cancel changes nothing,
//           Delete removes exactly that set and leaves everything else, the issued set, the saved draft and the layers byte for byte, one Undo gives the design back
//   locked  a window drag round the building, then the locked polyline added with shift: Delete is previewed with the design's refusal naming the layer, the button that would delete is not offered, and nothing was deleted (no partial delete)
//   hidden  the hidden polyline moved INSIDE the window: the window does not take it, the delete preview does not list it, and after the delete it is still there, unchanged
// Headless Chromium at desktop 1280x800 and tablet 834x1112; drags, presses and clicks are real pointer and keyboard events.
//
//   node c07-rich-batch.mjs [http://127.0.0.1:8127/]              green run: every check of every scenario must hold
//   node c07-rich-batch.mjs [http://127.0.0.1:8127/] --expect-red  against one deliberate break per layer (selection, batch edit, batch delete, lock), each restored afterwards: each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, dragPlan, plan, selectionText, storedProject, storedText } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const wanted = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "c07-rich-batch.red.json" : "c07-rich-batch.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "selection.ts", A + "batchEdit.ts", A + "drawing.ts", A + "drawingLayers.ts", A + "MultiSelectionPanel.tsx", A + "ArchitectWorkspace.tsx", A + "ArchitectInspector.tsx", A + "richDesign.fixture.ts"];
const BREAKS = [
  { scenarios: ["hidden"], file: A + "drawing.ts", from: "return hidden.size ? out.filter((mark) => !mark.id || !hidden.has(mark.id)) : out;", to: "return out;", what: "selection layer: what is on a hidden layer is drawn, so a window takes it" },
  { scenarios: ["edit"], file: A + "batchEdit.ts", from: "if (wanted.has(record.id)) record[key] = value;", to: "record[key] = value;", what: "batch edit layer: the field is set on every object of the kind, selected or not" },
  { scenarios: ["delete"], file: A + "batchEdit.ts", from: "q.openings = q.openings.filter((o) => !gone.has(o.id) && !gone.has(o.wallId));", to: "q.openings = q.openings.filter((o) => !gone.has(o.id));", what: "batch delete layer: a deleted wall leaves the openings it hosts" },
  { scenarios: ["locked"], file: A + "drawingLayers.ts", from: "if (!lockedBefore.size && !lockedAfter.size) return [];", to: "return [];", what: "lock layer: a change to a locked object is never a violation" },
];

const evidence = makeEvidence({ schema: "xray.c07-rich-batch.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const json = (v) => JSON.stringify(v);
const byId = (list, id) => (list ?? []).find((e) => e.id === id);
const sameSet = (a, b) => json([...a].sort()) === json([...b].sort());
const withoutRevision = (text) => JSON.stringify(typeof text === "string" ? JSON.parse(text) : text, (key, value) => (key === "revision" ? undefined : value));
/** The design with every list named in `skip` taken out, as text, revision counters out: what the batch must not have touched. */
const others = (project, skip) => withoutRevision(Object.fromEntries(Object.entries(project).filter(([key]) => !skip.includes(key))));
/** Where two texts first differ, with some text round it (null when they are equal). */
function firstDifference(a, b) { if (a === b) return null; let i = 0; while (i < a.length && a[i] === b[i]) i++; return { at: i, was: a.slice(Math.max(0, i - 60), i + 60), now: b.slice(Math.max(0, i - 60), i + 60), lengths: [a.length, b.length] }; }
const WINDOW = [[-1000, -2700], [10200, 8000]];
const inWindow = (pt) => pt[0] >= WINDOW[0][0] && pt[0] <= WINDOW[1][0] && pt[1] >= WINDOW[0][1] && pt[1] <= WINDOW[1][1];

/** Replace the demonstration by a variant of the rich design (in the page, from the app's own modules), load the page again from the saved record and open the drawing studio. */
async function start(page, variant) {
  await openDesignWorkspace(page);
  await page.evaluate(async (variant) => {
    const fixture = await import("/src/studio/architect/richDesign.fixture.ts");
    const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x));
    const id = JSON.parse(localStorage.getItem(key)).id;
    const design = variant === "two" ? fixture.richDesignTwoBuildings(id) : fixture.richDesign(id);
    if (variant === "hidden") design.polylines.find((e) => e.id === fixture.RICH.hiddenPolyline).points = [[1000, 1000], [2000, 1500], [3000, 1000]];
    localStorage.setItem(key, JSON.stringify(design));
  }, variant);
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(900);
  await plan(page).waitFor();
  await chooseTool(page, "Fit");
}
const windowSelect = async (page) => { await chooseTool(page, "Select"); await dragPlan(page, WINDOW[0], WINDOW[1]); await page.waitForTimeout(500); };
const selectedIds = (page) => page.locator('.arch-design-tree button[aria-pressed="true"]').evaluateAll((buttons) => buttons.map((b) => b.getAttribute("data-id")));
const previewOf = (page) => page.getByTestId("affected-items-preview");
const previewIds = (page) => previewOf(page).locator("li").evaluateAll((items) => items.map((li) => li.getAttribute("data-id")));
const undoButton = (page) => page.getByRole("button", { name: /^Undo:/ });
async function setBatchField(page, label, value) {
  const box = page.getByLabel(label, { exact: true });
  await box.scrollIntoViewIfNeeded(); await box.click();
  await page.keyboard.press("Control+A"); await page.keyboard.type(String(value));
  await page.keyboard.press("Enter"); await page.waitForTimeout(500);
}

const scenarios = {
  async edit({ page, vp, check }) {
    await start(page, "two");
    const before = await storedProject(page), beforeText = await storedText(page);
    const firstBuilding = before.walls.filter((w) => inWindow(w.a) && inWindow(w.b)).map((w) => w.id), secondBuilding = before.walls.filter((w) => !inWindow(w.a) || !inWindow(w.b)).map((w) => w.id);
    check("the design is loaded from the saved record: two buildings of five and four walls at 2700 mm, an issued set, a saved alteration draft", before.walls.length === 9 && firstBuilding.length === 5 && secondBuilding.length === 4 && before.walls.every((w) => w.height === 2700) && before.issues.length === 1 && before.alterationDrafts.length === 1, { first: firstBuilding.length, second: secondBuilding.length });
    await windowSelect(page);
    const status = await selectionText(page), picked = await selectedIds(page);
    check("a window drag round the first building selects its five walls and what is round it, and none of the second building's walls", firstBuilding.every((id) => picked.includes(id)) && secondBuilding.every((id) => !picked.includes(id)) && /Selected: 5 walls, 3 openings/.test(status), status);
    const heights = page.getByLabel("Wall height mm (walls)", { exact: true });
    check("the five selected walls share a height, so the batch field shows 2700 and is not marked mixed", (await heights.count()) === 1 && (await heights.inputValue()) === "2700" && (await heights.getAttribute("data-mixed")) === null);
    await setBatchField(page, "Wall height mm (walls)", 3000);
    const preview = previewOf(page);
    check("setting the height shows the preview, which lists exactly the first building's five walls and not the second building's", (await preview.count()) === 1 && sameSet(await previewIds(page), firstBuilding), json(await previewIds(page)));
    check("it counts five, says nothing has changed yet, and the saved design has not changed", (await preview.getAttribute("data-count")) === "5" && /5 items will change\. Nothing has changed yet\./.test(await preview.innerText()) && (await storedText(page)) === beforeText);
    await preview.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "rich-01-edit-preview.png", "the rich design with two buildings and a window round the first: the batch Wall height field at 3000 and the preview listing the first building's five walls only, nothing changed yet", null);
    await preview.getByRole("button", { name: "Cancel" }).click(); await page.waitForTimeout(300);
    check("Cancel removes the preview and leaves the saved design exactly as it was", (await preview.count()) === 0 && (await storedText(page)) === beforeText);
    await setBatchField(page, "Wall height mm (walls)", 3000);
    await preview.getByRole("button", { name: "Apply" }).click(); await page.waitForTimeout(800);
    const after = await storedProject(page);
    check("Apply set the first building's five walls to 3000 mm and left the second building's four at 2700", firstBuilding.every((id) => byId(after.walls, id).height === 3000) && secondBuilding.every((id) => byId(after.walls, id).height === 2700), json(after.walls.map((w) => [w.name, w.height])));
    check("nothing else of the design changed: every other list, the issued set, the saved draft and the layers are as they were, and each wall differs only by its height and revision", others(after, ["walls", "revision"]) === others(before, ["walls", "revision"]) && json(after.walls.map((w) => ({ ...w, height: 0, revision: 0 }))) === json(before.walls.map((w) => ({ ...w, height: 0, revision: 0 }))), firstDifference(others(before, ["walls", "revision"]), others(after, ["walls", "revision"])));
    check("it was one saved change, and Undo names it", after.revision === before.revision + 1 && (await undoButton(page).getAttribute("aria-label")) === "Undo: edit 5 walls", String(await undoButton(page).getAttribute("aria-label")));
    await undoButton(page).click(); await page.waitForTimeout(800);
    check("one Undo gives the design back as it was (apart from the revision counters Undo advances)", withoutRevision(await storedText(page)) === withoutRevision(beforeText), firstDifference(withoutRevision(beforeText), withoutRevision(await storedText(page))));
  },

  async delete({ page, vp, check }) {
    await start(page, "plain");
    const before = await storedProject(page), beforeText = await storedText(page);
    const wallIds = before.walls.map((w) => w.id);
    const expected = [...wallIds, ...before.openings.filter((o) => wallIds.includes(o.wallId)).map((o) => o.id), ...before.dimensions.filter((d) => wallIds.includes(d.wallId)).map((d) => d.id), ...(before.freeDimensions ?? []).filter((d) => (d.aRef && wallIds.includes(d.aRef.id)) || (d.bRef && wallIds.includes(d.bRef.id))).map((d) => d.id)];
    check("the rich design has five walls hosting three openings and four dimensions, and a free dimension attached to wall ends", wallIds.length === 5 && before.openings.length === 3 && before.dimensions.length === 4 && expected.length === 13, expected.length);
    await chooseTool(page, "Select");
    await page.locator("details.arch-select-kinds > summary").click(); await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Select all walls (5)" }).click(); await page.waitForTimeout(400);
    check("Select all walls takes the five walls and nothing else", sameSet(await selectedIds(page), wallIds) && (await selectionText(page)) === "Selected: 5 walls", await selectionText(page));
    await page.keyboard.press("Delete"); await page.waitForTimeout(500);
    const preview = previewOf(page);
    check("Delete with five walls selected shows a preview instead of deleting", (await preview.count()) === 1 && (await storedText(page)) === beforeText);
    check("the preview lists the five walls AND what they host and carry that nobody selected: three openings, four hosted dimensions and the free dimension attached to their ends (13 in all, worked out here from the stored records)", sameSet(await previewIds(page), expected) && (await preview.getAttribute("data-count")) === "13", json((await previewIds(page)).length));
    await preview.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "rich-02-delete-preview.png", "the rich design with all five walls selected and Delete pressed: the preview lists the five walls, the three openings, the four hosted dimensions and the attached free dimension, nothing deleted yet", null);
    await preview.getByRole("button", { name: "Cancel" }).click(); await page.waitForTimeout(300);
    check("Cancel leaves everything in place", (await preview.count()) === 0 && (await storedText(page)) === beforeText);
    await page.locator(".arch-multi-actions").getByRole("button", { name: /^Delete 5 selected/ }).click(); await page.waitForTimeout(500);
    await preview.getByRole("button", { name: "Delete" }).click(); await page.waitForTimeout(900);
    const after = await storedProject(page);
    const gone = new Set(expected);
    const lists = ["walls", "openings", "dimensions", "freeDimensions", "slabs", "roofs", "polylines", "splines", "blockInstances", "placedNotes", "roomTags", "grids"];
    check("Delete removed exactly those 13 objects: every id that was listed is gone and every other object of every list is still there", lists.every((key) => json((before[key] ?? []).filter((e) => !gone.has(e.id)).map((e) => e.id)) === json((after[key] ?? []).map((e) => e.id))), json(lists.map((key) => [key, (after[key] ?? []).length])));
    check("the objects that stayed are byte for byte as they were, and so are the issued set, the saved draft and the layers (the hidden and the locked polyline included)", lists.every((key) => json((before[key] ?? []).filter((e) => !gone.has(e.id))) === json(after[key] ?? [])) && json(after.issues) === json(before.issues) && json(after.alterationDrafts) === json(before.alterationDrafts) && json(after.drawingLayers) === json(before.drawingLayers));
    check("it was one saved change", after.revision === before.revision + 1, `${before.revision} to ${after.revision}`);
    await undoButton(page).click(); await page.waitForTimeout(900);
    check("one Undo brings back all thirteen: the design equals the one before the delete (apart from the revision counters)", withoutRevision(await storedText(page)) === withoutRevision(beforeText), firstDifference(withoutRevision(beforeText), withoutRevision(await storedText(page))));
  },

  async locked({ page, vp, check }) {
    await start(page, "plain");
    const before = await storedProject(page), beforeText = await storedText(page);
    await windowSelect(page);
    await clickPlan(page, [31000, 3500], { shift: true });
    const status = await selectionText(page);
    check("a window drag round the building and then the locked polyline far away, added with shift, selects both: five walls and what is round them, and three polylines", /Selected: 5 walls, 3 openings, 1 slab, 3 polylines/.test(status), status);
    await page.keyboard.press("Delete"); await page.waitForTimeout(600);
    const preview = previewOf(page);
    check("Delete is previewed with the design's own refusal in words naming the layer", (await preview.count()) === 1 && /Frozen/.test(await preview.getByRole("alert").innerText().catch(() => "")), await preview.innerText().catch(() => "no preview"));
    check("the button that would delete is not offered (disabled), and nothing was saved", (await preview.getByRole("button", { name: "Delete" }).isDisabled()) && (await storedText(page)) === beforeText);
    await preview.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "rich-03-locked-delete-refused.png", "the rich design with a window selection and the locked polyline added: Delete previewed with the refusal naming the Frozen layer, the Delete button off", null);
    await preview.getByRole("button", { name: "Cancel" }).click(); await page.waitForTimeout(300);
    const after = await storedProject(page);
    check("no partial delete: after Cancel all five walls, the openings, the dimensions and the locked polyline are still there, the saved design byte for byte as it was", after.walls.length === 5 && after.openings.length === 3 && !!byId(after.polylines, "00000000-0000-4000-8000-000000000b05") && (await storedText(page)) === beforeText && json(after) === json(before));
  },

  async hidden({ page, vp, check }) {
    await start(page, "hidden");
    const before = await storedProject(page), beforeText = await storedText(page);
    const hiddenId = "00000000-0000-4000-8000-000000000b04", hiddenWas = byId(before.polylines, hiddenId);
    check("the hidden polyline now lies inside the window (every point of it), on a hidden layer", hiddenWas.points.every(inWindow) && before.drawingLayers.some((l) => l.visible === false), json(hiddenWas.points));
    await windowSelect(page);
    const status = await selectionText(page), picked = await selectedIds(page);
    check("the window takes the visible polylines (2) and not the hidden one that is inside it", /Selected: 5 walls, 3 openings, 1 slab, 2 polylines/.test(status) && !picked.includes(hiddenId), status);
    await page.keyboard.press("Delete"); await page.waitForTimeout(500);
    const preview = previewOf(page);
    check("the delete preview does not list the hidden polyline", (await preview.count()) === 1 && !(await previewIds(page)).includes(hiddenId), json((await previewIds(page)).length));
    await preview.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "rich-04-hidden-not-taken.png", "the rich design with a hidden polyline inside the window: the window selection and the delete preview do not include it", null);
    await preview.getByRole("button", { name: "Delete" }).click(); await page.waitForTimeout(900);
    const after = await storedProject(page);
    check("after the delete the hidden polyline is still there and byte for byte as it was, and so are the issued set, the saved draft and the layers", json(byId(after.polylines, hiddenId)) === json(hiddenWas) && json(after.issues) === json(before.issues) && json(after.alterationDrafts) === json(before.alterationDrafts) && json(after.drawingLayers) === json(before.drawingLayers));
    await undoButton(page).click(); await page.waitForTimeout(900);
    check("one Undo gives the design back (apart from the revision counters)", withoutRevision(await storedText(page)) === withoutRevision(beforeText), firstDifference(withoutRevision(beforeText), withoutRevision(await storedText(page))));
  },
};

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), source = bytes.toString("utf8");
  const count = source.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, source.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
  finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));
const cases = red ? BREAKS.map((b) => ({ b })) : [{ b: null }];
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        for (const name of Object.keys(scenarios).filter((s) => (!wanted || s === wanted) && (!b || b.scenarios.includes(s)))) {
          const run = { name: `${vp.name}/${name}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: name, ...(b ? { break: b.what } : {}) };
          evidence.runs.push(run);
          const errors = [];
          // A browser context of its own for each scenario: the design view draws a live 3D model.
          const { context, page } = await boot(browser, vp, baseUrl, errors);
          const { check: record, finish: done } = checker(evidence, run);
          const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
          try { await scenarios[name]({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
          const { total, failed } = done();
          run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
          console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
          for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 400) : ""}`);
          await context.close();
        }
      }
    });
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ b }) => evidence.checks.some((c) => c.run.includes(`(${b.what})`) && !c.ok))) throw new Error("a break was not caught"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
