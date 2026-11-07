// The roof goes with its walls (the chief's order of 2026-11-06; found by the C-08 journey, where a window round the building left its roof behind). The C-08 richer-design journey of proof/growth/2026-11-04-c08-richer-design, kept whole, with the roof checked as well: the window does not take the roof (the plan does not draw one), the preview lists it and says it goes with the walls, the apply moves it where arithmetic from its stored corners puts it, one Undo restores it, a row copy copies it. One scenario in its own browser context: the demonstration building is replaced (in the page, from the app's own modules) by the rich design of
// richDesign.fixture.ts: three layers (one hidden, one locked, each with an object far from the building), curves, a block inserted twice, notes, an attached and a loose free dimension, an issued set and a saved alteration
// draft. A real window drag on the plan selects the building and what is round it; then, with typed values in the Move, rotate, scale or copy panel and real clicks:
//   move, rotate and scale  each shows its preview, is applied and read from the saved design against arithmetic written out in this file from the corners the design stored before: every id kept, walls, a polyline, a spline,
//                           a block instance, a note, a free dimension moved to where the arithmetic says, a door's record kept, the issue, the saved alteration draft, the layer table and the hidden and locked objects byte for
//                           byte as they were; then the Undo button puts the whole saved design back byte for byte
//   locked                  the object on the locked layer, selected alone, cannot be moved: the preview refuses in words naming the layer, and nothing changes
//   copy                    a row of one copy 12000 mm on: the originals are as they were, new objects are added, the issue and the draft are untouched; Undo puts the design back byte for byte
//   select                  the Copy as select shows all its option texts at the size of the window (none is cut off)
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
// ---- DERIVED AGAIN 2026-11-08 (w-editor, the chief's go on the naming of a free dimension): this file is proof/growth/2026-11-07-c08-dimensions/browser/c08-dimensions.mjs with TWO checks changed and TWO breaks added (the six breaks and everything else are as they were): the two sentences of the Transform card
// that name a free dimension (S2 "follows Wall 1, which is not selected ..." and S3 "was copied as fixed points ...") now name it by where it is ("Free dimension from 0, 0 to 9000, 0"), as src/studio/architect/transforms.ts says since that go. The expected place is
// read from the dimension the scenario stored, not from the app. `diff -u` against the original is in browser/diffs/; the ORIGINAL (a byte-identical copy), run once against the changed code, is in proof/growth/2026-11-08-c08-dimension-names-original/browser/.
// ---- DERIVED 2026-11-07 (w-editor, the chief's go after the C-08 analysis): this file is proof/growth/2026-11-06-c07-roof-carried/browser/c08-roof-carried.mjs with the scenario `richer` above and below kept BYTE FOR BYTE, plus ONE new scenario,
// `dimensions` (S1 to S4 of proof/growth/2026-11-07-c08-analysis/README.md), run in its own browser context after it, and the runner changed to take a list of scenarios. `diff -u` against the original is in browser/diffs/. The new scenario:
//   S1 the READING a dimension draws: the text the plan prints for each hosted dimension and both free dimensions (read from the page, `text[data-entity-id]`) is what arithmetic from the stored lengths gives, before, after a move, a turn and a scale (the
//      reading must be unchanged by a move and a turn and doubled by a scale of 2), and again after one Undo; written here from the stored corners, not from the app's helpers
//   S2 SELECTION COMBINATIONS of a free dimension: its wall selected alone (the dimension that follows it goes with it and is listed as changed), the dimension selected alone (refused in words: it follows a wall that is not selected), a free dimension that is
//      fixed numbers selected alone (it moves alone)
//   S3 the COPY of free dimensions: with the building the copy of the attached dimension follows the COPY of its wall and the original still follows the original; with only the free dimensions selected the attached copy becomes fixed points and the card says so
//   S4 what a transform LEAVES ALONE on a free dimension: its offset and its anchors, after a move, a turn and a scale
//
//   node c08-dimensions.mjs [http://127.0.0.1:8127/]                               green run: both scenarios, every check must hold
//   node c08-dimensions.mjs [http://127.0.0.1:8127/] --scenario=dimensions         the new scenario only (a development aid and the red runs)
//   node c08-dimensions.mjs [http://127.0.0.1:8127/] --expect-red                   against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, dragPlan, plan, press, selectionText, storedProject, storedText, toClient, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid and the red runs
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "c08-dimensions.red.json" : "c08-dimensions.json");
const A = "src/studio/architect/";
const ELLIPSIS = String.fromCharCode(8230); // the app's own button labels end with this character (Move..., Rotate..., Scale..., Copy...); written so that this file stays ASCII
const SOURCE_PATHS = [A + "transforms.ts", A + "transformCarriedRoofs.ts", A + "TransformPanel.tsx", A + "richDesign.fixture.ts", A + "dimensionAnchors.ts", A + "drawing.ts"];
const BREAKS = [
  { scenarios: ["richer"], file: A + "transforms.ts", from: "const roofs = carriedRoofs(p, moving);", to: "const roofs = { carried: [], stays: [] };", what: "roofs are never carried (the roof is left behind, as before)" },
  { scenarios: ["richer"], file: A + "transforms.ts", from: "for (const id of roofs.carried) { moving.add(id);", to: "for (const id of roofs.carried) {", what: "a roof is said to be carried but is not added to what goes" },
  { scenarios: ["richer"], file: A + "transforms.ts", from: "for (const id of roofs.carried)", to: "for (const id of forCopy ? [] : roofs.carried)", what: "a copy does not copy the roof" },
  // The breaks of the new scenario: each puts one wrong rule into the code, and the scenario must go red.
  { scenarios: ["dimensions"], file: A + "transforms.ts", from: "if (take(d.id)) { d.a = at(d.a); d.b = at(d.b); }", to: "if (take(d.id)) { d.a = at(d.a); }", what: "a transform moves only the first point of a free dimension, so its reading changes" },
  { scenarios: ["dimensions"], file: A + "transforms.ts", from: "if (take(d.id)) { d.a = at(d.a); d.b = at(d.b); }", to: "if (take(d.id)) { d.a = at(d.a); d.b = at(d.b); if (t.kind === \"scale\") d.offset = r6(d.offset * t.factor); }", what: "a scale also scales the offset of a free dimension" },
  { scenarios: ["dimensions"], file: A + "transforms.ts", from: "if (mapped) ref.id = mapped;", to: "if (mapped) ref.id = ref.id;", what: "the copy of an attached free dimension keeps following the ORIGINAL wall" },
  { scenarios: ["dimensions"], file: A + "transforms.ts", from: "else { delete refsOf(copy)[key]; notes.add(", to: "else { notes.add(", what: "a copy whose wall was not copied keeps its anchors to the original wall instead of becoming fixed points" },
  { scenarios: ["dimensions"], file: A + "transforms.ts", from: "if (stuck) {", to: "if (false && stuck) {", what: "a free dimension selected without the wall it follows is no longer refused" },
  { scenarios: ["dimensions"], file: A + "dimensionAnchors.ts", from: "export function followAnchors(p: AnchorGeometry & { freeDimensions?: Followable[] }): void {", to: "export function followAnchors(p: AnchorGeometry & { freeDimensions?: Followable[] }): void {\n  if (p) return;", what: "a free dimension no longer follows the wall it is anchored to" },
  // 2026-11-08: the two breaks that go with the two changed checks: the naming goes back to the kind only.
  { scenarios: ["dimensions"], file: A + "transforms.ts", from: "notes.push(`${placedLabel(p, d.id)} follows", to: "notes.push(`${entityLabel(p, d.id)} follows", what: "the refusal names a free dimension by its kind only again (Free dimension follows Wall 1 ...)" },
  { scenarios: ["dimensions"], file: A + "transforms.ts", from: "notes.add(`${placedLabel(p, d.id)} was copied", to: "notes.add(`${entityLabel(p, d.id)} was copied", what: "the copy note names a free dimension by its kind only again (Free dimension was copied as fixed points ...)" },
];
const evidence = makeEvidence({ schema: "xray.c08-dimensions.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const near = (a, b, tolerance = 1e-6) => Array.isArray(a) && a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= tolerance);
const r6 = (n) => Math.round(n * 1e6) / 1e6;
const json = (v) => JSON.stringify(v);
const byId = (list, id) => (list ?? []).find((e) => e.id === id);
const ABOUT = [4500, 3000];
const goes = (t) => (pt) => {
  if (t.kind === "move") return [pt[0] + t.dx, pt[1] + t.dy];
  if (t.kind === "scale") return [t.about[0] + (pt[0] - t.about[0]) * t.factor, t.about[1] + (pt[1] - t.about[1]) * t.factor];
  const c = Math.cos((t.degrees * Math.PI) / 180), s = Math.sin((t.degrees * Math.PI) / 180), dx = pt[0] - t.about[0], dy = pt[1] - t.about[1];
  return [t.about[0] + dx * c - dy * s, t.about[1] + dx * s + dy * c];
};
const RICH = { open: "00000000-0000-4000-8000-000000000b01", spline: "00000000-0000-4000-8000-000000000b03", hiddenPolyline: "00000000-0000-4000-8000-000000000b04", lockedPolyline: "00000000-0000-4000-8000-000000000b05", instanceA: "00000000-0000-4000-8000-000000000c04", noteB: "00000000-0000-4000-8000-000000000d02", freeDimension: "00000000-0000-4000-8000-000000000e01", looseDimension: "00000000-0000-4000-8000-000000000e02" };
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });

