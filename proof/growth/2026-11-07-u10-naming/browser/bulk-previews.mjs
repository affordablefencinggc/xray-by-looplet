// U-10, the bulk actions that applied at once and said what they had done afterwards, now with the shared preview first: Layers > Move selection, Blocks > Make block and Blocks > Redefine from the selection. A browser journey,
// four scenarios, each in a browser context of its own, from synthetic designs written to the browser's storage through the page's own modules (u10-lib.mjs); real clicks, selects and typing; every number is read back from the saved design.
//   layer     two reference circles and two curves selected, a layer Annotation2 added through the panel, Move selection: the preview lists exactly the four with their layer before and after and moves nothing (the saved design is byte
//             for byte as it was); choosing another selection closes it; Cancel changes nothing; Apply moves the four and nothing else, one saved change that Undo names, and one Undo gives the design back; with the shapes already on the
//             layer Move selection says so and shows no preview
//   locked    a layer Frozen that is locked and holds a circle: moving it is previewed with the design's own refusal naming the layer and the button that would apply is off; nothing was saved
//   block     the same four shapes: Make block previews the block, the shapes it replaces and its instance (nothing changed), Cancel changes nothing, Keep the original shapes previews only the block, an empty name is refused in words
//             with Make block off, Apply makes the block (one saved change, the instance selected) and one Undo gives the design back
//   redefine  a block Marker with two instances and two circles selected: Redefine from the selection previews the block, both instances (one that loses the value of a tag that goes) and the circles taken; Cancel changes nothing; Apply
//             redefines it, the instances are selected, one Undo gives the design back
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node bulk-previews.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node bulk-previews.mjs [http://127.0.0.1:8127/] --expect-red  against one deliberate break at a time, each restored afterwards: each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";
import { ARROW, byId, differsOnlyBy, firstDifference, flat, others, press, previewIds, previewNotes, previewOf, previewRefusal, previewRows, sameSet, selectKinds, selectedIds, selectionText, start, storedProject, storedText, undoButton, undoLabel, withoutRevision } from "./u10-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid: a viewport name part
const wanted = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "bulk-previews.red.json" : "bulk-previews.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "bulkActionPreviews.ts", A + "BulkActionPreview.tsx", A + "LayerPanel.tsx", A + "BlocksSection.tsx", "src/studio/AffectedItemsPreview.tsx", A + "batchFields.fixture.ts"];
const BREAKS = [
  { scenarios: ["layer"], file: A + "LayerPanel.tsx", from: "else setPendingMove(to);", to: "else run(`${word(moved)} moved to layer \"${layerName}\".`, () => moveSelectionToLayer(project, selection, to).draft);", what: "Layers: Move selection applies at once and shows no preview" },
  { scenarios: ["layer"], file: A + "bulkActionPreviews.ts", from: "items: [...result.items.map((a) => itemOf(p, a)), ...followers]", to: "items: [...result.items.map((a) => itemOf(p, a)), ...followers].slice(0, 1)", what: "the move preview lists only the first object it would change" },
  { scenarios: ["layer"], file: A + "BulkActionPreview.tsx", from: "useEffect(() => setValue(null), [resetKey]);", to: "useEffect(() => {}, [resetKey]);", what: "a preview stays open after the selection changes" },
  { scenarios: ["locked"], file: "src/studio/AffectedItemsPreview.tsx", from: "disabled={Boolean(refusal) || count === 0}", to: "disabled={count === 0}", what: "Apply is offered although the design refuses the change" },
  { scenarios: ["block"], file: A + "BlocksSection.tsx", from: "const make = () => setPending({ kind: \"make\" });", to: "const make = () => { const m = previewMakeBlock(project, () => ({ name, ids: shapes, base: [typed(baseX), typed(baseY)], attributes: parseAttributes(attributes), keepOriginals: keep })); if (m.draft) run(() => m.draft!, () => { if (m.selectAfter && onSelection) onSelection(m.selectAfter); }); };", what: "Blocks: Make block applies at once and shows no preview" },
  { scenarios: ["block"], file: A + "bulkActionPreviews.ts", from: "const notes = input.keepOriginals\n", to: "const notes = !input.keepOriginals\n", what: "the make block preview says the originals stay when they are replaced, and the other way round" },
  { scenarios: ["redefine"], file: A + "bulkActionPreviews.ts", from: "items: [block, ...instanceItems, ...taken]", to: "items: [block, ...taken]", what: "the redefine preview does not list the instances that will change" },
  { scenarios: ["redefine"], file: A + "BlocksSection.tsx", from: "onClick={() => setPending({ kind: \"redefine\", definitionId: d.id })}", to: "onClick={() => setPending({ kind: \"make\" })}", what: "Redefine from selection opens the preview of making a new block" },
];

const evidence = makeEvidence({ schema: "xray.u10-bulk-previews.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const layerPanel = async (page) => { const d = page.getByTestId("layer-panel"); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; };
const blocksSection = (page) => page.getByTestId("blocks-section");
const showPreview = async (page) => { await previewOf(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); };

const scenarios = {
  async layer({ page, vp, check }) {
    await start(page, "batch");
    const initial = await storedProject(page), shapeIds = [...initial.circles.map((c) => c.id), ...initial.arcs.map((a) => a.id)];
    const select = () => selectKinds(page, [/^Select all reference circles/, /^Select all curves/]);
    await select();
    check("the two reference circles and the two curves are selected", sameSet(await selectedIds(page), shapeIds) && (await selectionText(page)) === "Selected: 2 reference circles, 2 curves", await selectionText(page));
    const panel = await layerPanel(page);
    await panel.getByLabel("New layer name").fill("Annotation2"); await press(page, panel.getByRole("button", { name: "Add layer", exact: true }));
    const added = await storedProject(page), layer = added.drawingLayers.find((l) => l.name === "Annotation2");
    check("a layer Annotation2 was added through the panel and the four shapes are still selected", Boolean(layer) && sameSet(await selectedIds(page), shapeIds), { layers: added.drawingLayers?.map((l) => l.name), selected: (await selectedIds(page)).length });
    const base = await storedText(page), baseLabel = await undoLabel(page), preview = previewOf(page);
    await panel.getByLabel("Move selection to layer").selectOption({ label: "Annotation2" });
    await press(page, panel.getByRole("button", { name: "Move selection", exact: true }));
    check("Move selection shows the preview and moves nothing: the saved design is byte for byte as it was and the Undo button still names the same step", (await preview.count()) === 1 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel, { previews: await preview.count(), label: await undoLabel(page) });
    check("it is titled Move 4 objects to layer \"Annotation2\", counts 4 and says nothing has changed yet", flat(await preview.locator("h3").innerText()) === "Move 4 objects to layer \"Annotation2\"" && (await preview.getAttribute("data-count")) === "4" && /4 items will change\. Nothing has changed yet\./.test(await preview.innerText()), flat(await preview.innerText()).slice(0, 160));
    const rows = await previewRows(page);
    check("it lists exactly the four selected shapes, each with its layer before and after, and the four read differently (a circle at 20000, 1000 and another at 21500, 1000)", sameSet(await previewIds(page), shapeIds) && rows.every((r) => r.includes(`layer "General" ${ARROW} "Annotation2"`)) && new Set(rows).size === 4 && rows.some((r) => /Reference circle at 20000, 1000, radius 300/.test(r)) && rows.some((r) => /Curve at 23000, 4000, radius 1500/.test(r)), rows);
    await showPreview(page);
    await shot(page, vp.name, "01-layer-preview.png", "the Layers panel after Move selection with two circles and two curves selected: the preview lists the four with their layer before and after, says nothing has changed yet and offers Move and Cancel", null);
    await page.getByRole("button", { name: /^Select all slabs/ }).click(); await page.waitForTimeout(450);
    check("choosing another selection while the preview is open closes it (it described the old selection) and changes nothing", (await preview.count()) === 0 && (await storedText(page)) === base, { previews: await preview.count() });
    await select();
    await press(page, panel.getByRole("button", { name: "Move selection", exact: true }));
    await preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(400);
    check("Cancel removes the preview and leaves the saved design and the Undo step exactly as they were", (await preview.count()) === 0 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel);
    await press(page, panel.getByRole("button", { name: "Move selection", exact: true }));
    await preview.getByRole("button", { name: "Move", exact: true }).click(); await page.waitForTimeout(800);
    const after = await storedProject(page);
    check("Apply moved the four shapes to Annotation2 and nothing else of the design changed: every other list is as it was and each shape differs only by its layer", after.circles.every((c) => c.layerId === layer.id) && after.arcs.every((a) => a.layerId === layer.id) && others(after, ["circles", "arcs", "revision"]) === others(added, ["circles", "arcs", "revision"]) && differsOnlyBy(added.circles, after.circles, "layerId") && differsOnlyBy(added.arcs, after.arcs, "layerId"), { circles: after.circles.map((c) => c.layerId), arcs: after.arcs.map((a) => a.layerId) });
    check("it was one saved change that Undo names, the preview is gone and the panel says 4 objects moved to layer \"Annotation2\".", after.revision === added.revision + 1 && /^Undo: edit 2 circles and 2 arcs/.test(await undoLabel(page)) && (await preview.count()) === 0 && /4 objects moved to layer "Annotation2"\./.test(flat(await panel.locator(".arch-layer-message").innerText())), { before: added.revision, after: after.revision, label: await undoLabel(page) });
    await press(page, panel.getByRole("button", { name: "Move selection", exact: true }));
    check("with the shapes on the layer already, Move selection says so in words and shows no preview", (await preview.count()) === 0 && /The selected objects are on layer "Annotation2" already\./.test(flat(await panel.locator(".arch-layer-message").innerText())), flat(await panel.locator(".arch-layer-message").innerText()));
    await undoButton(page).click(); await page.waitForTimeout(800);
    check("one Undo gives the design back as it was (apart from the revision counters Undo advances)", withoutRevision(await storedText(page)) === withoutRevision(base), firstDifference(withoutRevision(base), withoutRevision(await storedText(page))));
  },

  async locked({ page, vp, check }) {
    await start(page, "locked");
    const before = await storedProject(page), base = await storedText(page), baseLabel = await undoLabel(page);
    const circles = before.circles.map((c) => c.id);
    check("the design has a locked layer Frozen that holds the first circle", before.drawingLayers.some((l) => l.name === "Frozen" && l.locked) && byId(before.circles, circles[0]).layerId === "layer-frozen" && byId(before.circles, circles[1]).layerId === undefined);
    await selectKinds(page, [/^Select all reference circles/]);
    const panel = await layerPanel(page), preview = previewOf(page);
    await panel.getByLabel("Move selection to layer").selectOption({ label: "Annotation" });
    await press(page, panel.getByRole("button", { name: "Move selection", exact: true }));
    const refusal = await previewRefusal(page);
    check("moving the two circles is previewed with the design's own refusal naming the locked layer, and nothing is saved", (await preview.count()) === 1 && /"Frozen"/.test(refusal ?? "") && /locked/.test(refusal ?? "") && (await storedText(page)) === base, refusal);
    check("the button that would apply it is off, and both circles are still listed as what the move would have changed", await preview.getByRole("button", { name: "Move", exact: true }).isDisabled() && sameSet(await previewIds(page), circles), { disabled: await preview.getByRole("button", { name: "Move", exact: true }).isDisabled(), ids: (await previewIds(page)).length });
    await showPreview(page);
    await shot(page, vp.name, "02-layer-refused.png", "the Layers panel after Move selection with a circle on the locked layer Frozen: the preview lists both circles and says in the design's words why it would not accept the move; the Move button is off", null);
    await preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(400);
    check("Cancel leaves the saved design and the Undo step as they were", (await preview.count()) === 0 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel);
  },

  async block({ page, vp, check }) {
    await start(page, "batch");
    const before = await storedProject(page), base = await storedText(page), baseLabel = await undoLabel(page), shapeIds = [...before.circles.map((c) => c.id), ...before.arcs.map((a) => a.id)];
    await selectKinds(page, [/^Select all reference circles/, /^Select all curves/]);
    const section = blocksSection(page), preview = previewOf(page);
    await section.scrollIntoViewIfNeeded();
    await section.getByLabel("Block name", { exact: true }).fill("Marker2");
    const at = [Number(await section.getByLabel("Base point X mm", { exact: true }).inputValue()), Number(await section.getByLabel("Base point Y mm", { exact: true }).inputValue())];
    await press(page, section.getByRole("button", { name: "Make block", exact: true }));
    check("Make block shows the preview and changes nothing: the saved design is byte for byte as it was and the Undo button names the same step", (await preview.count()) === 1 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel, { previews: await preview.count() });
    check("it is titled Make a block \"Marker2\" of 4 shapes, counts 6 (the block, the four shapes, its instance) and says nothing has changed yet", flat(await preview.locator("h3").innerText()) === "Make a block \"Marker2\" of 4 shapes" && (await preview.getAttribute("data-count")) === "6" && /6 items will change\. Nothing has changed yet\./.test(await preview.innerText()), flat(await preview.innerText()).slice(0, 160));
    const rows = await previewRows(page), ids = await previewIds(page);
    check("it lists the four shapes (removed, and told apart by where they are), the block added to the design's blocks with its shape count and base point, and the instance added at the base point", shapeIds.every((id) => ids.includes(id)) && rows.filter((r) => /removed$/.test(r)).length === 4 && rows.some((r) => /Block Marker2 added to this design's blocks: 4 shapes, base point /.test(r) && r.includes(`${at[0]}, ${at[1]}`)) && rows.some((r) => /Block Marker2 added at the base point$/.test(r)) && new Set(rows).size === 6, rows);
    check("it says the four selected shapes are replaced by one instance of the block at the base point", sameSet(await previewNotes(page), ["The 4 selected shapes are replaced by one instance of the block at the base point (turned 0, scale 1), so the plan looks as it did."]), await previewNotes(page));
    await showPreview(page);
    await shot(page, vp.name, "03-make-block-preview.png", "the Blocks section after Make block with two circles and two curves selected: the preview lists the block that would be added, the four shapes it would replace and the instance, says what the plan will look like and offers Make block and Cancel", null);
    await preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(400);
    check("Cancel removes the preview and leaves the saved design and the Undo step exactly as they were", (await preview.count()) === 0 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel);
    await section.getByLabel("Keep the original shapes").check();
    await press(page, section.getByRole("button", { name: "Make block", exact: true }));
    check("with Keep the original shapes the preview lists only the block (1 item) and says the shapes stay in the drawing", (await preview.getAttribute("data-count")) === "1" && sameSet(await previewNotes(page), ["The original shapes stay in the drawing; the block has no instance until you insert one."]) && (await storedText(page)) === base, { count: await preview.getAttribute("data-count"), notes: await previewNotes(page) });
    await preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);
    await section.getByLabel("Keep the original shapes").uncheck();
    await section.getByLabel("Block name", { exact: true }).fill("");
    await press(page, section.getByRole("button", { name: "Make block", exact: true }));
    check("an empty name is refused in the design's words (A block needs a name.) with the button that would make it off, and nothing is saved", (await previewRefusal(page)) === "A block needs a name." && (await preview.getByRole("button", { name: "Make block", exact: true }).isDisabled()) && (await storedText(page)) === base, await previewRefusal(page));
    await preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);
    await section.getByLabel("Block name", { exact: true }).fill("Marker2");
    await press(page, section.getByRole("button", { name: "Make block", exact: true }));
    await preview.getByRole("button", { name: "Make block", exact: true }).click(); await page.waitForTimeout(800);
    const after = await storedProject(page), definition = (after.blockDefinitions ?? [])[0], instance = (after.blockInstances ?? [])[0];
    check("Apply made the block: the four shapes are gone, there is one block Marker2 of four shapes and one instance at its base point, and nothing else of the design changed", after.circles.length === 0 && after.arcs.length === 0 && after.blockDefinitions?.length === 1 && definition.name === "Marker2" && definition.members.length === 4 && after.blockInstances?.length === 1 && instance.at[0] === at[0] && instance.at[1] === at[1] && others(after, ["circles", "arcs", "blockDefinitions", "blockInstances", "revision"]) === others(before, ["circles", "arcs", "blockDefinitions", "blockInstances", "revision"]), { circles: after.circles.length, arcs: after.arcs.length, definitions: after.blockDefinitions?.length, instances: after.blockInstances?.length });
    check("it was one saved change that Undo names, the instance is the selection and the preview is gone", after.revision === before.revision + 1 && /^Undo: add block; remove 2 circles and 2 arcs/.test(await undoLabel(page)) && (await selectionText(page)) === "Selected: 1 block" && (await preview.count()) === 0, { before: before.revision, after: after.revision, label: await undoLabel(page), selection: await selectionText(page) });
    await undoButton(page).click(); await page.waitForTimeout(800);
    check("one Undo gives the design back as it was (apart from the revision counters Undo advances)", withoutRevision(await storedText(page)) === withoutRevision(base), firstDifference(withoutRevision(base), withoutRevision(await storedText(page))));
  },

  async redefine({ page, vp, check }) {
    await start(page, "blocks");
    const before = await storedProject(page), base = await storedText(page), baseLabel = await undoLabel(page), circles = before.circles.map((c) => c.id);
    check("the design has a block Marker of two shapes with the attribute TAG and two instances (the second gave TAG the value M2), and two reference circles", before.blockDefinitions?.length === 1 && before.blockDefinitions[0].members.length === 2 && before.blockInstances?.length === 2 && before.blockInstances[1].values.TAG === "M2" && circles.length === 2);
    await selectKinds(page, [/^Select all reference circles/]);
    const section = blocksSection(page), preview = previewOf(page);
    await section.scrollIntoViewIfNeeded();
    await section.getByLabel("Attributes", { exact: true }).fill("REV=1");
    await press(page, section.getByRole("button", { name: "Redefine Marker from the selection", exact: true }));
    check("Redefine from selection shows the preview and changes nothing: the saved design is byte for byte as it was and the Undo button names the same step", (await preview.count()) === 1 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel, { previews: await preview.count() });
    check("it is titled Redefine block \"Marker\" from 2 shapes, counts 5 (the block, its two instances, the two circles) and says nothing has changed yet", flat(await preview.locator("h3").innerText()) === "Redefine block \"Marker\" from 2 shapes" && (await preview.getAttribute("data-count")) === "5" && /5 items will change\. Nothing has changed yet\./.test(await preview.innerText()), flat(await preview.innerText()).slice(0, 160));
    const rows = await previewRows(page), ids = await previewIds(page);
    check("it lists the block (2 shapes to 2 shapes, attribute REV, was TAG), both instances (the one that gave TAG a value says it is dropped) and the two circles taken out of the drawing", ids.includes("block-def-marker") && ids.includes("block-inst-1") && ids.includes("block-inst-2") && circles.every((id) => ids.includes(id)) && rows.some((r) => /Block Marker redefined: 2 shapes to 2 shapes, attribute REV \(was TAG\)$/.test(r)) && rows.some((r) => /Block Marker draws the new shapes at its own place$/.test(r)) && rows.some((r) => /Block Marker draws the new shapes at its own place; values dropped: TAG$/.test(r)) && rows.filter((r) => /removed$/.test(r)).length === 2, rows);
    check("it says how many instances change and that the two selected shapes are taken out of the drawing", sameSet(await previewNotes(page), ["The 2 instances of the block draw the new shapes at their own places and keep the values they were given for the tags that remain.", "The 2 selected shapes are taken out of the drawing."]), await previewNotes(page));
    await showPreview(page);
    await shot(page, vp.name, "04-redefine-preview.png", "the Blocks section after Redefine from selection with the two circles selected and the attribute REV typed: the preview lists the block, both instances (one losing the value of TAG) and the circles taken, with Redefine and Cancel", null);
    await preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(400);
    check("Cancel removes the preview and leaves the saved design and the Undo step exactly as they were", (await preview.count()) === 0 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel);
    await press(page, section.getByRole("button", { name: "Redefine Marker from the selection", exact: true }));
    await preview.getByRole("button", { name: "Redefine", exact: true }).click(); await page.waitForTimeout(800);
    const after = await storedProject(page), definition = after.blockDefinitions[0];
    check("Apply redefined the block: it now holds the two circles' shapes and the attribute REV, the circles are gone, both instances are still there (the second without its TAG value), and nothing else changed", definition.members.length === 2 && definition.members.every((m) => m.kind === "circle") && definition.attributes.length === 1 && definition.attributes[0].tag === "REV" && after.circles.length === 0 && after.blockInstances.length === 2 && after.blockInstances[1].values.TAG === undefined && others(after, ["circles", "blockDefinitions", "blockInstances", "revision"]) === others(before, ["circles", "blockDefinitions", "blockInstances", "revision"]), { members: definition.members.map((m) => m.kind), attributes: definition.attributes, circles: after.circles.length });
    check("it was one saved change, the two instances are the selection and the preview is gone", after.revision === before.revision + 1 && (await selectionText(page)) === "Selected: 2 blocks" && (await preview.count()) === 0, { before: before.revision, after: after.revision, selection: await selectionText(page), label: await undoLabel(page) });
    await undoButton(page).click(); await page.waitForTimeout(800);
    check("one Undo gives the design back as it was (apart from the revision counters Undo advances)", withoutRevision(await storedText(page)) === withoutRevision(base), firstDifference(withoutRevision(base), withoutRevision(await storedText(page))));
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
