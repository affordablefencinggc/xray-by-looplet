// U-10, every batch field in the browser. The 2026-10-29 and 2026-11-06 journeys ran the batch preview for Wall height (and Opening width on the labelled demonstration); this one runs the others the row names, on the batch-fields design
// (batchFields.fixture.ts: the demonstration and one more of each kind), written to the browser's storage through the page's own modules: opening width, height and sill; slab thickness, step and material; roof bearing and eaves;
// circle radius; curve radius; dimension offset; free dimension offset. Real clicks, selects and typing; every number is read back from the saved design, and the expected sets are worked out here from the stored records.
// For every field: the box shows "mixed" (the objects differ); typing a value shows the shared preview (the exact title, the count, each object that would change with its value before and after, "Nothing has changed yet") and the
// saved design is byte for byte as it was; Cancel changes nothing; Apply (where the design accepts the value) changes exactly those objects and that field, as one saved change that Undo names, and one Undo gives the design back. Values the design
// refuses (a door sill that is not zero, a window that would stand above its wall, a thickness of 0, a negative eave or radius) are previewed with the design's own refusal in words and the Apply button off.
// Five scenarios (openings, slabs, roofs, curves, dimensions), each in a browser context of its own, at desktop 1280x800 and tablet 834x1112.
//
//   node batch-fields.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node batch-fields.mjs [http://127.0.0.1:8127/] --expect-red  against one deliberate break at a time, each restored afterwards: each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";
import { ARROW, differsOnlyBy, firstDifference, flat, others, previewIds, previewRefusal, previewRows, sameSet, selectKinds, selectedIds, selectionText, setBatchField, start, storedProject, storedText, undoButton, undoLabel, withoutRevision } from "./u10-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid: a viewport name part
const wanted = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "batch-fields.red.json" : "batch-fields.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "batchEdit.ts", A + "MultiSelectionPanel.tsx", "src/studio/AffectedItemsPreview.tsx", A + "batchFields.fixture.ts"];
const BREAKS = [
  { scenarios: ["slabs"], file: "src/studio/AffectedItemsPreview.tsx", from: "will change. Nothing has changed yet.", to: "will change.", what: "the preview does not say that nothing has changed yet" },
  { scenarios: ["openings"], file: "src/studio/AffectedItemsPreview.tsx", from: "disabled={Boolean(refusal) || count === 0}", to: "disabled={count === 0}", what: "Apply is offered although the design refuses the change" },
  { scenarios: ["slabs"], file: A + "MultiSelectionPanel.tsx", from: "onCancel={() => setPending(null)}", to: "onCancel={apply}", what: "Cancel applies the change" },
  { scenarios: ["openings"], file: A + "batchEdit.ts", from: "const first = rows[0][key], mixed = rows.some((record) => record[key] !== first);", to: "const first = rows[0][key], mixed = false;", what: "a field the objects differ in is shown as the first object's value, not as mixed" },
  { scenarios: ["curves"], file: A + "batchEdit.ts", from: "return previewDraft(p, editSelection(p, ids, kind, key, value));", to: "return previewDraft(p, editSelection(p, ids.slice(0, 1), kind, key, value));", what: "the batch edit changes and previews only the first selected object" },
  { scenarios: ["slabs"], file: A + "batchEdit.ts", from: "    { key: \"material\", label: \"Slab material\", type: \"text\" },\n", to: "", what: "the slab material field is not offered" },
];