async function richer({ page, vp, check }) {
  await openDesignWorkspace(page);
  const stored = () => storedProject(page), savedText = () => storedText(page);
  // The rich design replaces the demonstration in the saved record, and the page is loaded again from it.
  await page.evaluate(async () => {
    const { richDesign } = await import("/src/studio/architect/richDesign.fixture.ts");
    const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x));
    const id = JSON.parse(localStorage.getItem(key)).id;
    localStorage.setItem(key, JSON.stringify(richDesign(id)));
  });
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(900);
  await plan(page).waitFor();
  const start = await stored(), startText = await savedText();
  check("the rich design is loaded from the saved record: 5 walls, 3 openings, 4 polylines (one hidden, one locked), a spline, 2 block instances, 2 notes, 2 free dimensions, an issue, an alteration draft", start.walls.length === 5 && start.openings.length === 3 && start.polylines.length === 4 && start.splines.length === 1 && start.blockInstances.length === 2 && start.placedNotes.length === 2 && start.freeDimensions.length === 2 && start.issues.length === 1 && start.alterationDrafts.length === 1, { walls: start.walls.length, polylines: start.polylines?.length, issues: start.issues?.length });
  await chooseTool(page, "Fit");
  if (process.env.JOURNEY_DEBUG) console.log("viewBox", await plan(page).getAttribute("viewBox"));
  const undoButton = page.getByRole("button", { name: /^Undo:/ });
  const panel = inspector(page).getByTestId("transform-panel");
  const openPanel = async () => { await panel.scrollIntoViewIfNeeded(); if (!(await panel.evaluate((el) => el.open))) { await panel.locator("summary").click(); await page.waitForTimeout(400); } };
  const fill = async (label, text) => { const box = page.getByLabel(label, { exact: true }); await box.scrollIntoViewIfNeeded(); await typeInto(page, box, text); await page.waitForTimeout(150); };
  const windowSelect = async () => { await chooseTool(page, "Select"); await dragPlan(page, [-1000, -2700], [10200, 8000]); await page.waitForTimeout(500); };
  const preview = page.getByTestId("affected-items-preview");
  const ask = async (button) => { await openPanel(); const b = panel.getByRole("button", { name: button, exact: true }); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(500); await preview.waitFor(); };
  const apply = async (label) => { await preview.getByRole("button", { name: label, exact: true }).click(); await page.waitForTimeout(900); };
  const unchanged = (now, was, what) => json(now) === json(was);

  await windowSelect();
  const status = await selectionText(page);
  check("a window drag round the building selects it and what is round it: 5 walls, 3 openings, the slab, 2 polylines, the spline, 2 block instances, 2 room tags, 4 dimensions, 2 free dimensions and 2 notes, and neither the hidden nor the locked polyline far away, and not the roof (the plan does not draw one)", /Selected: 5 walls, 3 openings, 1 slab, 2 polylines, 1 spline, 2 blocks, 2 room tags, 4 dimensions, 2 free dimensions, 2 notes/.test(status) && !/roof/.test(status), status);
  await shot(page, vp.name, "01-window-selected.png", "the rich design with a window drag round the building and its notes, curves and blocks: the selection count in the status bar", null);

  const cases = [
    { name: "move", t: { kind: "move", dx: 1000, dy: 500 }, set: async () => fill("Move by", "1000,500"), ask: "Move" + ELLIPSIS, label: "Move" },
    { name: "rotate", t: { kind: "rotate", about: ABOUT, degrees: 90 }, set: async () => { await fill("About the point", "4500,3000"); await fill("Rotate by degrees", "90"); }, ask: "Rotate" + ELLIPSIS, label: "Rotate" },
    { name: "scale", t: { kind: "scale", about: ABOUT, factor: 2 }, set: async () => { await fill("About the point", "4500,3000"); await fill("Scale by factor", "2"); }, ask: "Scale" + ELLIPSIS, label: "Scale" },
  ];
  for (const c of cases) {
    const was = await stored(), wasText = await savedText(), at = goes(c.t);
    await openPanel(); await c.set(); await ask(c.ask);
    check(`${c.name}: the preview lists what would change and nothing has changed yet`, (await preview.locator("li").count()) > 5 && (await savedText()) === wasText, { items: await preview.locator("li").count() });
    check(`${c.name}: the preview lists the roof among the objects that would change and says it goes with the walls`, /Main roof/.test(flat(await preview.innerText())) && /Main roof stands over the selected walls, so it moves with them/.test(flat(await preview.innerText())), flat(await preview.innerText()).slice(0, 300));    if (c.name === "rotate") { await preview.scrollIntoViewIfNeeded(); await shot(page, vp.name, "02-rotate-preview.png", "the Rotate preview for the window selection: the objects that would change, listed before anything changes", null); }
    await apply(c.label);
    const next = await stored();
    check(`${c.name}: every id is kept, in the same order`, json([next.walls, next.openings, next.slabs, next.roofs, next.polylines, next.splines, next.blockInstances, next.placedNotes, next.freeDimensions, next.dimensions, next.roomTags].map((l) => (l ?? []).map((e) => e.id))) === json([was.walls, was.openings, was.slabs, was.roofs, was.polylines, was.splines, was.blockInstances, was.placedNotes, was.freeDimensions, was.dimensions, was.roomTags].map((l) => (l ?? []).map((e) => e.id))));
    check(`${c.name}: every wall's corners, a polyline's points, a spline's control points, a block instance's place, turn and scale, a note's point and leader and both free dimensions are where the arithmetic from the stored corners puts them`,
      was.walls.every((w) => near(byId(next.walls, w.id).a, at(w.a)) && near(byId(next.walls, w.id).b, at(w.b)))
      && byId(next.polylines, RICH.open).points.every((pt, i) => near(pt, at(byId(was.polylines, RICH.open).points[i])))
      && byId(next.splines, RICH.spline).controlPoints.every((pt, i) => near(pt, at(byId(was.splines, RICH.spline).controlPoints[i])))
      && near(byId(next.blockInstances, RICH.instanceA).at, at(byId(was.blockInstances, RICH.instanceA).at))
      && byId(next.blockInstances, RICH.instanceA).rotation === (c.t.kind === "rotate" ? r6(byId(was.blockInstances, RICH.instanceA).rotation + c.t.degrees) : byId(was.blockInstances, RICH.instanceA).rotation)
      && byId(next.blockInstances, RICH.instanceA).scale === (c.t.kind === "scale" ? r6(byId(was.blockInstances, RICH.instanceA).scale * c.t.factor) : byId(was.blockInstances, RICH.instanceA).scale)
      && near(byId(next.placedNotes, RICH.noteB).point, at(byId(was.placedNotes, RICH.noteB).point)) && near(byId(next.placedNotes, RICH.noteB).leaderTo, at(byId(was.placedNotes, RICH.noteB).leaderTo))
      && near(byId(next.freeDimensions, RICH.freeDimension).a, at(byId(was.freeDimensions, RICH.freeDimension).a)) && near(byId(next.freeDimensions, RICH.freeDimension).b, at(byId(was.freeDimensions, RICH.freeDimension).b))
      && near(byId(next.freeDimensions, RICH.looseDimension).a, at(byId(was.freeDimensions, RICH.looseDimension).a)) && near(byId(next.freeDimensions, RICH.looseDimension).b, at(byId(was.freeDimensions, RICH.looseDimension).b)),
      { wall0: [next.walls[0].a, next.walls[0].b], expected: [at(was.walls[0].a), at(was.walls[0].b)] });
    const roofWas = was.roofs[0], roofNow = byId(next.roofs, roofWas.id);
    check(`${c.name}: the roof, which the window did not take, is where the arithmetic from its stored corners puts it, so it still sits on the walls, and nothing else of it changed`, roofNow.points.every((pt, i) => near(pt, at(roofWas.points[i]))) && json({ ...roofNow, points: 0, revision: 0 }) === json({ ...roofWas, points: 0, revision: 0 }), { roof: roofNow.points, expected: roofWas.points.map(at) });    check(`${c.name}: a door keeps its record (size, tag, hinge; its place along the wall only follows a scale) and a hosted dimension keeps its record`,
      was.openings.every((o) => { const now = byId(next.openings, o.id); return json({ ...now, offset: 0, revision: 0 }) === json({ ...o, offset: 0, revision: 0 }) && now.offset === (c.t.kind === "scale" ? r6(o.offset * c.t.factor) : o.offset); }) && was.dimensions.every((d) => json(byId(next.dimensions, d.id)) === json(d)));
    check(`${c.name}: the issue, the saved alteration draft and the layer table are byte for byte as they were, and so are the objects on the hidden and the locked layer`,
      json(next.issues) === json(was.issues) && json(next.alterationDrafts) === json(was.alterationDrafts) && json(next.drawingLayers) === json(was.drawingLayers) && json(byId(next.polylines, RICH.hiddenPolyline)) === json(byId(was.polylines, RICH.hiddenPolyline)) && json(byId(next.polylines, RICH.lockedPolyline)) === json(byId(was.polylines, RICH.lockedPolyline)));
    if (c.name === "rotate") { await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); await shot(page, vp.name, "03-rotated.png", "the rich design turned 90 degrees about (4500, 3000): the building, curves, block instances and notes have turned together and the roof has turned with the walls and still sits on them; the far hidden and locked polylines have not", null); }
    await undoButton.click(); await page.waitForTimeout(900);
    const afterUndo = await savedText();
    check(`${c.name}: one Undo puts the whole saved design back byte for byte, apart from the revision counters (Undo is itself a step and advances them)`, sameButRevision(wasText, afterUndo), firstDifference(withoutRevision(wasText), withoutRevision(afterUndo)));
    await windowSelect();
  }

  // The locked layer.
  const lockedBefore = await savedText();
  await windowSelect();
  await clickPlan(page, [31000, 3500], { shift: true });
  const lockedStatus = await selectionText(page);
  if (process.env.JOURNEY_DEBUG) console.log("locked status:", lockedStatus);
  await fillSafe(page, openPanel, fill, "Move by", "100,0");
  await ask("Move" + ELLIPSIS);
  const refusal = flat(await preview.innerText());
  check("the object on the locked layer, selected alone, cannot be moved: the preview refuses in words naming the layer and nothing changes", /Frozen/.test(refusal) && (await savedText()) === lockedBefore, { lockedStatus, refusal: refusal.slice(0, 200) });
  await preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);

  // A row of copies.
  await windowSelect();
  const copyWas = await stored(), copyText = await savedText();
  await openPanel();
  await page.getByLabel("Copy as", { exact: true }).selectOption("row"); await page.waitForTimeout(200);
  await fill("Number of copies", "1"); await fill("Step between copies", "0,12000");
  await ask("Copy" + ELLIPSIS);
  await apply("Copy");
  const copied = await stored();
  const oldIds = new Set([...copyWas.walls, ...copyWas.openings, ...(copyWas.polylines ?? []), ...(copyWas.blockInstances ?? [])].map((e) => e.id));
  check("a row of one copy 12000 mm on: the originals are as they were, new walls and objects were added, and no copy carries an existing status", copyWas.walls.every((w) => json(byId(copied.walls, w.id)) === json(w)) && copied.walls.length === 2 * copyWas.walls.length && copied.walls.filter((w) => !oldIds.has(w.id)).every((w) => !w.lifecycle && copyWas.walls.some((o) => near(w.a, [o.a[0], o.a[1] + 12000]))), { walls: copied.walls.length });
  const roofCopy = copied.roofs.find((r) => !copyWas.roofs.some((o) => o.id === r.id));
  check("the copy carries a copy of the roof: one roof added with a new id and the next free name, 12000 mm further on, and the original roof as it was", copied.roofs.length === copyWas.roofs.length + 1 && json(byId(copied.roofs, copyWas.roofs[0].id)) === json(copyWas.roofs[0]) && Boolean(roofCopy) && roofCopy.name === "Main roof 2" && !roofCopy.lifecycle && copyWas.roofs[0].points.every((pt, i) => near(roofCopy.points[i], [pt[0], pt[1] + 12000])), { roofs: copied.roofs.map((r) => r.name) });  check("the issue, the saved alteration draft and the layer table are untouched by the copy", json(copied.issues) === json(copyWas.issues) && json(copied.alterationDrafts) === json(copyWas.alterationDrafts) && json(copied.drawingLayers) === json(copyWas.drawingLayers));
  await undoButton.click(); await page.waitForTimeout(900);
  const afterCopyUndo = await savedText();
  check("one Undo takes the copy away and puts the whole saved design back byte for byte, apart from the revision counters", sameButRevision(copyText, afterCopyUndo), firstDifference(withoutRevision(copyText), withoutRevision(afterCopyUndo)));

  // The Copy as select shows every option text at this window size (Undo cleared the selection, so the window is dragged again to bring the panel back).
  await windowSelect();
  await openPanel();
  const select = page.getByLabel("Copy as", { exact: true });
  await select.scrollIntoViewIfNeeded();
  const fit = await select.evaluate((el) => {
    const style = getComputedStyle(el), ctx = document.createElement("canvas").getContext("2d");
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const room = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 20; // the arrow takes about 20 px
    return { room: Math.round(room), options: [...el.options].map((o) => ({ text: o.textContent, width: Math.round(ctx.measureText(o.textContent).width) })) };
  });
  check("the Copy as select shows all its option texts at this window size: none is wider than the select's text area", fit.options.every((o) => o.width <= fit.room), fit);
  await shot(page, vp.name, "04-copy-as-select.png", "the Copy as select of the Transform panel at this window size", select);
}
/**
 * DERIVED 2026-11-07: S1 to S4 of the C-08 analysis, on the same rich design as `richer` and in a browser context of its own. The expected numbers are worked out here from the corners the design stored (the drawn reading of a dimension is
 * the rounded length between its two ends), not from the app's helpers. Each part is a run of the real Transform panel: typed values, the preview, Apply or Cancel, one Undo.
 */
async function dimensions({ page, vp, check }) {
  await openDesignWorkspace(page);
  const stored = () => storedProject(page), savedText = () => storedText(page);
  await page.evaluate(async () => {
    const { richDesign } = await import("/src/studio/architect/richDesign.fixture.ts");
    const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x));
    const id = JSON.parse(localStorage.getItem(key)).id;
    localStorage.setItem(key, JSON.stringify(richDesign(id)));
  });
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(900);
  await plan(page).waitFor();
  await chooseTool(page, "Fit");
  const undoButton = page.getByRole("button", { name: /^Undo:/ });
  const panel = inspector(page).getByTestId("transform-panel");
  const openPanel = async () => { await panel.scrollIntoViewIfNeeded(); if (!(await panel.evaluate((el) => el.open))) { await panel.locator("summary").click(); await page.waitForTimeout(400); } };
  const fill = async (label, text) => { const box = page.getByLabel(label, { exact: true }); await box.scrollIntoViewIfNeeded(); await typeInto(page, box, text); await page.waitForTimeout(150); };
  const windowSelect = async () => { await chooseTool(page, "Select"); await dragPlan(page, [-1000, -2700], [10200, 8000]); await page.waitForTimeout(500); };
  const preview = page.getByTestId("affected-items-preview");
  const ask = async (button) => { await openPanel(); const b = panel.getByRole("button", { name: button, exact: true }); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(500); await preview.waitFor(); };
  const apply = async (label) => { await preview.getByRole("button", { name: label, exact: true }).click(); await page.waitForTimeout(900); };
  const cancel = async () => { await preview.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(400); };
  const showCard = async () => { await preview.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); };
  /** One object picked from the Design objects list (the way a person picks what is hard to click on the plan). */
  const pickFromList = async (id) => {
    const tree = page.locator("details.arch-design-tree");
    if ((await tree.getAttribute("open")) === null) { await tree.locator("summary").first().scrollIntoViewIfNeeded(); await tree.locator("summary").first().click(); await page.waitForTimeout(300); }
    const row = page.locator(`.arch-design-tree button[data-id="${id}"]`);
    await row.scrollIntoViewIfNeeded(); await row.click(); await page.waitForTimeout(450);
  };
  /** "Select all of a kind", the way a person presses it. */
  const selectAllOfKind = async (pattern) => {
    const kinds = page.locator("details.arch-select-kinds");
    await kinds.scrollIntoViewIfNeeded();
    if (!(await kinds.evaluate((el) => el.open))) { await kinds.locator("summary").click(); await page.waitForTimeout(300); }
    await page.getByRole("button", { name: pattern }).click(); await page.waitForTimeout(400);
  };
  /** The plan panned (a right drag, as a person does) to put a point of the design in the middle of the plan, then zoomed (the wheel) about it, so a capture shows the drawn readings large. */
  const closeUp = async (pt, notches) => {
    const from = await toClient(page, pt);
    const mid = await plan(page).evaluate((svg) => { const r = svg.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.move(from.x, from.y); await page.mouse.down({ button: "right" });
    await page.mouse.move((from.x + mid.x) / 2, (from.y + mid.y) / 2, { steps: 6 }); await page.mouse.move(mid.x, mid.y, { steps: 6 });
    await page.mouse.up({ button: "right" }); await page.waitForTimeout(500);
    await plan(page).evaluate((svg, c) => { for (let i = 0; i < c.n; i++) svg.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, clientX: c.x, clientY: c.y, bubbles: true, cancelable: true })); }, { x: mid.x, y: mid.y, n: notches });
    await page.waitForTimeout(900);
  };
  const cardIds = () => preview.locator("li").evaluateAll((items) => items.map((li) => li.getAttribute("data-id")));

  // What the plan prints for a dimension is the length between its two ends rounded to a millimetre; the lengths are worked out here from the stored corners.
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const reading = (id) => plan(page).locator(`text[data-entity-id="${id}"]`).first().textContent({ timeout: 4000 }).catch(() => null);
  const readingsOf = async (which) => { const out = {}; for (const [name, id] of Object.entries(which)) out[name] = await reading(id); return out; };
  const lengthsOf = (proj, which) => Object.fromEntries(Object.entries(which).map(([name, id]) => {
    const hosted = byId(proj.dimensions, id), free = byId(proj.freeDimensions, id);
    if (hosted) { const w = byId(proj.walls, hosted.wallId); return [name, len(w.a, w.b)]; }
    if (!free) return [name, NaN]; // a copy that is not there (a broken copy) is a failed check, not a crash
    return [name, len(free.a, free.b)];
  }));
  const asReading = (n) => String(Math.round(n));
  const times = (lengths, k) => Object.fromEntries(Object.entries(lengths).map(([name, n]) => [name, asReading(n * k)]));

  const start = await stored(), wall1 = start.walls[0];
  const attached = byId(start.freeDimensions, RICH.freeDimension), loose = byId(start.freeDimensions, RICH.looseDimension);
  const ids = { ...Object.fromEntries(start.dimensions.map((d, i) => [`hosted ${i + 1}`, d.id])), attached: attached.id, loose: loose.id };
  check("the rich design is loaded from the saved record: Wall 1 with a hosted dimension on each of the first four walls (offset -650), an attached free dimension that follows the two ends of Wall 1 (offset 650) and a free dimension of fixed numbers (offset 400)",
    start.walls.length === 5 && start.dimensions.length === 4 && start.dimensions.every((d) => d.offset === -650) && attached.offset === 650 && attached.aRef?.id === wall1.id && attached.bRef?.id === wall1.id && loose.offset === 400 && !("aRef" in loose) && !("bRef" in loose),
    { walls: start.walls.length, hosted: start.dimensions.map((d) => d.offset), attached: { offset: attached.offset, aRef: attached.aRef, bRef: attached.bRef }, loose: { offset: loose.offset, anchors: ["aRef" in loose, "bRef" in loose] } });
  const initial = await readingsOf(ids);
  check("S1 before anything is done the plan prints, for each of the four hosted dimensions and both free dimensions, the length its two ends give (rounded to a millimetre)", json(initial) === json(times(lengthsOf(start, ids), 1)), { drawn: initial, arithmetic: times(lengthsOf(start, ids), 1) });

  // ---- S1 and S4: the whole selection through move, rotate and scale ---------------------------------------------------------------------------------------------------------------------------
  const cases = [
    { name: "move", t: { kind: "move", dx: 1000, dy: 500 }, set: async () => fill("Move by", "1000,500"), ask: "Move" + ELLIPSIS, label: "Move", k: 1 },
    { name: "rotate", t: { kind: "rotate", about: ABOUT, degrees: 90 }, set: async () => { await fill("About the point", "4500,3000"); await fill("Rotate by degrees", "90"); }, ask: "Rotate" + ELLIPSIS, label: "Rotate", k: 1 },
    { name: "scale", t: { kind: "scale", about: ABOUT, factor: 2 }, set: async () => { await fill("About the point", "4500,3000"); await fill("Scale by factor", "2"); }, ask: "Scale" + ELLIPSIS, label: "Scale", k: 2 },
  ];
  for (const c of cases) {
    await windowSelect();
    const was = await stored(), wasText = await savedText(), wasLengths = lengthsOf(was, ids);
    check(`${c.name}: a window drag round the building takes both free dimensions and the four hosted dimensions' walls (the same selection as the whole journey)`, /Selected: 5 walls, 3 openings, 1 slab, 2 polylines, 1 spline, 2 blocks, 2 room tags, 4 dimensions, 2 free dimensions, 2 notes/.test(await selectionText(page)), await selectionText(page));
    await openPanel(); await c.set(); await ask(c.ask); await apply(c.label);
    const next = await stored(), drawn = await readingsOf(ids);
    check(`${c.name}: S1 the plan prints for every dimension what the NEW stored corners measure`, json(drawn) === json(times(lengthsOf(next, ids), 1)), { drawn, stored: times(lengthsOf(next, ids), 1) });
    check(`${c.name}: S1 and that is ${c.k === 1 ? "the reading it had before: a " + c.name + " does not change what a dimension reads" : "twice the reading it had before: a scale of 2 doubles every length, the hosted ones and both free ones"} (arithmetic from the corners stored BEFORE)`, json(drawn) === json(times(wasLengths, c.k)), { drawn, expected: times(wasLengths, c.k) });
    const fA = byId(next.freeDimensions, attached.id), fL = byId(next.freeDimensions, loose.id), w1 = byId(next.walls, wall1.id);
    check(`${c.name}: S1 the attached dimension's two points are exactly the two ends of Wall 1 after the ${c.name}, so it still measures the wall`, near(fA.a, w1.a) && near(fA.b, w1.b) && near(fA.a, goes(c.t)(byId(was.freeDimensions, attached.id).a)) && near(fA.b, goes(c.t)(byId(was.freeDimensions, attached.id).b)), { attached: [fA.a, fA.b], wall: [w1.a, w1.b] });
    check(`${c.name}: S4 a free dimension keeps its offset and its anchors: the attached one follows the same two ends of Wall 1 with offset 650, the one of fixed numbers has no anchors and offset 400, and the four hosted dimensions are records equal to what they were`,
      fA.offset === attached.offset && json(fA.aRef) === json(attached.aRef) && json(fA.bRef) === json(attached.bRef) && fL.offset === loose.offset && !("aRef" in fL) && !("bRef" in fL) && was.dimensions.every((d) => json(byId(next.dimensions, d.id)) === json(d)),
      { attached: { offset: fA.offset, aRef: fA.aRef, bRef: fA.bRef }, loose: { offset: fL.offset, anchors: ["aRef" in fL, "bRef" in fL] } });
    if (c.name === "scale") {
      await closeUp([4500, -3000], 15);
      await shot(page, vp.name, "05-scale-readings-closeup.png", "the rich design after a scale of 2 about (4500, 3000), the plan zoomed on Wall 1 and its dimensions: the hosted dimension and the attached free dimension now read 18000, twice what they read before", null);
      await chooseTool(page, "Fit");
    }
    await undoButton.click(); await page.waitForTimeout(900);
    const afterUndo = await savedText();
    check(`${c.name}: one Undo gives back the design (byte for byte apart from the revision counters) and the readings the plan printed at the start`, sameButRevision(wasText, afterUndo) && json(await readingsOf(ids)) === json(initial), { readings: await readingsOf(ids), initial, differs: firstDifference(withoutRevision(wasText), withoutRevision(afterUndo)) });
  }

  // ---- S2: the selection combinations of a free dimension -------------------------------------------------------------------------------------------------------------------------------------
  await chooseTool(page, "Fit"); await chooseTool(page, "Select");
  await pickFromList(wall1.id);
  const aWas = await stored(), aText = await savedText();
  check("S2 Wall 1 is picked alone from the Design objects list", (await selectionText(page)) === "Selected: 1 wall", await selectionText(page));
  await openPanel(); await fill("Move by", "0,500"); await ask("Move" + ELLIPSIS);
  const aCard = flat(await preview.innerText()), aIds = await cardIds();
  check("S2 Wall 1 alone, Move by 0,500: the card lists Wall 1 and the attached free dimension that follows it as changed, and nothing else; it does not call the dimension loose or say that it stays behind; nothing has changed yet",
    json([...aIds].sort()) === json([wall1.id, attached.id].sort()) && !/not attached|stays where it is|which is not selected/.test(aCard) && /Nothing has changed yet/.test(aCard) && (await savedText()) === aText, { ids: aIds, card: aCard.slice(0, 300) });
  await showCard(); await shot(page, vp.name, "06-wall-alone-with-its-dimension.png", "Wall 1 picked alone, Move by 0,500 typed: the card lists Wall 1 and the free dimension that follows it (named by where it is), Nothing has changed yet, with Move and Cancel", null);
  await apply("Move");
  const aNext = await stored(), aW = byId(aNext.walls, wall1.id), aF = byId(aNext.freeDimensions, attached.id);
  check("S2 Apply: Wall 1 is exactly 500 lower and the attached dimension went with it: its two points are the wall's two ends, it still follows the same two ends (anchors and offset 650 unchanged), and the plan still prints 9000 for it and for Wall 1's own dimension",
    near(aW.a, [wall1.a[0], wall1.a[1] + 500]) && near(aW.b, [wall1.b[0], wall1.b[1] + 500]) && near(aF.a, aW.a) && near(aF.b, aW.b) && json(aF.aRef) === json(attached.aRef) && json(aF.bRef) === json(attached.bRef) && aF.offset === attached.offset
    && (await reading(attached.id)) === initial.attached && (await reading(ids["hosted 1"])) === initial["hosted 1"], { wall: [aW.a, aW.b], dimension: [aF.a, aF.b], readings: [await reading(attached.id), await reading(ids["hosted 1"])] });
  check("S2 and nothing else changed: the free dimension of fixed numbers, the four hosted dimensions and the other four walls are records equal to what they were, and every reading the plan prints is what it was",
    json(byId(aNext.freeDimensions, loose.id)) === json(byId(aWas.freeDimensions, loose.id)) && aWas.dimensions.every((d) => json(byId(aNext.dimensions, d.id)) === json(d)) && aWas.walls.slice(1).every((w) => json(byId(aNext.walls, w.id)) === json(w)) && json(await readingsOf(ids)) === json(initial), { readings: await readingsOf(ids) });
  await undoButton.click(); await page.waitForTimeout(900);
  check("S2 one Undo puts Wall 1 and its dimension back (byte for byte apart from the revision counters)", sameButRevision(aText, await savedText()), firstDifference(withoutRevision(aText), withoutRevision(await savedText())));

  await pickFromList(attached.id);
  const bText = await savedText();
  check("S2 the attached free dimension is picked alone from the Design objects list", (await selectionText(page)) === "Selected: 1 free dimension", await selectionText(page));
  await openPanel(); await fill("Move by", "0,500"); await ask("Move" + ELLIPSIS);
  const bCard = flat(await preview.innerText());
  check("S2 the attached free dimension alone cannot be moved: the card names it by where it is and says it follows Wall 1, which is not selected, so it stays where it is, and that nothing selected can be changed on its own; it lists nothing, the Move button is off and nothing was saved",
    bCard.includes("Free dimension from " + attached.a.join(", ") + " to " + attached.b.join(", ") + " follows Wall 1, which is not selected, so it stays where it is. Select that too, or stop the dimension following it.") && /Nothing selected can be changed on its own\. Select the wall that carries it as well\./.test(bCard) && (await preview.getAttribute("data-count")) === "0" && (await preview.getByRole("button", { name: "Move", exact: true }).isDisabled()) && (await savedText()) === bText, { card: bCard.slice(0, 420) });
  await showCard(); await shot(page, vp.name, "07-free-dimension-alone-refused.png", "the attached free dimension picked alone, Move by 0,500 typed: the card says it follows Wall 1 which is not selected and that nothing selected can be changed on its own; Move is off", null);
  await cancel();

  await pickFromList(loose.id);
  const cWas = await stored(), cText = await savedText();
  await openPanel(); await fill("Move by", "0,500"); await ask("Move" + ELLIPSIS);
  const cCard = flat(await preview.innerText()), cIds = await cardIds();
  check("S2 the free dimension of fixed numbers picked alone moves alone: the card lists it and nothing else, and has no sentence about a dimension staying behind", json(cIds) === json([loose.id]) && !/stays where it is|not attached/.test(cCard) && (await savedText()) === cText, { ids: cIds, card: cCard.slice(0, 260) });
  await apply("Move");
  const cNext = await stored(), cL = byId(cNext.freeDimensions, loose.id);
  check("S2 Apply moved both its points exactly 500 and left its offset (400) alone, it has no anchors, the plan still prints 3000 for it, and the attached dimension and every wall are records equal to what they were",
    near(cL.a, [loose.a[0], loose.a[1] + 500]) && near(cL.b, [loose.b[0], loose.b[1] + 500]) && cL.offset === loose.offset && !("aRef" in cL) && !("bRef" in cL) && (await reading(loose.id)) === initial.loose && json(byId(cNext.freeDimensions, attached.id)) === json(byId(cWas.freeDimensions, attached.id)) && json(cNext.walls) === json(cWas.walls), { points: [cL.a, cL.b], reading: await reading(loose.id) });
  await undoButton.click(); await page.waitForTimeout(900);
  check("S2 one Undo puts it back (byte for byte apart from the revision counters)", sameButRevision(cText, await savedText()), firstDifference(withoutRevision(cText), withoutRevision(await savedText())));

  // ---- S3: the copy of free dimensions ----------------------------------------------------------------------------------------------------------------------------------------------------------
  await chooseTool(page, "Fit");
  await windowSelect();
  const dWas = await stored(), dText = await savedText();
  await openPanel();
  await page.getByLabel("Copy as", { exact: true }).selectOption("row"); await page.waitForTimeout(200);
  await fill("Number of copies", "1"); await fill("Step between copies", "0,12000");
  await ask("Copy" + ELLIPSIS);
  await showCard(); await shot(page, vp.name, "08-copy-preview.png", "the building and what is round it selected, a row of one copy 12000 mm on: the card lists the objects that would be added, among them the copies of the free dimensions", null);
  await apply("Copy");
  const dNext = await stored(), isNew = (list, was) => (list ?? []).filter((e) => !byId(was, e.id));
  const newFree = isNew(dNext.freeDimensions, dWas.freeDimensions), newHosted = isNew(dNext.dimensions, dWas.dimensions), newWalls = isNew(dNext.walls, dWas.walls);
  const newWall1 = newWalls.find((w) => near(w.a, [wall1.a[0], wall1.a[1] + 12000]) && near(w.b, [wall1.b[0], wall1.b[1] + 12000]));
  const attachedCopy = newFree.find((d) => d.aRef), looseCopy = newFree.find((d) => !d.aRef && !d.bRef);
  check("S3 a row copy of the building adds two free dimensions and four hosted dimensions, every one with a new id", newFree.length === 2 && newHosted.length === 4 && new Set([...dNext.freeDimensions, ...dNext.dimensions].map((d) => d.id)).size === dNext.freeDimensions.length + dNext.dimensions.length, { free: newFree.length, hosted: newHosted.length });
  check("S3 the copy of the attached dimension follows the COPY of Wall 1: its anchors name the new wall (the same two ends as the original's), its two points are the new wall's ends, its offset is 650; the original still follows the original wall and is exactly as it was",
    Boolean(newWall1) && Boolean(attachedCopy) && attachedCopy.aRef.id === newWall1.id && attachedCopy.bRef.id === newWall1.id && attachedCopy.aRef.end === attached.aRef.end && attachedCopy.bRef.end === attached.bRef.end && near(attachedCopy.a, newWall1.a) && near(attachedCopy.b, newWall1.b) && attachedCopy.offset === attached.offset
    && json(byId(dNext.freeDimensions, attached.id)) === json(byId(dWas.freeDimensions, attached.id)), { copy: attachedCopy && { a: attachedCopy.a, b: attachedCopy.b, aRef: attachedCopy.aRef, bRef: attachedCopy.bRef, offset: attachedCopy.offset }, newWall1: newWall1 && [newWall1.a, newWall1.b] });
  check("S3 the copy of the free dimension of fixed numbers has fixed points 12000 further on, the same offset (400) and no anchors; the original is exactly as it was", Boolean(looseCopy) && near(looseCopy.a, [loose.a[0], loose.a[1] + 12000]) && near(looseCopy.b, [loose.b[0], loose.b[1] + 12000]) && looseCopy.offset === loose.offset && json(byId(dNext.freeDimensions, loose.id)) === json(byId(dWas.freeDimensions, loose.id)), { copy: looseCopy && { a: looseCopy.a, b: looseCopy.b, offset: looseCopy.offset } });
  const copyIds = { "free copy of the attached": attachedCopy?.id, "free copy of fixed numbers": looseCopy?.id, ...Object.fromEntries(newHosted.map((d, i) => [`hosted copy ${i + 1}`, d.id])) };
  check("S3 every copied hosted dimension is stored against a copied wall with offset -650, and the plan prints every copy's reading: 9000 and 3000 for the two free copies and the copied wall's own length for each hosted copy",
    newHosted.every((d) => Boolean(byId(newWalls, d.wallId)) && d.offset === -650) && json(await readingsOf(copyIds)) === json(times(lengthsOf(dNext, copyIds), 1)) && (await reading(attachedCopy?.id)) === initial.attached && (await reading(looseCopy?.id)) === initial.loose, { drawn: await readingsOf(copyIds), arithmetic: times(lengthsOf(dNext, copyIds), 1) });
  await undoButton.click(); await page.waitForTimeout(900);
  check("S3 one Undo takes the copy away (byte for byte apart from the revision counters)", sameButRevision(dText, await savedText()), firstDifference(withoutRevision(dText), withoutRevision(await savedText())));

  await chooseTool(page, "Fit"); await chooseTool(page, "Select");
  await selectAllOfKind(/^Select all free dimensions/);
  const eWas = await stored(), eText = await savedText();
  check("S3 only the two free dimensions are selected (no wall)", (await selectionText(page)) === "Selected: 2 free dimensions", await selectionText(page));
  await openPanel();
  await page.getByLabel("Copy as", { exact: true }).selectOption("row"); await page.waitForTimeout(200);
  await fill("Number of copies", "1"); await fill("Step between copies", "0,12000");
  await ask("Copy" + ELLIPSIS);
  const eCard = flat(await preview.innerText());
  check("S3 the card lists the two copies as added and says the attached one, named by where it is, is copied as fixed points because the element it follows was not copied; nothing has changed yet", (await preview.getAttribute("data-count")) === "2" && eCard.includes("Free dimension from " + attached.a.join(", ") + " to " + attached.b.join(", ") + " was copied as fixed points, because the element it follows was not copied.") && /Nothing has changed yet/.test(eCard) && (await savedText()) === eText, { card: eCard.slice(0, 360) });
  await showCard(); await shot(page, vp.name, "09-free-dimensions-only-copy.png", "only the two free dimensions selected, a row of one copy 12000 mm on: the card lists the two copies and says the one that followed Wall 1 is copied as fixed points because Wall 1 was not copied", null);
  await apply("Copy");
  const eNext = await stored(), eNew = isNew(eNext.freeDimensions, eWas.freeDimensions);
  const eAttachedCopy = eNew.find((d) => near(d.a, [attached.a[0], attached.a[1] + 12000])), eLooseCopy = eNew.find((d) => near(d.a, [loose.a[0], loose.a[1] + 12000]));
  check("S3 Apply: the copy of the attached dimension has fixed points 12000 further on and NO anchors (offset 650), the copy of the other one has fixed points too, no wall was copied, and the original attached dimension still follows Wall 1 and is exactly as it was",
    eNew.length === 2 && Boolean(eAttachedCopy) && Boolean(eLooseCopy) && !("aRef" in eAttachedCopy) && !("bRef" in eAttachedCopy) && near(eAttachedCopy.b, [attached.b[0], attached.b[1] + 12000]) && eAttachedCopy.offset === attached.offset && !("aRef" in eLooseCopy) && eNext.walls.length === eWas.walls.length && json(byId(eNext.freeDimensions, attached.id)) === json(byId(eWas.freeDimensions, attached.id)),
    { new: eNew.length, attachedCopy: eAttachedCopy && { a: eAttachedCopy.a, b: eAttachedCopy.b, anchors: ["aRef" in eAttachedCopy, "bRef" in eAttachedCopy] }, walls: eNext.walls.length });
  check("S3 and the plan prints 9000 for the copy that has become fixed points and 3000 for the other", (await reading(eAttachedCopy?.id)) === initial.attached && (await reading(eLooseCopy?.id)) === initial.loose, { drawn: [await reading(eAttachedCopy?.id), await reading(eLooseCopy?.id)] });
  await undoButton.click(); await page.waitForTimeout(900);
  check("S3 one Undo takes both copies away (byte for byte apart from the revision counters)", sameButRevision(eText, await savedText()), firstDifference(withoutRevision(eText), withoutRevision(await savedText())));
}
/** The saved text with every revision counter taken out: the record keeps counting, and Undo is itself a step that advances the counter of the project and of each object it restores. */
const withoutRevision = (text) => JSON.stringify(JSON.parse(text), (key, value) => (key === "revision" ? undefined : value));
const sameButRevision = (a, b) => withoutRevision(a) === withoutRevision(b);
/** Where two texts first differ, with some text round it (null when they are equal). */
function firstDifference(a, b) { if (a === b) return null; let i = 0; while (i < a.length && a[i] === b[i]) i++; return { at: i, was: a.slice(Math.max(0, i - 60), i + 60), now: b.slice(Math.max(0, i - 60), i + 60), lengths: [a.length, b.length] }; }
async function fillSafe(page, openPanel, fill, label, text) { await openPanel(); await fill(label, text); }

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), source = bytes.toString("utf8");
  const count = source.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, source.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
  finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));
const SCENARIOS = { richer, dimensions };
const cases = red ? BREAKS.filter((b) => !wantedScenario || b.scenarios.includes(wantedScenario)).map((b) => ({ b })) : [{ b: null }];
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        for (const [scenario, body] of Object.entries(SCENARIOS)) {
          if ((wantedScenario && scenario !== wantedScenario) || (b && !b.scenarios.includes(scenario))) continue;
          const run = { name: `${vp.name}/${scenario}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario, ...(b ? { break: b.what } : {}) };
          evidence.runs.push(run);
          const errors = [];
          const { context, page } = await boot(browser, vp, baseUrl, errors);
          const { check: record, finish: done } = checker(evidence, run);
          const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
          try { await body({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