const evidence = makeEvidence({ schema: "xray.u10-batch-fields.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const showPreview = async (page) => { await page.getByTestId("affected-items-preview").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); };

/**
 * One field of one kind across the selection, run to its end. spec: list (the design's list), key, label (the box), kind (the plural in the box's name), value, title (the preview's title), undo (a pattern for the Undo button after Apply),
 * and either refuse (a pattern for the design's refusal) or nothing (the design accepts the value, so Cancel and then Apply are run). `capture` takes a picture of the preview.
 */
async function field({ page, vp, check }, spec) {
  const { list, key, label, value, title, undo, refuse, capture } = spec;
  const before = await storedProject(page), base = await storedText(page), baseLabel = await undoLabel(page);
  const records = before[list], changing = records.filter((r) => r[key] !== value), unchanging = records.filter((r) => r[key] === value);
  const box = page.getByLabel(label, { exact: true });
  check(`${label}: the objects differ, so the box is empty and marked mixed`, (await box.count()) === 1 && (await box.inputValue()) === "" && (await box.getAttribute("data-mixed")) === "true", { count: await box.count(), value: await box.inputValue().catch(() => null) });
  await setBatchField(page, label, value);
  const preview = page.getByTestId("affected-items-preview");
  check(`${label} set to ${value}: the preview is titled "${title}", counts ${changing.length} and says nothing has changed yet, and the saved design is byte for byte as it was`, (await preview.count()) === 1 && flat(await preview.locator("h3").innerText()) === title && (await preview.getAttribute("data-count")) === String(changing.length) && new RegExp(`${changing.length} ${changing.length === 1 ? "item" : "items"} will change\\. Nothing has changed yet\\.`).test(await preview.innerText()) && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel, { count: await preview.count(), title: (await preview.count()) ? flat(await preview.locator("h3").innerText()) : null, dataCount: (await preview.count()) ? await preview.getAttribute("data-count") : null });
  const rows = await previewRows(page), shown = (v) => (typeof v === "string" ? `"${v}"` : String(v));
  check(`it lists exactly the ${changing.length} object${changing.length === 1 ? "" : "s"} whose ${key} is not ${shown(value)} already${unchanging.length ? ` (the ${unchanging.length} that already have it are not listed)` : ""}, each with its value before and after`, sameSet(await previewIds(page), changing.map((r) => r.id)) && changing.every((r) => rows.some((row) => row.startsWith(r.id.slice(0, 8)) && row.includes(`${key} ${shown(r[key])} ${ARROW} ${shown(value)}`))), { ids: (await previewIds(page)).length, rows });
  if (capture) { await showPreview(page); await shot(page, vp.name, capture.file, capture.what, null); }
  if (refuse) {
    const refusal = await previewRefusal(page);
    check(`the design's own refusal is shown in words (${refuse.source}) and the button that would apply it is off`, refuse.pattern.test(refusal ?? "") && (await preview.getByRole("button", { name: "Apply", exact: true }).isDisabled()) && (await storedText(page)) === base, refusal);
    await preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(400);
    check("Cancel removes the preview and leaves the saved design and the Undo step as they were", (await preview.count()) === 0 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel);
    return;
  }
  check("no refusal: the design accepts the value and Apply is on", (await previewRefusal(page)) === null && !(await preview.getByRole("button", { name: "Apply", exact: true }).isDisabled()));
  await preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(400);
  check("Cancel removes the preview and leaves the saved design and the Undo step exactly as they were", (await preview.count()) === 0 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel);
  // Cancel leaves the selection as it was: asking again does not need selecting again.
  await setBatchField(page, label, value);
  await preview.getByRole("button", { name: "Apply", exact: true }).click(); await page.waitForTimeout(800);
  const after = await storedProject(page);
  check(`Apply set ${key} to ${shown(value)} on every ${list} object and changed nothing else: each record differs only by that field and every other list is as it was`, after[list].every((r) => r[key] === value) && differsOnlyBy(before[list], after[list], key) && others(after, [list, "revision"]) === others(before, [list, "revision"]), { values: after[list].map((r) => r[key]) });
  check(`it was one saved change that Undo names, and the preview is gone`, after.revision === before.revision + 1 && undo.test(await undoLabel(page)) && (await preview.count()) === 0, { before: before.revision, after: after.revision, label: await undoLabel(page) });
  await undoButton(page).click(); await page.waitForTimeout(800);
  check("one Undo gives the design back as it was (apart from the revision counters Undo advances)", withoutRevision(await storedText(page)) === withoutRevision(base), firstDifference(withoutRevision(base), withoutRevision(await storedText(page))));
  // Undo clears the selection: the next field of the scenario selects again.
}

const selection = {
  openings: [/^Select all openings/], slabs: [/^Select all slabs/], roofs: [/^Select all roofs/],
  curves: [/^Select all reference circles/, /^Select all curves/], dimensions: [/^Select all dimensions/, /^Select all free dimensions/],
};
const scenarios = {
  async openings(ctx) {
    await start(ctx.page, "batch");
    const { page, check } = ctx, before = await storedProject(page);
    check("the design has three openings that differ in width (1800, 2400, 870), height (2400, 1400, 2100) and sill (0, 1000, 0)", before.openings.length === 3 && new Set(before.openings.map((o) => o.width)).size === 3 && new Set(before.openings.map((o) => o.height)).size === 3 && new Set(before.openings.map((o) => o.sill)).size === 2);
    const run = async (spec) => { await selectKinds(page, selection.openings); await field(ctx, spec); };
    await run({ list: "openings", key: "width", label: "Opening width mm (openings)", value: 1000, title: "Set Opening width mm to 1000 on 3 openings", undo: /^Undo: edit 2 doors and window$/ });
    await run({ list: "openings", key: "height", label: "Opening height mm (openings)", value: 1700, title: "Set Opening height mm to 1700 on 3 openings", undo: /^Undo: edit 2 doors and window$/ });
    await run({ list: "openings", key: "height", label: "Opening height mm (openings)", value: 2400, title: "Set Opening height mm to 2400 on 3 openings", refuse: { pattern: /^Opening must fit within its host wall\.$/, source: "W01 would stand 3400 mm above the floor in a 2700 mm wall" }, capture: { file: "b1-openings-refused.png", what: "three openings selected and the opening height set to 2400: the preview lists the two that would change and says in the design's words that an opening must fit within its wall; Apply is off" } });
    await run({ list: "openings", key: "sill", label: "Sill height mm (openings)", value: 0, title: "Set Sill height mm to 0 on 3 openings", undo: /^Undo: edit window$/ });
    await run({ list: "openings", key: "sill", label: "Sill height mm (openings)", value: 100, title: "Set Sill height mm to 100 on 3 openings", refuse: { pattern: /^Door sill must be zero\.$/, source: "a door's sill must be zero" } });
  },
  async slabs(ctx) {
    await start(ctx.page, "batch");
    const { page, check } = ctx, before = await storedProject(page);
    check("the design has two slabs that differ in thickness (150, 200), step (0, 100) and material (Concrete, Timber)", before.slabs.length === 2 && new Set(before.slabs.map((s) => s.thickness)).size === 2 && new Set(before.slabs.map((s) => s.offset)).size === 2 && new Set(before.slabs.map((s) => s.material)).size === 2);
    const run = async (spec) => { await selectKinds(page, selection.slabs); await field(ctx, spec); };
    await run({ list: "slabs", key: "thickness", label: "Slab thickness mm (slabs)", value: 250, title: "Set Slab thickness mm to 250 on 2 slabs", undo: /^Undo: edit 2 slabs$/, capture: { file: "b2-slabs-preview.png", what: "two slabs selected and the slab thickness set to 250: the preview lists both with their thickness before and after, says nothing has changed yet and offers Apply and Cancel" } });
    await run({ list: "slabs", key: "offset", label: "Slab step / level offset mm (slabs)", value: 50, title: "Set Slab step / level offset mm to 50 on 2 slabs", undo: /^Undo: edit 2 slabs$/ });
    await run({ list: "slabs", key: "material", label: "Slab material (slabs)", value: "Timber", title: "Set Slab material to Timber on 2 slabs", undo: /^Undo: edit slab$/ });
    await run({ list: "slabs", key: "thickness", label: "Slab thickness mm (slabs)", value: 0, title: "Set Slab thickness mm to 0 on 2 slabs", refuse: { pattern: /^Ground slab thickness must be greater than 0 mm \(1 more problem after this\)\. The design was not changed\.$/, source: "it names the slab and the rule" } });
  },
  async roofs(ctx) {
    await start(ctx.page, "batch");
    const { page, check } = ctx, before = await storedProject(page);
    check("the design has two roofs that differ in bearing (2700, 3000) and eaves (450, 600)", before.roofs.length === 2 && new Set(before.roofs.map((r) => r.offset)).size === 2 && new Set(before.roofs.map((r) => r.eaves)).size === 2);
    const run = async (spec) => { await selectKinds(page, selection.roofs); await field(ctx, spec); };
    await run({ list: "roofs", key: "offset", label: "Roof bearing above level mm (roofs)", value: 3200, title: "Set Roof bearing above level mm to 3200 on 2 roofs", undo: /^Undo: edit 2 roofs$/ });
    await run({ list: "roofs", key: "eaves", label: "Eave overhang mm (roofs)", value: 500, title: "Set Eave overhang mm to 500 on 2 roofs", undo: /^Undo: edit 2 roofs$/ });
    await run({ list: "roofs", key: "eaves", label: "Eave overhang mm (roofs)", value: -100, title: "Set Eave overhang mm to -100 on 2 roofs", refuse: { pattern: /^Main roof eave overhang cannot be below 0 mm \(1 more problem after this\)\. The design was not changed\.$/, source: "it names the roof and the rule" } });
  },
  async curves(ctx) {
    await start(ctx.page, "batch");
    const { page, check } = ctx, before = await storedProject(page);
    check("the design has two reference circles (radius 300, 450) and two curves (radius 1000, 1500)", before.circles.length === 2 && before.arcs.length === 2 && new Set(before.circles.map((c) => c.radius)).size === 2 && new Set(before.arcs.map((a) => a.radius)).size === 2);
    await selectKinds(ctx.page, selection.curves);
    check("selecting both kinds gives each its own set of fields: Circle radius for the circles and Arc radius for the curves", (await page.getByLabel("Circle radius mm (reference circles)", { exact: true }).count()) === 1 && (await page.getByLabel("Arc radius mm (curves)", { exact: true }).count()) === 1 && (await selectionText(page)) === "Selected: 2 reference circles, 2 curves", await selectionText(page));
    const run = async (spec) => { await selectKinds(page, selection.curves); await field(ctx, spec); };
    await run({ list: "circles", key: "radius", label: "Circle radius mm (reference circles)", value: 500, title: "Set Circle radius mm to 500 on 2 reference circles", undo: /^Undo: edit 2 circles$/, capture: { file: "b3-curves-preview.png", what: "two circles and two curves selected and the circle radius set to 500: the preview lists the two circles only (the curves are not in it) with their radius before and after" } });
    await run({ list: "arcs", key: "radius", label: "Arc radius mm (curves)", value: 1200, title: "Set Arc radius mm to 1200 on 2 curves", undo: /^Undo: edit 2 arcs$/ });
    await run({ list: "circles", key: "radius", label: "Circle radius mm (reference circles)", value: -5, title: "Set Circle radius mm to -5 on 2 reference circles", refuse: { pattern: /must be greater than 0.* The design was not changed\.$/, source: "a radius must be greater than 0" } });
  },
  async dimensions(ctx) {
    await start(ctx.page, "batch");
    const { page, check } = ctx, before = await storedProject(page);
    check("the design has six dimensions (four at -650, -900 and 500) and two free dimensions (offsets 650 and 400)", before.dimensions.length === 6 && before.dimensions.filter((d) => d.offset === -650).length === 4 && before.freeDimensions?.length === 2 && new Set(before.freeDimensions.map((d) => d.offset)).size === 2);
    const run = async (spec) => { await selectKinds(page, selection.dimensions); await field(ctx, spec); };
    await run({ list: "dimensions", key: "offset", label: "Dimension offset mm (dimensions)", value: -700, title: "Set Dimension offset mm to -700 on 6 dimensions", undo: /^Undo: edit 6 dimensions$/, capture: { file: "b4-dimensions-preview.png", what: "six dimensions and two free dimensions selected and the dimension offset set to -700: the preview lists the six dimensions only, each with its offset before and after" } });
    await run({ list: "dimensions", key: "offset", label: "Dimension offset mm (dimensions)", value: -650, title: "Set Dimension offset mm to -650 on 6 dimensions", undo: /^Undo: edit 2 dimensions$/ });
    await run({ list: "freeDimensions", key: "offset", label: "Free dimension offset mm (free dimensions)", value: 800, title: "Set Free dimension offset mm to 800 on 2 free dimensions", undo: /^Undo: edit 2 free dimensions$/ });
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
        for (const [scenario, body] of Object.entries(scenarios)) {
          if ((b && !b.scenarios.includes(scenario)) || (wanted && scenario !== wanted)) continue;
          const run = { name: `${vp.name}/${scenario}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario, ...(b ? { break: b.what } : {}) };
          evidence.runs.push(run);
          const errors = [];
          const { context, page } = await boot(browser, vp, baseUrl, errors);
          const { check: record, finish: done } = checker(evidence, run);
          const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
          try { await body({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
          const { total, failed } = done();
          run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
          console.log(`${red ? (failed.length ? "RED  " : "held ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
          for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 400) : ""}`);
          await context.close();
        }
      }
    });
    if (b) {
      const wentRed = new Set(evidence.checks.filter((c) => c.run.includes(`(${b.what})`) && !c.ok).map((c) => c.run)), all = evidence.runs.filter((r) => r.break === b.what).length;
      console.log(`${wentRed.size ? "CAUGHT" : "NOT CAUGHT"}: ${b.what} (${wentRed.size} of ${all} runs went red)`);
    }
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ b }) => evidence.checks.some((c) => c.run.includes(`(${b.what})`) && !c.ok))) throw new Error("a break was not caught"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
